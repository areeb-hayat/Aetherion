/** Those without a home and the places they live in, as they are saved. Apart from the engine (store/camps), because the campaign's reset reads it before that is loaded. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { HomeCode, RooflessCause } from '@/config/camps';
import { deferredStorage } from '@/lib/deferredStorage';
import { growTowns } from '@/sim/zones';

/** People who sleep under the open sky, in one province; or, with `border`, on the other side of ours, asking to be let in. */
export interface Roofless { id: string; nation: string; pid: number; zone?: number; n: number; cause: RooflessCause; why?: string; /** Where they lived, and whose people they were. */ from: number; home: string; at: number; /** The hour by which they need a place. */ due: number; border?: true; dead: number; sick: number; /** Countries that turned them away. */ passed?: string[]; /** We were told that the time is up. */ told?: true }
/** Guests of one kind in a camp: they go home when they can. */
export interface Guest { n: number; from: number; home: string; cause: RooflessCause; why?: string; at: number }
export interface Camp { id: string; code: HomeCode; zone: number; pid: number; nation: string; who: Guest[]; /** Those who have taken root. */ settled: number; run: number; /** Turns run very well. */ good: number; sick: number; dead: number; /** Turns it has stood empty. */ empty: number; /** The group it was put up for. */ meant?: string; /** Paid to become the next thing. */ raise?: true }
interface State { week: number; seq: number; groups: Record<string, Roofless>; camps: Record<string, Camp>; /** Zones that have grown into a town. */ towns: number[]; /** The last epidemic that came out of a camp, by province. */ ill: Record<number, number> }
const fresh = (): State => ({ week: -1, seq: 0, groups: {}, camps: {}, towns: [], ill: {} });
export const useCamps = create<State>()(persist(fresh, { name: 'aetherion-camps', version: 1, storage: deferredStorage<State>() }));
export const resetCamps = (): void => useCamps.setState(fresh(), true);
let had: readonly number[] = []; useCamps.subscribe((s) => { if (s.towns !== had) growTowns((had = s.towns)); });
export const livesIn = (c: Camp): number => c.who.reduce((t, g) => t + g.n, 0) + c.settled;
