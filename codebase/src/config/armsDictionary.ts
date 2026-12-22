/**
 * THE ARMS DICTIONARY (D3; docs/SPEC_ARMS.md). One table for what the arms track reads. A1: the four made stocks and the works that make them. A2: missile types
 * and the plants that make them. The other plants and how units age are added by their slices. Page: docs/ARMS_DICTIONARY.md (`node scripts/combat-dict.mjs`). Checks: scripts/check/armsChecks.ts.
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
  STEEL: { code: 'IND-01', makes: 10, burns: { METAL: 10, POWER: 4 } },
  ALLOY: { code: 'IND-02', makes: 8, burns: { METAL: 8, POWER: 6 } },
  CHIPS: { code: 'IND-03', makes: 4, burns: { RARE: 4, POWER: 2 } },
  BLAST: { code: 'IND-04', makes: 10, burns: { OIL: 3, POWER: 3 } },
};
export const WORKS_BY_CODE = new Map(MADE.map((id) => [WORKS[id].code, id]));

/** A country starts with one works of each kind for every step its output passes (dollars a year). The smallest have none and buy. */
export const START_WORKS = [0.25e12, 2e12, 8e12];
/** Zones that must stay free in a province after a starting works takes one. */
export const START_ROOM = 3;
/** Of each made stock: what every depot holds at the start, however small the country (a first base or two), and the least a depot can hold. */
export const MADE_DEPOT = { opening: 20, least: 300 };

/** The market price of what is made is the price of what goes into it, times this for the work. Ammunition is priced off its metal alone. */
export const WORK_MARKUP = 1.6;

/** Steel in the big things a state builds, on top of materials. The steelworks itself needs none, so nobody is locked out. */
export const STEEL_IN: Record<string, number> = {
  'MIL-03': 6, 'MIL-04': 3, 'MIL-06': 3, 'MIL-08': 5, 'IND-02': 4, 'IND-03': 3, 'IND-04': 4, 'IND-05': 6, 'IND-06': 8, 'PWR-02': 20, 'PWR-05': 12,
  'BASE-ACADEMY': 2, 'BASE-AIR': 5, 'BASE-NAVAL': 10,
};

/* ---- plants (A2 onward): each kind makes only its own kind of thing ------------------------------------------------- */

export type PlantKind = 'MISSILE' | 'AIRCRAFT';
/** `code`: its development. `tool`: turns and money to turn a line over to another design. `grow`: one more line, as a share of the plant's price, and the turns it takes. `most`: lines a plant can have. */
export const PLANTS: Record<PlantKind, { code: string; tool: { turns: number; cost: number }; grow: { share: number; turns: number }; most: number }> = {
  MISSILE: { code: 'IND-05', tool: { turns: 3, cost: 60e6 }, grow: { share: 0.6, turns: 6 }, most: 3 },
  AIRCRAFT: { code: 'IND-06', tool: { turns: 4, cost: 200e6 }, grow: { share: 0.6, turns: 8 }, most: 3 },
};
export const PLANT_BY_CODE = new Map((Object.keys(PLANTS) as PlantKind[]).map((k) => [PLANTS[k].code, k]));

/** A design: what one of it costs in money and goods, and how many one line makes a turn. `tech`: the research that opens it (config/research; its `gen` says who starts with it). */
export interface Design { name: string; kind: PlantKind; tech?: string; cost: number; needs: Bag; perTurn: number }

export type MissileId = 'SRBM' | 'CRUISE' | 'ANTI_SHIP' | 'MRBM' | 'FAST_CRUISE' | 'IRBM' | 'GLIDER';
/** `reach`: provinces from the launcher. `as`: how the defences meet it (combatDictionary AIR_WAR.shotChance). `land`, `ships`: what the warhead does there against the plain missile of its class (0: it cannot be aimed at
 *  them). `dodge`: the share of a defence's chance to stop it that it takes away. Classes: SPEC_ARMS section 3 (about 300, 1,000, 300, 1,500, 800, 3,000 and 2,000 km); the rest are our picks. */
export interface Missile extends Design { short: string; reach: number; as: 'BALLISTIC' | 'CRUISE'; land: number; ships: number; dodge: number }
const M = (m: Omit<Missile, 'kind'>): Missile => ({ ...m, kind: 'MISSILE' });
export const MISSILES: Record<MissileId, Missile> = {
  SRBM:        M({ name: 'Short-range ballistic missile',        short: 'Short ballistic',        reach: 2,  as: 'BALLISTIC', land: 1,   ships: 0,   dodge: 0,    cost: 3e6,  needs: { STEEL: 0.4, ALLOY: 0.3, CHIPS: 0.15, BLAST: 0.5 }, perTurn: 6 }),
  CRUISE:      M({ name: 'Cruise missile',                       short: 'Cruise',                 reach: 5,  as: 'CRUISE',    land: 1,   ships: 1,   dodge: 0,    cost: 2e6,  needs: { STEEL: 0.2, ALLOY: 0.4, CHIPS: 0.2, BLAST: 0.3 }, perTurn: 6 }),
  ANTI_SHIP:   M({ name: 'Anti-ship missile',                    short: 'Anti-ship',              reach: 2,  as: 'CRUISE',    land: 0,   ships: 1.6, dodge: 0.1,  tech: 'antiShip',       cost: 2e6,  needs: { STEEL: 0.2, ALLOY: 0.4, CHIPS: 0.3, BLAST: 0.3 }, perTurn: 6 }),
  MRBM:        M({ name: 'Medium-range ballistic missile',       short: 'Medium ballistic',       reach: 7,  as: 'BALLISTIC', land: 1.2, ships: 0,   dodge: 0.1,  tech: 'mediumMissiles', cost: 8e6,  needs: { STEEL: 0.6, ALLOY: 0.6, CHIPS: 0.3, BLAST: 1 }, perTurn: 4 }),
  FAST_CRUISE: M({ name: 'Supersonic cruise missile',            short: 'Supersonic cruise',      reach: 4,  as: 'CRUISE',    land: 1.1, ships: 1.3, dodge: 0.45, tech: 'fastCruise',     cost: 5e6,  needs: { STEEL: 0.3, ALLOY: 0.7, CHIPS: 0.5, BLAST: 0.5 }, perTurn: 4 }),
  IRBM:        M({ name: 'Intermediate-range ballistic missile', short: 'Long ballistic',         reach: 15, as: 'BALLISTIC', land: 1.4, ships: 0,   dodge: 0.2,  tech: 'longMissiles',   cost: 20e6, needs: { STEEL: 1, ALLOY: 1.2, CHIPS: 0.6, BLAST: 2 }, perTurn: 2 }),
  GLIDER:      M({ name: 'Hypersonic glider',                    short: 'Hypersonic glider',      reach: 10, as: 'BALLISTIC', land: 1.4, ships: 1.3, dodge: 0.6,  tech: 'gliders',        cost: 15e6, needs: { STEEL: 0.5, ALLOY: 1.5, CHIPS: 1, BLAST: 1, RARE: 0.5 }, perTurn: 2 }),
};
export const MISSILE_IDS = Object.keys(MISSILES) as MissileId[];
export const isMissileId = (id: string): id is MissileId => id in MISSILES;

/* ---- aircraft (A3): made one by one, and a full squadron of them is recruited with one button ----------------------- */

/** By the code of the model it becomes (config/models). Money: what one costs to buy new, to the nearest ten million or so (a modern multirole fighter $80M, a stealth fighter $100M, an attack helicopter $35M, a stealth bomber
 *  $700M). A turn: SPEC_ARMS 4 (fighters 1, bombers 0.4); helicopters and drones are simpler, the newest fighter harder. */
const A = (name: string, cost: number, perTurn: number, needs: Bag, tech?: string): Design => ({ name, kind: 'AIRCRAFT', tech, cost, needs, perTurn });
export const AIRCRAFT: Readonly<Record<string, Design>> = {
  'AIR-02': A('Multirole fighter',        80e6,  1,   { STEEL: 0.5, ALLOY: 2,   CHIPS: 1,   BLAST: 0.2, RARE: 0.3 }, 'multirole'),
  'AIR-03': A('Stealth fighter',          110e6, 1,   { STEEL: 0.5, ALLOY: 2.5, CHIPS: 1.6, BLAST: 0.2, RARE: 0.6 }, 'stealthFighter'),
  'ATK-01': A('Ground attack jet',        45e6,  1,   { STEEL: 1,   ALLOY: 1.5, CHIPS: 0.5, BLAST: 0.3, RARE: 0.1 }),
  'HEL-01': A('Attack helicopter',        35e6,  1.5, { STEEL: 0.5, ALLOY: 0.8, CHIPS: 0.5, BLAST: 0.2, RARE: 0.1 }),
  'BMB-02': A('Jet strategic bomber',     350e6, 0.4, { STEEL: 3,   ALLOY: 7,   CHIPS: 2.5, BLAST: 1,   RARE: 0.5 }, 'bombers'),
  'DRN-02': A('Loyal wingman',            25e6,  2,   { STEEL: 0.2, ALLOY: 0.9, CHIPS: 0.9, BLAST: 0.1, RARE: 0.2 }, 'wingmen'),
  'BMB-04': A('Stealth flying wing',      700e6, 0.4, { STEEL: 2,   ALLOY: 8,   CHIPS: 5,   BLAST: 1,   RARE: 1.5 }, 'stealthBomber'),
  'ATK-02': A('Sixth-generation fighter', 250e6, 0.6, { STEEL: 0.5, ALLOY: 3,   CHIPS: 3,   BLAST: 0.2, RARE: 1 },   'sixthGen'),
};
/** Everything a plant can make, by its id. */
export const DESIGNS: Readonly<Record<string, Design>> = { ...MISSILES, ...AIRCRAFT };
/** Whole units are recruited out of what was made: how many go into one (a squadron of eighteen), and the turns its people need before it stands. A resting plant has one unit's worth in store. */
export const UNIT_OF: Record<Exclude<PlantKind, 'MISSILE'>, { size: number; turns: number; word: string }> = { AIRCRAFT: { size: 18, turns: 2, word: 'squadron' } };
/** The design a model is, if it is made in a plant; and how many of it make one unit. */
export const unitOf = (code: string | undefined) => { const d = code === undefined ? undefined : DESIGNS[code]; return d && d.kind !== 'MISSILE' ? UNIT_OF[d.kind] : undefined; };

/* ---- the arms market (A4) ------------------------------------------------------------------------------------------- */

/** Weapons built to order for somebody else, and what they pay for ours. Margins are the deal desk's (config/dealsDictionary ORDER). */
export const ARMS_TRADE = {
  /** What a seller must think of a buyer before it builds a design of each tier for it (config/dealsDictionary GEN_TIER); a country the player deals with goes by the desk's closeness. */
  floor: [0, 0, 0, 20, 50],
  /** Designs no foreign maker sells to anybody. */
  kept: ['BMB-04', 'ATK-02', 'IRBM', 'GLIDER'] as readonly string[],
  /** Missiles handed over at a time; aircraft go by the squadron. */
  lot: 20,
  /** The turns promised, over what the lines need at full work; and the longest anybody waits for a first lot. */
  slack: 1.25, longest: 60,
  /** The share of its treasury a country spends on one order; the turns between its looks at the market; missiles are bought in once it holds less than this share of its opening stock. */
  purse: 0.4, every: 4, refill: 0.5,
  /** What an air force wears out and replaces: this share of its aircraft a year, a squadron at a time and no longer apart than `most` turns, by these kinds. Whoever has no plant of its own buys them. */
  renew: { year: 0.04, most: 260, mix: [['FIGHTER', 0.6], ['STRIKE', 0.85], ['HELICOPTER', 1]] as readonly (readonly ['FIGHTER' | 'STRIKE' | 'HELICOPTER', number])[] },
  /** Late: every so many turns it costs this, and after `over` turns the buyer walks away. The same patience for a buyer who cannot pay. */
  late: { every: 4, over: 13, regard: 1.5, trust: 2 },
  /** Walking out of an order, times the share still owed. */
  broken: { regard: 8, trust: 10, name: 4 },
  /** An order filled on time. */
  word: { regard: 2, trust: 3 },
  /** Used units: a year of service, and each generation behind the buyer's own army, take this much off; never below `least`. A unit on our list meets a buyer once in so many turns, on average. */
  used: { year: 0.03, gap: 0.12, least: 0.35, every: 3 },
} as const;

/** One province on the map, centre to centre, in the km the map is measured in. */
export const HOP_KM = 200;

/** What a country starts with. `split`: how the opening stock of each class (config/warfare STOCKS) is shared among the types it knows, the plain one taking the rest. `refill`: the share of that stock its plants can make in a
 *  turn (three years to fill it from nothing, as before there were plants), which says how many lines it opens with; `keep`: a line rests at this many when the opening stock was smaller. */
export const START_MISSILES = { split: { ANTI_SHIP: 0.15, FAST_CRUISE: 0.1, MRBM: 0.25, IRBM: 0.05 } as Partial<Record<MissileId, number>>, refill: 0.007, plants: 3, keep: 60 };

/** Aircraft plants at the start: one for each of these numbers of combat aircraft in service, where the economy has works to feed it. */
export const START_AIRCRAFT = [100, 700, 2000];

/** A silo fires a battery's salvo (config/air MISSILE), then is empty for `reload` turns. */
export const SILO = { code: 'MIL-03', reload: 1 };
