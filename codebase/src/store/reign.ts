/**
 * The end of a reign. The game is open-ended (owner, 2026-12-17): only conquest
 * (no land left) stops it. A coup or a lost election does NOT: the government
 * changes, the old reign is filed with its legacy score, and play goes on with
 * a new government, more unrest and strange foreign relations (store/transition).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { legacyView, useLegacy, type LegacyView } from '@/store/legacy';
import { useSessionStore } from '@/store/sessionStore';
import { useNotificationStore } from '@/store/notificationStore';
import { controllerOf } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
import { gameDate } from '@/lib/format';

export type ReignCause = 'coup' | 'election' | 'struggle' | 'conquest' | 'world';
export interface ReignEnd { cause: ReignCause; why: string; date: string; view: LegacyView }
interface ReignState { end: ReignEnd | null; past: ReignEnd[]; reset: () => void }

export const useReign = create<ReignState>()(
  persist((set): ReignState => ({ end: null, past: [], reset: () => set({ end: null, past: [] }) }), {
    name: 'aetherion-reign', version: 2, storage: deferredStorage(), partialize: (s) => ({ end: s.end, past: s.past }) as never,
  }),
);

/** Conquest is the end: a conquered government is not also voted out. */
export function endReign(nation: string, cause: ReignCause, why: string, at: number) {
  if (useReign.getState().end || nation !== useSessionStore.getState().playerNation) return;
  useReign.setState({ end: { cause, why, date: gameDate(at), view: legacyView(nation, cause === 'conquest' ? 1 : 0) } });
}

/** The player's government fell (coup) or was voted out: file the reign, start a new one, tell the player. */
export function changeOfGovernment(nation: string, cause: 'coup' | 'election' | 'struggle', why: string, at: number) {
  if (nation !== useSessionStore.getState().playerNation) return;
  const view = legacyView(nation);
  const past: ReignEnd = { cause, why, date: gameDate(at), view };
  useReign.setState((s) => ({ past: [past, ...s.past].slice(0, 12) }));
  // the new government's reign is measured from today
  useLegacy.setState((s) => { const base = { ...s.base }; delete base[nation]; return { base }; });
  legacyView(nation);
  useNotificationStore.getState().push({
    id: crypto.randomUUID(), gameDate: gameDate(at), category: 'DOMESTIC', severity: 'CRITICAL',
    headline: cause === 'coup' ? 'The government has been overthrown' : cause === 'struggle' ? 'A rival at the top has replaced us' : 'The government has been voted out',
    detail: `${why} The previous reign scored ${view.total}/100. You carry on under the new government: unrest is high, ministers are replaced, and foreign capitals are reading the change.`,
  });
}

/** Daily: mark where the reign began, and notice a nation with no land left. */
export function tickReign(at: number) {
  const me = useSessionStore.getState().playerNation;
  if (!me || useReign.getState().end) return;
  // The legacy baseline is taken on first reading, so read it at the start.
  if (!useLegacy.getState().base[me]) legacyView(me);
  const land = provincesOf(me);
  if (land.length > 0 && land.every((p) => controllerOf(p) !== me)) endReign(me, 'conquest', 'The last province has fallen. No ground of ours is free.', at);
  else if (land.length === 0) endReign(me, 'conquest', 'No province is left to govern.', at);
}
