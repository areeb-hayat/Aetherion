/**
 * ============================================================================
 *  AETHERION — COVERT OPERATIONS  (GDD 19.1; pure math, state in covertStore)
 * ============================================================================
 *  An operation is a push on a system the target already has, scaled by how
 *  far we reach into it, and a clock of EVIDENCE the target is building
 *  against us. See `config/covert.ts` for why exposure is a clock and not a
 *  die roll.
 *
 *  The effects reach the systems they act through the same way a purge does:
 *  covertStore publishes them here, and `sim/popsView`, `regimeStore` and
 *  `politicsStore` read them — none of them imports the store.
 */
import { AGENTS } from '@/config/agents';
import { agentNet } from '@/sim/agentChannel';
import { COVERT, COVERT_RULES as R, type CovertOp, type SabotageAim } from '@/config/covert';
import { coverage, counterIntel, type Ties } from '@/sim/intelligence';

export interface Operation {
  id: string;
  kind: CovertOp;
  /** Sabotage: what it goes for. */
  aim?: SabotageAim;
  actor: string;
  target: string;
  /** gameHours it began and ends. */
  since: number;
  until: number;
  /** Our reach into the target at launch, 0..1 — how well it is done. */
  reach: number;
  /** Their evidence against us as of `sightAt`, 0..1+. Blown at 1. Between
   *  re-measurements it grows in a straight line — `evidenceAt` — so nothing
   *  has to be written down on the days nothing happens. */
  evidence: number;
  /** gameHours it was blown, if it was. A blown operation acts no more. */
  exposedAt?: number;
  /** The target's services have enough to suspect SOMETHING (evidence past
   *  `COVERT_RULES.suspicion`) but not yet whose hand it is. */
  suspected?: boolean;
  /** Their view of us, as last measured, and when (gameHours). Re-measured on
   *  the month: it moves with budgets (yearly) and ties (rarely). */
  sight?: number;
  sightAt?: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How well `actor` could run `kind` against `target`, 0..1. */
export function reachFor(actor: string, target: string, kind: CovertOp, years: number, ties: Ties): number {
  return coverage(actor, target, COVERT[kind].reach, years, ties);
}

/** How well `target`'s services see `actor` in the discipline that would catch
 *  `kind`, 0..1 — their counter-intelligence against this operation. */
export function sightFor(actor: string, target: string, kind: CovertOp, years: number, ties: Ties): number {
  // Agents on their soil are caught by their counter-intelligence at home;
  // a signals trail (a media fingerprint, a money transfer) by their signals
  // service against ours, with whatever their allies add.
  // The deeper our own agents are beyond what it needs, the safer.
  const spare = Math.max(0, (agentNet.level(actor, target) ?? 0) - AGENTS.needs[kind]);
  return (1 - AGENTS.safer * spare) * (COVERT[kind].caughtBy === 'HUMINT'
    ? counterIntel(target, actor, years)
    : coverage(target, actor, COVERT[kind].caughtBy, years, ties));
}

/** Days until they have enough to blow it, or Infinity if they never will. */
export function daysToUncover(kind: CovertOp, sight: number): number {
  if (sight <= 0) return Infinity;
  return R.uncoverDays[COVERT[kind].risk] / sight;
}

/** Will it be blown before it has run its course? */
export const blownWithinRun = (kind: CovertOp, sight: number) => daysToUncover(kind, sight) <= COVERT[kind].days;

/** Another `days` of their services looking. */
export function advanceEvidence(op: Operation, days: number, sight: number): number {
  return op.evidence + (days * clamp01(sight)) / R.uncoverDays[COVERT[op.kind].risk];
}

/** Their evidence at `now`: CLOSED FORM, like growth and the market. Written
 *  daily, a hundred operations rewrote and persisted their whole store every
 *  game-day to record a straight line. */
export function evidenceAt(op: Operation, now: number): number {
  const from = op.sightAt ?? op.since;
  const upTo = op.exposedAt ?? Math.min(now, op.until);
  const days = Math.max(0, upTo - from) / 24;
  return op.evidence + (days * clamp01(op.sight ?? 0)) / R.uncoverDays[COVERT[op.kind].risk];
}

export const isLive = (op: Operation, now: number) => op.exposedAt === undefined && now < op.until;

/* -- what the operations add up to, per target ------------------------------- */

export interface CovertEffects {
  /** Militancy points of agitation, before class sensitivity (sim/pops). */
  agitation: number;
  /** Legitimacy points lost (sim/regime.legitimacyOf). */
  legitimacy: number;
  /** Points off the incumbent's margin at the vote (sim/regime.electionResult). */
  electionSwing: number;
  /** How much stronger rebels in the field grow, above 1 (politicsStore). */
  insurgencyBoost: number;
  /** Officer loyalty bought away (sim/regime.loyaltyOf). */
  loyalty: number;
}

/** What each further operation of one kind against one country is worth, of the one before it. */
const CROWD = 1 / 3;
export const NO_EFFECTS: CovertEffects = { agitation: 0, legitimacy: 0, electionSwing: 0, insurgencyBoost: 0, loyalty: 0 };

/** The live operations against each target. Two powers running the same operation against one country both count, but the tenth liar says what the first
 *  has said: each further one of a kind adds a third of the one before it (playtest 2026-12-24: forty countries at -5 each took support from 55 to 0 in two weeks). */
export function effectsOf(ops: readonly Operation[], now: number): Map<string, CovertEffects> {
  const out = new Map<string, CovertEffects>(), nth = new Map<string, number>();
  for (const op of ops.filter((o) => isLive(o, now)).sort((a, b) => b.reach - a.reach)) {
    const e = { ...(out.get(op.target) ?? NO_EFFECTS) }, key = `${op.target}|${op.kind}`, before = nth.get(key) ?? 0, share = CROWD ** before;
    nth.set(key, before + 1);
    const r = clamp01(op.reach);
    switch (op.kind) {
      case 'DISINFORMATION':
        e.agitation += R.disinformationAgitation * r * share;
        e.legitimacy += R.disinformationLegitimacy * r * share;
        break;
      case 'ELECTION':
        e.electionSwing += R.electionSwing * r * share;
        break;
      case 'INSURGENCY':
        e.insurgencyBoost += (R.insurgencyBoost.min + (R.insurgencyBoost.max - R.insurgencyBoost.min) * r) * share;
        break;
      case 'COUP':
        e.loyalty += R.coupLoyalty * r * share;
        break;
    }
    out.set(op.target, e);
  }
  return out;
}

/* -- runtime channel ----------------------------------------------------------
 * covertStore writes it; the pops, regime and unrest models read it. Lives in
 * this pure module for the same reason `sim/regime`'s purge channel does. */
let live: ReadonlyMap<string, CovertEffects> = new Map();
export function setCovertEffects(m: ReadonlyMap<string, CovertEffects>) {
  live = m;
}
export const covertEffectsOf = (id: string): CovertEffects => live.get(id) ?? NO_EFFECTS;

/** Who was paying for `kind` against `target` when it paid off — the sponsor
 *  a new government owes, or null. Only an operation that was never blown:
 *  an exposed sponsor is the last thing a new regime wants to be seen owing. */
export function sponsorOf(ops: readonly Operation[], target: string, kind: CovertOp, now: number): string | null {
  const op = ops.find((o) => o.target === target && o.kind === kind && isLive(o, now));
  return op ? op.actor : null;
}

/* -- self-check ----------------------------------------------------------------- */

export function covertSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`covert self-check failed: ${what}`);
  };
  const op = (kind: CovertOp, reach = 1): Operation => ({
    id: kind, kind, actor: 'A', target: 'B', since: 0, until: COVERT[kind].days * 24, reach, evidence: 0,
  });

  // A service that cannot see us never catches us; one that sees us perfectly
  // catches a very-high-risk operation well inside its run.
  ok(daysToUncover('COUP', 0) === Infinity, 'nobody is caught by a service that cannot see them');
  ok(blownWithinRun('COUP', 1), 'a coup is blown by anyone who sees us clearly');
  ok(!blownWithinRun('DISINFORMATION', 0.3), 'a quiet disinformation campaign survives a middling service');
  // Riskier operations are caught sooner, at the same view.
  ok(daysToUncover('COUP', 0.5) < daysToUncover('INSURGENCY', 0.5), 'the riskier operation is caught first');
  ok(daysToUncover('INSURGENCY', 0.5) < daysToUncover('ELECTION', 0.5), '...in the chapter\'s order');
  ok(daysToUncover('ELECTION', 0.5) < daysToUncover('DISINFORMATION', 0.5), '...all the way down');

  // Evidence accrues to exactly the clock the panel shows.
  const d = daysToUncover('INSURGENCY', 0.6);
  ok(Math.abs(advanceEvidence(op('INSURGENCY'), d, 0.6) - 1) < 1e-9, 'the evidence clock matches the forecast');

  // Effects scale with reach, stop when blown, and stop when finished.
  const strong = effectsOf([op('INSURGENCY', 1)], 0).get('B')!;
  const weak = effectsOf([op('INSURGENCY', 0)], 0).get('B')!;
  ok(Math.abs(strong.insurgencyBoost - R.insurgencyBoost.max) < 1e-9, 'full reach is the top of the chapter\'s range');
  ok(Math.abs(weak.insurgencyBoost - R.insurgencyBoost.min) < 1e-9, 'and the least reach is the bottom of it');
  ok(!effectsOf([{ ...op('COUP'), exposedAt: 1 }], 2).has('B'), 'a blown operation acts no more');
  ok(!effectsOf([op('COUP')], COVERT.COUP.days * 24).has('B'), 'nor does a finished one');
  ok(sponsorOf([op('COUP')], 'B', 'COUP', 0) === 'A', 'a coup knows who paid for it');
  return true;
}
