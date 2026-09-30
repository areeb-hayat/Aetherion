/**
 * The standing report the world files on the player, and the last few before
 * it (config/briefing.keep).
 *
 * Deliberately NOT persisted, like the event log it sits beside: a briefing is
 * a reading of a state that is itself persisted, so a reloaded campaign files
 * a true one within a month rather than restoring a stale one. What it does
 * keep is `sinceOpinion` — the opinion map as it stood at the last briefing —
 * because the diplomatic section reports MOVEMENT, and movement is the one
 * thing that cannot be recomputed from the present alone.
 */
import { create } from 'zustand';
import { BRIEFING } from '@/config/briefing';
import type { Briefing } from '@/sim/briefing';

interface BriefingState {
  /** Newest first. */
  history: Briefing[];
  /** gameHours the last briefing was filed; -1 before the first. */
  lastFiled: number;
  /** Opinion deltas as they stood at the last briefing (see the header). */
  sinceOpinion: Record<string, number> | null;
  /** Which briefing the panel is showing, as an index into `history`. */
  viewing: number;
  /** gameHours of the newest briefing the player has actually opened; -1 if
   *  they have never opened the panel. What the unread count is measured
   *  against — a player who has read this month's report should not be told
   *  there is something waiting. */
  seenAt: number;
  file: (b: Briefing, opinion: Record<string, number>) => void;
  view: (index: number) => void;
  /** The panel has been opened: everything filed so far has been seen. */
  markSeen: () => void;
  reset: () => void;
}

export const useBriefingStore = create<BriefingState>((set) => ({
  history: [],
  lastFiled: -1,
  sinceOpinion: null,
  viewing: 0,
  seenAt: -1,
  file: (b, opinion) =>
    set((s) => ({
      history: [b, ...s.history].slice(0, BRIEFING.keep),
      lastFiled: b.at,
      sinceOpinion: opinion,
      // A new briefing always brings the reader to the front. Anyone paging
      // back through the archive when one lands is reading history; the news
      // is the point of the panel.
      viewing: 0,
    })),
  view: (index) =>
    set((s) => ({ viewing: Math.max(0, Math.min(index, s.history.length - 1)) })),
  markSeen: () => set((s) => ({ seenAt: s.history[0]?.at ?? s.seenAt })),
  reset: () => set({ history: [], lastFiled: -1, sinceOpinion: null, viewing: 0, seenAt: -1 }),
}));
