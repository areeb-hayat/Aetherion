/** Where people live and what becomes of them (docs/SPEC_DOMINATION.md 14B). Our picks. */
export const PEOPLE = {
  /** A province's towns hold at least this share of its people, and at least this share lives outside them where there is ground to live on. */
  town: 0.58, land: 0.08,
  /** How well people live off each ground, against farmland. */
  ground: { DESERT: 0.12, STEPPE: 0.5, SAVANNA: 0.8, HILLS: 0.7, HIGHLANDS: 0.45, MOUNTAINS: 0.2, ALPINE: 0.06, FOREST: 0.6, TAIGA: 0.2, TUNDRA: 0.06, POLAR: 0.02, JUNGLE: 0.4, WETLAND: 0.4 } as Record<string, number>,
  /** Ground with works on it, or where people were settled, draws this many times as many. */
  pull: 1.5,
  /** What one townsman makes against one on the land, and what the works on a zone bring a year for each dollar they cost. */
  townWork: 1.6, works: 0.12,
} as const;

/** Tearing down what is ours: the share of its goods that comes back, and points of unrest there at first (it fades over a year or two). */
export const TEAR = { goods: 0.4, anger: { serves: 14, works: 7, base: 3 } } as const;
