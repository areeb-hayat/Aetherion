/**
 * Turns. The sim still runs day by day, but time only moves when the player ends the turn: orders are given with the clock stopped,
 * and "End turn" runs to the end of the week and stops. A turn is always one whole week: its battles and grave news are told together
 * when it is over. Ending the turn again while the week passes skips to its end (engine/week).
 */
import { create } from 'zustand';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore, setPlaying } from '@/store/notificationStore';
import { setSimSpeed, allowClock, playWeek, skipWeek } from '@/engine/engineSingleton';
import { snapshot, closeTurn } from '@/store/turnAccount';
import { wakeCampaign } from '@/store/wake';
import { tellPaths } from '@/store/pathFollow';
import { TURN_DAYS } from '@/config/stockpiles';
import { turnsOf, turnWord } from '@/lib/turnText';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';

/** One turn is one week (config/stockpiles). There is no real-time mode. */
export { TURN_DAYS };
export const TURN_HOURS = TURN_DAYS * 24;
export { turnsOf, turnWord };

interface TurnState { turnBased: true; days: number; turn: number; running: boolean }

export const useTurns = create<TurnState>()(() => ({ turnBased: true, days: TURN_DAYS, turn: 1, running: false }));
/** Told when a turn is over and accounted for (lib/saveGame writes the week's save). */
let over: (() => void) | null = null;
export const onTurnOver = (cb: (() => void) | null): void => { over = cb; };

/** The turn a moment belongs to, counted from 1: the one count the header, the reports and the saves share. */
export const turnAt = (hours: number): number => Math.floor(hours / TURN_HOURS + 1e-6) + 1;
/** The hour this week ends. A campaign saved in the middle of a week (turns used to stop early) falls back into step with its first turn. */
export const weekEnd = (hours: number): number => turnAt(hours) * TURN_HOURS;

let endedAt = -Infinity;
/** How long the last week took on this machine and its longest stop between two pictures: for the speed test in the settings. */
let played: { ms: number; stop: number } | null = null;
export const lastWeek = (): { ms: number; stop: number } | null => played;
function watchWeek(): void {
  if (typeof requestAnimationFrame === 'undefined') return;
  const t0 = performance.now(); let last = t0, stop = 0;
  const step = (t: number) => { stop = Math.max(stop, t - last); last = t; if (useTurns.getState().running) requestAnimationFrame(step); else played = { ms: endedAt - t0, stop }; };
  requestAnimationFrame(step);
}
/** Run the turn: to the end of the week, then stand still. Pressed again while it runs, skip to the end; a press that comes right after the end was meant for the week just over. */
export function endTurn(): void {
  if (useTurns.getState().running) { skipWeek(); return; }
  if (performance.now() - endedAt < 250) return;
  useNotificationStore.getState().age(); // before the turn runs, so what this turn brings keeps its full life
  const before = snapshot(), turn = turnAt(useSimStore.getState().gameHours);
  setPlaying(true);
  // the hand is taken off whatever was picked, so the week's report lies open when the turn is over
  useUnitMarkerStore.getState().selectUnit(null);
  useUIStore.setState({ selectedProvinceId: null, pick: null, confirm: null });
  useTurns.setState({ running: true, turn });
  watchWeek();
  allowClock(true);
  setSimSpeed(3);
  playWeek(weekEnd(useSimStore.getState().gameHours), () => {
    allowClock(false); setSimSpeed(0); setPlaying(false);
    // what was worked out early on the last day is worked out again, so the screen says what the opened save would
    wakeCampaign();
    tellPaths();
    closeTurn(before, turn);
    endedAt = performance.now();
    useTurns.setState({ running: false, turn: turnAt(useSimStore.getState().gameHours) });
    over?.();
  }, () => { setSimSpeed(0); setPlaying(false); useTurns.setState({ running: false }); });
}
// a campaign that is opened shows the turn its clock stands at
useSimStore.subscribe((s) => { const t = useTurns.getState(); if (!t.running && t.turn !== turnAt(s.gameHours)) useTurns.setState({ turn: turnAt(s.gameHours) }); });
