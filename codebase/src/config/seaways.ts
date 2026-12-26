/** Where ships may go (spec 1 and 2): sizes of hull, ice, canals, how long a ship lasts away from port, and how many fit in one stretch of sea. */

/** `river`: up a great river to its last port. `mouth`: the first stretch in from the sea. `sea`: open water only. */
export type Hull = 'river' | 'mouth' | 'sea';
export const HULL_WORDS: Record<Hull, string> = { river: 'Goes up great rivers as far as the last port.', mouth: 'Enters river mouths, no further.', sea: 'Stays at sea: too deep for any river.' };
/** What each size of river water takes, for the card of a river zone. */
export const WATER_WORDS = ['Lesser river: barges and trade only, no warships', 'Great river: frigates, support ships and landing ships', 'River mouth: every ship except submarines and the two larger carriers'] as const;

/** The ice, by latitude and longitude. Open the whole year: the Atlantic side to the edge of the pack, the Barents Sea, Baffin Bay's southern half. */
export const ICE = {
  /** North of this nothing sails, whatever the season. */
  pole: 80,
  /** The Pacific side: the Bering Strait. */
  pacific: 66.5,
  /** [from longitude, to longitude, the latitude the ice begins at]. Anything north of `pacific` in no band is ice. */
  open: [[-65, -45, 73], [-45, -8, 69], [-8, 20, 80], [20, 62, 77]] as readonly (readonly [number, number, number])[],
  /** The summer way along Russia: months (0 = January), and how far north of the coast it is open. */
  summer: { months: [6, 7, 8, 9] as readonly number[], from: 60, to: -168, north: 78 },
} as const;

/** The sea ways through land that warships may use, by leave of whoever holds the province. The two great canals are in config/straits; Kiel's is narrow and short, so goods are not counted through it. */
export interface SeaGate { id: string; name: string; ends: readonly [number, number]; through: number; owner: string; /** Takes a supercarrier? */ super: boolean; /** Takes the other deep ships? */ deep: boolean }

export const AT_SEA = {
  /** Weeks a ship lasts out of reach of a friendly port, and with a support ship beside it. */
  weeks: 8, withSupport: 16,
  /** Strength lost for each week more, never below `least`. */
  perWeek: 0.03, least: 0.3,
  /** A computer's ship starts for home this many weeks out. */
  homeAt: 7,
  /** Ships of one country in one stretch of sea. */
  room: 24,
};
/** Guns and brigades on the banks against an enemy ship in the river between them: strength lost a day for each brigade, and for each brigade of guns; the most in one day. */
export const BANK_FIRE = { brigade: 0.02, guns: 0.06, most: 0.3 };
/** Merchant ships hired to carry a brigade between friendly ports. */
export const HIRED = { speed: 0.6, perBrigade: 6_000_000, perThousandKm: 2_000_000 };
