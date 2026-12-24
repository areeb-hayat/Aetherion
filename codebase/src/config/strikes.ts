/** What one strike on a zone does (docs/SPEC_LIVING_MAP.md 4). Figures are shares for a unit at full strength with average gear and training; strength, gear, training and what gets past the
 *  defences scale them. Our picks, tuned with the bots. */
import type { UnitType } from '@/config/units';

export type Striker = 'guns' | 'strike' | 'bomber' | 'missile' | 'drone' | 'fighter' | 'helicopter' | 'carrier';
export interface StrikeRow {
  /** Off a unit in the open, and dug in or in a city: least and most. */
  open: [number, number]; dug: [number, number];
  /** The share of that the second and later units on the zone take (1: all of it). */
  others: number;
  /** Chance that the building there is put out of work, and that it is destroyed. */
  out: number; gone: number;
  /** Health taken off a base, an air defence site or a road there: least and most. */
  base: [number, number];
}
export const STRIKES: Record<Striker, StrikeRow> = {
  guns:       { open: [0.15, 0.20], dug: [0.07, 0.10], others: 0.5,  out: 0.45, gone: 0,    base: [0.06, 0.12] },
  strike:     { open: [0.20, 0.30], dug: [0.10, 0.15], others: 0.5,  out: 0.75, gone: 0.10, base: [0.18, 0.30] },
  bomber:     { open: [0.25, 0.35], dug: [0.12, 0.18], others: 1,    out: 0.95, gone: 0.60, base: [0.35, 0.55] },
  missile:    { open: [0.35, 0.50], dug: [0.20, 0.30], others: 0.25, out: 0.95, gone: 0.50, base: [0.25, 0.40] },
  drone:      { open: [0.10, 0.15], dug: [0.04, 0.06], others: 0.25, out: 0.35, gone: 0,    base: [0.05, 0.10] },
  fighter:    { open: [0.06, 0.10], dug: [0.03, 0.05], others: 0.5,  out: 0.20, gone: 0,    base: [0.05, 0.10] },
  helicopter: { open: [0.14, 0.22], dug: [0.07, 0.11], others: 0.35, out: 0.25, gone: 0,    base: [0.04, 0.08] },
  carrier:    { open: [0.22, 0.32], dug: [0.11, 0.16], others: 0.5,  out: 0.80, gone: 0.15, base: [0.20, 0.32] },
};
export const STRIKER_OF: Partial<Record<UnitType, Striker>> = {
  ARTILLERY: 'guns', STRIKE: 'strike', BOMBER: 'bomber', BALLISTIC: 'missile', CRUISE: 'missile', DRONE_STRIKE: 'drone', FIGHTER: 'fighter', HELICOPTER: 'helicopter', CARRIER: 'carrier',
};
export const STRIKE = {
  /** One strike is a week's flying: what the defence takes off the aircraft is this many days of it. */
  days: 5,
  /** A flight that has lost this share goes home: it neither flies to its last aircraft nor finishes the job. */
  breaksOff: 0.35,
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
