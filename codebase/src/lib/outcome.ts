/** Campaign outcome: pure, so the headless check can drive it. The GDD has no
 *  hard game over ("regimes fall, the state persists") so the only loss is the
 *  state itself ceasing to exist — every province gone — and the only win is
 *  seeing the campaign horizon out. Both leave the option to play on. */
import { CAMPAIGN } from '@/config/ui';

export type Outcome = 'none' | 'victory' | 'defeat';

export function evaluateOutcome(gameHours: number, playerProvinces: number): Outcome {
  if (playerProvinces <= 0) return 'defeat';
  if (gameHours >= CAMPAIGN.horizonYears * CAMPAIGN.hoursPerYear) return 'victory';
  return 'none';
}
