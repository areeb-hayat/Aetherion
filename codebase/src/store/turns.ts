/**
 * Turns. The sim still runs day by day, but time only moves when the player ends the turn: orders are given with the clock stopped,
 * and "End turn" runs to the end of the week and stops. A turn is always one whole week: its battles and grave news are told together
 * when it is over, and the clock stops itself at the last hour (engine/workers/tick.worker), so a slow screen cannot stretch it.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore, setPlaying } from '@/store/notificationStore';
import { setSimSpeed, allowClock, flushSave, stopClockAt } from '@/engine/engineSingleton';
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

/** The turn a moment belongs to, counted from 1: the one count the header, the reports and the saves share. */
export const turnAt = (hours: number): number => Math.floor(hours / TURN_HOURS + 1e-6) + 1;
/** The hour this week ends. A campaign saved in the middle of a week (turns used to stop early) falls back into step with its first turn. */
export const weekEnd = (hours: number): number => turnAt(hours) * TURN_HOURS;

/** Run the turn: to the end of the week, then pause. */
export function endTurn(): void {
  const t = useTurns.getState();
  if (t.running) return;
  useNotificationStore.getState().age(); // before the turn runs, so what this turn brings keeps its full life
  const before = snapshot();
  setPlaying(true);
  const target = weekEnd(useSimStore.getState().gameHours);
  // the last day's work (the market turn among it) is queued just after the clock reaches the target: run it, then report
  const report = () => { pumpAi(); setPlaying(false); closeTurn(before, t.turn); useTurns.setState({ running: false, turn: turnAt(useSimStore.getState().gameHours) }); flushSave(); };
  const finish = () => { if (!stop) return; stop(); stop = null; allowClock(false); setSimSpeed(0); queueMicrotask(report); };
  const offClock = useSimStore.subscribe((s) => { if (s.gameHours >= target) finish(); });
  stop = offClock;
  useTurns.setState({ running: true });
  stopClockAt(target);
  allowClock(true);
  setSimSpeed(3);
}
