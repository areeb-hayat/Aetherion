/**
 * CONTRACT between the sim (claude-darth) and the screens. The screens call only these; darth replaces the bodies and may
 * ADD fields. Renaming or removing anything here needs a pin on docs/pinboard/BOARD.md.
 * Reasons are plain words for the player. Money is dollars; a turn is one week.
 */
import { STOCK_IDS, type Bag, type StockId } from '@/config/stockpiles';
import type { UnitType } from '@/config/units';

export interface StockRow {
  id: StockId;
  stock: number;
  /** Per turn. */
  made: number;
  used: number;
  /** Turns until it runs out at today's rate, or null if it is not running out. */
  turnsLeft: number | null;
  short: boolean;
}

export interface Price { money: number; bag: Bag; turns: number }

/** What one side hands over: money, resources (barter) or both. */
export interface Offer { money?: number; bag?: Bag }

export interface Deal { id: string; partner: string; give: Offer; get: Offer; turnsLeft: number }

export type Result = { ok: boolean; reason?: string };

export const stockView = (_nation: string): StockRow[] => STOCK_IDS.map((id) => ({ id, stock: 0, made: 0, used: 0, turnsLeft: null, short: false }));

/** Money, resources and turns to raise one unit of this type (and catalogue model). */
export const recruitPrice = (_nation: string, _type: UnitType, _model?: string): Price => ({ money: 0, bag: {}, turns: 1 });

/** Resources a march, sailing or mission to `target` will burn. */
export const orderCost = (_unitId: string, _target: number): Bag => ({});

/** Would `partner` take `give` for `get`? */
export const tradeQuote = (_partner: string, _give: Offer, _get: Offer): Result => ({ ok: false, reason: 'Trade is not open yet' });

/** Do the trade now (turns = 1) or every turn for `turns` turns. */
export const trade = (_partner: string, _give: Offer, _get: Offer, _turns = 1): Result => ({ ok: false, reason: 'Trade is not open yet' });

export const deals = (): Deal[] => [];
export const cancelDeal = (_id: string): void => {};
