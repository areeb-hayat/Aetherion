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
import { LINKS, LINK_RULES, CANAL, RAIL, type LinkTier } from '@/config/roads';
import { linkCost, linkDays } from '@/sim/roads';
import { publishLinks, publishCanals, linkKey, type LinkState } from '@/sim/roadChannel';
import { groundOf } from '@/sim/terrain';
import { hasZones, gate, connectorKm } from '@/sim/zones';
import { provinceCoastal } from '@/sim/geography';
import { onRiver } from '@/sim/buildings';
import { useBuildingStore } from '@/store/buildings';
import { outputOf } from '@/sim/buildingChannel';
import { isKnockedOut } from '@/sim/damageChannel';
import { neighbours } from '@/sim/graph';
import { costOf } from '@/sim/terrain';
import { distanceKm } from '@/sim/movement';
import { jobKinds } from '@/sim/worksChannel';
import { startWork } from '@/store/works';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';

export interface Link extends Omit<LinkState, 'tier'> {
  /** 1 road, 2 highway, 3 railway (links); 4 canal (canals). */
  tier: LinkTier;
  /** What it cost, for the upkeep. */
  cost: number;
  nation: string;
}
/** Where a new link meets the province's other links, and the connector it needs inside it. */
export interface Junction { pid: number; zone: number; joinsAt: number | null; km: number }

/** The junctions a land link a-b makes: at each end, its gate zone against the gate zones of that province's other links. */
export function junctionsFor(a: number, b: number, links: Record<string, Link>): Junction[] {
  if (!hasZones()) return [];
  const out: Junction[] = [];
  for (const [pid, other] of [[a, b], [b, a]] as const) {
    const g = gate(pid, other);
    if (!g) continue;
    const mine = g.from.id;
    const gates: number[] = [];
    for (const k of Object.keys(links)) {
      const [x, y] = k.split('|').map(Number);
      if (x !== pid && y !== pid) continue;
      const q = x === pid ? y : x;
      if (q === other) continue;
      const gq = gate(pid, q);
      if (gq) gates.push(gq.from.id);
    }
    if (!gates.length) continue;
    const km = connectorKm(pid, mine, gates);
    out.push({ pid, zone: mine, joinsAt: km === 0 ? (gates.includes(mine) ? mine : gates[0]) : gates[0], km });
  }
  return out;
}

/** The networks a nation's links form: provinces joined by links, with their total length (one network = one connected set). */
export function roadNetworks(nation: string): { provinces: number[]; links: number; km: number }[] {
  const parent = new Map<number, number>();
  const find = (x: number): number => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r; };
  const ls = Object.entries(useRoadStore.getState().links).filter(([, l]) => l.nation === nation);
  for (const [k] of ls) for (const p of k.split('|').map(Number)) if (!parent.has(p)) parent.set(p, p);
  for (const [k] of ls) { const [x, y] = k.split('|').map(Number); parent.set(find(x), find(y)); }
  const groups = new Map<number, { provinces: Set<number>; links: number; km: number }>();
  for (const [k] of ls) {
    const [x, y] = k.split('|').map(Number);
    const r = find(x);
    const g = groups.get(r) ?? groups.set(r, { provinces: new Set(), links: 0, km: 0 }).get(r)!;
    g.provinces.add(x); g.provinces.add(y); g.links++; g.km += distanceKm(x, y);
  }
  return [...groups.values()].map((g) => ({ provinces: [...g.provinces].sort((p, q) => p - q), links: g.links, km: Math.round(g.km) })).sort((p, q) => q.links - p.links);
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
  /** Canals, keyed like links; a district pair can have both. */
  canals: Record<string, Link>;
  projects: LinkProject[];
  rev: number;
  /** What laying `tier` between a and b would cost and take, or why not. */
  quote: (a: number, b: number, tier: LinkTier, nation?: string) => { ok: boolean; reason?: string; cost?: number; days?: number; km?: number; junctions?: Junction[] };
  lay: (a: number, b: number, tier: LinkTier, nation?: string) => { ok: boolean; reason?: string; cost?: number; days?: number };
  /** Open what is finished; true if anything changed (the economy reprices). */
  tick: (gameHours: number) => boolean;
  reset: () => void;
}

const DAY = 24;
const now = () => useSimStore.getState().gameHours;

function publish(links: Record<string, Link>, canals: Record<string, Link> = useRoadStore.getState()?.canals ?? {}) {
  publishLinks(new Map(Object.entries(links) as [string, LinkState][]), (pid) => isKnockedOut(pid, LINK_RULES.cutBy));
  publishCanals(Object.keys(canals));
}

/** A district is on water: a coast, a navigable river, or the end of a canal already dug. */
const onWater = (pid: number, canals: Record<string, Link>): boolean => {
  const p = useWorldStore.getState().provinces.get(pid);
  return !!p && (provinceCoastal(p) || onRiver(pid) || Object.keys(canals).some((k) => k.split('|').includes(String(pid))));
};
/** Does a standing, whole Tunnel (TRN-04) serve this district? */
const hasTunnel = (pid: number): boolean => (useBuildingStore.getState().sites[pid] ?? []).some((s) => s.code === 'TRN-04' && outputOf(pid, 'Tunnel') >= 1 && useSimStore.getState().gameHours >= s.doneAt);

/** Plain reason a tier cannot be laid between these two, or null (P-041 rail and canal). */
export function linkBlock(a: number, b: number, tier: LinkTier, canals: Record<string, Link>): string | null {
  const ta = groundOf(a).terrain;
  const tb = groundOf(b).terrain;
  if (tier === 3) {
    for (const [pid, t] of [[a, ta], [b, tb]] as const) {
      if (t && (RAIL.never as readonly string[]).includes(t)) return 'No railway over polar ice';
      if (t && (RAIL.needsTunnel as readonly string[]).includes(t) && !hasTunnel(pid)) return `A railway through ${t.toLowerCase()} needs a tunnel first`;
    }
  }
  if (tier === 4) {
    for (const t of [ta, tb]) if (!t || !(CANAL.ground as readonly string[]).includes(t)) return 'A canal needs low, flat ground at both ends';
    if (!onWater(a, canals) && !onWater(b, canals)) return 'A canal must join a river, a coast or another canal';
  }
  return null;
}

export const useRoadStore = create<RoadState>()(
  persist(
    (set, get) => ({
      links: {},
      canals: {},
      projects: [],
      rev: 0,

      quote: (a, b, tier, nation) => {
        const who = nation ?? playerActor();
        const w = useWorldStore.getState().provinces;
        const pa = w.get(a);
        const pb = w.get(b);
        if (!who || !pa || !pb || pa.isSea || pb.isSea) return { ok: false, reason: 'Both ends must be land provinces' };
        if (a === b || !neighbours(a).includes(b)) return { ok: false, reason: 'Only neighbouring provinces can be joined' };
        if (pa.nationId !== who || pb.nationId !== who) return { ok: false, reason: 'Both provinces must be ours' };
        if (controllerOf(a) !== who || controllerOf(b) !== who) return { ok: false, reason: 'We must hold both provinces' };
        const key = tier === 4 ? `${linkKey(a, b)}~` : linkKey(a, b);
        if (get().projects.some((p) => p.key === key)) return { ok: false, reason: 'Already being laid' };
        const have = tier === 4 ? (get().canals[linkKey(a, b)] ? 4 : 0) : (get().links[key]?.tier ?? 0);
        if (have >= tier) return { ok: false, reason: `Already a ${LINKS[have as LinkTier].label.toLowerCase()}${tier === 4 ? '' : ' or better'}` };
        const blocked = linkBlock(a, b, tier, get().canals);
        if (blocked) return { ok: false, reason: blocked };
        const km = distanceKm(a, b);
        if (!Number.isFinite(km) || km > LINK_RULES.maxKm) return { ok: false, reason: 'Too far apart' };
        const ground = (costOf(a, 'roadworks') + costOf(b, 'roadworks')) / 2;
        // Links join into ONE network at shared points (P-050): at each end the new link's gate zone must meet the
        // province's other links of its kind, or a connector is laid inside the province (and paid for).
        const junctions = tier === 4 ? [] : junctionsFor(a, b, get().links);
        const extraKm = junctions.reduce((n, j) => n + j.km, 0);
        return { ok: true, cost: linkCost(tier, km + extraKm, ground, (tier === 4 ? 0 : have) as 0 | 1 | 2 | 3), days: linkDays(tier, km + extraKm, ground), km, junctions };
      },

      lay: (a, b, tier, nation) => {
        const who = nation ?? playerActor() ?? '';
        const q = get().quote(a, b, tier, who);
        if (!q.ok) return q;
        const key = tier === 4 ? `${linkKey(a, b)}~` : linkKey(a, b);
        if (who === playerActor()) { const went = startWork({ id: `road:${key}`, kind: 'road', nation: who, cost: q.cost!, days: q.days! }); if (!went.ok) return { ok: false, reason: went.reason, cost: q.cost }; }
        const at = now();
        set((s) => ({
          projects: [...s.projects, { key, a, b, tier, nation: who, startedAt: at, completesAt: at + q.days! * DAY, cost: q.cost! }],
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
        const canals = { ...s.canals };
        const w = useWorldStore.getState().provinces;
        for (const p of done) {
          if (controllerOf(p.a) === p.nation && controllerOf(p.b) === p.nation) {
            if (p.tier === 4) canals[p.key.replace('~', '')] = { tier: 4, since: p.completesAt, cost: p.cost, nation: p.nation };
            else links[p.key] = { tier: p.tier, since: p.completesAt, cost: p.cost + (links[p.key]?.cost ?? 0), nation: p.nation };
            // Only the player's links reprice the player's ledger.
            if (p.nation === playerActor()) changed = true;
            if (p.nation === playerActor()) {
              useNotificationStore.getState().push({
                id: crypto.randomUUID(),
                gameDate: gameDate(gameHours),
                category: 'ECONOMIC', kind: 'works',
                severity: 'INFO',
                headline: `${LINKS[p.tier].label} open: ${w.get(p.a)?.name} – ${w.get(p.b)?.name}`,
                detail: p.tier === 4
                  ? `Barges carry goods and supplies between the two; supply is ${Math.round(LINKS[4].supply * 100)}% cheaper and trade rises as it finds the canal.`
                  : `Marches over it are ${Math.round(LINKS[p.tier].speed * 100)}% faster and supply ${Math.round(LINKS[p.tier].supply * 100)}% cheaper; both provinces' output rises as traffic finds it.`,
              });
            }
          }
        }
        const gone = new Set([...done, ...lost]);
        set({ links, canals, projects: s.projects.filter((p) => !gone.has(p)), rev: s.rev + 1 });
        publish(links, canals);
        return changed;
      },

      reset: () => {
        set({ links: {}, canals: {}, projects: [], rev: 0 });
        publish({}, {});
      },
    }),
    {
      name: 'aetherion-roads',
      version: 1,
      storage: deferredStorage<Partial<RoadState>>(),
      partialize: (s) => ({ links: s.links, canals: s.canals, projects: s.projects }),
      onRehydrateStorage: () => (state) => {
        if (state) publish(state.links ?? {}, state.canals ?? {});
      },
    },
  ),
);

export const linkAt = (a: number, b: number): Link | undefined => useRoadStore.getState().links[linkKey(a, b)];

const laid = (id: string) => useRoadStore.getState().projects.find((p) => p.key === id.slice(5));
jobKinds.road = {
  until: (id) => laid(id)?.completesAt ?? null, pid: (id) => laid(id)?.a,
  shift: (ids, h) => useRoadStore.setState((s) => ({ projects: s.projects.map((p) => (ids.has(`road:${p.key}`) ? { ...p, startedAt: p.startedAt + h, completesAt: p.completesAt + h } : p)), rev: s.rev + 1 })),
  name: (id) => { const p = laid(id), w = useWorldStore.getState().provinces; return p ? `${LINKS[p.tier].label}: ${w.get(p.a)?.name} to ${w.get(p.b)?.name}` : 'A road'; },
};
