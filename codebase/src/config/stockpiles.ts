/**
 * The resources a nation stocks, spends and trades. Each is a basket of the map's deposits (config/resourceCatalog.json).
 * Deposits in no basket (gold, gems, cotton) are money only. Six on purpose: they all fit in one row of the top bar.
 */
export type StockId = 'OIL' | 'POWER' | 'FOOD' | 'METAL' | 'RARE' | 'URANIUM';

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
