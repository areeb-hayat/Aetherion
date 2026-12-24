/**
 * ============================================================================
 *  AETHERION — THE WAR AT SEA  (WAR_MODEL slice 7c)
 * ============================================================================
 *  Ships put to sea from their ports into the sea-cell graph, sail it, and
 *  fight what they meet. Each type has the job the owner's matrix gives it
 *  (WAR_MODEL.md): destroyers hold the air over the fleet, frigates hunt
 *  submarines, submarines kill ships unseen, carriers strike with their air
 *  wing and need everyone else to live.
 */
import type { UnitType } from '@/config/units';

/** Ships with guns that can shell a coast from the sea cell beside it (our pick: the destroyer and frigate classes). */
export const GUN_SHIPS: readonly string[] = ['DESTROYER', 'FRIGATE'];

/** A carrier is an air base at sea: it hosts `base` squadrons, one more when its nation's hardware is generation `advancedGen` or better, scaled by how much of
 *  the ship is left (a crippled carrier hosts fewer). Our picks, from a light carrier's wing of a dozen aircraft to a fleet carrier's four to five squadrons. */
export const CARRIER_WING = { base: 2, advancedGen: 4 };

/** Sustained transit speed, km/day: a surface group's ~16 knots, a
 *  submarine's ~12 submerged. */
export const SAIL_KM_PER_DAY: Partial<Record<UnitType, number>> = {
  CARRIER: 600,
  DESTROYER: 600,
  FRIGATE: 600,
  SUBMARINE: 450,
  AMPHIBIOUS: 500,
  AUXILIARY: 450,
};

/** The role matrix at sea — a MODELLING CHOICE, as on land: the force model
 *  decides how strong a navy is; these decide where each ship is strong.
 *    antiShip  fire against surface ships
 *    antiSub   fire against submarines it has found
 *    antiAir   what it puts up against aircraft and missiles over the fleet */
export const NAVAL_ROLE: Partial<Record<UnitType, { antiShip: number; antiSub: number; antiAir: number }>> = {
  CARRIER: { antiShip: 1.2, antiSub: 0.3, antiAir: 0.8 },
  DESTROYER: { antiShip: 1, antiSub: 0.6, antiAir: 1.2 },
  FRIGATE: { antiShip: 0.7, antiSub: 1.2, antiAir: 0.6 },
  SUBMARINE: { antiShip: 1.4, antiSub: 0.5, antiAir: 0 },
  AMPHIBIOUS: { antiShip: 0.1, antiSub: 0, antiAir: 0.3 },
  AUXILIARY: { antiShip: 0, antiSub: 0, antiAir: 0.1 },
};

/** Ships that can find a submarine: the anti-submarine escorts. A submarine
 *  in a sea cell with none of the enemy's is unseen — it fires, and nothing
 *  fires back at it. */
export const ASW = new Set<UnitType>(['FRIGATE', 'DESTROYER']);

export const NAVAL = {
  /** The same Lanchester rate as on land and in the air. */
  dailyLoss: 0.02,
  /** Below half, a ship is out of the fight and makes for port; below a
   *  tenth it is lost. */
  damagedAt: 0.5,
  sunkAt: 0.1,
  /** How many of the enemy's ships are given orders a day. */
  enemyOrdersPerDay: 6,
  /** A carrier or an amphibious ship with escorts around it is shot at less: each escort in the cell takes this share of the fire, down to a floor of half. */
  screenPerEscort: 0.12,
  screenFloor: 0.5,
  /** Idle in a port with a naval base of its own, a hull mends this many times as fast as on any other friendly ground (on top of config/combat RECOVERY.onBase). */
  yardMend: 2,
};

/** Amphibious landings (slice 7d). A brigade is carried from one of our
 *  coastal provinces to an enemy coast at a surface group's speed, and lands
 *  only where our warships hold the sea off the beach and the enemy's do
 *  not. An opposed landing is the hardest crossing there is: its first day
 *  is fought at GDD 18.1's river-crossing penalty, "−40%" attack — the
 *  nearest crossing the chapter prices. */
export const AMPHIBIOUS = {
  assaultPenalty: 0.4,
  /** Brigades a nation can have at sea in landings at once — its amphibious
   *  lift: three brigade slices, about a MEB, the largest force the US plans
   *  to put ashore in one wave. The same for the player and the AI. */
  lift: 3,
};

/** The AI's naval commander (slice 8d), weekly. It puts surface groups on
 *  the sea off the enemy's most valuable ports — sea control, which is also
 *  a blockade — keeps half its fleet back for its own waters, takes its
 *  carriers to within an air wing's reach of the enemy, and, against an
 *  enemy it cannot reach by land, lands brigades where its ships hold the
 *  sea. Three brigades a week: about the lift of one amphibious ready group
 *  and its follow-on shipping (a US ARG carries a ~2,200-strong MEU; three
 *  brigade slices is the order of a MEB, the largest force the US plans to
 *  put ashore in one wave). */
export const NAVAL_AI = {
  everyDays: 7,
  /** Hulls that sail together to hold one stretch of sea. */
  groupSize: 3,
  /** Of the surface fleet, at most this share goes forward. */
  maxShare: 0.5,
  /** Enemy ports it tries to hold the sea off, most valuable first. */
  maxStations: 6,
  /** Brigades put ashore a week: the lift (AMPHIBIOUS). */
  landPerWeek: AMPHIBIOUS.lift,
};
