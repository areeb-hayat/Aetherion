/**
 * The clock and the treasury of the running campaign. Time moves in one place only: `playWeek`, called when the player ends the turn (store/turns). Opening a
 * save, a dialog closing, the menu or a slow frame cannot move it.
 */
import type { SimSpeed } from '@/types';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { initAiScheduler, pumpAi } from '@/sim/aiScheduler';
import { makeWeek, type Week } from '@/engine/week';
import { freezeDeferred } from '@/lib/deferredStorage';
import { noteSpend } from '@/store/accountState';
import type { MoneyCause } from '@/config/notices';

let running = false; // between start and stop: there is a campaign whose clock may be written down
let week: Week | null = null, next = 0, cutOff: (() => void) | null = null;

/** The clock may run only while a turn is being played. Anything else asking for speed gets a stopped clock. */
let clockAllowed = false;
export const allowClock = (v: boolean) => { clockAllowed = v; };
export const clockRuns = () => clockAllowed;

export function setSimSpeed(want: SimSpeed) { useSimStore.getState().setSpeed(clockAllowed ? want : 0); }

/** Write the clock and the treasury into the campaign's record. Before a campaign is running there is no clock to write: zeros would go over it. */
export function noteClock(): void {
  if (!running) return;
  const { gameHours, treasury } = useSimStore.getState();
  useSessionStore.getState().saveSim({ gameHours, treasury, speed: 0 });
}

/** Is a campaign running? While one is opening, or after its screen broke, the stores hold no true picture of it. */
export const engineRuns = (): boolean => running;

export function startEngine(): void {
  if (running) return;
  const { sim } = useSessionStore.getState();
  running = true;
  clockAllowed = false;
  useSimStore.getState().setSnapshot(sim.gameHours, sim.treasury);
  useSimStore.getState().setSpeed(0);
  initAiScheduler(sim.gameHours);
}

/** What the treasury gains or loses each hour: the country's yearly balance. */
let perHour = 0;
export function setNetPerHour(v: number) { perHour = v; }

/** Move the clock on, and the treasury with it. */
export function advanceClock(to: number): void {
  const { gameHours, treasury, setSnapshot } = useSimStore.getState();
  setSnapshot(to, treasury + perHour * Math.max(0, to - gameHours));
}

/** Play from now to `to`, then say so (`cut` instead, if the campaign is left half way). Only an open dialog holds a week: whatever stops the clock must start it again, or the week never ends. A hidden window gets no frames, so a slow timer stands in for them. */
export function playWeek(to: number, done: () => void, cut: () => void = () => {}): void {
  if (week) return;
  cutOff = cut;
  week = makeWeek({ hour: () => useSimStore.getState().gameHours, advance: advanceClock, held: () => useSimStore.getState().speed === 0, done: () => { week = null; done(); } }, to, performance.now());
  let at = performance.now(), slow = 0;
  const again = () => {
    let went = false;
    const go = () => {
      if (went) return;
      went = true; cancelAnimationFrame(next); clearTimeout(timer);
      // one late frame is a hitch; several in a row are a window nobody sees
      const now = performance.now(); slow = now - at > 400 ? slow + 1 : 0; at = now;
      if (week && !week.frame(now, undefined, slow > 1)) again();
    };
    next = requestAnimationFrame(go);
    const timer = setTimeout(go, 120);
  };
  again();
}
/** Pressed again: the rest of the week goes as fast as the machine allows. */
export const skipWeek = (): void => week?.skip();

/** Spend (or refund, if negative) a lump sum, and book what it was for. */
export function spendTreasury(amount: number, why: MoneyCause) {
  noteSpend(amount, why);
  const sim = useSimStore.getState();
  sim.setSnapshot(sim.gameHours, sim.treasury - amount);
}
/** Put the treasury at a figure (an order taken back): nothing is spent and nothing is noted. */
export function putTreasury(v: number) {
  const sim = useSimStore.getState();
  sim.setSnapshot(sim.gameHours, v);
}

/** Stop for a load that starts the page again: nothing more is written. */
export function haltForReload() { freezeDeferred(); week = null; running = false; }

export function stopEngine() {
  if (!running) return;
  pumpAi(); // a week cut off half way keeps the work of the days it has played
  noteClock();
  if (week) { week = null; clockAllowed = false; cutOff?.(); }
  running = false;
}
