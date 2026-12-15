/**
 * The pure jobs the batch lane can run (see batchLane.ts for the contract:
 * a pure function of a serialisable input, nothing read from a store).
 * Imported by the lane's fallback AND by workers/batch.worker.ts, so both
 * sides always agree on what a name means.
 */
import { registerJob } from './batchLane';

/** Opinion decay: each stored delta moves toward zero by `step`, dropping any
 *  that arrive. The shape of the daily pass's work, as a job. */
registerJob('decayDeltas', ({ deltas, step }: { deltas: Record<string, number>; step: number }) => {
  const out: Record<string, number> = {};
  for (const k of Object.keys(deltas).sort()) {
    const v = deltas[k];
    const m = Math.abs(v) <= step ? 0 : v - Math.sign(v) * step;
    if (m !== 0) out[k] = m;
  }
  return out;
});
