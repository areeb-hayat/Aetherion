/**
 * Timing that survives a busy machine.
 *
 * A wall-clock budget measured while four other processes compete for the
 * cores reports on the machine, not on the game. Two defences, used together:
 *
 *  • `load()` runs a fixed pure-JS workload (allocation + arithmetic + Map
 *    traffic, the same mix the sim has) and compares it with `REFERENCE_MS`,
 *    its median on an otherwise idle machine. A bound is multiplied by that
 *    ratio, so "16.7ms" means "16.7ms of an idle CPU". Never below 1 (a fast
 *    machine does not tighten the budget) and capped, so a machine that is
 *    genuinely too slow still fails rather than the bound stretching forever.
 *  • `bestOf()` retries a measurement and keeps the best: contention only ever
 *    ADDS time, so the minimum over a few attempts is the closest thing to the
 *    game's own cost, and a real regression is slow in every attempt.
 */

/** Median of `calibrate()` on an idle machine (ms). Re-measure with
 *  `pnpm check --calibrate` if the workload below changes. */
export const REFERENCE_MS = 3.5;

/** The most a bound may stretch: past this the machine is the problem. */
export const MAX_LOAD = 4;

function workload(): number {
  const m = new Map<number, number>();
  let acc = 0;
  for (let i = 0; i < 60000; i++) {
    m.set(i & 4095, (m.get(i & 4095) ?? 0) + Math.sqrt(i) * 1.0001);
    acc += (i * 2654435761) % 977;
  }
  const a: number[] = [];
  for (let i = 0; i < 20000; i++) a.push(m.get(i & 4095)! % 13);
  a.sort((x, y) => x - y);
  return acc + a[100];
}

let sink = 0;

/** The median wall time of the calibration workload, in ms. */
export function calibrate(runs = 5): number {
  const t: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    sink += workload();
    t.push(performance.now() - t0);
  }
  t.sort((a, b) => a - b);
  return t[Math.floor(t.length / 2)];
}

/** How much slower than an idle machine this one is right now (1..MAX_LOAD). */
export function load(): number {
  return Math.min(MAX_LOAD, Math.max(1, calibrate() / REFERENCE_MS));
}

/** Run `measure` up to `attempts` times; return the lowest figure, stopping
 *  early once `good(figure)` holds. */
export function bestOf(attempts: number, measure: () => number, good: (v: number) => boolean = () => false): number {
  let best = Infinity;
  for (let i = 0; i < attempts; i++) {
    best = Math.min(best, measure());
    if (good(best)) break;
  }
  return best;
}

export const __sink = () => sink;
