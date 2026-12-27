/** What one strike on a zone does (docs/SPEC_LIVING_MAP.md 4). Figures are shares for a unit at full strength with average gear and training; strength, gear, training and what gets past the
 *  defences scale them. Our picks, tuned with the bots. */
import type { UnitType } from '@/config/units';

export type Striker = 'guns' | 'strike' | 'bomber' | 'missile' | 'drone' | 'fighter' | 'helicopter';
export interface StrikeRow {
  /** Off a unit in the open, and dug in or in a city, when the strike hits: least and most. */
  open: [number, number]; dug: [number, number];
  /** The share of that the second and later units on the zone take (1: all of it). */
  others: number;
  /** Health a base, an air defence site or a road is left with at most: 0 is flat. A hit always puts it out of work (config/installations BASE.outAt). */
  leaves: number;
}
/** A strike that hits is decisive (owner, 2026-12-27): whatever is built there is out of work until it is repaired, and the units there are badly hurt. */
export const STRIKES: Record<Striker, StrikeRow> = {
  guns:       { open: [0.16, 0.24], dug: [0.08, 0.12], others: 0.5,  leaves: 0.45 },
  strike:     { open: [0.32, 0.48], dug: [0.16, 0.24], others: 0.5,  leaves: 0.25 },
  bomber:     { open: [0.42, 0.60], dug: [0.22, 0.32], others: 1,    leaves: 0.1 },
  missile:    { open: [0.40, 0.58], dug: [0.24, 0.36], others: 0.25, leaves: 0.2 },
  drone:      { open: [0.18, 0.28], dug: [0.08, 0.12], others: 0.25, leaves: 0.45 },
  fighter:    { open: [0.12, 0.20], dug: [0.06, 0.10], others: 0.5,  leaves: 0.45 },
  helicopter: { open: [0.26, 0.38], dug: [0.12, 0.18], others: 0.5,  leaves: 0.4 },
};
/** The raid and the defence that meets it (sim/airRaid). Our picks: one squadron over an undefended target hits nine times in ten; the same squadron alone against three alert fighter squadrons and a large site, two or three times in ten. */
export const RAID = {
  /** Chance that one aircraft that gets there hits (one missile; a week of a battery's shelling for guns). Gear, training and state move it. */
  aim: { strike: 0.15, bomber: 0.35, helicopter: 0.12, drone: 0.08, fighter: 0.07, missile: 0.3, guns: 0.8 } as Record<Striker, number>,
  /** Never more certain than this. */
  sure: 0.97,
  /** What a fighter escort is worth against its like, and strike aircraft defending themselves. */
  escort: 2.5, selfDefence: 1, /** However much better the enemy's fighters are, an escort keeps this share of as many of them busy. */ ties: 0.5,
  /** How hard the fighters that are left over bite: the share stopped is 1 - e^(-this x the root of their weight over ours: ten times the fighters do not find ten times the bombers), at most `fightersMost`. */
  fighterBite: 0.42, fightersMost: 0.85,
  /** Aircraft a squadron loses in an even dogfight. */
  dogfight: 0.03,
  /** Of the aircraft that are stopped, the share shot down; the rest drop their bombs and go home. */
  downedByFighters: 0.22, downedBySites: 0.4,
  /** Fighters that have to get up first, and the share of their force left for each raid they have already met this turn. */
  scramble: 0.5, tired: 0.6, /** The nearest so many squadrons get up. */ alert: 3,
  /** Shots a site gives one aircraft at most, and the chance one stops it: guns, a shield site, a large one, a ship's own. */
  shotsEach: 2, shot: { guns: 0.05, SAM_SHORT: 0.1, SAM_LONG: 0.14, ship: 0.1 } as Record<string, number>,
  /** Dry of interceptor missiles, a site has only its guns. */
  dry: 0.35,
};
/** Strikes on ships at sea: a ship left with less than this goes down. The computer sends a strike when it hits at least this often and costs it at most this share of its aircraft. Our picks. */
export const SEA_STRIKE = { sinksAt: 0.2, /** A ship already this weak is aimed at first, to finish it. */ finish: 0.45, aiChance: 0.35, aiLoss: 0.2 };
export const STRIKER_OF: Partial<Record<UnitType, Striker>> = {
  ARTILLERY: 'guns', STRIKE: 'strike', BOMBER: 'bomber', BALLISTIC: 'missile', CRUISE: 'missile', DRONE_STRIKE: 'drone', FIGHTER: 'fighter', HELICOPTER: 'helicopter',
};
export const STRIKE = {
  /** A brigade cannot be wiped out by strikes alone: under `breaksAt` it breaks and falls back a zone, and never less than `least` is left. */
  breaksAt: 0.2, least: 0.08, shakenDays: 7,
  /** Aircraft in their shelters, and ships in port, are this much under cover (0 open, 1 dug in). */
  sheltered: 0.5,
  /** The least a weapon does to a kind of target it is not made for (an artillery shell on a tank). */
  unfit: 0.35,
  /** The gear and training of the striker move the figure between these. */
  quality: [0.6, 1.35] as const,
  /** Their guns answer ours, if they have seen them: least and most off our battery, for equal guns. */
  answer: [0.03, 0.08] as const,
  /** Guns reach this far from the zone they stand on, and always the zones beside it. */
  gunsKm: 60,
  /** People in the zone, as a share of those of the province: in the city, and outside it. */
  people: { city: 0.6, land: 0.1 },
};
