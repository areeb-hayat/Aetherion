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
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { COVERT, COVERT_RULES as R, type CovertOp, type SabotageAim } from '@/config/covert';
import { COVERT_RUNG, answerTo } from '@/config/greyZone';
import {
  evidenceAt,
  daysToUncover,
  effectsOf,
  isLive,
  reachFor,
  setCovertEffects,
  sightFor,
  type Operation,
} from '@/sim/covert';
import { intelBudget, tiesFrom, sharersOf } from '@/sim/intelligence';
import { holdsElections } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { isSovereign, effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { yearsElapsed } from '@/sim/growth';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { worthStealing } from '@/store/research';
import { aimsIn, assetOf } from '@/store/sabotage';
import { gameDate } from '@/lib/format';
import { AGENTS } from '@/config/agents';
import { levelOf, netOf, setNet } from '@/store/agentState';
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
  rev: number;

  preview: (kind: CovertOp, target: string, aim?: SabotageAim) => CovertPreview;
  launch: (kind: CovertOp, target: string, aim?: SabotageAim) => { ok: boolean; reason?: string };
  /** An AI service starts an operation (sim/aiCovert decided it). No treasury:
   *  an AI power's books are derived, and its budget cap is the service's own
   *  (`COVERT_RULES.covertBudgetShare`), enforced where the choice is made. */
  launchFor: (actor: string, kind: CovertOp, target: string, reach: number, aim?: SabotageAim) => void;
  /** Stand an operation down. Nothing is refunded; nothing is exposed. */
  abort: (id: string) => void;
  tickCovert: (gameHours: number) => void;
  /** Re-publish the effects — after a hydrate or a reset. */
  publish: () => void;
  reset: () => void;
}

/** Provinces of `id` in open revolt — who an insurgency operation would arm. */
export function rebelsIn(id: string): number {
  const world = useWorldStore.getState();
  let n = 0;
  for (const pid of Object.keys(usePoliticsStore.getState().breakaways)) {
    if (world.provinces.get(Number(pid))?.nationId === id) n++;
  }
  return n;
}

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const now = () => useSimStore.getState().gameHours;
const DAY = 24;
/** The last daily pass, gameHours. NOT store state: written every day, it
 *  made the persist middleware save the whole operation list every day to
 *  record a clock. Evidence is closed form, so nothing needs it across a
 *  reload — a resumed campaign simply starts counting again. */
let lastTick = -1;

/** How often a running operation re-measures the target's view of it. */
const SIGHT_DAYS = 30;

/** What a suspected operation looks like from the inside, before anyone knows
 *  whose it is. */
const SUSPICION: Record<CovertOp, string> = {
  DISINFORMATION: 'A coordinated campaign in our media and among our malcontents. They are working out who is paying for it.',
  ELECTION: 'Foreign money and messaging around the coming vote. They are following the trail.',
  INSURGENCY: 'The rebels are better armed and better paid than they should be. Someone is supplying them.',
  COUP: 'Officers with money they cannot explain. Someone outside the country is talking to the army.',
  THEFT: 'Papers copied and machines read that nobody at home had cause to touch. They are looking for the hand behind it.',
  SABOTAGE: 'Strangers asking about guards, trains and fences. Somebody means to break something we need.',
};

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
      rev: 0,

      preview: (kind, target, aim) => {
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

        if (!isSovereign(t)) return { ...out, ok: false, reason: 'Only a free country can be targeted' };
        if (kind === 'ELECTION' && !holdsElections(governmentFor(t))) {
          return { ...out, ok: false, reason: 'They do not hold elections' };
        }
        if (kind === 'INSURGENCY' && rebelsIn(t) === 0) {
          return { ...out, ok: false, reason: 'Nobody there is in revolt to arm' };
        }
        if (kind === 'THEFT' && !worthStealing(me, t)) return { ...out, ok: false, reason: 'They know nothing we could use and do not have' };
        if (kind === 'SABOTAGE' && !(aim ? assetOf(t, aim) : aimsIn(t).length)) return { ...out, ok: false, reason: aim ? 'They have none of that to break' : 'They have nothing worth breaking' };
        const level = levelOf(me, t), need = AGENTS.needs[kind];
        if (level < need) return { ...out, ok: false, reason: `Needs agents at level ${need}, and ours are at ${level}` };
        if (get().ops.some((o) => o.actor === me && o.target === t && o.kind === kind && isLive(o, now()))) {
          return { ...out, ok: false, reason: 'Already running' };
        }
        if (useSimStore.getState().treasury < cost) return { ...out, ok: false, reason: 'Not enough in the treasury' };
        return { ...out, ok: true };
      },

      launch: (kind, target, aim) => {
        const p = get().preview(kind, target, aim);
        if (!p.ok) return { ok: false, reason: p.reason };
        spendTreasury(p.cost, 'secret');
        get().launchFor(playerActor()!, kind, effectiveForeignPolicyNation(target), p.reach, aim);
        return { ok: true };
      },

      launchFor: (actor, kind, target, reach, aim) => {
        const at = now();
        const op: Operation = {
          // Deterministic, so a replayed campaign names its operations the same.
          id: `${kind}:${actor}>${target}@${Math.round(at)}`,
          kind,
          ...(aim ? { aim } : {}),
          actor,
          target,
          since: at,
          until: at + COVERT[kind].days * DAY,
          reach,
          evidence: 0,
          sight: sightFor(actor, target, kind, yearsElapsed(at), tiesFrom(useDiplomacyStore.getState())),
          sightAt: at,
        };
        set((s) => ({ ops: [...s.ops, op], rev: s.rev + 1 }));
        get().publish();
      },

      abort: (id) => {
        set((s) => ({ ops: s.ops.filter((o) => o.id !== id), rev: s.rev + 1 }));
        get().publish();
      },

      tickCovert: (gameHours) => {
        const s = get();
        if (lastTick >= 0 && gameHours - lastTick < DAY) return;
        const prev = lastTick;
        lastTick = gameHours;
        if (s.ops.length === 0) return;
        const d = useDiplomacyStore.getState();
        const ties = tiesFrom(d);
        const years = yearsElapsed(gameHours);
        // Their view of every operation is re-measured together, on the
        // month — one write a month rather than one per operation.
        const month = Math.floor(gameHours / (SIGHT_DAYS * DAY));
        const remeasure = prev >= 0 && Math.floor(prev / (SIGHT_DAYS * DAY)) !== month;
        const blown: Operation[] = [];
        const suspected: Operation[] = [];
        let changed = remeasure;

        const ops: Operation[] = [];
        for (const op of s.ops) {
          // Finished or blown a year ago: history, and nothing reads it.
          if (gameHours - Math.min(op.until, op.exposedAt ?? Infinity) > 360 * DAY) {
            changed = true;
            continue;
          }
          // Finished since the last pass: its effects stop today.
          if (op.exposedAt === undefined && op.until <= gameHours && op.until > prev) changed = true;
          if (!isLive(op, gameHours)) {
            ops.push(op);
            continue;
          }
          const evidence = evidenceAt(op, gameHours);
          let next = op;
          if (evidence >= 1) {
            next = { ...op, exposedAt: gameHours };
            blown.push(next);
            changed = true;
          } else if (!op.suspected && evidence >= R.suspicion) {
            next = { ...op, suspected: true };
            suspected.push(next);
            changed = true;
          }
          if (remeasure && next.exposedAt === undefined) {
            // Rebase the line at today and continue it at the new slope —
            // sever relations and the station building the case goes home.
            next = { ...next, evidence, sightAt: gameHours, sight: sightFor(op.actor, op.target, op.kind, years, ties) };
          }
          ops.push(next);
        }
        if (!changed) return;
        set((st) => ({ ops, rev: st.rev + 1 }));
        get().publish();

        const me = playerActor();
        // The first sign, for the player only: something is being done to us,
        // and we do not yet know by whom. Named by what it is DOING, which is
        // the part a service can see before it can see the hand.
        for (const op of suspected) {
          if (op.target !== me) continue;
          notify('MEDIUM', 'Our services suspect a foreign operation against us', SUSPICION[op.kind]);
        }

        // What being caught costs: them, their allies, and a standing
        // grievance they can take to war.
        for (const op of blown) {
          const tier = COVERT[op.kind].risk;
          d.applyDelta(op.target, op.actor, R.exposure.opinion[tier]);
          const net = netOf(op.actor, op.target); if (net) setNet(op.actor, op.target, { ...net, at: Math.max(0, net.at - AGENTS.caught.level) });
          for (const ally of sharersOf(op.target, ties)) {
            if (ally !== op.actor) d.applyDelta(ally, op.actor, R.exposure.allies[tier]);
          }
          // GDD Ch.20: how far up the ladder the victim answers. Information
          // warfare earns sanctions; war by proxy earns grounds for war.
          const answer = answerTo(COVERT_RUNG[op.kind]);
          if (answer === 'CASUS_BELLI') d.addCasusBelli(op.target, op.actor, `${COVERT[op.kind].label} exposed`, 'covert');
          // The player's answer is the player's to give; an AI victim gives it.
          if (answer === 'SANCTION' && op.target !== me && isSovereign(op.target)) d.aiAct(op.target, op.actor, 'sanctions', `${COVERT[op.kind].label} exposed`);
          const earned = answer === 'CASUS_BELLI' ? 'They now have grounds for war' : answer === 'SANCTION' ? 'They answer with sanctions' : 'They will remember it';
          if (op.actor === me) {
            notify(
              'HIGH',
              `${nationName(op.target)} exposes our ${COVERT[op.kind].label.toLowerCase()}`,
              `Their services have traced it to us. ${earned}, and their allies have heard. (${R.exposure.opinion[tier]} with them, ${R.exposure.allies[tier]} with each ally.)`,
            );
          } else if (op.target === me) {
            notify(
              'HIGH',
              `We expose ${nationName(op.actor)}'s ${COVERT[op.kind].label.toLowerCase()}`,
              answer === 'CASUS_BELLI'
                ? 'Our services have traced it back. We have grounds for war if we want them.'
                : 'Our services have traced it back. The proportionate answer is sanctions; war would be out of all measure.',
            );
          }
        }
      },

      publish: () => setCovertEffects(effectsOf(get().ops, now())),

      reset: () => {
        set({ ops: [], rev: 0 });
        lastTick = -1;
        setCovertEffects(new Map());
      },
    }),
    {
      name: 'aetherion-covert',
      version: 1,
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      partialize: (s) => ({ ops: s.ops }),
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);
