/** Things that happen in one place (docs/SPEC_REALISM.md 18.5): a flood in one valley, a strike in one port, a find in the ground, a city's great fair. */
import type { PaintedName } from '@/ui/icons/Painted';

export type PlaceKind = 'flood' | 'strike' | 'find' | 'fair';
export const PLACE = {
  /** The chance a turn that something happens to us, and to somebody else in the world. */
  ours: 0.085, others: 0.8,
  /** How often each happens, out of the sum. */
  odds: { flood: 34, strike: 24, find: 12, fair: 30 } as Record<PlaceKind, number>,
  /** Turns it is on the map. A strike goes on until it is settled or they give up. */
  turns: { flood: 10, strike: 8, find: 26, fair: 4 } as Record<PlaceKind, number>,
  /** The same place is left alone this many turns; a country finds something new in its ground at most once in so many. */
  rest: 52, findRest: 208,
  /** Share of the province's yearly output that is gone at once, and what help brings back; a strike takes its part every turn it lasts; a fair leaves its part behind. */
  flood: { takes: 0.05, helped: 0.04, anger: 9, cost: 0.012 },
  strike: { takes: 0.006, cost: 0.004, anger: 5, people: 150_000 },
  fair: { leaves: 0.012, great: 0.035, cost: 0.005, people: 400_000, fame: 1 },
  /** How rich a deposit found is, on the scale of the others (1 to 5), and what may be found. Nothing comes of it until works stand on it. */
  find: { points: 3, res: ['oil', 'gas', 'iron', 'bauxite', 'lithium', 'rare_earths', 'nickel', 'uranium'] },
} as const;
export const PLACE_ICON: Record<PlaceKind, PaintedName> = { flood: 'flood', strike: 'strikeAction', find: 'dig', fair: 'p_fair' };
