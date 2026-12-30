/**
 * DISASTERS (docs/SPEC_DOMINATION.md 14C.2): each belongs to its season and its ground, strikes what stands there, and can be prepared for. Every figure of them is here.
 * `dead`, `homeless`: shares of the people in a zone that is hit. `blow`: health a building there loses. `crops`: share of the province's fields that give nothing while it lasts. `out`: share of the province's yearly
 * output that is gone. `march`: how much longer it takes to get in while it lasts. Two sizes: serious, and terrible.
 */
import type { PaintedName } from '@/ui/icons/Painted';

export type DisasterKind = 'flood' | 'storm' | 'drought' | 'wildfire' | 'blizzard' | 'quake' | 'slide' | 'volcano' | 'fever';
type Two = readonly [number, number];
export interface DisasterDef {
  label: string; /** "{A flood} in Punjab" */ a: string; icon: PaintedName; says: string; /** How often, among the others, where all of them could come. */ weight: number;
  turns: Two; zones: Two; /** Neighbouring provinces it reaches as well. */ reach: Two;
  dead: Two; homeless: Two; blow: Two; crops: Two; out: Two; march: number;
  /** Does it all at once, or its part every turn it lasts. */ slow?: true; /** Can be seen coming a turn ahead by who has eyes in orbit. */ seen?: true; /** Falls less on who is ready: the work of a building (config/buildingWork). */ ready: readonly ('dike' | 'dead' | 'harm' | 'fever')[];
}
export const DISASTERS: Record<DisasterKind, DisasterDef> = {
  flood: { label: 'Flood', a: 'A flood', icon: 'flood', says: 'The river has risen over its banks. Fields and streets beside it stand under water.', weight: 30, turns: [4, 7], zones: [2, 4], reach: [0, 1], dead: [0.00003, 0.00025], homeless: [0.03, 0.1], blow: [0.25, 0.5], crops: [0.2, 0.45], out: [0.008, 0.035], march: 2, seen: true, ready: ['dike', 'dead', 'harm'] },
  storm: { label: 'Great storm', a: 'A great storm', icon: 'storm', says: 'It came in from a warm sea with wind and water, and dies out over the land.', weight: 24, turns: [2, 3], zones: [4, 9], reach: [1, 3], dead: [0.00002, 0.0004], homeless: [0.02, 0.08], blow: [0.22, 0.5], crops: [0.12, 0.3], out: [0.008, 0.04], march: 1.8, seen: true, ready: ['dead', 'harm'] },
  drought: { label: 'Drought', a: 'A drought', icon: 'drought', says: 'The rain has not come. The fields crack, the wells are low, and the herds are sold.', weight: 18, turns: [10, 18], zones: [99, 99], reach: [2, 5], dead: [0.000004, 0.00003], homeless: [0, 0], blow: [0, 0], crops: [0.35, 0.65], out: [0.004, 0.014], march: 1, slow: true, seen: true, ready: [] },
  wildfire: { label: 'Wildfire', a: 'A wildfire', icon: 'wildfire', says: 'Dry wood, heat and wind. The fire runs faster than a man.', weight: 12, turns: [2, 5], zones: [2, 5], reach: [0, 1], dead: [0.00002, 0.0002], homeless: [0.01, 0.05], blow: [0.2, 0.45], crops: [0.08, 0.2], out: [0.004, 0.018], march: 1.5, ready: ['harm', 'dead'] },
  blizzard: { label: 'Blizzard', a: 'A blizzard', icon: 'blizzard', says: 'Snow to the windows and wind that takes the wires down. Nothing moves.', weight: 10, turns: [1, 2], zones: [99, 99], reach: [1, 3], dead: [0.00001, 0.0001], homeless: [0, 0.002], blow: [0.08, 0.2], crops: [0.05, 0.1], out: [0.004, 0.015], march: 3, seen: true, ready: ['dead', 'harm'] },
  quake: { label: 'Earthquake', a: 'An earthquake', icon: 'quake', says: 'Half a minute in the night. The oldest houses fell first.', weight: 9, turns: [3, 6], zones: [5, 12], reach: [0, 2], dead: [0.0004, 0.008], homeless: [0.03, 0.18], blow: [0.35, 0.8], crops: [0, 0.05], out: [0.012, 0.06], march: 1.6, ready: ['harm', 'dead'] },
  slide: { label: 'Landslide', a: 'A landslide', icon: 'slide', says: 'After the rain a slope gave way, with the road and what stood on it.', weight: 9, turns: [2, 3], zones: [1, 2], reach: [0, 0], dead: [0.0003, 0.002], homeless: [0.02, 0.07], blow: [0.3, 0.6], crops: [0.02, 0.05], out: [0.003, 0.01], march: 2.5, ready: ['harm', 'dead'] },
  volcano: { label: 'Volcano', a: 'A volcano', icon: 'volcano', says: 'The mountain is open. Ash falls on everything round it.', weight: 7, turns: [4, 8], zones: [2, 5], reach: [0, 2], dead: [0.0001, 0.003], homeless: [0.08, 0.25], blow: [0.3, 0.7], crops: [0.2, 0.5], out: [0.01, 0.04], march: 1.8, seen: true, ready: ['dead', 'harm'] },
  fever: { label: 'Epidemic', a: 'An epidemic', icon: 'sickness', says: 'It began in the crowded quarters, where one well serves a thousand people.', weight: 9, turns: [6, 12], zones: [1, 2], reach: [0, 0], dead: [0.00002, 0.00015], homeless: [0, 0], blow: [0, 0], crops: [0, 0], out: [0.002, 0.008], march: 1, slow: true, ready: ['fever'] },
};
export const DISASTER_KINDS = Object.keys(DISASTERS) as DisasterKind[];

export const DISASTER = {
  /** The chance a turn that one strikes a country as large as `large` provinces and more, in a season that calls for it; and how many of them are terrible. */
  odds: 0.045, large: 30, terrible: 0.14,
  /** Small ones, for the week's report only. */
  small: 0.07,
  /** Turns a country is left alone after one, and the same province. */
  rest: 9, again: 40,
  /** What a poor country suffers more: times this at nothing of development, once at full. */
  poor: 2.2,
  /** Part of what a neighbour of the place feels, for each step away. */
  beside: 0.45,
  /** Rivers in flood after a dam breaks, and so on, are store/dams' own. */
  answers: {
    /** People brought out before it comes: a share of the province's yearly output, and what is left of the dead. */
    leave: { cost: 0.0012, dead: 0.3 },
    /** A brigade digs and carries: turns it is held there, and how many who would still die live. */
    army: { turns: 2, dead: 0.55 },
    /** Food from our stores, for each million people hit, a turn it lasts (thousand tonnes). */
    food: { perMillion: 3, dead: 0.6 },
    /** Friends asked: how many come, what each brings of its yearly output, and what that does between us. */
    ask: { least: 30, most: 4, share: 0.00004, regard: 4 },
    /** Homes and streets put up again: money for each home lost, and the share of the lost output that comes back. */
    rebuild: { home: 2500, back: 0.7 },
  },
  /** Anger there when it strikes, for each step of its size; what each answer takes away; and what is felt when nothing was done. */
  anger: 6, thanks: 5, failed: 10,
  /** Support in the whole country for each answer to one that needed it, and when none was given. */
  support: 0.7, blamed: 2.5,
  /** Sent to another country: a share of ours, and what it does between us. */
  send: { share: 0.00006, regard: 7 },
  /** Part of the turns it lasts that an epidemic is shortened by when hospitals are full strength, and its chance a turn to go on to the next province. */
  spread: 0.12,
} as const;

/** The great faults, as lines of longitude and latitude; the ground shakes within `wide` degrees of them. */
export const FAULTS = { wide: 2.6, lines: [
  [[66, 29], [70, 34], [74, 35], [78, 32], [84, 28.5], [90, 27.5], [96, 27.5], [95, 21], [93, 14], [95, 4], [102, -4], [108, -9], [118, -10], [126, -7]],
  [[120, 23], [122, 17], [126, 8], [127, 1], [135, -3], [147, -5], [153, -5], [160, -10], [167, -16]],
  [[122, 25], [130, 30], [136, 34], [141, 36], [143, 41], [152, 46], [160, 54], [175, 52], [-165, 54], [-152, 58], [-145, 61]],
  [[-128, 50], [-124, 44], [-122, 38], [-117, 33], [-110, 24], [-104, 19], [-96, 16], [-90, 14], [-85, 10], [-79, 1], [-80, -5], [-76, -13], [-71, -19], [-71, -30], [-73, -39]],
  [[-90, 15], [-77, 18.5], [-72, 18.7], [-66, 18], [-62, 15], [-62, 10], [-70, 10]],
  [[13, 43], [16, 38.5], [21, 38], [26, 38], [31, 40.7], [40, 39.5], [45, 40], [48, 34], [53, 29], [58, 27]], [[45, 41], [50, 37], [58, 37.5]],
  [[70, 39], [75, 40], [80, 42], [88, 44]], [[103, 27], [103, 31], [105, 34], [98, 37]], [[168, -45], [172, -42], [176, -39]], [[40, 11], [37, 4], [30, 0], [29, -8], [34, -15]], [[-5, 35], [3, 36.5], [10, 37]],
] as readonly (readonly (readonly [number, number])[])[] };
/** Volcanoes that may wake: longitude and latitude. */
export const VOLCANOES: readonly (readonly [number, number])[] = [[15, 37.7], [14.4, 40.8], [138.7, 35.4], [130.7, 31.6], [110.4, -7.5], [105.4, -6.1], [120.4, 15.1], [123.7, 13.3], [-98.6, 19], [-90.9, 14.5], [-78.4, -0.7], [-71.9, -39.4], [-75.3, 4.9], [-155.3, 19.4], [-122.2, 46.2],
  [-22, 63.9], [29.2, -1.5], [40.7, 13.6], [160.6, 56], [118, -8.2], [152.2, -4.3], [175.6, -39.3], [25.4, 36.4], [-17.8, 28.6], [9.2, 4.2], [98.4, 3.2], [-86.2, 12], [-16, 64.6], [115.5, -8.3], [-62.2, 16.7]];
/** Warm seas that breed storms: west, south, east, north, and the months (1 to 12) they come in. */
export const STORM_SEAS: readonly { box: readonly [number, number, number, number]; months: readonly number[] }[] = [
  { box: [104, 8, 146, 38], months: [7, 8, 9, 10] }, { box: [-98, 10, -60, 37], months: [8, 9, 10] }, { box: [79, 8, 97, 24], months: [4, 5, 10, 11, 12] }, { box: [54, 14, 75, 26], months: [5, 6, 10, 11] },
  { box: [-116, 13, -94, 26], months: [6, 7, 8, 9, 10] }, { box: [30, -27, 60, -9], months: [1, 2, 3, 12] }, { box: [112, -27, 180, -8], months: [1, 2, 3, 12] },
];
