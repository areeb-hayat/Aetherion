/**
 * HOW FAST A COUNTRY CHANGES ITS MIND (owner, December 2026: "the unrest engine is very harsh"). What people SHOULD feel is worked out from the state of things (sim/pops,
 * sim/unrest, sim/regime); what they DO feel follows it by a few points a turn, so a bad week is a warning and not the end. A change shows at once by up to `jump` points, and
 * from there by `turn` points a turn. The rests below are kept in the save (store/moods); a country without one feels things as they are.
 */
export const PACE = {
  /** Anger of a class (sim/popsView): points at once, and a turn after that. */
  anger: { jump: 4, turn: 3 },
  /** What the state of the nation adds to every province's unrest. */
  nation: { jump: 4, turn: 2.5 },
  /** Support for the government. */
  support: { jump: 5, turn: 3 },
} as const;
export type MoodKind = keyof typeof PACE;

let rests = new Map<string, number>();
export const moodRests = (): ReadonlyMap<string, number> => rests;
export const setMoodRests = (m: Iterable<readonly [string, number]>): void => { rests = new Map(m); };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** What is felt today where `should` is what the state of things calls for. `key`: the country, and the class where there is one. */
export function felt(kind: MoodKind, key: string, should: number): number {
  const rest = rests.get(`${kind}:${key}`);
  return rest === undefined ? should : clamp(should, rest - PACE[kind].jump, rest + PACE[kind].jump);
}
/** A turn has passed: the rest moves towards what the state of things calls for. */
export function settleMood(kind: MoodKind, key: string, should: number): void {
  const k = `${kind}:${key}`, rest = rests.get(k);
  rests.set(k, rest === undefined ? should : rest + clamp(should - rest, -PACE[kind].turn, PACE[kind].turn));
}
/** Anger piles up ever more slowly: past `knee` each further point counts for `share` of one. */
export const soften = (v: number, knee: number, share: number): number => (v <= knee ? v : knee + (v - knee) * share);

/* -- pride: how a war that goes well, or badly, is felt at home (owner, 2026-12-24: "if I am winning a war, the population should be ecstatic") -------------------- */
export const PRIDE = {
  /** Points for each point of war score won (config/combatDictionary WAR_SCORE: a battle 2, a province 5 and more for a city), and lost by whoever lost it. */
  won: 0.35, lost: 0.4,
  /** Beating an equal is worth 1; a dwarf least, a giant most (the square root of their output over ours). */
  foe: [0.4, 1.4],
  /** Our dead: points lost for each man in 100,000 of our people. */
  dead: 0.35,
  /** A war won, and lost, at the table; times `foe`. */
  peaceWon: 10, peaceLost: 8,
  /** The least a won war gives at the table, however small the beaten: it must carry what the good news from the front was worth until then, or signing a victory would cost support. */
  peaceLeast: 7,
  /** Joy at its height, shame at its depth. */
  most: 20, least: -12,
  /** What is left of it a turn later; and in a war that has worn us out completely. */
  fade: 0.94, worn: 0.86,
  /** What a point does: to the anger of a class (times its share below), to the unrest of every province, to the support for the government. */
  unrest: 0.6, support: 1.5, shame: 0.8,
  /** People who are winning bear hardship: at the height of joy it weighs this much less. */
  bear: 0.5,
  classes: { OFFICERS: 1, LABOURERS: 0.8, FARMERS: 0.8, BUREAUCRATS: 0.8, CLERGY: 0.7, CAPITALISTS: 0.6, OLIGARCHS: 0.5, INTELLIGENTSIA: 0.4 } as Record<string, number>,
} as const;
let pride: Readonly<Record<string, number>> = {};
export const setPride = (p: Readonly<Record<string, number>>): void => { pride = p; };
/** How proud (or ashamed) of its wars a country is today, in points. */
export const prideOf = (id: string): number => pride[id] ?? 0;
/** How heavily hardship weighs on a country this proud, 1 = as always. */
export const hardship = (v: number): number => 1 - PRIDE.bear * Math.max(0, Math.min(1, v / PRIDE.most));
export const prideWords = (v: number): string => (v >= 0 ? 'Pride in our victories' : 'Shame of our defeats');
