/**
 * The resources a nation stocks, spends and trades. Each is a basket of the map's deposits (config/resourceCatalog.json).
 * Deposits in no basket (gold, gems, cotton, phosphate) give money and the one thing only they do (config/ores). The raw ones and ammunition fit in one row of the top bar; the four made ones (config/armsDictionary)
 * are on the trade screen.
 */
import { WORKS, WORK_MARKUP, type MadeStock } from './armsDictionary';

export type StockId = 'OIL' | 'POWER' | 'FOOD' | 'METAL' | 'RARE' | 'URANIUM' | 'AMMO' | MadeStock;

/** One turn is one week of the campaign clock. */
export const TURN_DAYS = 7;

/** An amount of each: a price, a stock, a flow. */
export type Bag = Partial<Record<StockId, number>>;

export const STOCK_IDS: readonly StockId[] = ['OIL', 'POWER', 'FOOD', 'METAL', 'RARE', 'URANIUM', 'AMMO', 'STEEL', 'ALLOY', 'CHIPS', 'BLAST'];
/** The stocks on the top bar. */
export const BAR_STOCKS: readonly StockId[] = STOCK_IDS.slice(0, 7);

export const STOCKS: Record<StockId, { label: string; from: string[]; use: string }> = {
  OIL: { label: 'Oil', from: ['oil'], use: 'Moving armies, flying, sailing, industry' },
  POWER: { label: 'Gas and coal', from: ['gas', 'coal'], use: 'Power for provinces and factories' },
  FOOD: { label: 'Food', from: ['wheat', 'rice', 'maize', 'livestock', 'fish', 'sugar', 'coffee', 'cocoa', 'tea'], use: 'Feeding people and troops' },
  METAL: { label: 'Materials', from: ['iron', 'copper', 'bauxite', 'nickel', 'zinc', 'tin', 'timber', 'rubber'], use: 'Building, equipment and spares' },
  RARE: { label: 'Rare materials', from: ['rare_earths', 'lithium', 'cobalt', 'titanium'], use: 'Electronics, aircraft and missiles' },
  URANIUM: { label: 'Uranium', from: ['uranium'], use: 'Nuclear power, carriers and warheads' },
  AMMO: { label: 'Ammunition', from: [], use: 'Attacks, air strikes, missiles and bombardment' },
  STEEL: { label: 'Steel', from: [], use: 'Bases, plants, silos, ships and tanks' },
  ALLOY: { label: 'Aluminium', from: [], use: 'Aircraft and missiles' },
  CHIPS: { label: 'Electronics', from: [], use: 'Guided weapons, radar and modern aircraft' },
  BLAST: { label: 'Explosives', from: [], use: 'Missiles, shells and ammunition' },
};

/** What is made and not mined, by what goes into one unit of it: its price follows (store/stockTrade). */
export const MADE_OF: Partial<Record<StockId, Bag>> = {
  AMMO: { METAL: 0.002, POWER: 0.001 },
  ...Object.fromEntries(Object.entries(WORKS).map(([id, w]) => [id, Object.fromEntries(Object.entries(w.burns).map(([k, v]) => [k, (v! / w.makes) * WORK_MARKUP]))])),
};

/* ============================================================================
 *  THE MAKING AND BURNING OF STOCK  (sim/stockpiles, store/stockpiles)
 * ============================================================================
 *  A turn is one week. Each turn a nation MAKES stock from the deposits in the provinces it controls (STOCKS[id].from, one deposit
 *  point = one unit a turn), and BURNS it: its provinces and industry by population and GDP, its armed forces by their budget. What
 *  is left goes to the nation's depot, to a cap; what is short is bought on the open market while the world has any to sell and the
 *  nation's ports and partners are open to it, and bites when it is not (the shortage rules).
 *
 *  Calibration (measured 2026-12-19 on world.json, 15,334 land provinces, 10,802 with a stock deposit): the world makes, in units a
 *  turn at year zero, OIL 3,278 · POWER 7,452 · FOOD 28,862 · METAL 14,377 · RARE 2,028 · URANIUM 688. The world burns exactly that
 *  at year zero (OIL, POWER, FOOD, METAL, RARE): `sim/stockpiles` splits each figure over the nations by the shares below, so the
 *  world's use equals the world's making by construction and the check asserts it. After year zero new mines and wells open as fast
 *  as the world's use grows (`yield follows use`): peace never starves the world, only war, blockade and embargo do.
 *  The deposits are the map's (richness by area, not real extraction), so who is rich in what is the map's story, not the real one.
 */

/** The share of each stock a nation burns at home, and how it is split. `pop`: the part that follows people (the rest follows GDP).
 *  `mil`: the part the world's armed forces burn, shared out by defence budget. Our picks: food is eaten by people, oil and power by
 *  industry, and an army burns a larger share of metal and rare materials than of food. URANIUM has no baseline use: it is held for
 *  carriers and warheads. */
export const STOCK_USE: Record<StockId, { pop: number; mil: number } | null> = {
  OIL: { pop: 0.2, mil: 0.02 },
  POWER: { pop: 0.4, mil: 0.01 },
  FOOD: { pop: 0.96, mil: 0.005 },
  METAL: { pop: 0.1, mil: 0.0075 },
  RARE: { pop: 0.05, mil: 0.05 },
  URANIUM: null,
  AMMO: null,
  STEEL: null, ALLOY: null, CHIPS: null, BLAST: null,
};

export const STOCK_RULES = {
  /** A new campaign opens with this many turns of its baseline use in the depot (URANIUM: of its own making). Our pick. */
  startTurns: 8,
  /** A depot holds at most this many turns of the larger of what the nation makes and burns; the rest is lost. Our pick: half a year. */
  capTurns: 26,
  /** ...and at least this much, whatever the country uses today: a depot with no room is one nothing can be bought into (owner's playtest, 2026-12-27). Our picks: ten nuclear stations' first fuel, a few squadrons' rare materials. */
  least: { URANIUM: 500, RARE: 500 } as Partial<Record<StockId, number>>,
  /** Share of a province's yield lost while an enemy fleet blockades it, and while a strike has knocked something out there. Our picks. */
  blockadeCut: 0.3,
  damageCut: 0.5,
  /** Turns of cover under which the player is told a stock is running out ("Oil runs out in 3 turns"). Our pick. */
  warnTurns: 5,
  /** A stock is "short" once less than this share of last turn's need was met: under 2% is noise. */
  shortBelow: 0.98,
  /** What a shortage costs, softly: each scales with the share of the need that went unmet (0..1). Our picks. */
  bite: {
    /** Unrest points a turn at a full famine. */
    foodUnrest: 0.6,
    /** Share of output (and so of tax) a full blackout takes. */
    powerOutput: 0.15,
    /** Units move at 1 - oilSlow x unmet of their pace, never below slowFloor. */
    oilSlow: 0.6,
    slowFloor: 0.4,
    /** Sorties, sailing and new recruits are refused once more than this share of oil (for recruits: of metal or rare materials) is unmet. */
    refuseAbove: 0.5,
  },
};

/* ============================================================================
 *  RAISING A UNIT COSTS STOCK  (brief 3, step 4)
 * ============================================================================
 *  A unit costs MONEY (store/recruit priceOf), STOCK, and whole TURNS (config/installations RAISE_TURNS). The stock it costs is its
 *  own burn, a turn, for RECIPE_TURNS turns (a year of its running costs, paid up front), in the stocks of its kind:
 *  infantry and support brigades FOOD+METAL; armour, mechanised, artillery METAL+OIL; aircraft and drones METAL+OIL+RARE; ships
 *  METAL+OIL; missiles and satellites METAL+RARE; carriers also URANIUM. Our picks; RECIPE_TURNS and the lots are the knobs the bots tune.
 */
export const RECIPE_TURNS = 52;
export const RECIPE_STOCKS: Record<string, StockId[]> = {
  INFANTRY: ['FOOD', 'METAL'], AIRBORNE: ['FOOD', 'METAL'], SPECIAL_FORCES: ['FOOD', 'METAL'], SUPPORT: ['FOOD', 'METAL'],
  MECHANISED: ['METAL', 'OIL'], ARMOURED: ['METAL', 'OIL'], ARTILLERY: ['METAL', 'OIL'],
  FIGHTER: ['METAL', 'OIL', 'RARE'], STRIKE: ['METAL', 'OIL', 'RARE'], BOMBER: ['METAL', 'OIL', 'RARE'], AEW: ['METAL', 'OIL', 'RARE'], TANKER: ['METAL', 'OIL', 'RARE'],
  HELICOPTER: ['METAL', 'OIL', 'RARE'], TRANSPORT: ['METAL', 'OIL', 'RARE'], SIGINT_AIRCRAFT: ['METAL', 'OIL', 'RARE'], DRONE_ISR: ['METAL', 'OIL', 'RARE'], DRONE_STRIKE: ['METAL', 'OIL', 'RARE'],
  DESTROYER: ['METAL', 'OIL'], FRIGATE: ['METAL', 'OIL'], SUBMARINE: ['METAL', 'OIL'], AMPHIBIOUS: ['METAL', 'OIL'], AUXILIARY: ['METAL', 'OIL'], CARRIER: ['METAL', 'OIL', 'URANIUM'],
  SAM_LONG: ['METAL', 'RARE'], SAM_SHORT: ['METAL', 'RARE'], BALLISTIC: ['METAL', 'RARE'], CRUISE: ['METAL', 'RARE'], COASTAL: ['METAL', 'RARE'],
  RECON_SAT: ['METAL', 'RARE'], COMSAT: ['METAL', 'RARE'], ASAT: ['METAL', 'RARE'],
};
/** Uranium in the stock of a unit that needs it (no burn to follow: the world keeps uranium, it does not use it up). */
export const URANIUM_LOT: Record<string, number> = { CARRIER: 40 };

/* ============================================================================
 *  ORDERS COST STOCK  (brief 3, step 5)
 * ============================================================================
 *  A MARCH burns oil by the kilometre (owner, 2026-12-24, in place of his rule of 2026-12-21 that moving is free): sim/marchFuel, most across
 *  country, half by road, a fifth by rail. A sailing and a patrol are inside what the ship or the squadron costs a turn (config/unitSpecs). FIRING
 *  spends on top: ammunition for an attack, and rare materials for a strike or a missile salvo (ORDER_MULT times the type's standing share, for the
 *  turns the order stands). Our pick, to tune with the bots.
 */
export const ORDER_MULT = 3;

/** What one supply depot adds to the stores (units of config/realGoods): two million barrels of oil, half a million tonnes of gas and coal, 200,000 of food, 100,000 of materials, 2,000 of ammunition.
 *  A tank farm and its sheds of that size cost about what the depot does. Our picks. */
export const DEPOT_ROOM: Partial<Record<StockId, number>> = { OIL: 2000, POWER: 500, FOOD: 200, METAL: 100, AMMO: 2000 };

/** What a shortage does, in the plain words of the notice that comes before it. */
export const SHORT_BITES: Partial<Record<StockId, string>> = {
  OIL: 'Units will slow down, and sorties and sailing will be refused.',
  POWER: 'Output and tax will fall.',
  FOOD: 'Hunger will bring unrest.',
  METAL: 'Building and recruiting will slow, then stop, and steelworks and smelters make less.',
  RARE: 'Building and recruiting will slow, then stop, and electronics plants make less.',
  AMMO: 'Attacks, strikes and bombardment will stop.',
};

/** Ammunition comes from factories alone (store/arsenals); only attacking spends it, defending does not. Our picks. */
export const AMMO_RULES = {
  /** What one working factory makes a turn. */
  perFactory: 400,
  /** A depot can hold at least this much, however few factories are working. */
  depot: 6400,
  /** Factories an army starts with, at most (one to a base province). */
  startFactories: 3,
  /** An attack costs the unit's weight x strength x this; a standing strike or bombardment pays it every turn. */
  perWeight: 64,
};

/* ============================================================================
 *  UNITS BURN STOCK  (brief 3, step 2)
 * ============================================================================
 *  The starting forces of every nation are already inside its baseline use (STOCK_USE.mil, shared out by defence budget). A unit RAISED
 *  in the campaign, by the player or the AI, burns on top of that, a turn, by its type:
 *
 *      burn[stock] = BURN_PER_WEIGHT[stock] x UNIT_TYPES[type].weight x intensity[type][stock] x strength
 *
 *  `intensity` is how hungry the type is for that stock next to an infantry brigade's food (1.0): our picks (people eat, engines
 *  drink, guns and spares eat metal). `BURN_PER_WEIGHT` is MEASURED so that the world's starting forces, built for every nation,
 *  burn exactly the military share of the baseline (STOCK_USE.mil x world making): see BURN_PER_WEIGHT
 *  (written below; the check re-measures and fails if it has drifted by more than 3%).
 *  A nation at war burns `warTempo` more on all its forces, the starting ones too (the extra comes out of its own depot, not out of
 *  the open market), so a long war drains a depot that peace never touched.
 */
export type Burn = { FOOD?: number; OIL?: number; METAL?: number; RARE?: number };
const L = (food: number, oil: number, metal: number, rare = 0): Burn => ({ FOOD: food, OIL: oil, METAL: metal, RARE: rare });
export const UNIT_INTENSITY: Record<string, Burn> = {
  INFANTRY: L(1, 0.2, 0.6), MECHANISED: L(1, 1, 0.6, 0.1), ARMOURED: L(0.8, 1.4, 0.6, 0.2), ARTILLERY: L(0.8, 0.6, 1.2, 0.1), AIRBORNE: L(1, 0.3, 0.6, 0.1),
  SPECIAL_FORCES: L(1, 0.3, 0.6, 0.2), SUPPORT: L(1, 0.8, 0.5),
  FIGHTER: L(0.4, 2, 0.8, 1), STRIKE: L(0.4, 2, 0.8, 1), BOMBER: L(0.4, 2.2, 0.8, 1), AEW: L(0.4, 2, 0.4, 1.5), TANKER: L(0.4, 2.4, 0.3, 0.3), HELICOPTER: L(0.4, 1.8, 0.8, 0.8), TRANSPORT: L(0.4, 2, 0.4, 0.3),
  CARRIER: L(0.5, 1.5, 0.6, 0.4), DESTROYER: L(0.5, 1.5, 0.6, 0.4), FRIGATE: L(0.5, 1.5, 0.6, 0.4), SUBMARINE: L(0.5, 1.2, 0.6, 0.5), AMPHIBIOUS: L(0.5, 1.5, 0.5, 0.2), AUXILIARY: L(0.5, 1.5, 0.3, 0.1),
  SAM_LONG: L(0.3, 0.3, 1.5, 1), SAM_SHORT: L(0.3, 0.3, 1.5, 0.8), BALLISTIC: L(0.3, 0.3, 1.5, 1), CRUISE: L(0.3, 0.3, 1.5, 1), COASTAL: L(0.3, 0.3, 1.2, 0.6),
  DRONE_ISR: L(0.15, 0.8, 0.6, 0.8), DRONE_STRIKE: L(0.15, 0.8, 0.6, 0.8),
  RECON_SAT: L(0.1, 0, 0.4, 3), SIGINT_AIRCRAFT: L(0.4, 1.5, 0.4, 1.5), RECON_TEAM: L(1, 0.2, 0.3, 0.3), COMSAT: L(0.1, 0, 0.4, 3), ASAT: L(0.1, 0, 0.6, 3),
};
/** Measured 2026-12-24 over the starting forces of every nation (weight x intensity summed: FOOD 3,462, OIL 6,429, METAL 4,512, RARE 2,787), in the real units of
 *  config/realGoods, a turn per unit of weight x intensity. RARE is not burnt by standing units, only spent in building them.
 *  FOOD measured again 2026-12-28, when phosphate stopped counting as food. */
export const BURN_PER_WEIGHT: Required<Burn> = { FOOD: 0.0952, OIL: 2.033, METAL: 0.1172, RARE: 0.454 };
export const WAR_TEMPO = 1;
/** Output the buildings add burns the stocks like any other: each 1% of a nation's output they add burns this much more (of 1%) of its baseline use. Our pick. */
export const BOOM_USE = 0.3;
