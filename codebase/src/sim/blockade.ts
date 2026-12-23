/**
 * ============================================================================
 *  AETHERION — BLOCKADE  (slice S6; war spec 5, 12.2, 24.1 D5; pure)
 * ============================================================================
 *  One rule for all three kinds. Ships on station stop a share of what passes through their stretch of sea (`holdOf`). A port loses as much as the
 *  EASIEST way out to the open ocean is held: ships off the harbour hold every way out, a held strait holds every port behind it, and a line of
 *  stretches along a coast holds what lies behind it as well as its weakest link does. A gap in the line is a way out, so it leaks everything.
 *
 *  Set from ships alone (spec 0): trade reads it later in the turn and never decides who is blockaded.
 */
import { BLOCKADE } from '@/config/combatDictionary';
import { roll } from '@/sim/luck';
import type { UnitType } from '@/config/units';

/** What a ship on station is worth, in full-strength escorts. */
export interface OnStation { type: UnitType; strength: number; /** 0..1 */ supply: number; /** its skill against ships, as a multiplier */ skill: number }
export const stationForce = (ships: readonly OnStation[]): number =>
  ships.reduce((n, s) => n + (BLOCKADE.worth[s.type] ?? 0) * Math.max(0, s.strength) * s.supply * s.skill, 0);

/** Ships it takes to close a stretch of sea completely, by the best harbour on it (0 = none built). */
export const forceNeeded = (harbour: number): number => BLOCKADE.need.base + BLOCKADE.need.perHarbour * Math.max(0, harbour);

/** The harbour a coastal province has: by its people, and what has been built. */
export const harbourTier = (people: number, built: number): number => Math.min(5, BLOCKADE.harbourPeople.filter((n) => people >= n).length + built);

/** Share of the passage stopped, 0..1. `against` is what the other side has there (ships, guns ashore, its aircraft overhead) in the same measure:
 *  outmatched, the blockaders do not hold the water and stop nothing. */
export function holdOf(force: number, against: number, needed: number, weather = 1): number {
  if (force <= 0 || against >= force) return 0;
  return Math.min(1, ((force - against) / Math.max(1e-9, needed)) * weather);
}

type Next = (cell: number) => ArrayLike<number> & Iterable<number>;
/** Is nothing shut in? Yes when the water round each group of held stretches is joined up without them: whoever could pass through can go round. Looks only near the
 *  ships; false means "not seen from here", and the whole sea is asked. */
function nothingShut(held: ReadonlyMap<number, number>, sea: Uint8Array, next: Next): boolean {
  const done = new Set<number>();
  for (const c of held.keys()) {
    if (!sea[c] || done.has(c)) continue;
    const group = [c], round = new Set<number>();
    done.add(c);
    for (const h of group) for (const n of next(h)) if (!held.has(n)) round.add(n); else if (!done.has(n)) { done.add(n); group.push(n); }
    const [first] = round, seen = new Set([first]);
    for (const x of seen) {
      round.delete(x);
      if (!round.size) break;
      if (seen.size > 400) return false;
      for (const n of next(x)) if (!held.has(n)) seen.add(n);
    }
    if (round.size) return false;
  }
  return true;
}
let whole: { size: number; open: number; free: Uint8Array } | null = null;

/** Everything the open ocean reaches without passing a held stretch. It depends only on WHICH stretches are held, and a blockade stands for weeks: the last few are remembered. */
const remembered = new Map<string, Uint8Array>();
export function freeWater(held: ReadonlyMap<number, number>, size: number, next: Next, open: number): Uint8Array {
  const key = size > 1000 ? `${size}|${open}|${[...held.keys()].sort((a, b) => a - b).join(',')}` : '';
  const hit = key ? remembered.get(key) : undefined;
  if (hit) return hit;
  if (key && held.size && !held.has(open)) {
    if (whole?.size !== size || whole.open !== open) whole = { size, open, free: freeWater(new Map(), size, next, open) };
    if (nothingShut(held, whole.free, next)) { const free = whole.free.slice(); for (const c of held.keys()) free[c] = 0; return free; }
  }
  const free = new Uint8Array(size), stack: number[] = [];
  // (ships on the very spot we measure from do not close the ocean: start from the nearest free water)
  const seen = new Set([open]);
  for (const c of seen) { if (!held.has(c)) { free[c] = 1; stack.push(c); break; } for (const n of next(c)) seen.add(n); }
  // (the held ones are marked in the same array while it spreads: one look at each neighbour, not two)
  for (const c of held.keys()) free[c] = 2;
  while (stack.length) { const near = next(stack.pop()!); for (let i = 0; i < near.length; i++) if (free[near[i]] === 0) { free[near[i]] = 1; stack.push(near[i]); } }
  for (const c of held.keys()) free[c] = 0;
  if (key) { if (remembered.size >= 64) remembered.clear(); remembered.set(key, free); }
  return free;
}

/** For every stretch of sea that is held or shut in: the share cut on the easiest way from it to `open` (a cell of the open ocean). Stretches not in the
 *  result pass freely. A sea with no way out to begin with (an inland sea) is cut only where ships stand. */
export function cutBySea(held: ReadonlyMap<number, number>, size: number, next: Next, open: number, linked: (cell: number) => boolean): Map<number, number> {
  const cut = new Map<number, number>();
  if (!held.size) return cut;
  const free = freeWater(held, size, next, open);
  // then inward from there, always through the weakest stretch first
  const edge: { cell: number; at: number }[] = [];
  const reach = (cell: number, level: number) => { const at = Math.max(level, held.get(cell) ?? 0); if (!free[cell] && at < (cut.get(cell) ?? Infinity)) { cut.set(cell, at); edge.push({ cell, at }); } };
  for (const c of held.keys()) if ([...next(c)].some((n) => free[n])) reach(c, 0);
  while (edge.length) {
    let i = 0;
    for (let k = 1; k < edge.length; k++) if (edge[k].at < edge[i].at) i = k;
    const { cell, at } = edge[i];
    edge[i] = edge[edge.length - 1];
    edge.pop();
    if (at > (cut.get(cell) ?? 0)) continue;
    for (const n of next(cell)) reach(n, at);
  }
  for (const [c, h] of held) if (!cut.has(c) && !linked(c)) cut.set(c, h);
  return cut;
}

/** What became of the neutral ships that tried to run it this turn. */
export type Stopped = 'none' | 'turned back' | 'seized' | 'sunk';
/** The owner's rule (spec 12.2): stopped neutrals are turned back; they are seized or sunk only when we are at war with the cargo's owner or with where it is bound. */
export function neutralRun(seed: string, cut: number, atWar: boolean): Stopped {
  if (cut <= 0 || roll(`${seed}|run`) >= cut) return 'none';
  if (!atWar || roll(`${seed}|yield`) >= BLOCKADE.neutral.resist) return 'turned back';
  return roll(`${seed}|sink`) < BLOCKADE.neutral.sunk ? 'sunk' : 'seized';
}

export function blockadeSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`blockade self-check failed: ${w}`); };
  // a row of sea: 0 is the ocean, 1 to 4 lead to a bay at 4, and 5 joins 0 to 3 (a second way in)
  const line = (n: number) => [n - 1, n + 1].filter((x) => x >= 0 && x <= 4);
  const two = (n: number) => (n === 5 ? [0, 3] : [...line(n), ...(n === 0 || n === 3 ? [5] : [])]);
  const all = () => true;
  ok(cutBySea(new Map([[2, 0.6]]), 6, line, 0, all).get(4) === 0.6, 'a held strait cuts what lies behind it');
  ok(!cutBySea(new Map([[2, 0.6]]), 6, two, 0, all).has(4), 'a second way out leaks everything');
  ok(cutBySea(new Map([[2, 0.9], [5, 0.3]]), 6, two, 0, all).get(4) === 0.3, 'a line is as good as its weakest link');
  ok(cutBySea(new Map([[2, 0.4], [3, 0.8]]), 6, line, 0, all).get(4) === 0.8, 'the strongest stretch on the only way out decides');
  ok(!cutBySea(new Map([[0, 1]]), 6, line, 0, all).has(4) && cutBySea(new Map([[0, 1]]), 6, line, 0, all).get(0) === 1, 'ships in the middle of the ocean close nothing but the water under them');
  ok(holdOf(2, 2, 3) === 0 && holdOf(3, 0, 3) === 1 && Math.abs(holdOf(1, 0, 3) - 1 / 3) < 1e-9, 'enough ships close it, a few cut a share, none while outmatched');
  return true;
}
