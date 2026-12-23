import { STOCK_IDS, STOCKS, type Bag } from '@/config/stockpiles';
import { compact } from '@/lib/format';

/** An amount of each stock, in words. */
export const bagWords = (bag: Bag): string => STOCK_IDS.filter((id) => bag[id]).map((id) => `${compact(bag[id]!)} ${STOCKS[id].label.toLowerCase()}`).join(', ');
