/** What store/warFriends keeps: how cold each friend of a warring side is to the other. A leaf, so that a new campaign can empty it. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { publishCold } from '@/sim/coldChannel';

export const useWarFriends = create<{ cold: Record<string, number>; rev: number }>()(persist(() => ({ cold: {}, rev: 0 }), { name: 'aetherion-warfriends', storage: deferredStorage(), version: 1, partialize: (s) => ({ cold: s.cold }) as never }));
export const putCold = (cold: Record<string, number>) => { publishCold(cold); useWarFriends.setState((s) => ({ cold, rev: s.rev + 1 })); };
useWarFriends.subscribe((s) => publishCold(s.cold)); publishCold(useWarFriends.getState().cold);
export const resetWarFriends = (): void => putCold({});
