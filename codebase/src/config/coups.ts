/** COUPS BY NAMED PEOPLE (P-021 C1): who plots, and the odds. */
import type { SlotId } from '@/config/people';
export const COUP = {
  /** Offices that can lead a coup. */
  plotters: ['chief', 'general1', 'general2', 'general3', 'interior', 'intel', 'spyChief'] as SlotId[],
  /** Weights of a plotter's score (0..~1). */
  w: { ambition: 0.3, army: 0.25, disloyal: 0.2, ruthless: 0.1, command: 0.15 },
  chiefBonus: 0.05,
  /** Odds of success = base + leaderWeight x (score - scoreMid) - the head's charisma and the interior minister's competence (each above 0.5), bounded. */
  base: 0.72, leaderWeight: 0.9, scoreMid: 0.45, headCharisma: 0.3, headSecurity: 0.2,
  minOdds: 0.35, maxOdds: 0.97,
};
