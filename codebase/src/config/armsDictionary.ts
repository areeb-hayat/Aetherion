/**
 * THE ARMS DICTIONARY (D3; docs/SPEC_ARMS.md). One table for what the arms track reads. A1: the four made stocks and the works that make them. A2: missile types
 * and the plants that make them. A3: aircraft. A5: ships, vehicles and what the infantry carries. How units age is added by A6. Page: docs/ARMS_DICTIONARY.md (`node scripts/combat-dict.mjs`). Checks: scripts/check/armsChecks.ts.
 *
 * Time is turns. A unit of a stock is what the works below make a few of a turn; it stands for nothing else.
 * What civil industry makes and uses of steel, aluminium, electronics and chemicals never passes through the state's depot: only what the works on the map make does.
 */
import type { Bag } from './stockpiles';

export type MadeStock = 'STEEL' | 'ALLOY' | 'CHIPS' | 'BLAST';
export const MADE: readonly MadeStock[] = ['STEEL', 'ALLOY', 'CHIPS', 'BLAST'];
const made: ReadonlySet<string> = new Set(MADE);
export const isMade = (id: string): id is MadeStock => made.has(id);

/** What one works makes a turn, and burns for it. Short of anything it burns, it makes that much less. Electronics are the dearest to make and the most wanted. */
export const WORKS: Record<MadeStock, { code: string; makes: number; burns: Bag }> = {
  STEEL: { code: 'IND-01', makes: 10, burns: { METAL: 1.6, POWER: 0.8 } },
  ALLOY: { code: 'IND-02', makes: 4, burns: { POWER: 0.2 } },
  CHIPS: { code: 'IND-03', makes: 4, burns: { RARE: 4, POWER: 0.2 } },
  BLAST: { code: 'IND-04', makes: 10, burns: { OIL: 0.1, POWER: 0.05 } },
};
export const WORKS_BY_CODE = new Map(MADE.map((id) => [WORKS[id].code, id]));

/** A country starts with one works of each kind for every step its output passes (dollars a year). The smallest have none and buy. */
export const START_WORKS = [0.25e12, 2e12, 8e12];
/** Zones that must stay free in a province after a starting works takes one. */
export const START_ROOM = 2;
/** Of each made stock: what every depot holds at the start, however small the country (a first base or two), and the least a depot can hold. */
export const MADE_DEPOT = { opening: 20, least: 300 };

/** The market price of what is made is the price of what goes into it, times this for the work. Ammunition is priced off its metal alone. */
export const WORK_MARKUP = 1.6;

/** Steel in the big things a state builds, on top of materials. The steelworks itself needs none, so nobody is locked out. */
export const STEEL_IN: Record<string, number> = {
  'MIL-03': 6, 'MIL-06': 3, 'MIL-08': 5, 'MIL-10': 2, 'MIL-11': 6, 'IND-02': 4, 'IND-03': 3, 'IND-04': 4, 'IND-05': 6, 'IND-06': 8, 'IND-07': 15, 'IND-08': 8, 'PWR-02': 20, 'PWR-05': 12,
  'BASE-ACADEMY': 2, 'BASE-AIR': 5, 'BASE-NAVAL': 10,
};

/* ---- plants (A2 onward): each kind makes only its own kind of thing ------------------------------------------------- */

export type PlantKind = 'MISSILE' | 'AIRCRAFT' | 'SHIP' | 'VEHICLE' | 'ARMS';
/** `code`: its development. `tool`: turns and money to turn a line over to another design. `grow`: one more line, as a share of the plant's price, and the turns it takes. `most`: lines a plant can have. */
export const PLANTS: Record<PlantKind, { code: string; tool: { turns: number; cost: number }; grow: { share: number; turns: number }; most: number }> = {
  MISSILE: { code: 'IND-05', tool: { turns: 3, cost: 60e6 }, grow: { share: 0.6, turns: 6 }, most: 3 },
  AIRCRAFT: { code: 'IND-06', tool: { turns: 4, cost: 200e6 }, grow: { share: 0.6, turns: 8 }, most: 3 },
  SHIP: { code: 'IND-07', tool: { turns: 4, cost: 200e6 }, grow: { share: 0.6, turns: 10 }, most: 3 },
  VEHICLE: { code: 'IND-08', tool: { turns: 3, cost: 100e6 }, grow: { share: 0.6, turns: 6 }, most: 3 },
  // the ammunition factory grows into the arms plant: it opens with no line, and its first one is what turns it into one; its ammunition goes on as before
  ARMS: { code: 'MIL-06', tool: { turns: 2, cost: 30e6 }, grow: { share: 0.5, turns: 4 }, most: 2 },
};
/** What a factory works out for itself (docs/SPEC_LIVING_MAP.md, owner 2026-12-24): every arms technology, and the kind of factory that finds it out. The rest is the country's own research (config/research). */
export const STUDIED_AT: Readonly<Record<string, PlantKind>> = {
  shortMissiles: 'MISSILE', cruiseMissiles: 'MISSILE', airDefence: 'MISSILE', longAirDefence: 'MISSILE', attackJets: 'AIRCRAFT', helicopters: 'AIRCRAFT', castTanks: 'VEHICLE', corvettes: 'SHIP',
  antiShip: 'MISSILE', mediumMissiles: 'MISSILE', fastCruise: 'MISSILE', longMissiles: 'MISSILE', gliders: 'MISSILE',
  multirole: 'AIRCRAFT', bombers: 'AIRCRAFT', stealthFighter: 'AIRCRAFT', stealthBomber: 'AIRCRAFT', wingmen: 'AIRCRAFT', sixthGen: 'AIRCRAFT', interceptors: 'AIRCRAFT', stealthStrike: 'AIRCRAFT', gunships: 'AIRCRAFT', attackDrones: 'AIRCRAFT', swarms: 'AIRCRAFT',
  frigates: 'SHIP', destroyers: 'SHIP', amphibious: 'SHIP', navalReactors: 'SHIP', submarines: 'SHIP', carriers: 'SHIP', superCarriers: 'SHIP', missileSubs: 'SHIP', missileBoats: 'SHIP', cruisers: 'SHIP', landingShips: 'SHIP',
  battleTanks: 'VEHICLE', newTanks: 'VEHICLE', mobileGuns: 'VEHICLE', rocketGuns: 'VEHICLE', lightTanks: 'VEHICLE', heavyTanks: 'VEHICLE', tankDestroyers: 'VEHICLE', fightingVehicles: 'VEHICLE', launchers: 'MISSILE',
  modernRifles: 'ARMS', bodyArmour: 'ARMS', squadDrones: 'ARMS', smartRifles: 'ARMS',
};
/** Working a design out, in one factory: dollars for each point of its size (config/research `cost`); turns that go with the root of it (a rifle ten, a stealth fighter forty-three); the prototypes built and broken on the way, in the goods of the first design it opens. A licence costs `licence` of doing it ourselves and takes `learn` of the time. What the others put into it is `purse` of a week's defence money. */
export const STUDY = { point: 20e6, turns: 1.1, least: 6, prototypes: { MISSILE: 10, AIRCRAFT: 6, SHIP: 0.5, VEHICLE: 20, ARMS: 10 } as Record<PlantKind, number>, licence: 0.6, learn: 0.4, purse: 0.12, slowest: 0.2 };
/** Working something out costs every country the same share of what it takes in, at most, and never more than the work is worth. The poorer a country is beside the price of the work, the longer it takes: from `quick` of the usual turns to `slow`
 *  of them, so that the poorest need three times as long as the richest. `bend`: how fast that grows (measured: a middling country needs about the usual turns). */
export const STUDY_PACE = { share: 0.08, quick: 0.6, slow: 1.8, bend: 0.25 };
/** The one word for each kind of factory. */
export const PLANT_BY_CODE = new Map((Object.keys(PLANTS) as PlantKind[]).map((k) => [PLANTS[k].code, k]));

/** A design: what one of it costs in money and goods, and how many one line makes a turn. `tech`: the research that opens it (config/research; its `gen` says who starts with it). */
/** `size`: how many make one unit, where it is not what its kind has (UNIT_OF). */
export interface Design { name: string; kind: PlantKind; tech?: string; cost: number; needs: Bag; perTurn: number; size?: number }

export type MissileId = 'SRBM' | 'CRUISE' | 'ANTI_SHIP' | 'MRBM' | 'FAST_CRUISE' | 'IRBM' | 'GLIDER';
/** `reach`: provinces from the launcher. `as`: how the defences meet it (combatDictionary AIR_WAR.shotChance). `land`, `ships`: what the warhead does there against the plain missile of its class (0: it cannot be aimed at
 *  them). `dodge`: the share of a defence's chance to stop it that it takes away. Classes: SPEC_ARMS section 3 (about 300, 1,000, 300, 1,500, 800, 3,000 and 2,000 km); the rest are our picks. */
export interface Missile extends Design { short: string; reach: number; as: 'BALLISTIC' | 'CRUISE'; land: number; ships: number; dodge: number }
const M = (m: Omit<Missile, 'kind'>): Missile => ({ ...m, kind: 'MISSILE' });
export const MISSILES: Record<MissileId, Missile> = {
  SRBM:        M({ name: 'Short-range ballistic missile',        short: 'Short ballistic',        reach: 2,  as: 'BALLISTIC', land: 1,   ships: 0,   dodge: 0, tech: 'shortMissiles',    cost: 3e6,  needs: { STEEL: 0.4, ALLOY: 0.3, CHIPS: 0.15, BLAST: 0.5 }, perTurn: 6 }),
  CRUISE:      M({ name: 'Cruise missile',                       short: 'Cruise',                 reach: 5,  as: 'CRUISE',    land: 1,   ships: 1,   dodge: 0, tech: 'cruiseMissiles',    cost: 2e6,  needs: { STEEL: 0.2, ALLOY: 0.4, CHIPS: 0.2, BLAST: 0.3 }, perTurn: 6 }),
  ANTI_SHIP:   M({ name: 'Anti-ship missile',                    short: 'Anti-ship',              reach: 2,  as: 'CRUISE',    land: 0,   ships: 1.6, dodge: 0.1,  tech: 'antiShip',       cost: 2e6,  needs: { STEEL: 0.2, ALLOY: 0.4, CHIPS: 0.3, BLAST: 0.3 }, perTurn: 6 }),
  MRBM:        M({ name: 'Medium-range ballistic missile',       short: 'Medium ballistic',       reach: 7,  as: 'BALLISTIC', land: 1.2, ships: 0,   dodge: 0.1,  tech: 'mediumMissiles', cost: 8e6,  needs: { STEEL: 0.6, ALLOY: 0.6, CHIPS: 0.3, BLAST: 1 }, perTurn: 4 }),
  FAST_CRUISE: M({ name: 'Supersonic cruise missile',            short: 'Supersonic cruise',      reach: 4,  as: 'CRUISE',    land: 1.1, ships: 1.3, dodge: 0.45, tech: 'fastCruise',     cost: 5e6,  needs: { STEEL: 0.3, ALLOY: 0.7, CHIPS: 0.5, BLAST: 0.5 }, perTurn: 4 }),
  IRBM:        M({ name: 'Intermediate-range ballistic missile', short: 'Long ballistic',         reach: 15, as: 'BALLISTIC', land: 1.4, ships: 0,   dodge: 0.2,  tech: 'longMissiles',   cost: 20e6, needs: { STEEL: 1, ALLOY: 1.2, CHIPS: 0.6, BLAST: 2 }, perTurn: 2 }),
  GLIDER:      M({ name: 'Hypersonic glider',                    short: 'Hypersonic glider',      reach: 10, as: 'BALLISTIC', land: 1.4, ships: 1.3, dodge: 0.6,  tech: 'gliders',        cost: 15e6, needs: { STEEL: 0.5, ALLOY: 1.5, CHIPS: 1, BLAST: 1, RARE: 0.5 }, perTurn: 2 }),
};
/** What stops them: made in the same factories, kept with the missiles (store/warfare), spent by every air defence that shoots. */
export const INTERCEPTOR = 'INTERCEPTOR';
const INTERCEPT: Design = { name: 'Interceptor missile', kind: 'MISSILE', tech: 'airDefence', cost: 1.5e6, needs: { STEEL: 0.1, ALLOY: 0.2, CHIPS: 0.25, BLAST: 0.1 }, perTurn: 12 };
export const MISSILE_IDS = Object.keys(MISSILES) as MissileId[];
export const isMissileId = (id: string): id is MissileId => id in MISSILES;

/* ---- aircraft (A3): made one by one, and a full squadron of them is recruited with one button ----------------------- */

/** By the code of the model it becomes (config/models). Money: what one costs to buy new, to the nearest ten million or so (a modern multirole fighter $80M, a stealth fighter $100M, an attack helicopter $35M, a stealth bomber
 *  $700M). A turn: SPEC_ARMS 4 (fighters 1, bombers 0.4); helicopters and drones are simpler, the newest fighter harder. */
const A = (name: string, cost: number, perTurn: number, needs: Bag, tech?: string): Design => ({ name, kind: 'AIRCRAFT', tech, cost, needs, perTurn });
export const AIRCRAFT: Readonly<Record<string, Design>> = {
  'AIR-02': A('Multirole fighter',        80e6,  1,   { STEEL: 0.5, ALLOY: 2,   CHIPS: 1,   BLAST: 0.2, RARE: 0.3 }, 'multirole'),
  'AIR-03': A('Stealth fighter',          110e6, 1,   { STEEL: 0.5, ALLOY: 2.5, CHIPS: 1.6, BLAST: 0.2, RARE: 0.6 }, 'stealthFighter'),
  'ATK-01': A('Ground attack jet',        45e6,  1,   { STEEL: 1,   ALLOY: 1.5, CHIPS: 0.5, BLAST: 0.3, RARE: 0.1 }, 'attackJets'),
  'AIR-04': A('Interceptor',              60e6,  1.2, { STEEL: 0.6, ALLOY: 1.8, CHIPS: 0.8, BLAST: 0.2, RARE: 0.2 }, 'interceptors'),
  'ATK-03': A('Stealth strike jet',       130e6, 0.9, { STEEL: 0.6, ALLOY: 2.6, CHIPS: 1.5, BLAST: 0.3, RARE: 0.6 }, 'stealthStrike'),
  'ATK-04': { ...A('Gunship',             90e6,  0.6, { STEEL: 2,   ALLOY: 3,   CHIPS: 0.8, BLAST: 0.8, RARE: 0.1 }, 'gunships'), size: 9 },
  'DRN-01': A('Attack drone',             12e6,  3,   { STEEL: 0.1, ALLOY: 0.5, CHIPS: 0.5, BLAST: 0.1, RARE: 0.1 }, 'attackDrones'),
  'DRN-03': { ...A('Drone swarm',         6e6,   4,   { STEEL: 0.2, ALLOY: 0.3, CHIPS: 0.6, BLAST: 0.4, RARE: 0.05 }, 'swarms'), size: 18 },
  'HEL-01': A('Attack helicopter',        35e6,  1.5, { STEEL: 0.5, ALLOY: 0.8, CHIPS: 0.5, BLAST: 0.2, RARE: 0.1 }, 'helicopters'),
  'BMB-02': A('Jet strategic bomber',     350e6, 0.4, { STEEL: 3,   ALLOY: 7,   CHIPS: 2.5, BLAST: 1,   RARE: 0.5 }, 'bombers'),
  'DRN-02': A('Loyal wingman',            25e6,  2,   { STEEL: 0.2, ALLOY: 0.9, CHIPS: 0.9, BLAST: 0.1, RARE: 0.2 }, 'wingmen'),
  'BMB-04': A('Stealth flying wing',      700e6, 0.4, { STEEL: 2,   ALLOY: 8,   CHIPS: 5,   BLAST: 1,   RARE: 1.5 }, 'stealthBomber'),
  'ATK-02': A('Sixth-generation fighter', 250e6, 0.6, { STEEL: 0.5, ALLOY: 3,   CHIPS: 3,   BLAST: 0.2, RARE: 1 },   'sixthGen'),
};
/* ---- ships, vehicles and what the infantry carries (A5) ------------------------------------------------------------- */

/** One hull is one unit. A turn: SPEC_ARMS 4 (a frigate every 6 turns, a destroyer every 10, a carrier every 40, a submarine every 12); the rest follow from their size. Money: what one costs new in life, rounded. */
const N = (name: string, cost: number, turns: number, needs: Bag, tech?: string): Design => ({ name, kind: 'SHIP', tech, cost, needs, perTurn: 1 / turns });
export const SHIPS: Readonly<Record<string, Design>> = {
  'NAV-04': N('Corvette',                    0.35e9, 4,  { STEEL: 12,  ALLOY: 2,  CHIPS: 2,  BLAST: 1 }, 'corvettes'),
  'NAV-05': N('Frigate',                     0.8e9,  6,  { STEEL: 30,  ALLOY: 4,  CHIPS: 5,  BLAST: 2,  RARE: 1 }, 'frigates'),
  'NAV-12': N('Missile boat',                0.12e9, 2,  { STEEL: 4,   ALLOY: 2,  CHIPS: 2,  BLAST: 1 }, 'missileBoats'),
  'NAV-13': N('Cruiser',                     3e9,    14, { STEEL: 90,  ALLOY: 12, CHIPS: 18, BLAST: 8,  RARE: 5 }, 'cruisers'),
  'NAV-07': N('Landing ship',                0.4e9,  5,  { STEEL: 30,  ALLOY: 2,  CHIPS: 1,  BLAST: 0.5 }, 'landingShips'),
  'NAV-02': N('Missile destroyer',           1.8e9,  10, { STEEL: 60,  ALLOY: 8,  CHIPS: 12, BLAST: 5,  RARE: 3 }, 'destroyers'),
  'NAV-06': N('Amphibious assault ship',     1.5e9,  14, { STEEL: 90,  ALLOY: 6,  CHIPS: 5,  BLAST: 1 }, 'amphibious'),
  'NAV-09': N('Helicopter carrier',          3e9,    22, { STEEL: 150, ALLOY: 10, CHIPS: 12, BLAST: 2,  RARE: 2 }, 'amphibious'),
  'NAV-10': N('Light carrier',               5e9,    30, { STEEL: 220, ALLOY: 18, CHIPS: 24, BLAST: 5,  RARE: 5 }, 'carriers'),
  'NAV-03': N('Fleet carrier',               9e9,    40, { STEEL: 350, ALLOY: 30, CHIPS: 40, BLAST: 10, RARE: 8, URANIUM: 40 }, 'carriers'),
  'NAV-11': N('Supercarrier',                13e9,   52, { STEEL: 480, ALLOY: 45, CHIPS: 60, BLAST: 14, RARE: 12, URANIUM: 60 }, 'superCarriers'),
  'SUB-01': N('Attack submarine',            2e9,    12, { STEEL: 50,  ALLOY: 4,  CHIPS: 10, BLAST: 3,  RARE: 4 }, 'submarines'),
  'SUB-02': N('Ballistic missile submarine', 5e9,    20, { STEEL: 110, ALLOY: 8,  CHIPS: 16, BLAST: 8,  RARE: 6, URANIUM: 15 }, 'missileSubs'),
  'FUT-05': N('Drone ship',                  0.4e9,  5,  { STEEL: 18,  ALLOY: 4,  CHIPS: 9,  BLAST: 1,  RARE: 2 }, 'drones'),
  'FUT-06': N('Unmanned submarine',          0.25e9, 6,  { STEEL: 14,  ALLOY: 2,  CHIPS: 9,  BLAST: 1,  RARE: 2 }, 'drones'),
};
/** Ninety of a kind to a brigade; guns and rocket launchers fifty-four. A turn: SPEC_ARMS 4 (tanks 4, guns 5). */
const V = (name: string, cost: number, perTurn: number, needs: Bag, tech?: string, size?: number): Design => ({ name, kind: 'VEHICLE', tech, cost, needs, perTurn, size });
export const VEHICLES: Readonly<Record<string, Design>> = {
  'ARM-01': V('Cast-turret tank',     3e6,   6, { STEEL: 0.8, CHIPS: 0.02, BLAST: 0.05 }, 'castTanks'),
  'ARM-02': V('Main battle tank',     8e6,   4, { STEEL: 1.2, ALLOY: 0.1, CHIPS: 0.15, BLAST: 0.1, RARE: 0.02 }, 'battleTanks'),
  'ARM-03': V('Unmanned-turret tank', 14e6,  4, { STEEL: 1.2, ALLOY: 0.2, CHIPS: 0.35, BLAST: 0.1, RARE: 0.05 }, 'newTanks'),
  'ARM-04': V('Light tank',           4.5e6, 6, { STEEL: 0.6, ALLOY: 0.2, CHIPS: 0.1, BLAST: 0.05, RARE: 0.01 }, 'lightTanks'),
  'ARM-05': V('Heavy tank',           13e6,  2, { STEEL: 2, ALLOY: 0.2, CHIPS: 0.15, BLAST: 0.15, RARE: 0.03 }, 'heavyTanks'),
  'ARM-06': V('Tank destroyer',       5e6,   5, { STEEL: 0.6, ALLOY: 0.1, CHIPS: 0.2, BLAST: 0.15, RARE: 0.02 }, 'tankDestroyers'),
  'VEH-01': V('Infantry fighting vehicle', 5.5e6, 5, { STEEL: 0.7, ALLOY: 0.15, CHIPS: 0.1, BLAST: 0.05 }, 'fightingVehicles'),
  'INF-07': V('Army lorry',           0.25e6, 40, { STEEL: 0.05 }, 'motorised', 360),
  'INF-10': V('Bridge layer',         4e6,   6, { STEEL: 0.8, ALLOY: 0.2, CHIPS: 0.03, BLAST: 0.05 }, 'engineers', 54),
  'FUT-01': V('Railgun tank',         30e6,  3, { STEEL: 1.4, ALLOY: 0.4, CHIPS: 0.9, RARE: 0.3 }, 'directedEnergy'),
  'VEH-02': V('Wheeled carrier',      3.5e6, 7, { STEEL: 0.4, ALLOY: 0.15, CHIPS: 0.05, BLAST: 0.02 }),
  'FUT-03': V('Robot combat vehicle', 8e6,   6, { STEEL: 0.4, ALLOY: 0.2, CHIPS: 0.4, BLAST: 0.05, RARE: 0.1 }, 'drones'),
  'FIR-01': V('Towed howitzer',       2.5e6, 8, { STEEL: 0.4, CHIPS: 0.01, BLAST: 0.1 }, undefined, 54),
  'FIR-02': V('Self-propelled gun',   8e6,   5, { STEEL: 0.8, ALLOY: 0.1, CHIPS: 0.1, BLAST: 0.2 }, 'mobileGuns', 54),
  'ADA-01': V('Rocket artillery',     9e6,   5, { STEEL: 0.5, ALLOY: 0.2, CHIPS: 0.2, BLAST: 0.4 }, 'rocketGuns', 54),
};
/** The launchers of a missile battery, made where their missiles are made. The first needs nothing found out. */
const L = (name: string, cost: number, perTurn: number, needs: Bag, tech?: string): Design => ({ name, kind: 'MISSILE', tech, cost, needs, perTurn, size: 18 });
export const LAUNCHERS: Readonly<Record<string, Design>> = {
  'FIR-03': L('Missile launcher',           6e6,  3, { STEEL: 0.4, ALLOY: 0.2, CHIPS: 0.4 }, 'cruiseMissiles'),
  'ADA-04': L('Ballistic missile launcher', 8e6,  3, { STEEL: 0.6, ALLOY: 0.2, CHIPS: 0.3 }, 'launchers'),
  'ADA-05': L('Coastal anti-ship battery',  6e6,  3, { STEEL: 0.4, ALLOY: 0.2, CHIPS: 0.5 }, 'launchers'),
  'ADA-02': L('Medium-range air defence',   7e6,  3, { STEEL: 0.4, ALLOY: 0.2, CHIPS: 0.5 }, 'airDefence'),
  'ADA-03': L('Long-range air defence',     20e6, 2, { STEEL: 0.6, ALLOY: 0.3, CHIPS: 1 }, 'longAirDefence'),
};
/** What the infantry carries, made by the company's worth (a hundred soldiers): forty give a brigade its new weapons. In a battle on land `fire` adds to all a brigade does, `armour` to what it does to tanks, `guard` comes
 *  off what it loses. `over`: it takes the place of an older one. Our picks. */
export interface Kit extends Design { fire: number; armour: number; guard: number; over?: string }
const K = (name: string, cost: number, perTurn: number, needs: Bag, gives: Partial<Pick<Kit, 'fire' | 'armour' | 'guard' | 'over'>>, tech?: string): Kit => ({ name, kind: 'ARMS', tech, cost, needs, perTurn, fire: 0, armour: 0, guard: 0, ...gives });
export const KITS: Readonly<Record<string, Kit>> = {
  RIFLES:       K('Modern rifles',      0.4e6, 10, { STEEL: 0.1, ALLOY: 0.05 },                          { fire: 0.06 }, 'modernRifles'),
  SMART_RIFLES: K('Smart-sight rifles', 1.5e6, 8,  { STEEL: 0.1, ALLOY: 0.05, CHIPS: 0.2 },              { fire: 0.14, over: 'RIFLES' }, 'smartRifles'),
  ANTI_TANK:    K('Anti-tank weapons',  3e6,   8,  { STEEL: 0.05, ALLOY: 0.1, CHIPS: 0.15, BLAST: 0.3 }, { armour: 0.4 }),
  BODY_ARMOUR:  K('Body armour',        0.5e6, 10, { STEEL: 0.05, ALLOY: 0.15 },                         { guard: 0.1 }, 'bodyArmour'),
  SQUAD_DRONES: K('Squad drones',       2e6,   8,  { ALLOY: 0.05, CHIPS: 0.25, BLAST: 0.1, RARE: 0.05 }, { fire: 0.1, armour: 0.15 }, 'squadDrones'),
};
export const isKit = (design: string): boolean => design in KITS;
/** What the picked troops and the mortars cannot be raised without: only militia and rifle brigades are raised for money alone (owner, SPEC_ARMS 10.5). Company sets again, but for the mortars. */
const G = (name: string, cost: number, perTurn: number, needs: Bag, size: number, tech?: string): Design => ({ name, kind: 'ARMS', tech, cost, needs, perTurn, size });
export const GEAR: Readonly<Record<string, Design>> = {
  'INF-04': G('Heavy mortar',       0.2e6, 12, { STEEL: 0.1, BLAST: 0.05 }, 72),
  'INF-03': G('Parachute kit',      1e6,   8,  { ALLOY: 0.1, CHIPS: 0.05, BLAST: 0.05 }, 40, 'paratroops'),
  'INF-08': G('Mountain kit',       0.7e6, 8,  { ALLOY: 0.12, CHIPS: 0.03, BLAST: 0.05 }, 40, 'mountainTroops'),
  'INF-09': G('Marine kit',         2e6,   6,  { STEEL: 0.2, ALLOY: 0.15, CHIPS: 0.08, BLAST: 0.08 }, 40, 'marines'),
  'INF-02': G('Special forces kit', 5e6,   4,  { ALLOY: 0.1, CHIPS: 0.3, BLAST: 0.05, RARE: 0.1 }, 20, 'specialForces'),
  'FUT-04': G('Powered armour',     25e6,  2,  { STEEL: 0.2, ALLOY: 0.6, CHIPS: 1.2, RARE: 0.4 }, 40, 'directedEnergy'),
};
/** Who can carry it. */
export const CARRIES_KIT: readonly string[] = ['INFANTRY', 'AIRBORNE', 'SPECIAL_FORCES'];
/** What a brigade's kit is worth in a battle. */
export const kitOf = (kit: readonly string[] | undefined): { fire: number; armour: number; guard: number } => {
  const o = { fire: 0, armour: 0, guard: 0 };
  for (const k of kit ?? []) { const x = KITS[k]; if (x) { o.fire += x.fire; o.armour += x.armour; o.guard += x.guard; } }
  return o;
};

/** Everything a plant can make, by its id. */
export const DESIGNS: Readonly<Record<string, Design>> = { ...MISSILES, [INTERCEPTOR]: INTERCEPT, ...AIRCRAFT, ...SHIPS, ...VEHICLES, ...LAUNCHERS, ...KITS, ...GEAR };
/** Whole units are recruited out of what was made: how many go into one (a squadron of eighteen), and the turns its people need before it stands. A resting plant has one unit's worth in store. */
export interface Batch { size: number; turns: number; word: string; ask: string }
export const UNIT_OF: Record<Exclude<PlantKind, 'MISSILE'>, Batch> = {
  AIRCRAFT: { size: 18, turns: 1, word: 'squadron', ask: 'Recruit a squadron' }, SHIP: { size: 1, turns: 1, word: 'crew', ask: 'Recruit a crew' },
  VEHICLE: { size: 90, turns: 1, word: 'brigade', ask: 'Recruit a brigade' }, ARMS: { size: 40, turns: 0, word: 'brigade', ask: 'Give them to a brigade' },
};
const BATTERY: Batch = { size: 18, turns: 1, word: 'battery', ask: 'Recruit a battery' };
/** How a design is counted into units: by its kind, unless its own row says otherwise. Missiles are only ever counted. */
const BATCH = new Map(Object.entries(DESIGNS).flatMap(([id, d]): [string, Batch][] => (d.kind === 'MISSILE' && !(id in LAUNCHERS) ? [] : [[id, { ...(id in LAUNCHERS ? BATTERY : UNIT_OF[id in GEAR || d.kind === 'MISSILE' ? 'VEHICLE' : d.kind]), ...(d.size ? { size: d.size } : {}) }]])));
export const batchOf = (design: string | undefined): Batch | undefined => (design === undefined ? undefined : BATCH.get(design));
/** Missiles leave the factory by the salvo. */
export const SALVO = 10;
/** What leaves a factory at once: a whole unit's worth, or a salvo. */
export const loadOf = (design: string): number => BATCH.get(design)?.size ?? SALVO;
/** The design a model is, if it is made in a plant; and how many of it make one unit. */
export const unitOf = (code: string | undefined): Batch | undefined => (code === undefined || isKit(code) ? undefined : BATCH.get(code));

/** The factory board (docs/SPEC_CLEAR_PLAY.md 8): where each design hangs, column and row. What leads to what is drawn from config/research. `tech`: a thing to find out that is no weapon itself. */
export const BOARD: Readonly<Record<PlantKind, Readonly<Record<string, readonly [number, number]>>>> = {
  AIRCRAFT: { 'ATK-01': [0, 0], 'AIR-02': [0, 1], 'HEL-01': [0, 2], 'BMB-02': [1, 0], 'AIR-03': [1, 1], 'DRN-02': [2, 3], 'BMB-04': [2, 0], 'ATK-02': [2, 1], 'ATK-04': [3, 0], 'ATK-03': [3, 1], 'AIR-04': [1, 2], 'DRN-01': [0, 3], 'DRN-03': [1, 3] },
  VEHICLE: { 'ARM-01': [0, 0], 'ARM-02': [1, 0], 'ARM-03': [2, 0], 'FUT-01': [3, 0], 'VEH-02': [0, 1], 'FUT-03': [1, 1], 'FIR-01': [0, 2], 'FIR-02': [1, 2], 'ADA-01': [2, 2], 'VEH-01': [2, 1], 'INF-07': [3, 1], 'INF-10': [3, 2], 'ARM-04': [0, 3], 'ARM-06': [1, 3], 'ARM-05': [2, 3] },
  SHIP: { 'NAV-04': [0, 0], 'NAV-05': [1, 0], 'NAV-02': [2, 0], 'NAV-10': [3, 0], 'NAV-11': [4, 0], 'NAV-06': [2, 1], 'NAV-03': [3, 1], 'FUT-05': [0, 2], navalReactors: [2, 2], 'SUB-01': [3, 2], 'SUB-02': [4, 2], 'FUT-06': [0, 3], 'NAV-09': [2, 3], 'NAV-12': [1, 1], 'NAV-13': [3, 3], 'NAV-07': [1, 3] },
  MISSILE: { 'FIR-03': [0, 0], CRUISE: [1, 0], FAST_CRUISE: [2, 0], GLIDER: [3, 0], 'ADA-04': [0, 1], SRBM: [1, 1], MRBM: [2, 1], IRBM: [3, 1], 'ADA-05': [0, 2], ANTI_SHIP: [1, 2], INTERCEPTOR: [2, 2], 'ADA-02': [0, 3], 'ADA-03': [1, 3] },
  ARMS: { ANTI_TANK: [0, 0], SQUAD_DRONES: [1, 0], 'INF-02': [2, 0], 'FUT-04': [3, 0], RIFLES: [0, 1], SMART_RIFLES: [1, 1], 'INF-03': [2, 1], BODY_ARMOUR: [0, 2], 'INF-04': [1, 2], 'INF-08': [2, 2], 'INF-09': [3, 1] },
};

/** "multirole fighters", "a company's worth of rifles", and "18 multirole fighters". */
export const designWord = (n: number, design: string): string => {
  const s = DESIGNS[design].name.toLowerCase();
  if (isKit(design)) return `company set${n === 1 ? '' : 's'} of ${s}`;
  return n === 1 ? s : s.endsWith('man') ? `${s.slice(0, -2)}en` : s === 'rocket artillery' ? 'rocket launchers' : s === 'powered armour' ? 'suits of powered armour' : s === 'army lorry' ? 'army lorries' : s === 'coastal anti-ship battery' ? 'coastal missile launchers' : `${s}s`;
};
export const pieces = (n: number, design: string): string => `${n.toLocaleString('en-US')} ${designWord(n, design)}`;

/* ---- the arms market (A4) ------------------------------------------------------------------------------------------- */

/** Weapons built to order for somebody else, and what they pay for ours. Margins are the deal desk's (config/dealsDictionary ORDER). */
export const ARMS_TRADE = {
  /** What a seller must think of a buyer before it builds a design of each tier for it (config/dealsDictionary GEN_TIER); a country the player deals with goes by the desk's closeness. */
  floor: [0, 0, 0, 20, 50],
  /** Designs no foreign maker sells to anybody. */
  kept: ['BMB-04', 'ATK-02', 'IRBM', 'GLIDER', 'NAV-03', 'NAV-11', 'SUB-02'] as readonly string[],
  /** Missiles handed over at a time; aircraft go by the squadron. */
  lot: 20,
  /** The turns promised, over what the lines need at full work; and the longest anybody waits for a first lot. */
  slack: 1.25, longest: 60,
  /** The share of the price that is paid at signing; the rest comes by the turn while it is being made. */
  first: 1 / 3,
  /** The share of its treasury a country spends on one order; the turns between its looks at the market; missiles are bought in once it holds less than this share of its opening stock. */
  purse: 0.4, every: 4, refill: 0.5,
  /** What a force wears out and replaces: this share a year, a unit at a time and no longer apart than `most` turns, by these kinds. Whoever has no plant of its own buys them. */
  renew: {
    AIRCRAFT: { year: 0.04, most: 260, mix: [['FIGHTER', 0.6], ['STRIKE', 0.8], ['HELICOPTER', 0.9], ['DRONE_STRIKE', 1]] },
    // warships by the hull, and of an army's brigades the half that rides or fires (A5)
    SHIP: { year: 0.025, most: 260, mix: [['FRIGATE', 0.75], ['SUBMARINE', 1]] },
    VEHICLE: { year: 0.02, most: 260, mix: [['ARMOURED', 0.5], ['MECHANISED', 0.75], ['ARTILLERY', 1]] },
  } as Record<'AIRCRAFT' | 'SHIP' | 'VEHICLE', { year: number; most: number; mix: readonly (readonly [string, number])[] }>,
  /** Late: every so many turns it costs this, and after `over` turns the buyer walks away. The same patience for a buyer who cannot pay. */
  late: { every: 4, over: 13, regard: 1.5, trust: 2 },
  /** Walking out of an order, times the share still owed. */
  broken: { regard: 8, trust: 10, name: 4 },
  /** An order filled on time. */
  word: { regard: 2, trust: 3 },
  /** Used units: a year of service, and each generation behind the buyer's own army, take this much off; never below `least`. A unit on our list meets a buyer once in so many turns, on average. */
  used: { year: 0.03, gap: 0.12, least: 0.35, every: 3 },
  /** Prices follow the queue: each order in the world that waits for a maker of its kind, past one, adds this share; an empty order book takes some off. */
  need: { each: 0.05, least: -0.08, most: 0.3 },
  /** A new design: for so many turns countries come to ask for it, this many in all; and an army wants a new design once it is this much stronger than its best of the kind. */
  fresh: { turns: 8, most: 4, better: 1.2 },
  /** No country spends more than this share of a year's economy on one order it looks for. */
  share: 0.005,
} as const;

/** One province on the map, centre to centre, in the km the map is measured in. */
export const HOP_KM = 200;

/** What a country starts with. `split`: how the opening stock of each class (config/warfare STOCKS) is shared among the types it knows, the plain one taking the rest. `refill`: the share of that stock its plants can make in a
 *  turn (three years to fill it from nothing, as before there were plants), which says how many lines it opens with; `keep`: a line rests at this many when the opening stock was smaller. */
export const START_MISSILES = { split: { ANTI_SHIP: 0.15, FAST_CRUISE: 0.1, MRBM: 0.25, IRBM: 0.05 } as Partial<Record<MissileId, number>>, refill: 0.007, plants: 3, keep: 60 };

/** Aircraft plants at the start: one for each of these numbers of combat aircraft in service, where the economy has works to feed it. */
export const START_AIRCRAFT = [100, 700, 2000];

/** The same by warships and submarines for shipyards, by brigades for vehicle plants. */
/** Universities by what a country makes a year, an academy for whoever keeps so many brigades, and data centres where the knowledge is there already. */
export const START_SCIENCE = { universities: [0.15e12, 1.2e12, 5e12, 15e12], academy: 10, computing: [3e12, 15e12] } as const;
export const START_YARDS = [8, 45, 130];
/** Countries with a nuclear power station on the grid (the world as it is at the end of 2025), and how many stand on our map: one, or more for the big fleets. */
export const START_STATIONS: Readonly<Record<string, number>> = {
  USA: 3, FRA: 3, CHN: 3, RUS: 3, KOR: 2, IND: 2, CAN: 2, JPN: 2, UKR: 2, GBR: 2, ESP: 1, SWE: 1, CZE: 1, PAK: 1, FIN: 1, BEL: 1, SVK: 1, HUN: 1, BGR: 1, CHE: 1, ARG: 1, BRA: 1, MEX: 1, ROU: 1, ZAF: 1, IRN: 1, ARE: 1, BLR: 1, SVN: 1, NLD: 1, ARM: 1,
};
export const START_VEHICLES = [12, 60, 160];

/** The others' industry (A6): turns between two steps of it, the money they keep for each they spend on it, the provinces they try, and how short of a made stock the plants go before a works is built. */
export const AI_ARMS = { every: 26, purse: 3, tries: 12, short: 0.25 };

/** A silo fires a battery's salvo (config/air MISSILE), then is empty for `reload` turns. */
export const SILO = { code: 'MIL-03', reload: 1 };
