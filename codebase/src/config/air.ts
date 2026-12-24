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
export type InfraTarget = 'POWER' | 'RAIL' | 'PORT' | 'RUNWAY';
export type StrikeTarget = 'UNITS' | 'AIRBASE' | 'AIR_DEFENCE' | 'SHIPS' | 'AUTO' | 'ARTILLERY' | 'ARMOUR' | InfraTarget;

export const MISSION_LABEL: Record<MissionKind, string> = {
  PATROL: 'Combat air patrol',
  STRIKE: 'Strike',
  ESCORT: 'Escort',
};
export const TARGET_LABEL: Record<StrikeTarget, string> = {
  UNITS: 'enemy brigades',
  AIRBASE: 'the air base',
  AIR_DEFENCE: 'air defences',
  SHIPS: 'warships',
  AUTO: 'everything there',
  ARTILLERY: 'their artillery',
  ARMOUR: 'their armour',
  POWER: 'the power grid',
  RAIL: 'the rail and roads',
  PORT: 'the port',
  RUNWAY: 'the runways',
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
  // Cratered runways are filled in days; fuel, shelters and towers take longer.
  RUNWAY: { repair: [3, 14], effect: 'no aircraft flies from the base' },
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
  // An AH-64's or Ka-52's ~250-450 km combat radius.
  HELICOPTER: 250,
  AEW: 800,
  // Tactical drones work within line of sight of their ground station, or a
  // relay: a TB2's ~150–300 km.
  DRONE_STRIKE: 300,
  DRONE_ISR: 300,
  // A carrier's air wing (slice 7d), flown from wherever the carrier is: an
  // F/A-18E's or Rafale M's ~700 km strike radius.
  CARRIER: 700,
};

/** Air-to-air refuelling: a squadron with a friendly tanker squadron within
 *  `reachKm` of its base flies `boost` times as far. */
export const TANKER = { boost: 1.5, reachKm: 3000, served: ['FIGHTER', 'STRIKE', 'BOMBER', 'AEW'] };

/** Missile reach, km: theatre ballistic missiles ~300–600 (Iskander-M ~500,
 *  DF-15 ~600, Fateh-110 ~300); ground-launched cruise ~700–1,500 (Kalibr,
 *  Babur, BrahMos-ER). */
export const MISSILE_RANGE_KM: Partial<Record<UnitType, number>> = {
  // ships with vertical launchers are missile silos at sea (our picks: a missile destroyer's land-attack cruise missiles, a frigate's shorter ones, a submarine's tube-launched ones)
  DESTROYER: 900, FRIGATE: 400, SUBMARINE: 1200,
  // the plain missile of each launcher (config/armsDictionary MISSILES: two provinces, five provinces); another type loaded goes as far as its own row says
  BALLISTIC: 400,
  CRUISE: 1000,
};

/** SAM engagement range, km: a Patriot or S-300 battery ~150 km; a
 *  short-range system (NASAMS, Pantsir) ~30 km. */
export const SAM_RANGE_KM: Partial<Record<UnitType, number>> = {
  SAM_LONG: 150,
  SAM_SHORT: 30,
};

/** SHIELD SITES: the air-defence batteries are no longer units but buildings in a map zone (store/shields). One development with three levels; the radius, the
 *  health, the money and the stock they burn are the rows of config/unitSpecs (ADA-02 guns and small, ADA-03 large); how well each stops each
 *  missile is config/combatDictionary AIR_WAR.shotChance, keyed by the tier's old battery type. The rest are our picks. */
export const SHIELD = {
  // `power`: what it does against a battery of its kind; guns hit half as often as the missiles that replace them
  guns: { code: 'MIL-04', name: 'Air defence site', type: 'SAM_SHORT', spec: 'ADA-02', km: 10, power: 0.5 },
  small: { code: 'MIL-07', name: 'Shield site', type: 'SAM_SHORT', spec: 'ADA-02', km: 30, power: 1 },
  large: { code: 'MIL-08', name: 'Large shield site', type: 'SAM_LONG', spec: 'ADA-03', km: 150, power: 1 },
  /** A hit leaves the site this shaken (share of its effectiveness lost), and the shock fades over this many days. */
  shock: 0.4, shockDays: 14,
  /** Share of full health it mends a turn (a week), when nothing has hit it for a turn. */
  healPerTurn: 0.08,
  /** At or below this share of health it is destroyed, and has to be rebuilt. */
  destroyedAt: 0.05,
  /** A computer-controlled nation holds about this many sites per trillion of output (at most `aiMaxSites`), large ones above `largeGdp`; it starts at most one a month. */
  aiSitesPerTrillion: 2, aiMaxSites: 6, largeGdp: 1e12,
} as const;

/** Coastal anti-ship missiles (Bastion, NMESIS, YJ-62 batteries): ~300 km. */
export const COASTAL_KM = 300;

/** What each type brings in each stage. A MODELLING CHOICE for the owner's
 *  role matrix (WAR_MODEL.md): fighters win the air and are poor against the
 *  ground; strike aircraft and bombers the reverse. */
export const AIR_ROLE: Partial<Record<UnitType, { airToAir: number; airToGround: number }>> = {
  FIGHTER: { airToAir: 1, airToGround: 0.3 },
  STRIKE: { airToAir: 0.3, airToGround: 1 },
  BOMBER: { airToAir: 0, airToGround: 1 },
  HELICOPTER: { airToAir: 0.1, airToGround: 0.7 },
  AEW: { airToAir: 0, airToGround: 0 },
  DRONE_STRIKE: { airToAir: 0, airToGround: 0.6 },
  // A carrier air wing is fighters and strike aircraft together.
  CARRIER: { airToAir: 0.6, airToGround: 0.8 },
  DRONE_ISR: { airToAir: 0, airToGround: 0 },
};

/** Missile batteries (slice 7a). A MODELLING CHOICE on the stock: the
 *  launchers are not what runs out, the missiles are. */
export const MISSILE = {
  /** Missiles in a battery's salvo — an Iskander brigade's 12 launchers. */
  salvo: 12,
  /** Salvos held at the start of a war, and the days to bring up the next. */
  stock: 10,
  reloadDays: 3,
  /** (What each air-defence site stops, and how many it can shoot at in a turn: config/combatDictionary AIR_WAR.) */
  /** No defence stops everything: the most of a salvo ever intercepted. */
  interceptCap: 0.9,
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
  /** A carrier's air wing fights as this many of its nation's average
   *  squadrons (~45 aircraft at 18 to a squadron) — between a Nimitz's ~44
   *  strike fighters and Vikramaditya's ~26 MiG-29Ks. Not the carrier's
   *  whole worth: most of what a carrier is worth is the ship. */
  carrierWingSquadrons: 2.5,
  /** Below this strength a squadron is withdrawn from flying until rebuilt. */
  groundAt: 0.3,
  /** Aircraft per squadron (config/units ORBAT.squadron) — what a share of
   *  strength lost is, counted in airframes for the records. */
};
