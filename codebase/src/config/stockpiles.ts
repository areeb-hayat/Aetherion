/**
 * The resources a nation stocks, spends and trades. Each is a basket of the map's deposits (config/resourceCatalog.json).
 * Deposits in no basket (gold, gems, cotton) are money only. Six on purpose: they all fit in one row of the top bar.
 */
export type StockId = 'OIL' | 'POWER' | 'FOOD' | 'METAL' | 'RARE' | 'URANIUM';

/** One turn is one week of the campaign clock. */
export const TURN_DAYS = 7;

/** An amount of each: a price, a stock, a flow. */
export type Bag = Partial<Record<StockId, number>>;

export const STOCK_IDS: readonly StockId[] = ['OIL', 'POWER', 'FOOD', 'METAL', 'RARE', 'URANIUM'];

export const STOCKS: Record<StockId, { label: string; from: string[]; use: string }> = {
  OIL: { label: 'Oil', from: ['oil'], use: 'Moving armies, flying, sailing, industry' },
  POWER: { label: 'Gas and coal', from: ['gas', 'coal'], use: 'Power for provinces and factories' },
  FOOD: { label: 'Food', from: ['wheat', 'rice', 'maize', 'livestock', 'fish', 'sugar', 'coffee', 'cocoa', 'tea', 'phosphate'], use: 'Feeding people and troops' },
  METAL: { label: 'Materials', from: ['iron', 'copper', 'bauxite', 'nickel', 'zinc', 'tin', 'timber', 'rubber'], use: 'Building, equipment and spares' },
  RARE: { label: 'Rare materials', from: ['rare_earths', 'lithium', 'cobalt', 'titanium'], use: 'Electronics, aircraft and missiles' },
  URANIUM: { label: 'Uranium', from: ['uranium'], use: 'Nuclear power, carriers and warheads' },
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
  OIL: { pop: 0.2, mil: 0.1 },
  POWER: { pop: 0.4, mil: 0.02 },
  FOOD: { pop: 0.96, mil: 0.02 },
  METAL: { pop: 0.1, mil: 0.15 },
  RARE: { pop: 0.05, mil: 0.2 },
  URANIUM: null,
};

export const STOCK_RULES = {
  /** A new campaign opens with this many turns of its baseline use in the depot (URANIUM: of its own making). Our pick. */
  startTurns: 8,
  /** A depot holds at most this many turns of the larger of what the nation makes and burns; the rest is lost. Our pick: half a year. */
  capTurns: 26,
  /** Share of a province's yield lost while an enemy fleet blockades it, and while a strike has knocked something out there. Our picks. */
  blockadeCut: 0.3,
  damageCut: 0.5,
  /** A nation whose depot is empty and whose need is not met is "short". Turns of cover under which the UI warns first. Our pick. */
  warnTurns: 4,
};
