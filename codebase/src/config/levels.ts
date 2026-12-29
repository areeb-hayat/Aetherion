/**
 * Defences that are raised level by level on one spot, and share their zone with whatever else stands there (the owner's wish of 2026-12-24):
 * air defence starts as guns and grows into missiles, trenches grow into bunkers. A base or a fort takes a whole zone, so nothing shares with it.
 */
export interface Line { id: 'air' | 'bunkers'; name: string; /** Lowest level first; only the first can be started, the rest are raised to. */ codes: readonly string[]; names: readonly string[]; /** Spots a province may have. */ most: number }
export const LINES: readonly Line[] = [
  { id: 'air', name: 'Air defence', codes: ['MIL-04', 'MIL-07', 'MIL-08', 'MIL-16'], names: ['Air defence site', 'Shield site', 'Large shield site', 'Laser defence site'], most: 3 },
  { id: 'bunkers', name: 'Bunkers', codes: ['MIL-09', 'MIL-10', 'MIL-11'], names: ['Trenches', 'Bunkers', 'Deep bunkers'], most: 4 },
];
export const lineOf = (code: string): Line | undefined => LINES.find((l) => l.codes.includes(code));
export const lineOfKind = (kind: string): Line | undefined => LINES.find((l) => l.names.includes(kind));
export const levelOf = (code: string): number => (lineOf(code)?.codes.indexOf(code) ?? -1) + 1;
/** What it is raised to next, or undefined at the top (and for everything that has no levels). */
export const nextOf = (code: string): string | undefined => lineOf(code)?.codes[levelOf(code)];
/** Kinds that take the whole zone: nothing is dug in beside them, and they are not put where something is. */
export const WHOLE_ZONE: readonly string[] = ['Fortification', 'Airfield', 'Barracks', 'Port', 'Naval base'];

/** What each level of bunkers does. `cover`: how well brigades of the holder on its zone are hidden from strikes and shells (0 open ground, 1 dug right in).
 *  `saves`: the part of what would still hit them that it takes away. `fort`: what it adds to the province's defence in battle and against raids, in fort levels
 *  (a fort level is a quarter more); all the bunkers of a province together count for `most` at the highest. Our picks. */
export const BUNKER = {
  levels: [{ cover: 0.6, saves: 0.1, fort: 0.3 }, { cover: 0.85, saves: 0.3, fort: 0.7 }, { cover: 1, saves: 0.5, fort: 1.2 }],
  most: 2.5,
  /** Concrete takes a hit better than a building: its chance of being put out of work, against a building's. */
  tough: 0.5,
} as const;
