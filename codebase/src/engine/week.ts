/**
 * The week. When the turn is ended the clock goes through seven days and stands still again. Each day starts when the work of the day before is done and its
 * moment has come, so a quiet week takes SIM.weekMs and a week of heavy war takes as long as it needs, without ever holding a frame. The steps are whole
 * days whatever the machine does: the same campaign with the same orders comes out the same on every computer, and as the checks play it.
 */
import { SIM } from '@/config/gameConfig';
import { aiTick, pumpAi } from '@/sim/aiScheduler';

export interface WeekHost {
  /** The hour now, and moving it on (the treasury with it). */
  hour(): number;
  advance(to: number): void;
  /** Held still behind a dialog. */
  held(): boolean;
  done(): void;
}
/** The end of the day `hours` lies in: a campaign saved in the middle of a day falls back into step. */
export const nextDay = (hours: number): number => (Math.floor(hours / 24 + 1e-6) + 1) * 24;

export interface Week { /** One frame's worth. True when the week is over. */ frame(now: number, spent?: () => number, unseen?: boolean): boolean; skip(): void }

export function makeWeek(host: WeekHost, to: number, startedAt: number): Week {
  const from = host.hour();
  let start = startedAt, last = startedAt, fast = false, left = 0, piece: number = SIM.sliceMs;
  return {
    skip: () => { fast = true; },
    frame(now, clock = () => performance.now(), unseen = false) {
      if (host.held()) { start += now - last; last = now; return false; }
      // a heavy week does a little more for each picture, as long as none comes late for it
      const late = now - start > SIM.weekMs;
      piece = !late || now - last > 18 ? SIM.sliceMs : Math.min(SIM.lateSliceMs, piece + 0.5);
      last = now;
      const budget = unseen ? SIM.unseenSliceMs : fast ? SIM.skipSliceMs : piece, t0 = clock();
      for (;;) {
        const room = budget - (clock() - t0);
        if (room <= 0) return false;
        if (left > 0) { left = pumpAi(room); continue; }
        const h = host.hour();
        if (h >= to) { if (!fast && now - start < SIM.weekMs) return false; host.done(); return true; }
        // the first day starts at once; the others at even steps, early enough that the last one, which has the week's reckoning, is done in time
        if (!fast && now - start < ((h - from) / Math.max(1, to - from)) * SIM.weekMs * SIM.daysShare) return false;
        const next = Math.min(to, nextDay(h));
        host.advance(next);
        left = aiTick(next, Math.max(0.1, budget - (clock() - t0)));
      }
    },
  };
}
