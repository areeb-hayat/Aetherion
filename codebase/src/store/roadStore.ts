/**
 * ============================================================================
 *  AETHERION — ROADS AND HIGHWAYS  (WAR_MODEL slice 12b)
 * ============================================================================
 *  The player lays a road or a highway between two neighbouring districts they
 *  hold; it is funded up front, takes the days its length asks, and once open
 *  quickens every march over it, cheapens supply over it and lifts both ends'
 *  output (economyStore reads `links`). An enemy that cuts a district's rail
 *  stops it carrying traffic; one that conquers both ends inherits it.
 *
 *  AI sides lay links too (`lay` with their nation): no treasury is modelled
 *  for them, so it costs time only — named as a ceiling in WAR_MODEL.md.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { LINKS, LINK_RULES, type LinkTier } from '@/config/roads';
import { linkCost, linkDays } from '@/sim/roads';
import { publishLinks, linkKey, type LinkState } from '@/sim/roadChannel';
import { isKnockedOut } from '@/sim/damageChannel';
import { neighbours } from '@/sim/graph';
import { costOf } from '@/sim/terrain';
import { distanceKm } from '@/sim/movement';
import { spendTreasury } from '@/engine/engineSingleton';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate, money } from '@/lib/format';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';

export interface Link extends LinkState {
  /** What it cost, for the upkeep. */
  cost: number;
  nation: string;
}
export interface LinkProject {
  key: string;
  a: number;
  b: number;
  tier: LinkTier;
  nation: string;
  startedAt: number;
  completesAt: number;
  cost: number;
}

interface RoadState {
  links: Record<string, Link>;
  projects: LinkProject[];
  rev: number;
  /** What laying `tier` between a and b would cost and take, or why not. */
  quote: (a: number, b: number, tier: LinkTier, nation?: string) => { ok: boolean; reason?: string; cost?: number; days?: number; km?: number };
  lay: (a: number, b: number, tier: LinkTier, nation?: string) => { ok: boolean; reason?: string; cost?: number; days?: number };
  /** Open what is finished; true if anything changed (the economy reprices). */
  tick: (gameHours: number) => boolean;
  reset: () => void;
}

const DAY = 24;
const now = () => useSimStore.getState().gameHours;

function publish(links: Record<string, Link>) {
  publishLinks(new Map(Object.entries(links)), (pid) => isKnockedOut(pid, LINK_RULES.cutBy));
}

export const useRoadStore = create<RoadState>()(
  persist(
    (set, get) => ({
      links: {},
      projects: [],
      rev: 0,

      quote: (a, b, tier, nation) => {
        const who = nation ?? playerActor();
        const w = useWorldStore.getState().provinces;
        const pa = w.get(a);
        const pb = w.get(b);
        if (!who || !pa || !pb || pa.isSea || pb.isSea) return { ok: false, reason: 'Both ends must be land districts' };
        if (a === b || !neighbours(a).includes(b)) return { ok: false, reason: 'Only neighbouring districts can be joined' };
        if (pa.nationId !== who || pb.nationId !== who) return { ok: false, reason: 'Both districts must be ours' };
        if (controllerOf(a) !== who || controllerOf(b) !== who) return { ok: false, reason: 'We must hold both districts' };
        const key = linkKey(a, b);
        if (get().projects.some((p) => p.key === key)) return { ok: false, reason: 'Already being laid' };
        const have = get().links[key]?.tier ?? 0;
        if (have >= tier) return { ok: false, reason: `Already a ${LINKS[have as LinkTier].label.toLowerCase()} or better` };
        const km = distanceKm(a, b);
        if (!Number.isFinite(km) || km > LINK_RULES.maxKm) return { ok: false, reason: 'Too far apart' };
        const ground = (costOf(a, 'roadworks') + costOf(b, 'roadworks')) / 2;
        return { ok: true, cost: linkCost(tier, km, ground, have as 0 | 1 | 2), days: linkDays(tier, km, ground), km };
      },

      lay: (a, b, tier, nation) => {
        const who = nation ?? playerActor() ?? '';
        const q = get().quote(a, b, tier, who);
        if (!q.ok) return q;
        if (who === playerActor()) {
          if (useSimStore.getState().treasury < q.cost!) return { ok: false, reason: `Needs ${money(q.cost!)} — treasury short`, cost: q.cost };
          spendTreasury(q.cost!);
        }
        const at = now();
        set((s) => ({
          projects: [...s.projects, { key: linkKey(a, b), a, b, tier, nation: who, startedAt: at, completesAt: at + q.days! * DAY, cost: q.cost! }],
          rev: s.rev + 1,
        }));
        return { ok: true, cost: q.cost, days: q.days };
      },

      tick: (gameHours) => {
        const s = get();
        let changed = false;
        const done = s.projects.filter((p) => gameHours >= p.completesAt);
        // A project laid across ground that has since been lost is abandoned
        // (the district is no longer ours to build on).
        const lost = s.projects.filter((p) => gameHours < p.completesAt && (controllerOf(p.a) !== p.nation || controllerOf(p.b) !== p.nation || mapEnemies(controllerOf(p.a), p.nation)));
        if (!done.length && !lost.length) return false;
        const links = { ...s.links };
        const w = useWorldStore.getState().provinces;
        for (const p of done) {
          if (controllerOf(p.a) === p.nation && controllerOf(p.b) === p.nation) {
            links[p.key] = { tier: p.tier, since: p.completesAt, cost: p.cost + (links[p.key]?.cost ?? 0), nation: p.nation };
            // Only the player's links reprice the player's ledger.
            if (p.nation === playerActor()) changed = true;
            if (p.nation === playerActor()) {
              useNotificationStore.getState().push({
                id: crypto.randomUUID(),
                gameDate: gameDate(gameHours),
                category: 'ECONOMIC',
                severity: 'INFO',
                headline: `${LINKS[p.tier].label} open: ${w.get(p.a)?.name} – ${w.get(p.b)?.name}`,
                detail: `Marches over it are ${Math.round(LINKS[p.tier].speed * 100)}% faster and supply ${Math.round(LINKS[p.tier].supply * 100)}% cheaper; both districts' output rises as traffic finds it.`,
              });
            }
          }
        }
        const gone = new Set([...done, ...lost]);
        set({ links, projects: s.projects.filter((p) => !gone.has(p)), rev: s.rev + 1 });
        publish(links);
        return changed;
      },

      reset: () => {
        set({ links: {}, projects: [], rev: 0 });
        publish({});
      },
    }),
    {
      name: 'aetherion-roads',
      version: 1,
      storage: deferredStorage<Partial<RoadState>>(),
      partialize: (s) => ({ links: s.links, projects: s.projects }),
      onRehydrateStorage: () => (state) => {
        if (state) publish(state.links ?? {});
      },
    },
  ),
);

export const linkAt = (a: number, b: number): Link | undefined => useRoadStore.getState().links[linkKey(a, b)];
