/**
 * The end of a reign. The game is open-ended (owner, 2026-12-17): it stops only
 * when the player is overthrown, voted out or conquered, and then shows the
 * legacy score.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { legacyView, useLegacy, type LegacyView } from '@/store/legacy';
import { useSessionStore } from '@/store/sessionStore';
import { provincesOf } from '@/store/worldStore';
import { gameDate } from '@/lib/format';

export type ReignCause = 'coup' | 'election' | 'conquest';
export interface ReignEnd { cause: ReignCause; why: string; date: string; view: LegacyView }

export const useReign = create<{ end: ReignEnd | null; reset: () => void }>()(
  persist((set) => ({ end: null, reset: () => set({ end: null }) }), {
    name: 'aetherion-reign', version: 1, storage: deferredStorage(), partialize: (s) => ({ end: s.end }) as never,
  }),
);

/** The first end is the end: a conquered government is not also voted out. */
export function endReign(nation: string, cause: ReignCause, why: string, at: number) {
  if (useReign.getState().end || nation !== useSessionStore.getState().playerNation) return;
  useReign.setState({ end: { cause, why, date: gameDate(at), view: legacyView(nation) } });
}

/** Daily: mark where the reign began, and notice a nation with no land left. */
export function tickReign(at: number) {
  const me = useSessionStore.getState().playerNation;
  if (!me || useReign.getState().end) return;
  // The legacy baseline is taken on first reading, so read it at the start.
  if (!useLegacy.getState().base[me]) legacyView(me);
  if (provincesOf(me).length === 0) endReign(me, 'conquest', 'No province is left to govern.', at);
}
