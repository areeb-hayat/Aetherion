/**
 * ============================================================================
 *  AETHERION — UNIT SPECS  (the dictionary: what every unit IS, in numbers)
 * ============================================================================
 *  One row per model that is still in the game. Each row says how tough it is, how far and how hard it hits, where it is raised and
 *  for how long, what it costs to keep standing, and how the ground treats it.
 *
 *  HEALTH (`hp`)        what one unit can take before it breaks. One rifle brigade = 1,000; a tank brigade 1,500; a destroyer 6,000;
 *                       a carrier 9,000. A squadron is its airframes and ground crew; a ship is its hull.
 *  REACH (`reach`)      km its weapons carry (the model's own `range` is how far it can operate from home: combat radius, endurance).
 *  DAMAGE (`dmg`)       hp it takes off an equal-sized target a combat day at full strength, by what it is shooting at. A zero is a
 *                       thing it cannot hurt. An equal rifle-brigade pair takes ~20 hp a day off each other (config/combat dailyLoss 2%).
 *  RAISED (`turns`)     weeks it takes to stand up; the place that raises it is the type's installation (config/installations).
 *  UPKEEP               `money`: share of the price, a year, paid weekly; `burn`: stock a turn, just for standing — fuel, ammunition
 *                       (training, spares, a stock on the shelf), food, materials, rare parts. A march burns oil by the kilometre (sim/marchFuel); otherwise orders cost nothing extra:
 *                       a sailing, a patrol burns what the unit burns anyway. Firing is the only thing that spends ammunition on top.
 *  GROUND (`mob`, `height`)  how it moves (the terrain axes `walk` / `drive` move it; aircraft and ships ignore the ground) and how
 *                       well it uses higher ground: a unit standing above the force that attacks it takes less damage.
 *
 *  Figures are public and approximate (IISS Military Balance 2024, manufacturers' data), scaled to the game's brigade / squadron /
 *  ship granularity. Every number is a MODELLING CHOICE; `scripts/check` holds the table to the rules in config/combat, config/models
 *  ENGAGES and config/stockpiles, so changing one cannot quietly break the others.
 *
 *  RETIRED: models cut from the roster (owner decision, 2026-12-21, with the silhouette library). They can no longer be raised, by the
 *  player or the AI; units of those types that a nation already fields keep working. They have no row here.
 */
import type { TerrainClass } from '@/config/combat';
import type { UnitType } from '@/config/units';
import { SPEED } from '@/config/combatDictionary';
import { jobOf } from '@/config/unitJobs';

export type Mobility = 'foot' | 'wheeled' | 'tracked' | 'rotor' | 'air' | 'drone' | 'ship' | 'sub';
export type Hits = 'soft' | 'armour' | 'air' | 'ship' | 'sub' | 'structure' | 'missile';

/** Stock a standing unit burns a turn, at full strength. Not every unit burns oil. */
export interface Upkeep {
  /** Share of the price, a year. */
  money: number;
  oil: number;
  ammo: number;
  food: number;
  metal: number;
  rare: number;
}

export interface UnitSpec {
  code: string;
  hp: number;
  reach: number;
  dmg: Partial<Record<Hits, number>>;
  turns: number;
  upkeep: Upkeep;
  mob: Mobility;
  /** 0..1: how much of the high ground's cover it gets (infantry dig in; aircraft do not care). */
  height: number;
  /** Zones it covers a turn (config/combatDictionary SPEED): the stack moves at its slowest. */
  speed: number;
}

/** Models cut from the roster: no longer raised. */
export const RETIRED = new Set<string>([]);

const D = (soft = 0, armour = 0, air = 0, ship = 0, sub = 0, structure = 0, missile = 0): UnitSpec['dmg'] => ({
  ...(soft ? { soft } : {}), ...(armour ? { armour } : {}), ...(air ? { air } : {}), ...(ship ? { ship } : {}),
  ...(sub ? { sub } : {}), ...(structure ? { structure } : {}), ...(missile ? { missile } : {}),
});
/** The rows below are weights from one kind to the next; TIMES turns them into real amounts a turn in peace: a tank brigade drills on 3,500 barrels, 70 t of food (4,000 people), 80 t of spares and 2 t of shells. */
/** Aircraft drink more than their row says beside a tank: a fighter wing trains on 6,000 barrels a turn. */
const FLYING = 2.5;
const TIMES = { oil: 10, ammo: 16, food: 0.25, metal: 0.15, rare: 1 };
const U = (money: number, oil: number, ammo: number, food: number, metal: number, rare: number): Upkeep => ({ money, oil: oil * TIMES.oil, ammo: ammo * TIMES.ammo, food: food * TIMES.food, metal: metal * TIMES.metal, rare: rare * TIMES.rare });
const S = (code: string, hp: number, reach: number, dmg: UnitSpec['dmg'], turns: number, upkeep: Upkeep, mob: Mobility, height: number): UnitSpec => ({ code, hp, reach, dmg, turns, upkeep: mob === 'air' || mob === 'rotor' ? { ...upkeep, oil: upkeep.oil * FLYING } : upkeep, mob, height, speed: SPEED[code] ?? 1 });

export const SPECS: UnitSpec[] = [
  /* -- land: infantry ---------------------------------------------------------------------------------------------- */
  //   code     hp   reach  dmg: soft, arm, air, ship, sub, str, msl     turns  upkeep: money oil ammo food metal rare   mob   height
  S('INF-01', 1000,  0.5, D(20, 4),                                   2, U(0.06, 0.00, 0.06, 0.35, 0.30, 0.00), 'foot', 1.0), // rifle brigade
  S('INF-05',  600,  0.4, D(11, 2),                                   1, U(0.03, 0.00, 0.02, 0.30, 0.15, 0.00), 'foot', 1.0), // militia
  S('INF-03',  800,  0.5, D(18),                                      3, U(0.08, 0.02, 0.05, 0.30, 0.30, 0.02), 'foot', 0.9), // paratroopers
  S('INF-02',  400,  0.8, D(10, 0, 0, 0, 0, 4),                       4, U(0.12, 0.02, 0.05, 0.25, 0.20, 0.05), 'foot', 1.0), // special forces
  S('INF-07',  900,  0.5, D(20, 6),                                   2, U(0.07, 0.10, 0.06, 0.35, 0.35, 0.00), 'wheeled', 0.8), // motorised brigade
  S('INF-08',  900,  0.5, D(20, 4),                                   3, U(0.07, 0.01, 0.06, 0.40, 0.30, 0.00), 'foot', 1.0), // mountain brigade
  S('INF-09', 1050,  0.6, D(24, 6),                                   4, U(0.09, 0.02, 0.07, 0.35, 0.35, 0.02), 'foot', 1.0), // marines
  S('INF-10',  700,  0.5, D(9, 2, 0, 0, 0, 10),                       3, U(0.08, 0.12, 0.03, 0.35, 0.50, 0.02), 'tracked', 0.6), // engineer brigade
  S('INF-04',  700,  8,   D(18, 4, 0, 0, 0, 4),                       2, U(0.05, 0.02, 0.11, 0.30, 0.35, 0.00), 'foot', 0.7), // mortar brigade
  S('FUT-04',  900,  1,   D(30, 0, 0, 0, 0, 8),                       6, U(0.16, 0.00, 0.06, 0.20, 0.50, 0.40), 'foot', 1.0), // powered-armour squad
  /* -- land: armour and vehicles ----------------------------------------------------------------------------------- */
  S('ARM-01', 1200,  2,   D(18, 25),                      3, U(0.08, 0.32, 0.11, 0.28, 0.50, 0.02), 'tracked', 0.45), // cast-turret tank
  S('ARM-02', 1500,  3,   D(28, 42),                      4, U(0.09, 0.35, 0.14, 0.28, 0.55, 0.04), 'tracked', 0.45), // main battle tank
  S('ARM-03', 1600,  4,   D(34, 54),                     5, U(0.10, 0.35, 0.15, 0.15, 0.60, 0.20), 'tracked', 0.45), // unmanned-turret tank
  S('ARM-04',  850,  2,   D(20, 16),                      3, U(0.07, 0.22, 0.09, 0.26, 0.40, 0.02), 'tracked', 0.55), // light tank
  S('ARM-05', 2200,  3,   D(36, 44, 0, 0, 0, 14),         5, U(0.12, 0.60, 0.18, 0.30, 0.80, 0.06), 'tracked', 0.40), // heavy tank
  S('ARM-06',  900,  5,   D(8, 64),                       3, U(0.08, 0.24, 0.12, 0.22, 0.40, 0.03), 'tracked', 0.60), // tank destroyer
  S('VEH-01', 1150,  3,   D(26, 22),                      3, U(0.08, 0.28, 0.10, 0.32, 0.45, 0.02), 'tracked', 0.50), // infantry fighting vehicle
  S('FUT-01', 1800, 60,   D(40, 80),                     8, U(0.14, 0.20, 0.24, 0.15, 0.60, 0.50), 'tracked', 0.45), // railgun tank
  S('VEH-02',  900,  2,   D(20, 12),                      3, U(0.07, 0.25, 0.07, 0.30, 0.40, 0.02), 'wheeled', 0.50), // wheeled carrier
  S('FUT-03', 1000,  3,   D(28, 26),                      5, U(0.10, 0.25, 0.11, 0.00, 0.45, 0.30), 'tracked', 0.50), // robot combat vehicle
  /* -- land: fires ------------------------------------------------------------------------------------------------- */
  S('FIR-01',  700, 30,   D(30, 12, 0, 0, 0, 18),                     2, U(0.05, 0.12, 0.19, 0.25, 0.45, 0.02), 'wheeled', 0.60), // towed howitzer
  S('FIR-02',  900, 40,   D(34, 16, 0, 0, 0, 22),                     3, U(0.07, 0.30, 0.24, 0.25, 0.50, 0.04), 'tracked', 0.60), // self-propelled gun
  S('ADA-01',  700, 80,   D(40, 18, 0, 0, 0, 26),                     3, U(0.08, 0.25, 0.29, 0.25, 0.50, 0.12), 'wheeled', 0.50), // rocket artillery
  /* -- air defence and missiles ------------------------------------------------------------------------------------ */
  S('ADA-04',  400, 400,  D(60, 0, 0, 0, 0, 80),                      6, U(0.08, 0.10, 0.30, 0.15, 0.40, 0.30), 'wheeled', 0.20), // ballistic missile launcher
  S('FIR-03',  400, 1000, D(40, 0, 0, 0, 0, 70),                      4, U(0.08, 0.10, 0.24, 0.15, 0.40, 0.30), 'wheeled', 0.20), // cruise missile launcher
  S('ADA-05',  450, 300,  D(0, 0, 0, 60),                             4, U(0.07, 0.10, 0.18, 0.15, 0.40, 0.20), 'wheeled', 0.30), // coastal anti-ship battery
  S('ADA-02',  400,  4,   D(0, 0, 12, 0, 0, 0, 8),                    3, U(0.07, 0.10, 0.10, 0.25, 0.30, 0.08), 'wheeled', 0.40), // medium-range air defence
  S('ADA-03',  500, 150,  D(0, 0, 40, 0, 0, 0, 30),                   5, U(0.09, 0.12, 0.14, 0.20, 0.40, 0.20), 'wheeled', 0.30), // long-range air defence
  /* -- aircraft ---------------------------------------------------------------------------------------------------- */
  S('AIR-02',  700, 100,  D(14, 0, 40),                               6, U(0.12, 0.25, 0.10, 0.15, 0.60, 0.15), 'air', 0), // multirole fighter
  S('AIR-03',  800, 120,  D(18, 0, 55),                               8, U(0.16, 0.27, 0.11, 0.15, 0.60, 0.35), 'air', 0), // stealth fighter
  S('AIR-04',  600, 130,  D(0, 0, 56),                                5, U(0.12, 0.28, 0.10, 0.15, 0.55, 0.12), 'air', 0), // interceptor
  S('ATK-03',  750, 180,  D(44, 40, 0, 26, 0, 40),                    8, U(0.17, 0.27, 0.18, 0.15, 0.60, 0.40), 'air', 0), // stealth strike jet
  S('ATK-04',  900,  20,  D(64, 24, 0, 0, 0, 20),                     5, U(0.12, 0.26, 0.24, 0.18, 0.50, 0.08), 'air', 0), // gunship
  S('ATK-02',  900, 200,  D(24, 0, 70),                              10, U(0.20, 0.30, 0.12, 0.15, 0.60, 0.50), 'air', 0), // sixth-generation fighter
  S('DRN-02',  350, 100,  D(8, 0, 28),                                5, U(0.10, 0.12, 0.07, 0.05, 0.30, 0.20), 'drone', 0), // loyal wingman
  S('DRN-01',  300,  60,  D(20, 30, 0, 6, 0, 10),                     3, U(0.08, 0.05, 0.10, 0.05, 0.25, 0.10), 'drone', 0), // attack drone
  S('DRN-03',  250,  40,  D(26, 22, 0, 8, 0, 24),                     2, U(0.06, 0.01, 0.12, 0.03, 0.20, 0.10), 'drone', 0), // drone swarm
  S('ATK-01',  800,  30,  D(36, 34, 0, 20, 0, 22),                    6, U(0.11, 0.22, 0.17, 0.15, 0.60, 0.15), 'air', 0), // ground attack jet
  S('BMB-02', 1000, 1000, D(50, 0, 0, 0, 0, 90),                      8, U(0.14, 0.50, 0.26, 0.20, 0.70, 0.20), 'air', 0), // jet strategic bomber
  S('BMB-04',  900, 1000, D(60, 0, 0, 0, 0, 110),                    12, U(0.20, 0.45, 0.29, 0.20, 0.70, 0.60), 'air', 0), // stealth flying wing
  S('HEL-01',  500,  8,   D(22, 38),                                  4, U(0.10, 0.18, 0.10, 0.15, 0.40, 0.10), 'rotor', 0), // attack helicopter
  /* -- ships ------------------------------------------------------------------------------------------------------- */
  S('NAV-02', 6000, 150,  D(0, 0, 35, 55, 12, 0, 35),                10, U(0.07, 0.45, 0.19, 0.30, 0.50, 0.15), 'ship', 0), // missile destroyer
  S('NAV-03', 9000, 700,  D(30, 0, 40, 40, 0, 40),                   20, U(0.06, 1.40, 0.36, 0.80, 1.00, 0.50), 'ship', 0), // aircraft carrier
  S('NAV-09', 5500, 700,  D(10, 0, 14, 12),                           12, U(0.06, 0.60, 0.10, 0.80, 0.50, 0.15), 'ship', 0), // helicopter carrier
  S('NAV-10', 7000, 700,  D(20, 0, 28, 28, 0, 26),                   16, U(0.06, 0.95, 0.24, 0.80, 0.75, 0.30), 'ship', 0), // light carrier
  S('NAV-11', 11000, 700, D(38, 0, 52, 52, 0, 52),                   24, U(0.06, 1.70, 0.46, 0.80, 1.25, 0.65), 'ship', 0), // supercarrier
  S('NAV-04', 1800, 100,  D(0, 0, 0, 20, 8),                          6, U(0.06, 0.22, 0.08, 0.20, 0.30, 0.05), 'ship', 0), // corvette
  S('NAV-12',  900, 100,  D(0, 0, 0, 30),                             4, U(0.05, 0.12, 0.08, 0.10, 0.20, 0.04), 'ship', 0), // missile boat
  S('NAV-13', 8000, 180,  D(0, 0, 55, 60, 10, 0, 60),                13, U(0.07, 0.60, 0.26, 0.35, 0.60, 0.20), 'ship', 0), // cruiser
  S('NAV-07', 2500,  10,  D(),                                        6, U(0.05, 0.25, 0.02, 0.40, 0.25, 0.02), 'ship', 0), // landing ship
  S('NAV-05', 3000, 130,  D(0, 0, 0, 30, 24),                         8, U(0.06, 0.30, 0.12, 0.25, 0.40, 0.10), 'ship', 0), // frigate
  S('FUT-05', 2800, 130,  D(0, 0, 0, 28, 12),                         8, U(0.07, 0.28, 0.12, 0.00, 0.40, 0.30), 'ship', 0), // drone ship
  S('NAV-06', 5000,  20,  D(),                                       10, U(0.06, 0.50, 0.04, 1.00, 0.40, 0.05), 'ship', 0), // amphibious assault ship
  S('SUB-01', 3500,  50,  D(0, 0, 0, 50, 45),                        12, U(0.08, 0.12, 0.10, 0.30, 0.50, 0.20), 'sub', 0), // attack submarine
  S('SUB-02', 5000,  50,  D(0, 0, 0, 30, 30),                        16, U(0.10, 0.00, 0.07, 0.30, 0.50, 0.30), 'sub', 0), // ballistic missile submarine (nuclear: no oil)
  S('FUT-06', 1200,  50,  D(0, 0, 0, 24, 20),                         8, U(0.07, 0.05, 0.05, 0.00, 0.30, 0.30), 'sub', 0), // unmanned submarine
];

export const SPEC_BY_CODE = new Map(SPECS.map((x) => [x.code, x]));
export const isRetired = (code: string): boolean => RETIRED.has(code);

/* -- terrain: how each way of moving fights on each kind of ground ----------------------------------------------------- */

/** Multiplier on a unit's own FIRE by the class of ground the battle is on. Only what config/combat's GDD rows do not already say (an
 *  armoured brigade in a city is 0.7 there, so ARMOURED is 1 here): wheeled and tracked infantry carriers lose room to manoeuvre in
 *  broken ground and towns, guns lose their firing positions and observers in mountains and jungle, rotor aircraft lose lift in thin
 *  air and in dust. All between 0.8 and 1.1 so no ground makes a unit worth nothing. */
export const FIGHT_ON: Record<Mobility, Record<TerrainClass, number>> = {
  foot: { OPEN: 1, MOUNTAIN: 1, JUNGLE: 1, DESERT: 0.95, URBAN: 1 },
  wheeled: { OPEN: 1, MOUNTAIN: 0.9, JUNGLE: 0.85, DESERT: 1, URBAN: 0.9 },
  tracked: { OPEN: 1, MOUNTAIN: 0.9, JUNGLE: 0.9, DESERT: 1, URBAN: 0.85 },
  rotor: { OPEN: 1, MOUNTAIN: 0.85, JUNGLE: 0.9, DESERT: 0.9, URBAN: 0.95 },
  air: { OPEN: 1, MOUNTAIN: 1, JUNGLE: 0.95, DESERT: 1, URBAN: 1 },
  drone: { OPEN: 1, MOUNTAIN: 0.95, JUNGLE: 0.9, DESERT: 1, URBAN: 1 },
  ship: { OPEN: 1, MOUNTAIN: 1, JUNGLE: 1, DESERT: 1, URBAN: 1 },
  sub: { OPEN: 1, MOUNTAIN: 1, JUNGLE: 1, DESERT: 1, URBAN: 1 },
};
/** Artillery is the exception to its vehicle's row: indirect fire needs a firing position and an observer, which mountains and
 *  jungle take away. Applied on top for ARTILLERY and the missile batteries that fire over the ground. */
export const FIRES_ON: Record<TerrainClass, number> = { OPEN: 1, MOUNTAIN: 0.9, JUNGLE: 0.9, DESERT: 1, URBAN: 0.95 };

/** The most a unit's damage taken falls when it stands a full height step above the force attacking it (config/terrain CREST).
 *  Our pick: the same size as the defender's fire bonus the same step already gives (0.3). */
export const HEIGHT_COVER = 0.3;

/** The type's reference row: the plain model's (config/models PLAIN), or the first of its type. */
const PLAIN_ROW: Partial<Record<UnitType, string>> = {
  INFANTRY: 'INF-01', MECHANISED: 'VEH-02', ARMOURED: 'ARM-02', ARTILLERY: 'FIR-02', AIRBORNE: 'INF-03', SPECIAL_FORCES: 'INF-02',
  FIGHTER: 'AIR-02', STRIKE: 'ATK-01', BOMBER: 'BMB-02', HELICOPTER: 'HEL-01',
  CARRIER: 'NAV-03', DESTROYER: 'NAV-02', FRIGATE: 'NAV-05', SUBMARINE: 'SUB-01', AMPHIBIOUS: 'NAV-06',
  BALLISTIC: 'ADA-04', CRUISE: 'FIR-03', COASTAL: 'ADA-05', SAM_MEDIUM: 'ADA-02', SAM_LONG: 'ADA-03',
};
export const specOf = (u: { type: UnitType; model?: string }): UnitSpec | undefined => SPEC_BY_CODE.get(u.model ?? '') ?? SPEC_BY_CODE.get(PLAIN_ROW[u.type] ?? '');

/** How a unit's fire changes on a class of ground (1 = not at all). ARMOURED's city penalty is in config/combat, so it is not doubled. */
export function fightOn(u: { type: UnitType; model?: string }, ground: TerrainClass): number {
  const s = specOf(u);
  if (!s) return 1;
  const own = (u.type === 'ARMOURED' && ground === 'URBAN' ? 1 : FIGHT_ON[s.mob][ground]) * (jobOf(u)?.on?.[ground] ?? 1);
  return u.type === 'ARTILLERY' ? own * FIRES_ON[ground] : own;
}

/** The share of damage a unit is spared by its height over its enemy: `step` 0..1 is how far above them the ground it holds is. */
export function coverFrom(u: { type: UnitType; model?: string }, step: number): number {
  const s = specOf(u);
  return s ? HEIGHT_COVER * s.height * Math.max(0, Math.min(1, step)) : 0;
}

/** What a standing unit costs a year in money, as a share of its price (the spec's, else the old flat share). */
export const upkeepShareOf = (code: string | undefined, fallback: number): number => (code ? SPEC_BY_CODE.get(code)?.upkeep.money : undefined) ?? fallback;
/** Weeks to raise this model (the spec's, else the type's). */
export const turnsOfModel = (code: string | undefined, fallback: number): number => (code ? SPEC_BY_CODE.get(code)?.turns : undefined) ?? fallback;

