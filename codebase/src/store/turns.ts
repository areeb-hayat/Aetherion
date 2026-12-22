/**
 * Turns. The sim still runs day by day, but in turn mode (the default) time only moves when the player ends the turn: orders are
 * given with the clock stopped, "End turn" runs N days (1, 3 or 7) and stops. It stops early on a battle report or anything critical,
 * so a turn never runs past a decision. A turn is always one week.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore, setPlaying } from '@/store/notificationStore';
import { isOurs } from '@/store/noticeRules';
import { setSimSpeed, allowClock, flushSave } from '@/engine/engineSingleton';
import { pumpAi } from '@/sim/aiScheduler';
import { snapshot, closeTurn } from '@/store/turnAccount';
import { TURN_DAYS } from '@/config/stockpiles';
import { turnsOf, turnWord } from '@/lib/turnText';

/** One turn is one week (config/stockpiles). There is no real-time mode. */
export { TURN_DAYS };
export const TURN_HOURS = TURN_DAYS * 24;
export { turnsOf, turnWord };

interface TurnState { turnBased: true; days: number; turn: number; running: boolean }

export const useTurns = create<TurnState>()(persist((): TurnState => ({ turnBased: true, days: TURN_DAYS, turn: 1, running: false }), { name: 'aetherion-turns', storage: createJSONStorage(() => localStorage), partialize: () => ({}) }));

let stop: (() => void) | null = null;

/** Run the turn: N days, then pause. */
export function endTurn(): void {
  const t = useTurns.getState();
  if (t.running) return;
  useNotificationStore.getState().age(); // before the turn runs, so what this turn brings keeps its full life
  const before = snapshot();
  setPlaying(true);
  const target = useSimStore.getState().gameHours + TURN_HOURS;
  // the last day's work (the market turn among it) is queued just after the clock reaches the target: run it, then report
  const report = () => { pumpAi(); setPlaying(false); closeTurn(before, t.turn); useTurns.setState((s) => ({ running: false, turn: s.turn + 1 })); flushSave(); };
  const finish = () => { if (!stop) return; stop(); stop = null; allowClock(false); setSimSpeed(0); queueMicrotask(report); };
  const offClock = useSimStore.subscribe((s) => { if (s.gameHours >= target) finish(); });
  const offNews = useNotificationStore.subscribe((s, prev) => {
    const fresh = s.log.length && s.log[0] !== prev.log[0] ? s.log[0] : null;
    if (fresh && isOurs(fresh) && (fresh.severity === 'CRITICAL' || /^(Victory|Defeat) at /.test(fresh.headline))) finish();
  });
  stop = () => { offClock(); offNews(); };
  useTurns.setState({ running: true });
  allowClock(true);
  setSimSpeed(3);
}
