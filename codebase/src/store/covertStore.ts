/**
 * ============================================================================
 *  AETHERION — COVERT OPERATIONS STORE  (GDD 19.1)
 * ============================================================================
 *  The one piece of intelligence that is STATE rather than a view of the
 *  world: which operations are running, against whom, and how much evidence
 *  the target has against each. Everything else — reach, exposure forecasts,
 *  what an operation does — is `sim/covert`, pure.
 *
 *  Effects leave through `sim/covert`'s runtime channel, which the classes, the
 *  regime model and the unrest model read. Published on every change and on
 *  every daily pass, so a finished or blown operation stops acting the day it
 *  finishes or is blown.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { COVERT, COVERT_RULES as R, type CovertOp } from '@/config/covert';
import {
  advanceEvidence,
  daysToUncover,
  effectsOf,
  isLive,
  reachFor,
  setCovertEffects,
  sightFor,
  type Operation,
} from '@/sim/covert';
import { intelBudget, tiesFrom } from '@/sim/intelligence';
import { holdsElections } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { isSovereign, effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { yearsElapsed } from '@/sim/growth';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

/** What the panel shows before the player commits. */
export interface CovertPreview {
  ok: boolean;
  reason?: string;
  /** How well we would do it, 0..1. */
  reach: number;
  /** How well they see us in the discipline that would catch it, 0..1. */
  sight: number;
  /** Days until blown at today's view — Infinity if never. */
  uncoverDays: number;
  /** Blown before it has run its course? */
  blown: boolean;
  cost: number;
}

interface CovertState {
  ops: Operation[];
  /** Last daily pass, gameHours. */
  lastTick: number;
  rev: number;

  preview: (kind: CovertOp, target: string) => CovertPreview;
  launch: (kind: CovertOp, target: string) => { ok: boolean; reason?: string };
  /** Stand an operation down. Nothing is refunded; nothing is exposed. */
  abort: (id: string) => void;
  tickCovert: (gameHours: number) => void;
  /** Re-publish the effects — after a hydrate or a reset. */
  publish: () => void;
  reset: () => void;
}

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const now = () => useSimStore.getState().gameHours;
const DAY = 24;

function notify(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(now()),
    category: 'INTELLIGENCE',
    severity,
    headline,
    detail,
  });
}

export const useCovertStore = create<CovertState>()(
  persist(
    (set, get) => ({
      ops: [],
      lastTick: -1,
      rev: 0,

      preview: (kind, target) => {
        const me = playerActor();
        const t = effectiveForeignPolicyNation(target);
        const years = yearsElapsed(now());
        const ties = tiesFrom(useDiplomacyStore.getState());
        const base = { reach: 0, sight: 0, uncoverDays: Infinity, blown: false, cost: 0 };
        if (!me) return { ...base, ok: false, reason: 'No nation to act for' };
        if (t === me) return { ...base, ok: false, reason: 'Not against ourselves' };

        const reach = reachFor(me, t, kind, years, ties);
        const sight = sightFor(me, t, kind, years, ties);
        const uncoverDays = daysToUncover(kind, sight);
        const cost = intelBudget(me, years) * COVERT[kind].costShare;
        const out = { reach, sight, uncoverDays, blown: uncoverDays <= COVERT[kind].days, cost };

        if (!isSovereign(t)) return { ...out, ok: false, reason: 'Only a sovereign government can be targeted' };
        if (kind === 'ELECTION' && !holdsElections(governmentFor(t))) {
          return { ...out, ok: false, reason: 'They do not hold elections' };
        }
        if (get().ops.some((o) => o.actor === me && o.target === t && o.kind === kind && isLive(o, now()))) {
          return { ...out, ok: false, reason: 'Already running' };
        }
        if (useSimStore.getState().treasury < cost) return { ...out, ok: false, reason: 'Not enough in the treasury' };
        return { ...out, ok: true };
      },

      launch: (kind, target) => {
        const p = get().preview(kind, target);
        if (!p.ok) return { ok: false, reason: p.reason };
        const me = playerActor()!;
        const t = effectiveForeignPolicyNation(target);
        const at = now();
        spendTreasury(p.cost);
        const op: Operation = {
          // Deterministic, so a replayed campaign names its operations the same.
          id: `${kind}:${me}>${t}@${Math.round(at)}`,
          kind,
          actor: me,
          target: t,
          since: at,
          until: at + COVERT[kind].days * DAY,
          reach: p.reach,
          evidence: 0,
        };
        set((s) => ({ ops: [...s.ops, op], rev: s.rev + 1 }));
        get().publish();
        return { ok: true };
      },

      abort: (id) => {
        set((s) => ({ ops: s.ops.filter((o) => o.id !== id), rev: s.rev + 1 }));
        get().publish();
      },

      tickCovert: (gameHours) => {
        const s = get();
        const days = s.lastTick < 0 ? 0 : (gameHours - s.lastTick) / DAY;
        if (s.lastTick >= 0 && days < 1) return;
        if (s.ops.length === 0) {
          set({ lastTick: gameHours });
          return;
        }
        const years = yearsElapsed(gameHours);
        const d = useDiplomacyStore.getState();
        const ties = tiesFrom(d);
        const blown: Operation[] = [];

        const ops: Operation[] = [];
        for (const op of s.ops) {
          // Finished or blown a year ago: history, and nothing reads it.
          if (gameHours - Math.min(op.until, op.exposedAt ?? Infinity) > 360 * DAY) continue;
          if (!isLive(op, gameHours)) {
            ops.push(op);
            continue;
          }
          // Their services look at us through TODAY's ties — sever relations
          // and the station that was building the case goes home with it.
          const sight = sightFor(op.actor, op.target, op.kind, years, ties);
          const evidence = advanceEvidence(op, days, sight);
          const next = { ...op, evidence };
          if (evidence >= 1) {
            next.exposedAt = gameHours;
            blown.push(next);
          }
          ops.push(next);
        }
        set((st) => ({ ops, lastTick: gameHours, rev: st.rev + 1 }));
        get().publish();

        // What being caught costs: them, the world, and a standing grievance
        // they can take to war.
        const me = playerActor();
        for (const op of blown) {
          const tier = COVERT[op.kind].risk;
          d.applyDelta(op.target, op.actor, R.exposure.opinion[tier]);
          d.worldReaction(op.actor, R.exposure.world[tier]);
          d.addCasusBelli(op.target, op.actor, `${COVERT[op.kind].label} exposed`);
          if (op.actor === me) {
            notify(
              'HIGH',
              `${nationName(op.target)} exposes our ${COVERT[op.kind].label.toLowerCase()}`,
              `Their services have traced it to us. They now have grounds for war, and every capital has heard. (${R.exposure.opinion[tier]} with them, ${R.exposure.world[tier]} with everyone else.)`,
            );
          } else if (op.target === me) {
            notify(
              'HIGH',
              `We expose ${nationName(op.actor)}'s ${COVERT[op.kind].label.toLowerCase()}`,
              'Our services have traced it back. We have grounds for war if we want them.',
            );
          }
        }
      },

      publish: () => setCovertEffects(effectsOf(get().ops, now())),

      reset: () => {
        set({ ops: [], lastTick: -1, rev: 0 });
        setCovertEffects(new Map());
      },
    }),
    {
      name: 'aetherion-covert',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ ops: s.ops, lastTick: s.lastTick }),
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);
