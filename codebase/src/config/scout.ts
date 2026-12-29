/** Looking at another country's bases (docs/SPEC_CLEAR_PLAY.md 6): what a scouting flight risks and what it costs. */
import type { UnitType } from '@/config/units';
export const SCOUT = {
  /** Who can be sent to look, the best first. A squadron flies one such flight a turn. */
  types: ['DRONE_STRIKE', 'FIGHTER', 'STRIKE'] as readonly UnitType[],
  /** Chance that one air-defence site or battery at full work brings the flight down, the most all of them have together, and what a fast jet makes of it. */
  each: 0.2, most: 0.6, jet: 0.6,
  /** Strength a squadron loses with one aircraft. */
  loss: 1 / 18,
  /** In peace: what they think of us when they see it, and when they shoot it down. */
  seen: -3, downed: -6,
  /** Turns after which a sighting is only a memory. */
  stale: 8,
} as const;
