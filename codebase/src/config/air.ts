/**
 * ============================================================================
 *  AETHERION — AIR WAR  (WAR_MODEL slice 5)
 * ============================================================================
 *  Squadrons fly MISSIONS from their bases, within their combat radius.
 *
 *    PATROL   combat air patrol over a province: holds the air within its
 *             patrol radius against the enemy's strikes
 *    STRIKE   at a target in a province: enemy brigades, an air base (the
 *             squadrons parked on it), or air defences
 *    ESCORT   flies with our strikes on a target and fights their way in
 *
 *  A strike is a SEQUENCE, resolved once a day (sim/air):
 *    1  escorts against the defending fighters (patrols covering the target,
 *       and fighters scrambled from bases within reach, at reduced effect)
 *    2  the interceptors that survive fall on the strike aircraft
 *    3  every SAM battery in range fires on what is left
 *    4  what gets through hits the target
 *  Each stage is the land model's Lanchester step (config/combat), at the
 *  same ~2% a day between equals — the Battle of Britain's measured rate
 *  (the RAF lost ~1.3% of its fighter strength a day, July–October 1940).
 */
import type { UnitType } from '@/config/units';

export type MissionKind = 'PATROL' | 'STRIKE' | 'ESCORT';
export type InfraTarget = 'POWER' | 'RAIL' | 'PORT';
export type StrikeTarget = 'UNITS' | 'AIRBASE' | 'AIR_DEFENCE' | InfraTarget;

export const MISSION_LABEL: Record<MissionKind, string> = {
  PATROL: 'Combat air patrol',
  STRIKE: 'Strike',
  ESCORT: 'Escort',
};
export const TARGET_LABEL: Record<StrikeTarget, string> = {
  UNITS: 'enemy brigades',
  AIRBASE: 'the air base',
  AIR_DEFENCE: 'air defences',
  POWER: 'the power grid',
  RAIL: 'the rail and roads',
  PORT: 'the port',
};

/** GDD 18.3, "Infrastructure Damage & Decay Loop" — the three rows this
 *  simulation has a system for. Each knocks out what the chapter says, for
 *  the middle of the repair time it gives, and comes back whole after.
 *
 *  How much it takes: a province's infrastructure stands up to a strike as
 *  one average brigade of its owner would (its share of national land power)
 *  — a modelling choice; it falls when the damage reaches half. Struck again
 *  while down, the repair starts over.
 *
 *  ponytail: 18.3's refinery fire and semiconductor fab need refineries and
 *  fabs on the map, which the world data does not hold. */
export interface InfraDef {
  /** GDD 18.3's repair range, days, and the middle of it. */
  repair: [number, number];
  effect: string;
}
export const INFRA_TARGETS: Record<InfraTarget, InfraDef> = {
  // "All factories halt; IADS dark; hospitals halved."
  POWER: { repair: [30, 90], effect: 'factories halt and the air defences go dark' },
  // "Frontline supply cut 70%."
  RAIL: { repair: [15, 45], effect: 'supply through it falls 70% and marches slow to a crawl' },
  // "Maritime trade to zero."
  PORT: { repair: [60, 180], effect: 'maritime trade and naval basing stop' },
};
export const repairDays = (t: InfraTarget) => (INFRA_TARGETS[t].repair[0] + INFRA_TARGETS[t].repair[1]) / 2;
/** Damage at which it is knocked out. */
export const INFRA_FAILS_AT = 0.5;
/** "Frontline supply cut 70%": what is left of supply that has to pass a
 *  severed line. */
export const RAIL_SEVERED_SUPPLY = 0.3;

/** Combat radius, km — how far from its base a squadron can fight and come
 *  home. Mid-range figures for each role: an F-16's ~550 km to an F-35's
 *  ~1,100 for fighters; a strike aircraft carrying bombs a little less; the
 *  long-range bombers (Tu-22M3 ~2,400, H-6K ~3,000, B-1/B-52 far more) at
 *  the lower end of theirs. */
export const RADIUS_KM: Partial<Record<UnitType, number>> = {
  FIGHTER: 800,
  STRIKE: 700,
  BOMBER: 3000,
  AEW: 800,
};

/** SAM engagement range, km: a Patriot or S-300 battery ~150 km; a
 *  short-range system (NASAMS, Pantsir) ~30 km. */
export const SAM_RANGE_KM: Partial<Record<UnitType, number>> = {
  SAM_LONG: 150,
  SAM_SHORT: 30,
};

/** What each type brings in each stage. A MODELLING CHOICE for the owner's
 *  role matrix (WAR_MODEL.md): fighters win the air and are poor against the
 *  ground; strike aircraft and bombers the reverse. */
export const AIR_ROLE: Partial<Record<UnitType, { airToAir: number; airToGround: number }>> = {
  FIGHTER: { airToAir: 1, airToGround: 0.3 },
  STRIKE: { airToAir: 0.3, airToGround: 1 },
  BOMBER: { airToAir: 0, airToGround: 1 },
  AEW: { airToAir: 0, airToGround: 0 },
};

export const AIR = {
  /** Strength lost a day by each of two equal forces in any stage. */
  dailyLoss: 0.02,
  /** A combat air patrol holds the air this far from its station: what an
   *  AEW-cued interception reaches from a patrol line in the time a strike
   *  takes to cross it. */
  patrolRadiusKm: 300,
  /** Fighters scrambled from the ground arrive late and piecemeal: half the
   *  effect of the same fighters already on patrol. */
  scrambleEffect: 0.5,
  /** An AEW squadron within its radius makes every one of its side's
   *  fighters engaged there this much more effective — it sees the fight
   *  first. */
  aewBonus: 0.25,
  /** Below this strength a squadron is withdrawn from flying until rebuilt. */
  groundAt: 0.3,
  /** Aircraft per squadron (config/units ORBAT.squadron) — what a share of
   *  strength lost is, counted in airframes for the records. */
};
