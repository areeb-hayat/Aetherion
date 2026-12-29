/**
 * FIGHTING BY ZONES (docs/SPEC_CLEAR_PLAY.md 6): an attack is on one zone, only what stands on it defends, up to three of the winners move in, and whoever takes the main
 * zone takes the province. The reckoning is store/zoneFight, the same for the odds and for the battle.
 */
import type { TerrainClass } from '@/config/combat';

export const ZONE_WAR = {
  /** Brigades that can attack one zone at once, by its ground; the rest wait behind them and go in when the line thins. The defenders are at most three to a country. */
  width: { OPEN: 6, DESERT: 6, JUNGLE: 4, URBAN: 5, MOUNTAIN: 4 } as Record<TerrainClass, number>,
  /** People of the province from which its town is fought for street by street, as every capital is; a smaller one is fought for on the ground it stands on (nearly every main zone has some town in it, and most are no fortress). */
  city: 1_500_000,
  /** Units that move onto a zone that was won (the same as a zone holds). */
  moveIn: 3,
  /** How far the fortune of one battle may favour either side, drawn once for it: the reason why seven in ten is not ten in ten. */
  fortune: 0.3,
  /** A battle played forward for the odds ends after this many days; one that is not won by then counts as not won. */
  longest: 35,
  /** Battles played for the odds of an order, and for a quick look (the enemy's staff, a pointer passing over). */
  plays: 240, quick: 48,
  /** Defenders whose main zone has fallen get nothing more; they lay down their arms after this many days (three turns) unless they are out by then. */
  cutOffDays: 21,
  /** The town's health: what one strike or a week of shelling that hits takes of it (by kind, for a town of common weight), what a day of battle in it takes beside what the days of standing in it take, and for how long after a hit nothing is mended. Our picks. */
  town: { strike: { guns: 0.12, fighter: 0.06, strike: 0.12, bomber: 0.25, drone: 0.06, helicopter: 0.05, missile: 0.12 } as Record<string, number>, battleDay: 0.5, quietDays: 7 },
  /** A main zone nobody defends: its police and militia hold out at most this long. One that was fought for falls with the battle. */
  walkInDays: 14,
};

/** Brigades a country has at the start (config/units ORBAT gives the rest by their people): a rich army with few soldiers has better ones, and enough of them for its place in the world. */
export const ARMIES = {
  /** Counted, not worked out: these have more brigades than their soldiers would make (the USA with its Marines and National Guard, Russia with what it called up). */
  set: { USA: 118, RUS: 112 } as Record<string, number>,
  /** No army is weaker in the field than this times the root of what its budget made of it. */
  least: 1.4,
};
