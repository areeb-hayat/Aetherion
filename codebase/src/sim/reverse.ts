/**
 * ============================================================================
 *  AETHERION — REVERSE ENGINEERING  (GDD Ch.10; pure math, state in armsStore)
 * ============================================================================
 *  When each phase of a programme runs, when the seller notices it, and who
 *  can attempt one. Closed form in game time, like the nuclear programme: a
 *  programme stores when it began; everything else is computed when asked.
 */
import { RE_PHASES, RE_PHASE_ORDER, REVERSE, DEFENCE_INDUSTRY, RE_MIN_TIER, type RePhase } from '@/config/reverse';
import type { Discipline } from '@/config/intelligence';

export interface ReProgramme {
  id: string;
  /** Whose programme, and whose hardware it copies. */
  buyer: string;
  seller: string;
  /** gameHours it began. */
  began: number;
  /** gameHours the seller found out, if it has. */
  detected?: number;
  /** Finished: the buyer builds it itself. */
  done: boolean;
}

const DAY = 24;
const MONTH = 30 * DAY;

/** Military Assets Reference 4.1; 5 for the rest of the world. */
export const tierOf = (id: string): number => DEFENCE_INDUSTRY[id] ?? 5;

export const canReverseEngineer = (id: string): boolean => tierOf(id) <= RE_MIN_TIER;

/** How long a phase takes a buyer of `tier`: the GDD's range, a near-full
 *  industry (tier 2 and above) at the fast end, an intermediate one (4) at
 *  the slow end. The prototype phase carries its expected rebuilds. */
export function phaseMonths(phase: RePhase, tier: number): number {
  const [lo, hi] = RE_PHASES[phase].months;
  const pos = Math.min(1, Math.max(0, (tier - 2) / 2));
  const base = lo + (hi - lo) * pos;
  return phase === 4 ? base * (1 + REVERSE.prototypeRetries) : base;
}

/** When each phase begins (gameHours), and when the programme ends. */
export function schedule(p: Pick<ReProgramme, 'buyer' | 'began'>): { starts: Record<RePhase, number>; ends: number } {
  const tier = tierOf(p.buyer);
  let at = p.began;
  const starts = {} as Record<RePhase, number>;
  for (const ph of RE_PHASE_ORDER) {
    starts[ph] = at;
    at += phaseMonths(ph, tier) * MONTH;
  }
  return { starts, ends: at };
}

/** The phase under way at `now`, or 'DONE'. */
export function phaseAt(p: Pick<ReProgramme, 'buyer' | 'began'>, now: number): RePhase | 'DONE' {
  const { starts, ends } = schedule(p);
  if (now >= ends) return 'DONE';
  let cur: RePhase = 1;
  for (const ph of RE_PHASE_ORDER) if (now >= starts[ph]) cur = ph;
  return cur;
}

/** When the seller learns of it (10.4), given its coverage of the buyer by
 *  discipline: the earliest phase whose signature it catches, before the
 *  programme is finished — a design already in production has nothing left
 *  to stop. null: not by `now`. */
export function detectionAt(
  p: Pick<ReProgramme, 'buyer' | 'began'>,
  now: number,
  cov: (d: Discipline) => number,
): number | null {
  const { starts, ends } = schedule(p);
  let first: number | null = null;
  for (const ph of RE_PHASE_ORDER) {
    if (starts[ph] > now) break;
    const c = cov(RE_PHASES[ph].seenBy);
    if (c <= 0) continue;
    const at = starts[ph] + (RE_PHASES[ph].signatureDays / c) * DAY;
    if (at <= now && at < ends && (first === null || at < first)) first = at;
  }
  return first;
}

/* -- self-check ------------------------------------------------------------------ */

export function reverseSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`reverse self-check failed: ${what}`);
  };
  const months = (id: string) => (schedule({ buyer: id, began: 0 }).ends) / MONTH;
  const sum = (k: 0 | 1) => RE_PHASE_ORDER.reduce((n, ph) => n + RE_PHASES[ph].months[k] * (ph === 4 ? 1 + REVERSE.prototypeRetries : 1), 0);
  ok(Math.abs(months('JPN') - sum(0)) < 1e-9, 'a near-full industry runs every phase at the fast end');
  ok(Math.abs(months('IRN') - sum(1)) < 1e-9, 'an intermediate one at the slow end');
  ok(months('PAK') > months('JPN') && months('PAK') < months('IRN'), 'and the tier between, between');
  ok(!canReverseEngineer('NGA') && canReverseEngineer('PAK'), 'a basic industry cannot attempt it');
  const p = { buyer: 'PAK', began: 0 };
  ok(phaseAt(p, 0) === 1 && phaseAt(p, schedule(p).ends) === 'DONE', 'it starts at the sample and ends in production');
  const end = schedule(p).ends;
  ok(detectionAt(p, end, () => 0) === null, 'a seller with no reach into the buyer never learns of it');
  const watched = detectionAt(p, end, () => 1)!;
  const glanced = detectionAt(p, end, () => 0.3)!;
  ok(watched !== null && glanced !== null && watched < glanced, 'the better it watches, the sooner it knows');
  ok(detectionAt(p, 10 * DAY, () => 1) === null, 'and nothing is known before the evidence exists');
  return true;
}
