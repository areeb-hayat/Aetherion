/**
 * One engine instance for the app. Bridges worker snapshots into the sim store
 * and worker events into the notification store. UI calls `setSimSpeed`.
 *
 * It also owns the campaign AUTOSAVE: every snapshot is mirrored into the
 * persisted sessionStore on a throttle, and flushed immediately when the tab is
 * hidden or closed. That is what lets a browser refresh resume the campaign at
 * the exact clock/treasury it left off — the engine is (re)started seeded from
 * `sessionStore.sim`.
 */
import { useTurns, TURN_HOURS } from '@/store/turns';
import { flushDeferred, freezeDeferred } from '@/lib/deferredStorage';
import type { SimSpeed } from '@/types';
import { createEngine, type Engine } from './engineClient';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { initAiScheduler, aiTick, pumpAi } from '@/sim/aiScheduler';
import { SIM } from '@/config/gameConfig';
import { noteSpend } from '@/store/accountState';
import type { MoneyCause } from '@/config/notices';

let engine: Engine | null = null;

/** Latest snapshot mirrored from the worker (source for the hide-flush). */
let latest = { gameHours: 0, treasury: 0 };
let lastAutosave = 0;
const AUTOSAVE_MS = 2000;

export function flushSave() {
  flushDeferred();
  // before the engine is seeded there is no clock to save: writing here would put zeros over the campaign (a reload lost it)
  if (!engine) return;
  useSessionStore.getState().saveSim({
    gameHours: latest.gameHours,
    treasury: latest.treasury,
    speed: useSimStore.getState().speed,
  });
}

const onVisibility = () => {
  if (document.visibilityState === 'hidden') { pumpAi(); flushSave(); }
};
const onPageHide = () => { pumpAi(); flushSave(); };

export interface StartOptions {
  /** Kept for callers: the game is turn-based, so every campaign starts with the clock stopped. */
  paused?: boolean;
}

/** The clock may run only while a turn is being played (store/turns `endTurn`). Anything else asking for speed gets a stopped clock:
 *  a dialog closing, the tutorial, the menu, a reload. This is what makes the game completely turn-based. */
let clockAllowed = false;
export const allowClock = (v: boolean) => { clockAllowed = v; };
export const clockRuns = () => clockAllowed;

export function startEngine(_opts: StartOptions = {}): Engine {
  if (engine) return engine;

  const { sim } = useSessionStore.getState();
  const seed = { gameHours: sim.gameHours, treasury: sim.treasury };
  const startSpeed: SimSpeed = 0;
  latest = { ...seed };
  useTurns.setState({ turn: Math.floor(seed.gameHours / TURN_HOURS) + 1, running: false });

  // Seed the UI immediately so the HUD shows the resumed values on first paint.
  useSimStore.getState().setSnapshot(seed.gameHours, seed.treasury);
  useSimStore.getState().setSpeed(startSpeed);
  initAiScheduler(seed.gameHours);

  engine = createEngine(
    {
      onSnapshot: (gameHours, treasury) => {
        latest = { gameHours, treasury };
        useSimStore.getState().setSnapshot(gameHours, treasury);
        // Advance the budgeted world sim (unrest, insurgencies, opinion decay).
        aiTick(gameHours, SIM.sliceMs);
        const now = performance.now();
        if (now - lastAutosave >= AUTOSAVE_MS) {
          lastAutosave = now;
          flushSave();
        }
      },
    },
    { seed, speed: startSpeed, netPerHour: pendingRate },
  );

  window.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  return engine;
}

export function setSimSpeed(want: SimSpeed) {
  const s: SimSpeed = clockAllowed ? want : 0;
  useSimStore.getState().setSpeed(s);
  engine?.setSpeed(s);
  flushSave(); // persist the new speed (and current clock) right away
}

/** The hour the clock may not pass: the end of the turn being run (0 = no limit). */
export const stopClockAt = (gameHours: number): void => engine?.setStopAt(gameHours);

/** Latest treasury drift rate, retained so a (re)start seeds the worker with it
 *  even if recompute ran before the engine existed. */
let pendingRate = 0;

/** Set the treasury drift ($/game-hour) from the player's live net balance. */
export function setNetPerHour(netPerHour: number) {
  pendingRate = netPerHour;
  engine?.setRate(netPerHour);
}

/** Spend (or refund, if negative) treasury as a lump sum — building development,
 *  later buying units/tech. Optimistically mirrors into the UI store so the HUD
 *  updates instantly; the worker's authoritative value syncs on the next poll. */
export function spendTreasury(amount: number, why: MoneyCause) {
  noteSpend(amount, why);
  engine?.adjust(-amount);
  const sim = useSimStore.getState();
  const next = sim.treasury - amount;
  sim.setSnapshot(sim.gameHours, next);
  latest = { gameHours: sim.gameHours, treasury: next };
}

/** Put the treasury at a figure (an order taken back): nothing is spent and nothing is noted. */
export function putTreasury(v: number) {
  const sim = useSimStore.getState();
  engine?.adjust(v - sim.treasury);
  sim.setSnapshot(sim.gameHours, v);
  latest = { gameHours: sim.gameHours, treasury: v };
}

/** Write the campaign to storage right now (clock, treasury, every pending store). */
export function flushCampaign() {
  if (engine) flushSave();
  else flushDeferred();
}

/** Tear down for a load-and-reload: NO final save (it would overwrite the slot just restored). */
export function haltForReload() {
  freezeDeferred();
  window.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('pagehide', onPageHide);
  engine?.dispose();
  engine = null;
}

export function stopEngine() {
  if (!engine) return;
  flushSave(); // capture the final clock before tearing down
  window.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('pagehide', onPageHide);
  engine.dispose();
  engine = null;
}
