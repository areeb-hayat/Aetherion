/** Transient toasts + a small rolling event log (TDD Ch.09, Phase-1 subset). */
import { placeOf } from '@/store/pings';
import { create } from 'zustand';
import type { GameEvent } from '@/types';

interface NotificationState {
  toasts: Notice[]; // waiting to be opened or dismissed, oldest first
  log: GameEvent[]; // rolling history (capped)
  push: (e: GameEvent) => void;
  dismiss: (id: string) => void;
  /** Called as a turn is ended: a notice left unopened lasts NOTICE_TURNS turns. */
  age: () => void;
}

/** A notice on screen, and how many more turns it stays if nobody opens it. */
export type Notice = GameEvent & { left: number };
export const NOTICE_TURNS = 2;
const WAITING_CAP = 40;

const LOG_CAP = 200;

/** Reports from the world desk (other nations' moves): one line a day with a count, not a toast each. */
export const WORLD_DESK = 'Reported from the world desk. It does not concern you directly — yet.';
const desk = new Map<string, { id: string; count: number }>();

export const useNotificationStore = create<NotificationState>((set) => ({
  toasts: [],
  log: [],
  push: (e0) => {
    const e = e0.pid === undefined && e0.detail !== WORLD_DESK ? { ...e0, pid: placeOf(e0.headline) } : e0;
    set((s) => {
      if (e.detail === WORLD_DESK) {
        const own = desk.get(e.gameDate);
        if (own && s.log.some((x) => x.id === own.id)) {
          own.count++;
          const merged: GameEvent = { ...e, id: own.id, headline: `World desk: ${own.count} moves today`, detail: `Latest: ${e.headline}.` };
          return { toasts: s.toasts.map((t) => (t.id === own.id ? { ...merged, left: NOTICE_TURNS } : t)), log: s.log.map((x) => (x.id === own.id ? merged : x)) };
        }
        desk.set(e.gameDate, { id: e.id, count: 1 });
      }
      if (e.quiet) return { log: [e, ...s.log].slice(0, LOG_CAP) };
      return {
      toasts: [...s.toasts.filter((t) => t.id !== e.id), { ...e, left: NOTICE_TURNS }].slice(-WAITING_CAP),
      log: [e, ...s.log].slice(0, LOG_CAP),
      };
    });
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  age: () => set((s) => ({ toasts: s.toasts.flatMap((t) => (t.left > 1 ? [{ ...t, left: t.left - 1 }] : [])) })),
}));
