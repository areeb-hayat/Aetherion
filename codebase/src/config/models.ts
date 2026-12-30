/**
 * ============================================================================
 *  AETHERION — MODELS  (P-041: every asset-catalogue code is a unit or a munition)
 * ============================================================================
 *  A MODEL is what a unit is equipped with: the drawing's code (features/units3d,
 *  docs/assets/asset-catalogue.pdf) and its numbers. A unit's TYPE decides how
 *  it behaves (config/units, combat, air, naval); the model scales it: worth,
 *  price, build time, speed, range. A unit with no model is the plain one of its
 *  type (the starting order of battle), so nothing changes for it.
 *
 *  Figures are public, approximate, rounded: ranges and speeds after the named
 *  class of equipment (IISS, The Military Balance 2024; manufacturers' data).
 *  `power` (worth against the type's plain unit), the price premium and the
 *  upkeep share are MODELLING CHOICES.
 *
 *  speed: land km/day of march; air and missiles km/h; ships knots.
 *  range: km (combat radius, missile or air-defence reach, gun range; ships: endurance).
 */
import { UNIT_TYPES, type UnitType } from '@/config/units';

/** What a unit or a munition can hurt, in the player's words. */
export type Target = 'ground forces' | 'armour' | 'aircraft' | 'missiles' | 'ships' | 'submarines' | 'buildings' | 'satellites' | 'radar';

/** What a support unit does for the others around it. */
export type SupportRole = 'logistics' | 'engineer' | 'bridge' | 'command' | 'radar' | 'jam';

export interface ModelDef {
  code: string;
  name: string;
  type: UnitType;
  /** First year it can be raised. */
  year: number;
  /** Least military generation a nation needs (config/military, 2..5). */
  gen: number;
  /** A tech of config/research it needs as well. */
  tech?: string;
  /** Worth against the type's plain unit (scales its price too). */
  power: number;
  /** Price premium on top of worth. */
  cost: number;
  speed: number;
  range: number;
  role?: SupportRole;
  /** The munition it fires or drops (a MUN code). */
  munition?: string;
}

const m = (code: string, name: string, type: UnitType, year: number, gen: number, power: number, cost: number, speed: number, range: number, x: Partial<ModelDef> = {}): ModelDef =>
  ({ code, name, type, year, gen, power, cost, speed, range, ...x });

const bomb = { munition: 'MUN-01' }, cm = { munition: 'MUN-02' }, bm = { munition: 'MUN-03' }, torp = { munition: 'MUN-05' }, sam = { munition: 'MUN-06' };

export const MODELS: ModelDef[] = [
  // armour
  m('ARM-01', 'Cast-turret tank', 'ARMOURED', 2026, 2, 0.6, 0.8, 60, 2, { tech: 'castTanks' }),
  m('ARM-02', 'Main battle tank', 'ARMOURED', 2026, 3, 1, 1, 70, 3, { tech: 'battleTanks' }),
  m('ARM-03', 'Unmanned-turret tank', 'ARMOURED', 2028, 4.5, 1.3, 1.3, 75, 4, { tech: 'newTanks' }),
  m('ARM-04', 'Light tank', 'ARMOURED', 2026, 2.5, 0.6, 0.7, 90, 2, { tech: 'lightTanks' }),
  m('ARM-05', 'Heavy tank', 'ARMOURED', 2026, 4, 1.25, 1.2, 50, 3, { tech: 'heavyTanks' }),
  m('ARM-06', 'Tank destroyer', 'ARMOURED', 2026, 3, 0.7, 0.7, 75, 5, { tech: 'tankDestroyers' }),
  // fighters and strike
  m('AIR-04', 'Interceptor', 'FIGHTER', 2026, 3, 0.9, 0.8, 2600, 1000, { tech: 'interceptors' }),
  m('ATK-03', 'Stealth strike jet', 'STRIKE', 2026, 4.6, 1.3, 1.6, 1000, 900, { tech: 'stealthStrike', ...bomb }),
  m('ATK-04', 'Gunship', 'STRIKE', 2026, 4, 0.8, 1, 480, 700, { tech: 'gunships' }),
  m('AIR-02', 'Multirole fighter', 'FIGHTER', 2026, 3.5, 1, 1, 2100, 800, { tech: 'multirole', ...bomb }),
  m('AIR-03', 'Stealth fighter', 'FIGHTER', 2026, 4.5, 1.5, 1.4, 1900, 1100, { tech: 'stealthFighter', ...bomb }),
  m('ATK-01', 'Ground attack jet', 'STRIKE', 2026, 3, 0.8, 0.8, 800, 500, { tech: 'attackJets', ...bomb }),
  m('ATK-02', 'Sixth-generation fighter', 'FIGHTER', 2032, 4.8, 2, 1.8, 2400, 1500, { tech: 'sixthGen', ...cm }),
  // bombers
  m('BMB-02', 'Jet strategic bomber', 'BOMBER', 2026, 3, 1, 1, 900, 3000, { tech: 'bombers', ...cm }),
  m('BMB-04', 'Stealth flying wing', 'BOMBER', 2028, 4.8, 1.7, 1.8, 900, 4500, { tech: 'stealthBomber', ...cm }),
  // drones
  m('DRN-01', 'Attack drone', 'DRONE_STRIKE', 2026, 3, 1, 1, 300, 1000, { tech: 'attackDrones', ...cm }),
  m('DRN-03', 'Drone swarm', 'DRONE_STRIKE', 2027, 3.5, 0.8, 0.6, 200, 600, { tech: 'swarms' }),
  m('DRN-02', 'Loyal wingman', 'FIGHTER', 2029, 4.5, 0.6, 0.7, 1000, 900, { tech: 'wingmen', ...cm }),
  // helicopters
  m('HEL-01', 'Attack helicopter', 'HELICOPTER', 2026, 3, 1, 1, 280, 250, { tech: 'helicopters', ...cm }),
  // vehicles
  m('VEH-01', 'Infantry fighting vehicle', 'MECHANISED', 2026, 3, 1.15, 1.1, 90, 3, { tech: 'fightingVehicles' }),
  m('VEH-02', 'Wheeled carrier', 'MECHANISED', 2026, 3, 0.85, 0.85, 110, 2),
  // fires and air defence
  m('FIR-01', 'Towed howitzer', 'ARTILLERY', 2026, 2, 0.6, 0.6, 70, 40),
  m('FIR-02', 'Self-propelled gun', 'ARTILLERY', 2026, 3, 1, 1, 80, 60, { tech: 'mobileGuns' }),
  m('FIR-03', 'Missile launcher', 'CRUISE', 2026, 3.5, 1, 1, 70, 1000, { tech: 'cruiseMissiles', ...cm }),
  m('ADA-01', 'Rocket artillery', 'ARTILLERY', 2026, 3, 1.2, 1.2, 80, 90, { tech: 'rocketGuns' }),
  m('ADA-02', 'Medium-range air defence', 'SAM_MEDIUM', 2026, 3, 1, 1, 70, 70, { tech: 'airDefence', ...sam }),
  m('ADA-03', 'Long-range air defence', 'SAM_LONG', 2026, 3.5, 1, 1, 60, 150, { tech: 'longAirDefence', ...sam }),
  m('ADA-04', 'Ballistic missile launcher', 'BALLISTIC', 2026, 3, 1, 1, 60, 400, { tech: 'launchers', ...bm }),
  m('ADA-05', 'Coastal anti-ship battery', 'COASTAL', 2026, 3, 1, 1, 60, 300, { tech: 'launchers', ...cm }),
  // infantry
  m('INF-01', 'Rifle brigade', 'INFANTRY', 2026, 2, 1, 1, 100, 1),
  m('INF-02', 'Special forces', 'SPECIAL_FORCES', 2026, 3, 1, 1, 100, 1, { tech: 'specialForces' }),
  m('INF-03', 'Paratroopers', 'AIRBORNE', 2026, 2.5, 1, 1, 100, 1, { tech: 'paratroops' }),
  m('INF-04', 'Mortar brigade', 'ARTILLERY', 2026, 2, 0.4, 0.4, 100, 8),
  m('INF-05', 'Militia', 'INFANTRY', 2026, 2, 0.45, 0.25, 80, 1),
  m('INF-07', 'Motorised brigade', 'INFANTRY', 2026, 2.5, 1, 1.15, 200, 1, { tech: 'motorised' }),
  m('INF-08', 'Mountain brigade', 'INFANTRY', 2026, 3, 1, 1.1, 100, 1, { tech: 'mountainTroops' }),
  m('INF-09', 'Marines', 'INFANTRY', 2026, 3.5, 1.1, 1.3, 100, 1, { tech: 'marines' }),
  m('INF-10', 'Engineer brigade', 'INFANTRY', 2026, 2.5, 0.8, 1.2, 150, 1, { tech: 'engineers' }),
  // fleet
  m('NAV-12', 'Missile boat', 'FRIGATE', 2026, 2.5, 0.35, 0.5, 38, 1500, { tech: 'missileBoats', ...cm }),
  m('NAV-13', 'Cruiser', 'DESTROYER', 2026, 4.3, 1.6, 1.15, 30, 9000, { tech: 'cruisers', ...cm }),
  m('NAV-07', 'Landing ship', 'AMPHIBIOUS', 2026, 2.5, 0.35, 0.7, 20, 6000, { tech: 'landingShips' }),
  m('NAV-02', 'Missile destroyer', 'DESTROYER', 2026, 3.5, 1, 1, 30, 8000, { tech: 'destroyers', ...cm }),
  m('NAV-09', 'Helicopter carrier', 'CARRIER', 2026, 3, 0.4, 0.83, 22, 700, { tech: 'amphibious' }),
  m('NAV-10', 'Light carrier', 'CARRIER', 2026, 3, 0.65, 0.855, 28, 700, { tech: 'carriers', ...bomb }),
  m('NAV-03', 'Fleet carrier', 'CARRIER', 2026, 3.5, 1, 1, 30, 700, { tech: 'carriers', ...bomb }),
  m('NAV-11', 'Supercarrier', 'CARRIER', 2026, 4.3, 1.35, 1.07, 30, 700, { tech: 'superCarriers', ...bomb }),
  m('NAV-04', 'Corvette', 'FRIGATE', 2026, 2.5, 0.5, 0.45, 27, 4000, { tech: 'corvettes', ...cm }),
  m('NAV-05', 'Frigate', 'FRIGATE', 2026, 3, 1, 1, 28, 7000, { tech: 'frigates', ...cm }),
  m('NAV-06', 'Amphibious assault ship', 'AMPHIBIOUS', 2026, 3.5, 1, 1, 22, 9000, { tech: 'amphibious' }),
  m('SUB-01', 'Attack submarine', 'SUBMARINE', 2026, 3, 1, 1, 25, 10000, { tech: 'submarines', ...torp }),
  m('SUB-02', 'Ballistic missile submarine', 'SUBMARINE', 2026, 4, 1.5, 2, 25, 12000, { tech: 'missileSubs', ...torp }),
  // future forces
  m('FUT-01', 'Railgun tank', 'ARMOURED', 2034, 4.5, 1.8, 2, 70, 100, { tech: 'directedEnergy' }),
  m('FUT-03', 'Robot combat vehicle', 'MECHANISED', 2028, 4, 1.2, 1.1, 90, 3, { tech: 'drones' }),
  m('FUT-04', 'Powered-armour squad', 'SPECIAL_FORCES', 2036, 4.8, 2, 2.5, 110, 1, { tech: 'directedEnergy' }),
  m('FUT-05', 'Drone ship', 'FRIGATE', 2029, 4, 0.9, 0.7, 35, 8000, { tech: 'drones', ...cm }),
  m('FUT-06', 'Unmanned submarine', 'SUBMARINE', 2029, 4, 0.7, 0.6, 20, 8000, { tech: 'drones', ...torp }),
];

export interface MunitionDef {
  code: string;
  name: string;
  /** km/h, for the flight. */
  speed: number;
  /** km it flies after release. */
  range: number;
  /** One round, US dollars. */
  cost: number;
  year: number;
  attacks: Target[];
}

export const MUNITIONS: MunitionDef[] = [
  { code: 'MUN-01', name: 'Bomb', speed: 900, range: 25, cost: 40_000, year: 2026, attacks: ['ground forces', 'armour', 'buildings'] },
  { code: 'MUN-02', name: 'Cruise missile', speed: 900, range: 1000, cost: 2e6, year: 2026, attacks: ['ground forces', 'ships', 'buildings', 'radar'] },
  { code: 'MUN-03', name: 'Ballistic missile', speed: 7000, range: 600, cost: 5e6, year: 2026, attacks: ['ground forces', 'buildings'] },
  { code: 'MUN-04', name: 'Hypersonic glider', speed: 9000, range: 2000, cost: 15e6, year: 2028, attacks: ['ships', 'buildings', 'radar'] },
  { code: 'MUN-05', name: 'Torpedo', speed: 90, range: 50, cost: 4e6, year: 2026, attacks: ['ships', 'submarines'] },
  { code: 'MUN-06', name: 'Interceptor', speed: 5000, range: 150, cost: 4e6, year: 2026, attacks: ['aircraft', 'missiles'] },
];

/** What each type attacks and what it is good against — the same matrix the
 *  battles resolve with (config/combat ROLES, air AIR_ROLE, MISSILE intercept,
 *  naval NAVAL_ROLE); the check holds them together. */
export const ENGAGES: Record<UnitType, { attacks: Target[]; counters: string }> = {
  INFANTRY: { attacks: ['ground forces', 'armour'], counters: 'armour in towns, forest and mountains' },
  MECHANISED: { attacks: ['ground forces', 'armour'], counters: 'infantry in the open' },
  ARMOURED: { attacks: ['ground forces', 'armour'], counters: 'infantry and vehicles in the open' },
  ARTILLERY: { attacks: ['ground forces', 'armour', 'buildings'], counters: 'troops dug in' },
  AIRBORNE: { attacks: ['ground forces'], counters: 'an undefended rear' },
  SPECIAL_FORCES: { attacks: ['ground forces', 'buildings'], counters: 'depots, bridges and headquarters' },
  FIGHTER: { attacks: ['aircraft', 'ground forces'], counters: 'strike aircraft and bombers' },
  STRIKE: { attacks: ['ground forces', 'armour', 'buildings', 'ships'], counters: 'armour and air defences' },
  BOMBER: { attacks: ['ground forces', 'buildings'], counters: 'industry and dug-in troops' },
  HELICOPTER: { attacks: ['armour', 'ground forces'], counters: 'armour' },
  CARRIER: { attacks: ['aircraft', 'ships', 'ground forces', 'buildings'], counters: 'fleets and coasts far from home' },
  DESTROYER: { attacks: ['ships', 'submarines', 'aircraft', 'missiles'], counters: 'aircraft and missiles over a fleet' },
  FRIGATE: { attacks: ['ships', 'submarines'], counters: 'submarines' },
  SUBMARINE: { attacks: ['ships', 'submarines'], counters: 'ships with no escort' },
  AMPHIBIOUS: { attacks: [], counters: 'an undefended coast' },
  SAM_LONG: { attacks: ['aircraft', 'missiles'], counters: 'bombers and ballistic missiles' },
  SAM_MEDIUM: { attacks: ['aircraft', 'missiles'], counters: 'cruise missiles and drones' },
  BALLISTIC: { attacks: ['ground forces', 'buildings'], counters: 'targets behind thin air defence' },
  CRUISE: { attacks: ['ground forces', 'buildings'], counters: 'air bases and power plants' },
  COASTAL: { attacks: ['ships'], counters: 'blockades and landings' },
  DRONE_STRIKE: { attacks: ['ground forces', 'armour'], counters: 'armour without cover' },
};

/** How far a parachute brigade can be flown from its air base, and an aircraft with no radius of its own be moved, km. */
export const AIRLIFT_KM = 1500;

/** Running cost of a unit raised in the campaign, share of its price a year
 *  (the starting order of battle is paid for by the defence budget). */
export const UPKEEP_SHARE = 0.08;
/** A finished unit that waits to be placed costs this share of its keep: guards and a dry shed (docs/SPEC_CLEAR_PLAY.md 8). */
export const STORAGE_SHARE = 0.1;

/** What one plain unit of a kind costs to stand up in a country that pays its people least, US dollars: weapons, vehicles, first shells and training (our reading of
 *  public programme prices, rounded). A model's own worth and premium come on top (docs/SPEC_REALISM.md 4.3). */
export const UNIT_PRICE: Record<UnitType, number> = {
  INFANTRY: 0.95e9, MECHANISED: 1.2e9, ARMOURED: 1.5e9, ARTILLERY: 1.1e9, AIRBORNE: 1e9, SPECIAL_FORCES: 0.9e9, 
  FIGHTER: 1.5e9, STRIKE: 1e9, BOMBER: 6.3e9, HELICOPTER: 0.7e9, 
  CARRIER: 9e9, DESTROYER: 1.8e9, FRIGATE: 0.8e9, SUBMARINE: 2e9, AMPHIBIOUS: 1.5e9, 
  SAM_LONG: 0.9e9, SAM_MEDIUM: 0.2e9, BALLISTIC: 0.25e9, CRUISE: 0.2e9, COASTAL: 0.2e9,
  DRONE_STRIKE: 0.35e9, 
};
/** How much dearer the richest country pays than the poorest, over one: a brigade is mostly people, a warship is mostly steel that costs the same everywhere. At most three times as much, by the owner's word. */
export const WAGE_SPREAD: Record<'land' | 'air' | 'naval', number> = { land: 1.9, air: 0.4, naval: 0.15 };
/** What one weight of a country's very first ship, squadron or brigade is worth at the front, for hardware of the middle generation: the middle of what the world's own forces come to. */
export const FIRST_POWER: Record<'land' | 'air' | 'naval', number> = { land: 2.5, air: 5, naval: 3.3 };
/** Keeping a unit costs what this country's own army costs it, so soldiers and upkeep limit the rich; never more than this many times what the unit cost. */
export const KEEP_MOST = 8;

export const modelByCode = new Map(MODELS.map((x) => [x.code, x]));
/** The plain model of each type — what a unit with no model is equipped with. */
export const PLAIN: Partial<Record<UnitType, string>> = {
  INFANTRY: 'INF-01', MECHANISED: 'VEH-02', ARMOURED: 'ARM-02', ARTILLERY: 'FIR-02', AIRBORNE: 'INF-03', SPECIAL_FORCES: 'INF-02', 
  FIGHTER: 'AIR-02', STRIKE: 'ATK-01', BOMBER: 'BMB-02', HELICOPTER: 'HEL-01', 
  CARRIER: 'NAV-03', DESTROYER: 'NAV-02', FRIGATE: 'NAV-05', SUBMARINE: 'SUB-01', AMPHIBIOUS: 'NAV-06', 
  SAM_LONG: 'ADA-03', SAM_MEDIUM: 'ADA-02', BALLISTIC: 'ADA-04', CRUISE: 'FIR-03', COASTAL: 'ADA-05',
  DRONE_STRIKE: 'DRN-01', 
};

type Has = { type: UnitType; model?: string };
/** The code to draw for a unit. */
export const codeOf = (u: Has): string => u.model ?? PLAIN[u.type] ?? 'INF-01';
const chosen = (u: Has) => (u.model ? modelByCode.get(u.model) : undefined);
/** A unit's weight in its domain (config/units weight x its model's worth). */
export const weightOf = (u: Has): number => UNIT_TYPES[u.type].weight * (chosen(u)?.power ?? 1);
/** How much faster or slower than the type's plain unit it moves. */
export const paceOf = (u: Has): number => {
  const x = chosen(u);
  const plain = modelByCode.get(PLAIN[u.type] ?? '');
  return x && plain && plain.type === x.type && plain.speed > 0 ? x.speed / plain.speed : 1;
};
/** The model's reach against its type's plain unit. */
export const rangeFactor = (u: Has): number => {
  const x = chosen(u);
  const plain = modelByCode.get(PLAIN[u.type] ?? '');
  return x && plain && plain.type === x.type && plain.range > 0 ? x.range / plain.range : 1;
};
export const munitionOf = (u: Has): string | undefined => modelByCode.get(codeOf(u))?.munition;
