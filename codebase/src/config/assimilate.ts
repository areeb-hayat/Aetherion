/** Conquered land (docs/SPEC_REALISM.md 7): soldiers who calm a place, and the three ways of making it truly ours. Numbers only. */

/** Unrest points a first, second and third brigade standing in a province take off it, ours or an ally's; more change nothing. Ships and aircraft do not count. */
export const SOLDIERS_CALM = [14, 5, 3] as const;

export type Way = 'gentle' | 'settle' | 'hard';
export interface WayDef { id: Way; label: string; says: string; /** Years in a place of the usual kind. */ years: number; /** Money a year, as a share of what the place makes. */ share: number; /** Unrest while it lasts, fading as it is done. */ mood: number; /** How the world takes it, per province, the day it is chosen. */ infamy: number; regard: number }
export const WAYS: readonly WayDef[] = [
  { id: 'gentle', label: 'Gentle', says: 'Their own language, schools and councils.', years: 6, share: 0.005, mood: -10, infamy: 0, regard: 0 },
  { id: 'settle', label: 'Settle', says: 'Money, work and new homes.', years: 4, share: 0.04, mood: -4, infamy: 0, regard: 0 },
  { id: 'hard', label: 'Hard', says: 'Our language, our officials, no parties. Angry people, and the world objects.', years: 2, share: 0.015, mood: 22, infamy: 0.6, regard: -2 },
];
export const ASSIMILATE = {
  /** The pace: this much by itself, and what each thing there adds. All of it together is a little faster than the table says, half of it the usual kind. */
  base: 0.7, soldiers: 0.2, schools: 0.15, work: 0.15, roads: 0.1,
  /** A people like ours comes round this much faster; a very different and proud one takes the time the peace says (config/govern settle). */
  like: 1.35,
  /** Work: fewer than this share of its people without it. Roads: this level or better. Hunger: this much of the country's food missing. Cruelty: grudges of this many points. */
  idle: 0.06, roadLevel: 3, hunger: 0.05, cruel: 12,
  /** What turns it back, in shares of the whole a year. */
  back: { war: 0.3, hunger: 0.2, cruel: 0.15 },
  /** Not paid for, it hardly moves. */
  unpaid: 0.25,
  /** What a place that is not yet ours at heart keeps from us: of its output, of its goods. */
  lost: 0.35,
  /** The others: a bold one is hard, a rich one pays its way. */
  ai: { hard: 0.62, rich: 15000 },
} as const;
