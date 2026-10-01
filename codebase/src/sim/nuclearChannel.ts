/**
 * The nuclear runtime channel (GDD Ch.17). nuclearStore writes it; the military
 * model reads the arsenal, the ledger reads "credit collapse" and the fall in
 * world trade, and the unrest model reads fallout. Its own module, importing
 * nothing but config, because `sim/military` sits under `sim/nuclear` in the
 * import graph and reading it back through there would be a cycle.
 *
 * The two decay curves live here rather than in `sim/nuclear` for the same
 * reason: the readers need them, and they are a line each.
 */
import { FIRST_USE, type StrikeKind } from '@/config/nuclear';

/** A province a warhead has landed on. */
export interface Fallout {
  kind: StrikeKind;
  /** gameHours of the detonation. */
  at: number;
  /** Who fired it. */
  by: string;
  /** People killed in this province. */
  killed: number;
}

/** The fall in world trade the last detonation left: `depth` (0..1) at `at`. */
export interface TradeShock {
  depth: number;
  at: number;
}

const YEAR_H = 360 * 24;

let arsenal: ReadonlyMap<string, number> = new Map();
let isolated: ReadonlySet<string> = new Set();
let spent: Readonly<Record<string, number>> = {};
let fallout: Readonly<Record<number, Fallout>> = {};
let shock: TradeShock | null = null;

export function publishNuclear(
  a: ReadonlyMap<string, number>,
  iso: ReadonlySet<string>,
  used: Readonly<Record<string, number>> = {},
  ash: Readonly<Record<number, Fallout>> = {},
  trade: TradeShock | null = null,
) {
  arsenal = a;
  isolated = iso;
  spent = used;
  fallout = ash;
  shock = trade;
}
/** Warheads a programme has built this campaign, on top of the seeded arsenal. */
export const builtWarheads = (id: string) => Math.floor(arsenal.get(id) ?? 0);
/** Warheads fired this campaign — off the seeded arsenal or the built one. */
export const spentWarheads = (id: string) => spent[id] ?? 0;
/** Tested and embargoed: GDD 17's "credit collapse". */
export const nuclearIsolated = (id: string) => isolated.has(id);

/** Unrest points a fallout record puts on its province `now`: full at the
 *  detonation, nothing after `FIRST_USE.falloutYears`, linear between —
 *  the same shape occupation takes, for the same reason (sim/territory). */
export function falloutUnrest(f: Fallout, now: number): number {
  const years = (now - f.at) / YEAR_H;
  if (years < 0 || years >= FIRST_USE.falloutYears) return 0;
  return FIRST_USE.falloutUnrest[f.kind] * (1 - years / FIRST_USE.falloutYears);
}

/** What is left of a fall in world trade `now`, 0..1. */
export function tradeDropAt(s: TradeShock | null, now: number): number {
  if (!s) return 0;
  const years = (now - s.at) / YEAR_H;
  if (years < 0) return s.depth;
  return Math.max(0, s.depth * (1 - years / FIRST_USE.tradeRecoveryYears));
}

/** A new detonation: the fall deepens to the larger of what is left and this
 *  kind's drop, never past the top of GDD 17's range. */
export function deepenTradeDrop(s: TradeShock | null, kind: StrikeKind, now: number): TradeShock {
  const depth = Math.min(FIRST_USE.tradeDropMax, Math.max(tradeDropAt(s, now), FIRST_USE.tradeDrop[kind]));
  return { depth, at: now };
}

/** Live readers. */
export const falloutAt = (provinceId: number): Fallout | undefined => fallout[provinceId];
export const falloutUnrestAt = (provinceId: number, now: number) => {
  const f = fallout[provinceId];
  return f ? falloutUnrest(f, now) : 0;
};
export const worldTradeDrop = (now: number) => tradeDropAt(shock, now);
