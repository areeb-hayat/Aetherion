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
import { FIRST_USE, NUKE_BLAST, type StrikeKind } from '@/config/nuclear';

/** A province a warhead has landed on. */
export interface Fallout {
  kind: StrikeKind;
  /** gameHours of the detonation. */
  at: number;
  /** Who fired it. */
  by: string;
  /** People killed in this province. */
  killed: number;
  /** The zones of it that were hit: nothing can be built there for a while. */
  zones?: number[];
}

/** The fall in world trade the last detonation left: `depth` (0..1) at `at`. */
export interface TradeShock {
  depth: number;
  at: number;
}

const YEAR_H = 360 * 24;

/** The stage a nation's own weapons programme stands at, 0 for none or one that is halted (store/nuclearStore sets it): the missile factories read it (store/plants). */
export const programmeStage = { of: (_nation: string): number => 0 };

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
/** What `observer` counts of another's nuclear weapons, 0 to 1: a bomb never tested frightens nobody who has not found it out (store/nuclearStore sets it). */
export const seenNuclear = { share: (_observer: string, _nation: string): number => 1, /** Whether the whole world knows. */ open: (_nation: string): boolean => true };
/** The uranium each programme takes a turn, where the ground gives none (store/nuclearStore sets it; store/plants counts it). */
export const atomFuel = { list: (): [string, number][] => [] };
/** Tested and embargoed: GDD 17's "credit collapse". */
export const nuclearIsolated = (id: string) => isolated.has(id);

/** Turns until a zone can be built on again after a nuclear blast; 0: it can be. */
export function hotTurns(pid: number, zone: number, now: number): number {
  const f = fallout[pid];
  if (!f?.zones?.includes(zone)) return 0;
  return Math.max(0, Math.ceil(NUKE_BLAST[f.kind].turns - (now - f.at) / 168));
}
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

/* -- the fallout view (pin P-019, read-only for the wasteland art) --------------- */

export interface ContaminationView {
  pid: number;
  /** 0..1: how contaminated it is now. 1 = a strategic warhead this moment; fades linearly to 0 over FIRST_USE.falloutYears. */
  level: number;
  /** gameHours of the detonation, and what it was. */
  nukedAt: number;
  kind: StrikeKind;
  by: string;
  killed: number;
  /** Plain words for a tooltip. */
  note: string;
}

const MAX_UNREST = Math.max(...Object.values(FIRST_USE.falloutUnrest));

/** 0..1 contamination of one province at `now` (0 = clean). */
export function contaminationOf(pid: number, now: number): number {
  const f = fallout[pid];
  return f ? falloutUnrest(f, now) / MAX_UNREST : 0;
}

/** Every province still contaminated at `now`, strongest first. Few and short-lived, so it is built fresh. */
export function contaminationView(now: number): ContaminationView[] {
  const out: ContaminationView[] = [];
  for (const [k, f] of Object.entries(fallout)) {
    const level = falloutUnrest(f, now) / MAX_UNREST;
    if (level <= 0) continue;
    const yrs = Math.max(0, (now - f.at) / YEAR_H);
    out.push({
      pid: Number(k), level, nukedAt: f.at, kind: f.kind, by: f.by, killed: f.killed,
      note: `${f.kind === 'TACTICAL' ? 'Tactical' : 'Strategic'} warhead ${yrs < 1 ? 'this year' : `${Math.floor(yrs)} year${Math.floor(yrs) === 1 ? '' : 's'} ago`}; the ground recovers over ${FIRST_USE.falloutYears} years`,
    });
  }
  return out.sort((a, b) => b.level - a.level || a.pid - b.pid);
}
