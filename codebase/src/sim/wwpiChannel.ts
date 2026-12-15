/**
 * The WWPI's published reading (GDD 4.2). The monitor (store/wwpiStore) writes
 * it daily; the AI and the dialogue rules read it. No imports, like the other
 * channels: the stores import the sim, so the reverse goes through here.
 */
import type { Band } from '@/config/wwpi';

let current: { index: number; band: Band } = { index: 0, band: 'NORMAL' };
export const publishWwpi = (index: number, band: Band) => {
  current = { index, band };
};
export const wwpiNow = () => current;

import { BRAKES } from '@/config/wwpi';
/** How much easier the world finds a ceasefire at the current band. */
export function brakeRelief(): { exhaustion: number; losing: number } {
  const b = current.band;
  const r = b === 'EMERGENCY' ? BRAKES.emergency : b === 'CRISIS' ? BRAKES.crisis : b === 'ELEVATED' ? BRAKES.elevated : null;
  return r ? { exhaustion: r.minExhaustionRelief, losing: r.acceptWhenLosingByRelief } : { exhaustion: 0, losing: 0 };
}
