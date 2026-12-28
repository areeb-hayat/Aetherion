/**
 * What countries feel about each other because of what was done (D2): goodwill bought by friendly acts, trust, and dread. Each is a
 * value and the hour it was set, and fades by itself when read (RELATION.yearly), so nothing ticks and a reload reads the same.
 * Keys are "A>B": what A feels about B. Sits below the diplomacy store, which writes here with every act.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { RELATION, VERBS } from '@/config/diplomacyDictionary';
import { TURN_DAYS } from '@/config/stockpiles';
import { YEAR_HOURS } from '@/config/economy';
import { addOpinionTerm } from '@/sim/fearChannel';
import { useSimStore } from '@/store/simStore';

interface Felt { v: number; at: number }
interface State { good: Record<string, Felt>; trust: Record<string, Felt>; dread: Record<string, Felt>; last: Record<string, { at: number; n: number }>; dreadRev: number }
const fresh = (): State => ({ good: {}, trust: {}, dread: {}, last: {}, dreadRev: 0 });
export const useBonds = create<State>()(persist(fresh, { name: 'aetherion-bonds', version: 1, storage: deferredStorage(), partialize: (s) => ({ good: s.good, trust: s.trust, dread: s.dread, last: s.last }) as never }));
export const resetBonds = () => useBonds.setState((s) => ({ ...fresh(), dreadRev: s.dreadRev + 1 }));

type Kind = 'good' | 'trust' | 'dread';
const KEEP: Record<Kind, number> = { good: RELATION.yearly.gift, trust: RELATION.yearly.trust, dread: RELATION.yearly.fear };
const LIMIT: Record<Kind, [number, number]> = { good: [0, RELATION.goodwillMost], trust: [-100, 100], dread: [-RELATION.easeMost, RELATION.dreadMost] };
const hours = () => useSimStore.getState().gameHours;
const read = (kind: Kind, k: string, h: number): number => {
  const f = useBonds.getState()[kind][k];
  return f ? f.v * KEEP[kind] ** (Math.max(0, h - f.at) / YEAR_HOURS) : 0;
};
/** Somebody holds the maps as they are now (store/undo, before an order): the next write goes to copies, so taking the order back finds them untouched. */
let held = false;
export const holdBonds = (): void => { held = true; };
function own(): void {
  if (!held) return;
  held = false;
  useBonds.setState((s) => ({ good: { ...s.good }, trust: { ...s.trust }, dread: { ...s.dread }, last: { ...s.last } }));
}
/** Written in place, like the diplomacy store's daily cooling: the maps hold every pair anyone acted on. */
function add(kind: Kind, a: string, b: string, by: number): void {
  if (!by) return;
  own();
  const k = `${a}>${b}`, h = hours(), [lo, hi] = LIMIT[kind], v = Math.max(lo, Math.min(hi, read(kind, k, h) + by));
  const m = useBonds.getState()[kind];
  if (Math.abs(v) < 0.05) delete m[k]; else m[k] = { v, at: h };
  useBonds.setState((s) => (kind === 'dread' ? { dreadRev: s.dreadRev + 1 } : { [kind]: m }) as Partial<State>);
}
/** Goodwill `a` feels for `b` from what b did for it, 0 to RELATION.goodwillMost. */
export const goodwill = (a: string, b: string): number => read('good', `${a}>${b}`, hours());
/** How far a's trust in b has moved from where it began. */
export const trustMoved = (a: string, b: string): number => read('trust', `${a}>${b}`, hours());
/** Fear of b that b's own deeds left with a. */
export const dread = (a: string, b: string): number => read('dread', `${a}>${b}`, hours());
export const warm = (a: string, b: string, by: number) => add('good', a, b, by);
export const moveTrust = (a: string, b: string, by: number) => add('trust', a, b, by);
export const moveDread = (a: string, b: string, by: number) => add('dread', a, b, by);

/** The share of its worth an act has now: half for each time it was repeated without a rest. */
export function freshness(actor: string, them: string, verb: string): number {
  const l = useBonds.getState().last[`${actor}>${them}:${verb}`];
  return l && hours() - l.at < RELATION.restTurns * TURN_DAYS * 24 ? RELATION.repeat ** (l.n + 1) : 1;
}
/** An act was done: remember it, move trust and fear, and (for a friendly one) goodwill both ways. Returns the share it was worth. */
export function feel(actor: string, them: string, verb: string, friendly: boolean, bend = 1): number {
  const row = VERBS[verb];
  if (!row) return 1;
  own();
  const k = `${actor}>${them}:${verb}`, last = useBonds.getState().last, l = last[k], share = freshness(actor, them, verb);
  last[k] = { at: hours(), n: share < 1 && l ? l.n + 1 : 0 };
  if (friendly) { warm(them, actor, (row.regard ?? 0) * share * bend); warm(actor, them, (row.ours ?? 0) * share); }
  moveTrust(them, actor, (row.trust ?? 0) * ((row.trust ?? 0) > 0 ? share : 1));
  moveDread(them, actor, (row.fear ?? 0) * share);
  return share;
}
/** An act was done whose worth was reckoned elsewhere: the next one like it is worth less. */
export function markDone(actor: string, them: string, verb: string): void { own(); const k = `${actor}>${them}:${verb}`, last = useBonds.getState().last, l = last[k]; last[k] = { at: hours(), n: freshness(actor, them, verb) < 1 && l ? l.n + 1 : 0 }; }
/** A new leader keeps only this share of what was felt about others. */
export function forget(nation: string, keep: number): void {
  own();
  const s = useBonds.getState(), head = `${nation}>`;
  for (const m of [s.good, s.trust, s.dread]) for (const k of Object.keys(m)) if (k.startsWith(head)) m[k] = { v: m[k].v * keep, at: m[k].at };
  useBonds.setState((x) => ({ dreadRev: x.dreadRev + 1 }));
}
addOpinionTerm((a, b) => { const f = useBonds.getState().good[`${a}>${b}`]; return f ? goodwill(a, b) : 0; }, 'Visits, gifts and help'); 
