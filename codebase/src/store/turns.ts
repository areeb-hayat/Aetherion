/**
 * Turns. The sim still runs day by day, but in turn mode (the default) time only moves when the player ends the turn: orders are
 * given with the clock stopped, "End turn" runs N days (1, 3 or 7) and stops. It stops early on a battle report or anything critical,
 * so a turn never runs past a decision. A turn is always one week.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { setSimSpeed } from '@/engine/engineSingleton';
import { snapshot, summarise } from '@/store/turnSummary';
import { TURN_DAYS } from '@/config/stockpiles';

/** One turn is one week (config/stockpiles). There is no real-time mode. */
export { TURN_DAYS };
export const TURN_HOURS = TURN_DAYS * 24;
/** Whole turns (weeks) that a span of days takes, at least 1. */
export const turnsOf = (days: number) => Math.max(1, Math.ceil(days / TURN_DAYS - 1e-9));
export const turnWord = (days: number) => { const n = turnsOf(days); return `${n} turn${n === 1 ? '' : 's'}`; };

interface TurnState { turnBased: true; days: number; turn: number; running: boolean }

export const useTurns = create<TurnState>()(persist((): TurnState => ({ turnBased: true, days: TURN_DAYS, turn: 1, running: false }), { name: 'aetherion-turns', storage: createJSONStorage(() => localStorage), partialize: () => ({}) }));

let stop: (() => void) | null = null;

/** Run the turn: N days, then pause. */
export function endTurn(): void {
  const t = useTurns.getState();
  if (t.running) return;
  const before = snapshot();
  const target = useSimStore.getState().gameHours + TURN_HOURS;
  const finish = () => { stop?.(); stop = null; setSimSpeed(0); summarise(before, t.turn); useTurns.setState((s) => ({ running: false, turn: s.turn + 1 })); };
  const offClock = useSimStore.subscribe((s) => { if (s.gameHours >= target) finish(); });
  const offNews = useNotificationStore.subscribe((s, prev) => {
    const fresh = s.log.length && s.log[0] !== prev.log[0] ? s.log[0] : null;
    if (fresh && (fresh.severity === 'CRITICAL' || /^(Victory|Defeat) at /.test(fresh.headline))) finish();
  });
  stop = () => { offClock(); offNews(); };
  useTurns.setState({ running: true });
  setSimSpeed(3);
}
