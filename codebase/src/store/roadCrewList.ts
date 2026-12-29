/** The list of the road crew, kept with the campaign. What the crew does with it: store/roadCrew. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LandTier } from '@/config/roads';
import { deferredStorage } from '@/lib/deferredStorage';

export interface CrewOrder { id: number; tier: LandTier; path: number[]; /** Why it waits, said once. */ held?: string }
interface CrewState { orders: CrewOrder[]; seq: number; reset: () => void }
export const useRoadCrew = create<CrewState>()(persist((set) => ({ orders: [], seq: 0, reset: () => set({ orders: [], seq: 0 }) }), { name: 'aetherion-road-crew', version: 1, storage: deferredStorage<Partial<CrewState>>(), partialize: (s) => ({ orders: s.orders, seq: s.seq }) }));
