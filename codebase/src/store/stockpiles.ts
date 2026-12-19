/**
 * CONTRACT between the sim (claude-darth) and the screens. The screens call only these; darth replaces the bodies and may
 * ADD fields. Renaming or removing anything here needs a pin on docs/pinboard/BOARD.md.
 * Reasons are plain words for the player. Money is dollars; a turn is one week.
 *
 * LIVE (brief 3, step 1): every nation has a depot. Each turn (one week of the campaign clock) it takes in what its provinces
 * make (sim/stockpiles) and the open market brings, and gives out what it burns. Saved ('aetherion-stockpiles').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { STOCK_IDS, TURN_DAYS, type Bag, type StockId } from '@/config/stockpiles';
import type { UnitType } from '@/config/units';
import { computeFlows, capOf, openingOf, STOCK_AT, type Flow, type Inputs } from '@/sim/stockpiles';
import { yearsElapsed } from '@/sim/growth';
import { blockadedNow, knockedOutNow } from '@/sim/damageChannel';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useUnitStore, mapSides } from '@/store/unitStore';
import { blockadeShareOf } from '@/store/marketWatch';
import { marketTurn, resetMarket, useMarket, listedNow, lastTrade } from '@/store/stockTrade';
import { playerActor } from '@/store/diplomacyStore';

export interface StockRow {
  id: StockId;
  stock: number;
  /** Per turn: what comes in (the nation's deposits plus what the open market and its deals bring). */
  made: number;
  /** Per turn: what its provinces, industry and forces burn. */
  used: number;
  /** Turns until it runs out at today's rate, or null if it is not running out. */
  turnsLeft: number | null;
  short: boolean;
  /** Of `made`: its own deposits, what the open market brings, and what its deals bring (net, can be negative). */
  mined: number;
  bought: number;
  dealt: number;
  /** The share of last turn's need that was met, 0..1 (1 = all of it). */
  fill: number;
  /** The most the depot holds. */
  cap: number;
  /** Of the depot: what arrived by trade (never sold on). Sold last turn, and on the market now. */
  imported: number;
  sold: number;
  listed: number;
}

export interface Price { money: number; bag: Bag; turns: number }

/** What one side hands over: money, resources (barter) or both. */
export interface Offer { money?: number; bag?: Bag }

export interface Deal { id: string; partner: string; give: Offer; get: Offer; turnsLeft: number; since: number; /** the share of the goods that gets through, 0..1 */ arrives: number }

export type Result = { ok: boolean; reason?: string };

type Depot = Partial<Record<StockId, number>>;
interface State {
  /** Each nation's stock; a nation not here yet holds its opening stock. */
  stock: Record<string, Depot>;
  /** The last turn made up: floor(gameHours / one turn). */
  turn: number;
  /** The share of each nation's need that went unmet last turn (absent = all met). */
  unmet: Record<string, Depot>;
  /** Counts changes that flows depend on, for the cache. Not saved. */
  rev: number;
  reset: () => void;
}

const FRESH = { stock: {}, turn: 0, unmet: {} };
export const useStockpiles = create<State>()(
  persist(
    (set) => ({ ...FRESH, rev: 0, reset: () => set({ ...FRESH, rev: 0 }) }),
    { name: 'aetherion-stockpiles', version: 1, storage: deferredStorage<Partial<State>>(), partialize: (s) => ({ stock: s.stock, turn: s.turn, unmet: s.unmet }) },
  ),
);
/** Something the flows depend on changed (a unit raised, an order given): the next view recomputes them. */
export const touchStockpiles = () => useStockpiles.setState((s) => ({ rev: s.rev + 1 }));
export const resetStockpiles = () => {
  useStockpiles.getState().reset();
  resetMarket();
  cache = null;
};

const TURN_HOURS = TURN_DAYS * 24;
export const turnOf = (gameHours: number) => Math.floor(gameHours / TURN_HOURS);

/* ---- what flows today ---------------------------------------------------------------------------------------------- */

/** nation -> the nations at war with it on the map, or that embargo it. */
function hostileNow(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    let s = out.get(a);
    if (!s) out.set(a, (s = new Set()));
    s.add(b);
  };
  const d = useDiplomacyStore.getState();
  for (const w of Object.values(d.wars)) {
    const { attackers, defenders } = mapSides(w);
    for (const a of attackers) for (const b of defenders) { add(a, b); add(b, a); }
  }
  for (const [k, list] of Object.entries(d.sanctions)) {
    if (!list.includes('EMBARGO')) continue;
    const at = k.indexOf('>');
    add(k.slice(at + 1), k.slice(0, at));
  }
  return out;
}

function inputs(): Inputs {
  const hours = useSimStore.getState().gameHours;
  const blockaded = blockadedNow();
  return {
    years: yearsElapsed(hours),
    control: useUnitStore.getState().control,
    blockaded,
    knocked: knockedOutNow(),
    hostile: hostileNow(),
    shut: blockaded.size ? blockadeShareOf : () => 0,
  };
}

let cache: { key: string; flows: Map<string, Flow> } | null = null;
/** Every nation's flows for today, kept for the game-day and until a depot or an order changes them (touchStockpiles). */
export function flowsNow(): Map<string, Flow> {
  const key = `${Math.floor(useSimStore.getState().gameHours / 24)}|${useStockpiles.getState().rev}`;
  if (cache?.key === key) return cache.flows;
  cache = { key, flows: computeFlows(inputs()) };
  return cache.flows;
}

/** What `nation` holds of `id` now (its opening stock if the campaign has not yet made up a turn for it). */
export function stockOf(nation: string, id: StockId): number {
  const held = useStockpiles.getState().stock[nation]?.[id];
  if (held !== undefined) return held;
  const f = flowsNow().get(nation);
  return f ? openingOf(f, STOCK_AT[id]) : 0;
}

/* ---- the turn ------------------------------------------------------------------------------------------------------ */

/** Make up every turn that has passed since the last: each depot takes what comes in and gives out what is burnt. Run daily; it acts once a turn. */
export function tickStockpiles(gameHours: number): void {
  const now = turnOf(gameHours);
  const st = useStockpiles.getState();
  if (st.turn >= now) return;
  // a save from before depots existed, or a long stall, makes up at most eight turns
  const from = Math.max(st.turn, now - 8);
  cache = null;
  const flows = computeFlows(inputs());
  let stock: Record<string, Depot> = st.stock, unmet: Record<string, Depot> = {};
  // one market turn at a time: each settles contracts, matches buyers to sellers, burns and caps (store/stockTrade)
  for (let t = from; t < now; t++) {
    ({ stock, unmet } = marketTurn(flows, stock));
    useStockpiles.setState((s) => ({ stock, unmet, turn: t + 1, rev: s.rev + 1 }));
  }
}

/* ---- views for the screens ----------------------------------------------------------------------------------------- */

export function stockView(nation: string): StockRow[] {
  const f = flowsNow().get(nation);
  const unmet = useStockpiles.getState().unmet[nation];
  return STOCK_IDS.map((id, k) => {
    const stock = stockOf(nation, id);
    const mined = f?.made[k] ?? 0;
    const used = f ? f.base[k] + f.extra[k] : 0;
    // by trade: what the last turn's market and contracts brought, and took
    const moved = lastTrade(nation, id, used - mined);
    const contracts = nation === playerActor() ? useMarket.getState().contracts : [];
    const dealt = contracts.reduce((n, c) => n + (c.get.bag?.[id] ?? 0) - (c.give.bag?.[id] ?? 0), 0);
    const bought = Math.max(0, moved.in - Math.max(0, dealt));
    const sold = Math.max(0, moved.out + Math.min(0, dealt));
    const made = mined + bought + dealt;
    const net = made - used - sold;
    const fill = 1 - (unmet?.[id] ?? 0);
    return {
      id, stock, made, used, mined, bought, dealt, fill, sold,
      imported: useMarket.getState().imported[nation]?.[id] ?? 0,
      listed: listedNow(nation, id),
      turnsLeft: net < -1e-9 && stock > 0 ? Math.ceil(stock / -net) : null,
      short: fill < 1 - 1e-9 || (stock <= 0 && net < -1e-9),
      cap: f ? capOf(f, k) : 0,
    };
  });
}

/** Money, resources and turns to raise one unit of this type (and catalogue model). */
export const recruitPrice = (_nation: string, _type: UnitType, _model?: string): Price => ({ money: 0, bag: {}, turns: 1 });

/** Resources a march, sailing or mission to `target` will burn. */
export const orderCost = (_unitId: string, _target: number): Bag => ({});

/* ---- the market, contracts and offers (docs/SPEC_MARKET.md) --------------------------------------------------------- */
export { tradeQuote, trade, deals, cancelDeal, marketView, listingsFor, myListing, setListing, cancelListing, buy, buyOrder, setBuyOrder, offers, answerOffer, tradeReport } from '@/store/stockTrade';
export type { Sale, BuyOrder, MarketRow, Listing, DealOffer, TradeReport, Quote } from '@/store/stockTrade';
