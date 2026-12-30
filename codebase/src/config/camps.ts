/** People without a home (docs/SPEC_DOMINATION.md 14D). Every number. Shares are for one turn unless a line says otherwise. */
import type { PaintedName } from '@/ui/icons/Painted';

export type RooflessCause = 'dam' | 'flood' | 'raze' | 'disaster' | 'war' | 'abroad' | 'camp';
/** What people can live in until they have a home again, and what each grows into. `room`: people. `cost`: how much of the full price of its level it still takes a head, in money and in food. `raise`: dollars a head to make the next of it by hand. */
export const HOMES = {
  'CIV-03': { word: 'camp', room: 300_000, cost: 1, food: 1, raise: 900, next: 'SOC-03' },
  'SOC-03': { word: 'informal settlement', room: 500_000, cost: 0.6, food: 0.5, raise: 2500, next: 'SOC-01' },
  'SOC-01': { word: 'village', room: 250_000, cost: 0.3, food: 0.1, raise: 4000, next: 'SOC-02' },
  'SOC-02': { word: 'suburb', room: 1_200_000, cost: 0.2, food: 0, raise: 6000, next: 'town' },
} as const;
export type HomeCode = keyof typeof HOMES;
export const isHomeCode = (code: string): code is HomeCode => code in HOMES;

export interface Run { id: string; label: string; says: string; icon: PaintedName; /** Dollars a head and year where people earn as the world does on average. */ each: number; /** Of what a person eats. */ food: number; dead: number; /** Sickness, 0 to 1, that comes or goes. */ sick: number; /** Of the people there, who take root for good. */ root: number; /** How many more move into the zone. */ pull: number; anger: number }
export const RUNS: readonly Run[] = [
  { id: 'bare', label: 'Bare', says: 'A sheet of plastic, water from a lorry, one meal.', icon: 'refugees', each: 250, food: 0.5, dead: 0.0008, sick: 0.05, root: 0.001, pull: 0, anger: 0.8 },
  { id: 'enough', label: 'Enough', says: 'Tents that hold, wells, latrines and a clinic.', icon: 'aid', each: 700, food: 1, dead: 0.0001, sick: -0.02, root: 0.004, pull: 0.002, anger: 0 },
  { id: 'good', label: 'Good', says: 'Huts, a school, and leave to work outside.', icon: 'people', each: 1600, food: 1.2, dead: 0, sick: -0.05, root: 0.01, pull: 0.005, anger: -0.3 },
  { id: 'best', label: 'Very good', says: 'Streets, power and doctors. Kept up long enough, it grows into something of its own.', icon: 'build', each: 3500, food: 1.3, dead: 0, sick: -0.09, root: 0.02, pull: 0.01, anger: -0.6 },
];
export const CAMP = {
  code: 'CIV-03',
  /** Fewer find a bed with relations. */
  least: 8000,
  /** Turns to find them a place. */
  due: { usual: 6, disaster: 4 },
  /** How far it may be crammed before no more are let in. */
  crammed: 1.25,
  /** Once the time is up. `cold` and `hunger` multiply the deaths; the rest is for 300,000 people. */
  late: { dead: 0.004, cold: 2.5, hunger: 2, sick: 0.12, support: 0.8, prestige: 0.6, anger: 1.5, unrest: 0.25, size: 300_000 },
  /** Sickness: from here an epidemic can break out among our own, from here in the province beside it; and how it is slowed. */
  /** `land`: turns until sickness can get out of another camp of the same country. */
  sick: { land: 20, out: 0.6, beside: 0.9, chance: 0.35, calm: 0.35, rest: 10, hospital: 0.5, water: 0.7, full: 0.06, kills: 0.0015 },
  /** Of those whose home is safe, who go back; and turns until a place that was struck but not rebuilt is safe. */
  back: 0.08, safe: 26,
  /** Turns at Very good until it becomes the next thing; and the people a village needs to be a suburb, and a suburb to be a town. */
  ripe: 20, suburb: 60_000, town: 120_000, towns: 2,
  /** Refused at the border. */
  refuse: { dead: 0.03, prestige: 2, regard: -8, kin: -5, support: 0.6, onward: 0.6 },
  /** The others: how likely they put up a camp in a turn, from poor to rich; who is harsh; and how many of those they fail move on. */
  others: { /** Sickness in a camp at which they send wells and a clinic (the harsh do not), and at which they save again. */ wake: 0.3, calm: 0.03, poor: 0.12, rich: 0.75, harsh: 0.35, refuse: 0.5, onward: 0.12 },
} as const;
