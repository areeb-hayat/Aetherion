/**
 * Turns. The sim still runs day by day, but in turn mode (the default) time only moves when the player ends the turn: orders are
 * given with the clock stopped, "End turn" runs N days (1, 3 or 7) and stops. It stops early on a battle report or anything critical,
 * so a turn never runs past a decision. Real time stays as an option.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { setSimSpeed } from '@/engine/engineSingleton';
import { snapshot, summarise } from '@/store/turnSummary';

export const TURN_DAYS = [1, 3, 7] as const;

interface TurnState { turnBased: boolean; days: (typeof TURN_DAYS)[number]; turn: number; running: boolean }

export const useTurns = create<TurnState>()(persist((): TurnState => ({ turnBased: true, days: 1, turn: 1, running: false }), { name: 'aetherion-turns', storage: createJSONStorage(() => localStorage), partialize: (s) => ({ turnBased: s.turnBased, days: s.days }) }));

let stop: (() => void) | null = null;

/** Run the turn: N days, then pause. */
export function endTurn(): void {
  const t = useTurns.getState();
  if (t.running) return;
  const before = snapshot();
  const target = useSimStore.getState().gameHours + t.days * 24;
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

/** Real time or turns. */
export function setTurnBased(on: boolean): void {
  stop?.(); stop = null;
  useTurns.setState({ turnBased: on, running: false });
  setSimSpeed(on ? 0 : 1);
}
