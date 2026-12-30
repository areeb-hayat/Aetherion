/** What store/placeNeeds keeps: who asks for what, and what each place remembers of our word. A leaf, so that a new campaign can empty it. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LackId } from '@/config/placeNeeds';
import { deferredStorage } from '@/lib/deferredStorage';

export interface Plea { id: string; pid: number; lack: LackId; /** The building it is about; of a road, the province it leads to. */ code: string; to?: number; at: number; until: number; promised?: true; /** We offered something smaller. */ less?: true }
export interface Memory { v: number; at: number; says: string }
interface State { list: Plea[]; asked: Record<string, number>; mind: Record<number, Memory>; week: number; last: number; seq: number; kept: number; broken: number }
const fresh = (): State => ({ list: [], asked: {}, mind: {}, week: -1, last: -1, seq: 0, kept: 0, broken: 0 });
export const usePleas = create<State>()(persist(fresh, { name: 'aetherion-place-needs', version: 1, storage: deferredStorage<State>() }));
export const resetPleas = (): void => usePleas.setState(fresh(), true);
