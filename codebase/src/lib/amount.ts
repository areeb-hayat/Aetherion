/** An amount of a good in its real unit: "3.1M barrels", "52K t" (config/realGoods). Every screen that names an amount of goods writes it with these. */
import { REAL } from '@/config/realGoods';
import { STOCK_IDS, STOCKS, type Bag, type StockId } from '@/config/stockpiles';
import { compact, money } from './format';

/** Only the figure, where the unit is plain from what stands beside it. */
export const amountNumber = (id: StockId, v: number): string => { const n = Math.abs(v) * REAL[id].per; return `${v < 0 ? '−' : ''}${n >= 1000 ? compact(n) : n >= 10 || n === 0 ? String(Math.round(n)) : String(Math.round(n * 10) / 10)}`; };
export const amountOf = (id: StockId, v: number): string => `${amountNumber(id, v)} ${REAL[id].unit}`;
/** "2.2M barrels of oil". */
export const amountGoods = (id: StockId, v: number): string => `${amountOf(id, v)} of ${STOCKS[id].label.toLowerCase()}`;
export const bagGoods = (bag: Bag): string => STOCK_IDS.filter((id) => bag[id]).map((id) => amountGoods(id, bag[id]!)).join(', ');
/** "$75 a barrel": the price of a unit in the books, for the real unit. */
export const priceOfOne = (id: StockId, price: number): string => `${money(price / REAL[id].per)} ${REAL[id].unit === 't' ? 'a tonne' : 'a barrel'}`;

/** What the player types: thousands where the books count in thousands, single tonnes elsewhere. */
const typedPer = (id: StockId): number => (REAL[id].per >= 1000 ? REAL[id].per / 1000 : REAL[id].per);
export const typedUnit = (id: StockId): string => `${REAL[id].per >= 1000 ? 'thousand ' : ''}${REAL[id].unit === 't' ? 'tonnes' : REAL[id].unit}`;
export const typedToUnits = (id: StockId, typed: number): number => Math.max(0, Math.floor(typed / typedPer(id) + 1e-6));
export const unitsToTyped = (id: StockId, units: number): number => units * typedPer(id);
