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
import { FIRST_USE, KINDS, NUKE_BLAST, START_ARSENAL, WINTER, type StrikeKind } from '@/config/nuclear';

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
  /** Those the wind carried it to: half as long. */
  wind?: number[];
}

/** The fall in world trade the last detonation left: `depth` (0..1) at `at`. */
export interface TradeShock {
  depth: number;
  at: number;
}

const YEAR_H = 360 * 24;

let arsenal: ReadonlyMap<string, number> = new Map(Object.entries(START_ARSENAL).map(([n, k]) => [n, KINDS.reduce((a, x) => a + k[x], 0)]));
/** Warheads by country (store/warheads tells it). */
export const publishArsenal = (a: ReadonlyMap<string, number>, g: ReadonlyMap<string, number> = new Map()): void => { arsenal = a; guests = g; };
let guests: ReadonlyMap<string, number> = new Map();
/** An ally's bombs on its land: they frighten like its own. */
export const guestBombs = (id: string): number => guests.get(id) ?? 0;
let isolated: ReadonlySet<string> = new Set();
let used: readonly { at: number; kind: StrikeKind }[] = [];
let fallout: Readonly<Record<number, Fallout>> = {};
let shock: TradeShock | null = null;

export function publishNuclear(
  iso: ReadonlySet<string>,
  fired: readonly { at: number; kind: StrikeKind }[] = [],
  ash: Readonly<Record<number, Fallout>> = {},
  trade: TradeShock | null = null,
) {
  isolated = iso;
  used = fired;
  fallout = ash;
  shock = trade;
}
/** Warheads a country has today, in store and loaded. */
export const warheadsNow = (id: string) => arsenal.get(id) ?? 0;
/** Nuclear winter: what the weapons used in the world weigh together, the step they have come to, and the share of every harvest lost now. */
export function winterNow(now: number): { weight: number; step: number; loss: number; years: number } {
  let weight = 0, best = { step: 0, loss: 0, years: 0 };
  for (const u of used) {
    weight += WINTER.counts[u.kind];
    WINTER.steps.forEach(([from, share, years], i) => { if (weight >= from) { const left = 1 - (now - u.at) / (years * YEAR_H); if (left > 0 && share * left > best.loss) best = { step: i + 1, loss: share * left, years: years * left }; } });
  }
  return { weight, ...best };
}
export const nukesUsed = (): number => used.length;
/** What `observer` counts of another's nuclear weapons, 0 to 1: a bomb never tested frightens nobody who has not found it out (store/nuclearStore sets it). */
export const seenNuclear = { share: (_observer: string, _nation: string): number => 1, /** Whether the whole world knows. */ open: (_nation: string): boolean => true };
/** Tested and embargoed: GDD 17's "credit collapse". */
export const nuclearIsolated = (id: string) => isolated.has(id);

/** Turns until a zone can be built on again after a nuclear blast; 0: it can be. */
export function hotTurns(pid: number, zone: number, now: number): number {
  const f = fallout[pid];
  const part = f?.zones?.includes(zone) ? 1 : f?.wind?.includes(zone) ? 0.5 : 0; if (!f || !part) return 0;
  return Math.max(0, Math.ceil(NUKE_BLAST[f.kind].turns * part - (now - f.at) / 168));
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
  const was = tradeDropAt(s, now), one = FIRST_USE.tradeDrop[kind], depth = Math.min(FIRST_USE.tradeDropMax, Math.max(was, one) + Math.min(was, one) / 4);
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
      note: `${f.kind === 'TACTICAL' ? 'A tactical weapon' : f.kind === 'ATOMIC' ? 'An atomic bomb' : 'A hydrogen bomb'} ${yrs < 1 ? 'this year' : `${Math.floor(yrs)} year${Math.floor(yrs) === 1 ? '' : 's'} ago`}; the ground recovers over ${FIRST_USE.falloutYears} years`,
    });
  }
  return out.sort((a, b) => b.level - a.level || a.pid - b.pid);
}
/** What wants to know when the works of a new campaign stand (store/arsenals calls it, store/warheads listens). */
export const stood: { then: () => void } = { then: () => {} };
