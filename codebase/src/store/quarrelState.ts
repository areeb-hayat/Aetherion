/** What quarrels, peace paths and the warmth of trade leave behind. A leaf: it imports no other store but the clock, so anything may read it. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { GroundId } from '@/config/diplomacyDictionary';
import type { Demand } from '@/sim/dialogue';
import { PATH_RULES } from '@/config/quarrel';
import { madeUp, pairKey } from '@/sim/diplomacy';

/** `by`: who drives it; `since`: the hour it came to this step; `asks`: what was demanded and refused. */
export interface Quarrel { /** Its driver means it to end in a war, if nothing changes. */ aim?: true; /** The best reason it had besides a refused demand, which alone is none. */ had?: GroundId; step: 1 | 2 | 3; by: string; since: number; began: number; why: string; asks?: Demand[] }
/** `stage`: steps of the path taken; `since`: the hour of the last; `lifts`: what each step took off the old hatred, kept when the path is broken off; `quiet`: the hour of the last quarrel. */
export interface Path { stage: number; since: number; lifts: number[]; quiet: number; tried?: number }
/** Warmth from trade, by "who>whom"; turns it has run, by pair; and what is traded, for the words. */
export interface Bond { v: number; at: number; good?: string; sells?: true }
interface State { quarrels: Record<string, Quarrel>; paths: Record<string, Path>; bonds: Record<string, Bond>; trades: Record<string, { turns: number; last: number }>; /** Hour an old loan must be paid back by, by its id. */ recalls: Record<string, number>; asked: number; turn: number }
const fresh = (): State => ({ quarrels: {}, paths: {}, bonds: {}, trades: {}, recalls: {}, asked: -1e9, turn: -1 });
export const useQuarrels = create<State>()(persist(fresh, { name: 'aetherion-quarrels', version: 1, storage: deferredStorage() as never }));
export const resetQuarrels = (): void => useQuarrels.setState(fresh());
export const quarrelOf = (a: string, b: string): Quarrel | undefined => useQuarrels.getState().quarrels[pairKey(a, b)];
export const pathOf = (a: string, b: string): Path | undefined => useQuarrels.getState().paths[pairKey(a, b)];
export function setQuarrel(a: string, b: string, q: Quarrel | null): void { useQuarrels.setState((s) => { const quarrels = { ...s.quarrels }; if (q) quarrels[pairKey(a, b)] = q; else delete quarrels[pairKey(a, b)]; return { quarrels }; }); }
export function setPath(a: string, b: string, p: Path): void { useQuarrels.setState((s) => ({ paths: { ...s.paths, [pairKey(a, b)]: p } })); }
/** How much of the old hatred is gone, 0 to 100. */
export const liftedOf = (a: string, b: string): number => pathOf(a, b)?.lifts.reduce((n, v) => n + v, 0) ?? 0;
/** Old enemies who have come far enough along the path are rivals no more (sim/diplomacy `isRival`). */
useQuarrels.subscribe((s, p) => { if (s.paths === p.paths) return; madeUp.clear(); for (const [k, x] of Object.entries(s.paths)) if (x.lifts.reduce((n, v) => n + v, 0) >= PATH_RULES.over) madeUp.add(k); });
/** What an embargo ends is known to store/embargo, which tells it here when it loads: the acts themselves must not import it. */
export const embargoHook: { before: (by: string, on: string) => unknown; falls: (by: string, on: string, was: unknown) => void } = { before: () => null, falls: () => {} };
