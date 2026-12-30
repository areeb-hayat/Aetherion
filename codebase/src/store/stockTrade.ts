/**
 * The open market, contracts and AI offers (docs/SPEC_MARKET.md): the state, the turn, and what the screens call.
 * Screens reach all of it through `store/stockpiles`, which re-exports the views below. The arithmetic is sim/stockMarket.
 * Stock itself stays in `useStockpiles`; what arrived by trade is remembered here as `imported` and can never be sold on.
 */
import { coldOf, warmTrade } from '@/sim/coldChannel';
import { RANK } from '@/config/ores';
import { rankPrice, squeezed, squeezePrice } from '@/store/producers';
import { uraniumFriend } from '@/sim/stockChannel';
import { whole, type Bits } from '@/sim/bits';
import { amountGoods, amountOf } from '@/lib/amount';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { STOCK_IDS, STOCKS, MADE_OF, type Bag, type StockId, AMMO_RULES } from '@/config/stockpiles';
import { isMade, MADE_DEPOT } from '@/config/armsDictionary';
import { MARKET_RULES as R, type Markup } from '@/config/stockMarket';
import { REAL } from '@/config/realGoods';
import { standardPrice, wantedOf, spareOf, aiCeiling, aiMarkup, burn, match, deliveredPrice, type Link, type Fill, type Seller, type Buyer } from '@/sim/stockMarket';
import { noteTrade } from '@/store/tradeBond';
import { addOpinionTerm } from '@/sim/fearChannel';
import { oreOf } from '@/sim/oreChannel';
import { keeps, worldMaking, capOf, openingOf, type Flow } from '@/sim/stockpiles';
import { priceIndex } from '@/sim/market';
import { nationLedger, openingLedger } from '@/sim/nationLedger';
import { isSovereign, hasNoGovernment } from '@/sim/sovereignty';
import { reachBetween } from '@/sim/war';
import { SECTOR_ORDER, SMUGGLE, type Sector } from '@/config/tradeRules';
import { sanctionedSectors, sectorOfStock, useTradeState } from '@/store/tradeState';
import { work } from '@/sim/buildingChannel';
import { nextTurnHas } from '@/sim/worksChannel';
import { ways } from '@/store/tradeLanes';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { HONOUR } from '@/config/dealsDictionary';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { adjust } from '@/store/reputation';
import { yearsElapsed } from '@/sim/growth';
import { spendTreasury } from '@/engine/engineSingleton';
import { flowsNow, useStockpiles, touchStockpiles, type Offer, type Deal, type Result } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { noteGoods } from '@/store/accountState';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useOrgStore, allOrgs } from '@/store/orgStore';
import { mapSides } from '@/store/unitStore';
import { borderNations } from '@/store/borders';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate, money } from '@/lib/format';

const K = STOCK_IDS.length;

/* ---- shapes the screens see ---------------------------------------------------------------------------------------- */

/** A country that wants what we posted: so many units, at this price each. `regard`: they will think better of us for it. */
export interface Bid { nation: string; units: number; each: number; arrives: number; regard: boolean }
/** Goods of ours up for sale. `bids` is null until the first turn has passed; empty: nobody wants it at this price. */
export interface Post { id: string; res: StockId; units: number; markup: Markup; since: number; bids: Bid[] | null; /** So much a turn, for so many turns; left out: all at once. */ turns?: number }
export interface MarketRow { id: StockId; price: number | null; change: number; sellers: number; offered: number; wanted: number; says: string }
export interface Listing { id: string; seller: string; res: StockId; units: number; markup: Markup; price: number; delivered: number; arrives: number; ok: boolean; reason?: string }
export interface TradeReport {
  sold: { to: string; res: StockId; units: number; money: number; byHand?: boolean }[];
  bought: { from: string; res: StockId; units: number; money: number; byHand?: boolean }[];
  allowance: number;
  ended: { partner: string; why: string }[];
}

interface Contract { id: string; partner: string; give: Offer; get: Offer; turnsLeft: number; since: number; arrives: number; /** turns in the term (older saves: worked out) */ term?: number; /** Turns the seller has waited for our money. */ waited?: number; /** We want it to run on, term after term. */ keep?: true; /** Signed on one paper with others of another length: they stand and fall together. */ family?: string; /** What we would owe back if it ended after so many turns (on the longest of a family). */ owed?: number[];
  /** Dollars handed over at the signing against what this deal still brings (above 0: they paid us ahead), and the turns it is earned over. */ ahead?: { money: number; turns: number } }
const termOf = (c: Contract): number => Math.max(1, c.term ?? useMarket.getState().turn - c.since + c.turnsLeft);
/** What ending `c` now costs in regard: the whole of it at the start, a quarter of it in the last stretch. */
const cancelCostOf = (c: Contract): number => Math.round(R.cancelOpinion * Math.max(R.cancelFloor, Math.min(1, c.turnsLeft / termOf(c)))) || R.cancelOpinion;

interface State {
  /** What the player has up for sale. */
  posts: Post[];
  contracts: Contract[];
  seq: number;
  turn: number;
  /** Standard price by stock, fixed until the next turn (null: no sellers), and the turn before's. */
  price: (number | null)[] | null;
  last: (number | null)[] | null;
  /** The price of every good at each turn's end, the newest last: a year of them. */
  curve: (number | null)[][];
  sellers: number[];
  offered: number[];
  wanted: number[];
  aiStep: Markup[];
  /** Sellers that counted on day one. */
  n0: number[] | null;
  /** Wanted over offered as the campaign began, per resource: the balance the opening price stands for. */
  even: number[] | null;
  /** The player's gap (burns more than it makes) on day one: what its budget already pays for. */
  opening: number[] | null;
  openingFor: string | null;
  /** What the deals it opens with cost it a turn, by good: its people and firms go on paying that. */
  openBill: number[] | null;
  /** What the last turn brought each nation by trade, and what left it. */
  arrived: Record<string, Partial<Record<StockId, number>>>;
  left: Record<string, Partial<Record<StockId, number>>>;
  /** What of each depot arrived by trade. */
  imported: Record<string, Partial<Record<StockId, number>>>;
  /** Bought from a seller's listing by the player since the last turn: "seller|res". */
  taken: Record<string, number>;
  /** What each country's normal imports cost it a turn when the campaign began: its people and firms go on paying that much for what they get. */
  bills: Record<string, number>;
  /** What trade in goods adds to each AI country's budget in a year, past those normal imports: an average of the last turns (store/aiTreasury reads it). */
  tradeNet: Record<string, number>;
  report: TradeReport;
}

const noReport = (): TradeReport => ({ sold: [], bought: [], allowance: 0, ended: [] });
const fresh = (): State => ({
  posts: [], contracts: [], seq: 0, turn: 0, price: null, last: null, curve: [],
  sellers: [], offered: [], wanted: [], aiStep: [], n0: null, even: null, opening: null, openingFor: null, openBill: null, arrived: {}, left: {}, imported: {}, taken: {}, bills: {}, tradeNet: {}, report: noReport(),
});
export const useMarket = create<State>()(persist(() => fresh(), { name: 'aetherion-market', version: 1, storage: deferredStorage<State>() }));
export const resetMarket = () => { useMarket.setState(fresh(), true); flowCache = null; geo = new Map(); geoTurn = -1; kept = null; };

/* ---- the world as the market sees it -------------------------------------------------------------------------------- */

interface Side { id: string; made: number[]; use: number[]; cap: number[]; flow: Flow; own: number[]; imp: number[] }

/** Every sovereign's making, burning and depot, split into its own goods and imported ones. */
function sides(flows: Map<string, Flow> = flowsNow(), stock = useStockpiles.getState().stock): Map<string, Side> {
  const imported = useMarket.getState().imported;
  const out = new Map<string, Side>();
  for (const [id, f] of flows) {
    // contested ground with no government is nobody to trade with
    if (!isSovereign(id) || hasNoGovernment(id)) continue;
    const s: Side = { id, made: [], use: [], cap: [], flow: f, own: [], imp: [] };
    STOCK_IDS.forEach((r, k) => {
      const have = stock[id]?.[r] ?? openingOf(f, k, id);
      const imp = Math.min(have, imported[id]?.[r] ?? 0);
      s.made[k] = f.made[k];
      s.use[k] = f.base[k] + f.extra[k];
      s.cap[k] = capOf(f, k) * keeps(id, STOCK_IDS[k]) + work.room(id, STOCK_IDS[k]);
      s.imp[k] = imp;
      s.own[k] = have - imp;
    });
    out.set(id, s);
  }
  return out;
}

/** The same, kept for as long as no stock moves: for whoever only reads it, a country at a time. */
let sidesKept: { key: readonly unknown[]; world: Map<string, Side> } | null = null;
function sideOf(nation: string): Side | undefined {
  const key = [flowsNow(), useStockpiles.getState().stock, useMarket.getState().imported];
  if (!sidesKept || key.some((x, n) => x !== sidesKept!.key[n])) sidesKept = { key, world: sides() };
  return isSovereign(nation) && !hasNoGovernment(nation) ? sidesKept.world.get(nation) : undefined;
}

const weeklyRevenue = (n: string) => (nationLedger(n)?.revenue.total ?? 0) / 52.2;
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

function blocPairs(): (a: string, b: string) => boolean {
  const areas = allOrgs(useOrgStore.getState().custom).filter((o) => o.id !== 'UN' && o.programmes.includes('FREE_TRADE')).map((o) => new Set(o.members));
  return (a, b) => areas.some((m) => m.has(a) && m.has(b));
}

/** Where two nations lie from each other (shared border, distance): slow to work out and the same week to week, so kept for a year of turns. */
let geo = new Map<string, Map<string, { land: boolean; distance: number }>>();
let geoTurn = -1;
function geoOf(a: string, b: string, turn: number): { land: boolean; distance: number } {
  if (turn !== geoTurn && (geoTurn < 0 || turn - geoTurn >= 52 || turn < geoTurn)) { geo = new Map(); geoTurn = turn; }
  let row = geo.get(a);
  if (!row) geo.set(a, (row = new Map()));
  let g = row.get(b);
  if (!g) { const land = borderNations(a).has(b); row.set(b, (g = { land, distance: land ? 0 : reachBetween(a, b) })); }
  return g;
}

/** How any two nations stand for trade today. */
/** What a record says, kept per object: the record is a new object whenever anyone touches it, though most touches change nothing a pair cares about. */
const sigs = new WeakMap<object, string>();
function sigOf(rec: object): string {
  let s = sigs.get(rec);
  if (s === undefined) { s = Object.entries(rec).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join() : String(v)}`).sort().join(';'); sigs.set(rec, s); }
  return s;
}

/** `clean`: the same pair for goods its sanctions are not aimed at. */
type Kept = Link & { base: number; aimed: readonly Sector[]; clean: Kept | null; /** Nothing stands in the way, and it says so already. */ plain: boolean };
/** The pairs worked out so far, kept while nothing that decides them (sanctions, cut ties, wars, clubs) has changed: only the blockade
 *  share and the way round, which move week to week, are looked at again. Building every pair afresh each turn cost most of the market's time,
 *  and some sanction changes in most weeks: `said` holds what stands between each two countries, so only those it changed for are done again. */
let kept: { key: unknown[]; memo: Map<string, Map<string, Kept>>; said: Map<string, string>; foes: Set<string> } | null = null;
/** What stands between two countries, by pair: sanctions, what they are aimed at, duties, cut ties and war. Nothing at all for most of the world. */
function between(d: { sanctions: object; tariffs: object; severed: object; wars: Record<string, Parameters<typeof mapSides>[0]> }, sectors: object): { said: Map<string, string>; foes: Set<string> } {
  const said = new Map<string, string>(), foes = new Set<string>(), add = (pk: string, x: string) => said.set(pk, `${said.get(pk) ?? ''};${x}`);
  for (const [what, rec] of [['s', d.sanctions], ['g', sectors], ['t', d.tariffs], ['c', d.severed]] as const) for (const k of Object.keys(rec).sort()) {
    const at = k.indexOf('>'), v = (rec as Record<string, unknown>)[k];
    add(at < 0 ? k : pairKey(k.slice(0, at), k.slice(at + 1)), `${what}${k}=${Array.isArray(v) ? v.join() : String(v)}`);
  }
  for (const w of Object.values(d.wars)) { const { attackers, defenders } = mapSides(w); for (const a of attackers) for (const b of defenders) { const k = pairKey(a, b); if (!foes.has(k)) { foes.add(k); add(k, 'w'); } } }
  return { said, foes };
}

function links(res?: StockId): (a: string, b: string) => Link {
  const turn = useMarket.getState().turn;
  const d = useDiplomacyStore.getState();
  // who is at war with whom, not the war records (those are new objects every day of a war)
  const sides = Object.values(d.wars).map((w) => `${w.attacker}>${w.defender}:${w.attackerAllies.join()}/${w.defenderAllies.join()}`).join(';');
  const trade = useTradeState.getState();
  const key = [sigOf(d.sanctions), sigOf(trade.sectors), sigOf(d.tariffs), sigOf(d.severed), sides, useOrgStore.getState().custom, Math.floor(turn / 52)];
  if (!kept || kept.key.some((x, n) => x !== key[n])) {
    const now = between(d, trade.sectors), same = kept && kept.key[5] === key[5] && kept.key[6] === key[6];
    const memo = same ? kept!.memo : new Map<string, Map<string, Kept>>();
    if (same) for (const pk of new Set([...kept!.said.keys(), ...now.said.keys()])) if (kept!.said.get(pk) !== now.said.get(pk)) { const [a, b] = pk.split('|'); memo.get(a)?.delete(b); memo.get(b)?.delete(a); }
    kept = { key, memo, ...now };
  }
  const mine = kept, { memo, foes } = mine;
  const bloc = blocPairs();
  // how goods get there today: what a blockade, a closed strait or a closed border lets through, and the way round (store/tradeLanes)
  const today = ways(), sector = res && sectorOfStock(res);
  // a buyer is held against every seller in turn, so what belongs to the buyer alone is looked up once
  let last = '', row: Map<string, Kept> = new Map(), calm = true;
  // uranium is sold to close friends alone (owner, 2026-12-27); between the others it is not asked
  const buyer = res === 'URANIUM' ? playerActor() : null;
  const fit = (l0: Kept, a: string, b: string): Link => {
    const cold = l0.blocked ? 1 : warmTrade(a, b);
    const l = cold <= 0 ? { ...l0, blocked: `${nameOf(coldOf(b, a) >= coldOf(a, b) ? b : a)} stands by a friend that is at war with ${nameOf(coldOf(b, a) >= coldOf(a, b) ? a : b)}` } : a === buyer && !l0.blocked && !uraniumFriend.is(b) ? { ...l0, blocked: `${nameOf(b)} sells uranium to close friends alone` } : l0;
    if (!calm || !today.calm(b)) {
      const w = today.way(a, b), got = w.legal + (1 - w.legal) * w.leak;
      l.plain = false; l.arrives = got; l.distance = l.base * w.longer; l.smuggled = got > 0 ? (SMUGGLE.price * (got - w.legal)) / got : 0;
    } else if (!l.plain) { l.plain = true; l.arrives = 1; l.distance = l.base; l.smuggled = 0; }
    return l;
  };
  const pick = (l: Kept): Kept => (l.clean && sector && !l.aimed.includes(sector) ? l.clean : l);
  return (a, b) => {
    if (a !== last) { last = a; calm = today.calm(a); const known = memo.get(a); row = known ?? new Map(); if (!known) memo.set(a, row); }
    let l = row.get(b);
    if (l) return fit(pick(l), a, b);
    const ab = d.sanctions[dirKey(a, b)] ?? [], ba = d.sanctions[dirKey(b, a)] ?? [];
    const { distance } = geoOf(a, b, turn);
    const aimed = ab.length || ba.length ? [...sanctionedSectors(a, b), ...sanctionedSectors(b, a)] : [];
    l = {
      blocked: foes.has(pairKey(a, b)) ? `We are at war with ${nameOf(b)}` : ab.includes('EMBARGO') ? `We embargo ${nameOf(b)}` : ba.includes('EMBARGO') ? `${nameOf(b)} embargoes us` : d.severed[pairKey(a, b)] ? `Ties with ${nameOf(b)} are cut` : null,
      distance, base: distance, aimed, clean: null, duty: d.tariffs[dirKey(a, b)] ?? 0,
      bloc: bloc(a, b),
      sanctioned: aimed.length > 0,
      arrives: 1, plain: false,
    };
    if (l.sanctioned && SECTOR_ORDER.some((s) => !aimed.includes(s))) l.clean = { ...l, sanctioned: false };
    if (kept === mine) row.set(b, l); // one asked before the last change must not leave its old answer behind
    return fit(pick(l), a, b);
  };
}

/** For the checks: how two countries stand for trade, from the table as it is, or from one built afresh. */
export function linkCheck(pairs: readonly (readonly [string, string])[], afresh: boolean): string[] {
  const held = kept; if (afresh) kept = null;
  const link = links(), out = pairs.map(([a, b]) => { const l = link(a, b); return [a, b, l.blocked, l.distance, l.duty, l.bloc, l.sanctioned, l.arrives, l.smuggled].join(); });
  if (afresh) kept = held;
  return out;
}

/* ---- prices --------------------------------------------------------------------------------------------------------- */

/** A unit of a good at the prices the campaign opened with, whatever the market does since. */
export const basePrice = (r: StockId): number => openingPrices()[STOCK_IDS.indexOf(r)];
/** The price of a unit on day one (config/realGoods). */
const P0: number[] = STOCK_IDS.map((id) => REAL[id].price);
const openingPrices = (): number[] => P0;

/** The long-run and war-shock price level of each basket (1 on day one). */
function basket(years: number): number[] {
  const raw = STOCK_IDS.map((id) => {
    const from = STOCKS[id].from;
    if (!from.length) return 1;
    let sum = 0;
    for (const r of from) sum += priceIndex(r, years);
    return sum / from.length;
  });
  // what is made moves with what goes into it, by value
  const p0 = openingPrices();
  return STOCK_IDS.map((id, k) => {
    const of = MADE_OF[id];
    if (!of) return raw[k];
    // what goes into it is a third of its price; the work is the rest
    let was = 0, is = 0;
    for (const [r, v] of Object.entries(of)) { const j = STOCK_IDS.indexOf(r as StockId); was += v! * p0[j]; is += v! * p0[j] * raw[j]; }
    return was > 0 ? 1 + (is / was - 1) / 3 : raw[k];
  });
}

/* ---- what is on offer ----------------------------------------------------------------------------------------------- */

const contractFlow = (me: string | null, n: string, k: number, side: 'out' | 'in'): number => {
  if (!me) return 0;
  const id = STOCK_IDS[k];
  let total = 0;
  for (const c of useMarket.getState().contracts) {
    if (n === me) total += (side === 'out' ? c.give : c.get).bag?.[id] ?? 0;
    else if (n === c.partner) total += (side === 'out' ? c.get : c.give).bag?.[id] ?? 0;
  }
  return total;
};

/** Units of ours up for sale. */
const posted = (res: StockId): number => useMarket.getState().posts.reduce((n, p) => n + (p.res === res && !p.turns ? p.units : 0), 0);
/** Whoever sells the world what we could have and did not: others dig deeper, so one country that keeps its goods starves nobody. */
const ELSEWHERE = '';

let warsKept: { wars: unknown; in: Set<string> } | null = null;
/** Every country in a war, its own or a friend's. */
const fighting = (): Set<string> => {
  const { wars } = useDiplomacyStore.getState();
  if (warsKept?.wars !== wars) warsKept = { wars, in: new Set(Object.values(wars).flatMap((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies])) };
  return warsKept.in;
};

/** What a country goes to the market for. We never do: what we lack is a figure for our screens, and we buy it by deals (SPEC_CLEAR_PLAY 5).
 *  For the others at war the market covers the PEACETIME gap (brief 3): what war and units raised since burn on top comes out of the depot, and the depot is
 *  only rebuilt once nothing extra is being burnt. Ground lost does not add to the order, ground taken does not shrink it. */
const wantOf = (me: string | null, s: Side, k: number): number => {
  // the others build works all the time: at peace what those burn is bought like the rest, or a country would starve by building
  const calm = s.id !== me && !fighting().has(s.id);
  if (s.id === me) return Math.max(0, s.use[k] - s.made[k] - contractFlow(me, s.id, k, 'in'));
  // what is made has no home use: they keep the small stock every depot opens with
  if (isMade(STOCK_IDS[k])) return Math.max(0, MADE_DEPOT.opening - s.own[k] - s.imp[k] - s.made[k] - contractFlow(me, s.id, k, 'in'));
  const extra = calm ? 0 : s.flow.extra[k];
  // what new wells and works give is not bought any more; what a war takes comes out of the depot, not off the market
  return wantedOf(s.use[k] - extra, Math.max(s.flow.home[k], s.made[k]), contractFlow(me, s.id, k, 'in'), extra > 1e-9 ? Infinity : s.own[k] + s.imp[k]);
};

/** Units `s` has to spare for the market this turn: nothing while it is itself short of the thing. An AI offers all of it; ours is only what we could post. */
function listed(me: string | null, s: Side, k: number): number {
  if (wantOf(me, s, k) > 1e-9 || contractFlow(me, s.id, k, 'in') > 0) return 0;
  const id = STOCK_IDS[k];
  // uranium, ammunition and what is made have no home use: a nation's opening stock is its reserve
  const reserve = id === 'URANIUM' || id === 'AMMO' || isMade(id) ? (s.id === me ? 0 : Math.max(openingOf(s.flow, k, s.id), id === 'AMMO' ? AMMO_RULES.depot : 0)) : undefined;
  return spareOf(s.own[k], s.made[k], s.use[k], contractFlow(me, s.id, k, 'out'), reserve);
}

/** Units a nation has on the market this turn (the top bar and the trade screen). */
export function listedNow(nation: string, res: StockId): number {
  if (nation === playerActor()) return posted(res);
  const s = sideOf(nation);
  return s ? listed(playerActor(), s, STOCK_IDS.indexOf(res)) : 0;
}

/** What trade brought `nation` last turn and took from it. Before the first turn, a gap is expected to be bought. */
export function lastTrade(nation: string, res: StockId, gap: number): { in: number; out: number } {
  const st = useMarket.getState();
  if (!st.turn) return { in: nation === playerActor() ? 0 : Math.max(0, gap), out: 0 };
  return { in: st.arrived[nation]?.[res] ?? 0, out: st.left[nation]?.[res] ?? 0 };
}

/** Set the standard price, the AI's asking step and the day-one counts from the depots as they stand. */
function setPrices(world = sides()): void {
  const st = useMarket.getState();
  const me = playerActor();
  const p0 = openingPrices();
  const index = basket(yearsElapsed(useSimStore.getState().gameHours));
  const making = worldMaking();
  const sellers: number[] = [], offered: number[] = [], wanted: number[] = [], price: (number | null)[] = [], aiStep: Markup[] = [], n0: number[] = [], even: number[] = [];
  STOCK_IDS.forEach((id, k) => {
    let off = 0, want = 0, n = 0;
    for (const s of world.values()) {
      const u = listed(me, s, k);
      off += u;
      if (u >= R.countedSeller * making[k] && u > 0) n++;
      if (s.id !== me) want += wantOf(me, s, k);
    }
    if (id === 'URANIUM') { want = off; n = st.n0?.[k] ?? n; }
    sellers[k] = n; offered[k] = off; wanted[k] = want;
    n0[k] = st.n0?.[k] ?? n;
    // the opening price is the price of the opening world: what counts is how far wanted and offered have moved since
    even[k] = st.even?.[k] ?? (want > 0 && off > 0 ? want / off : 1);
    { const p = standardPrice(p0[k], index[k], want / even[k], off, n, n0[k]); const now = p === null ? p : p * squeezePrice(id), was = st.price?.[k]; price[k] = now === null || was == null ? now : was + (now - was) * R.sticks; }
    aiStep[k] = aiMarkup(n, n0[k], off, want / even[k]);
  });
  const round = price.map((p) => (p === null ? null : Number(p.toPrecision(4))));
  useMarket.setState({ sellers, offered, wanted, price, last: st.price ?? price, aiStep, n0, even, curve: [...(st.curve ?? []), round].slice(-52) });
}

let flowCache: string | null = null;
/** Prices exist from the first look, not only after the first turn. */
function ready(): void {
  watch();
  const me = playerActor();
  const st = useMarket.getState();
  const key = `${me}:${useWorldStore.getState().provinceCount}`;
  if (st.price && flowCache === key && st.openingFor === me) return;
  flowCache = key;
  const world = sides(), fresh = !!me && st.openingFor !== me;
  if (me && fresh) {
    const s = world.get(me);
    const opening = STOCK_IDS.map((_, k) => (s ? Math.max(0, s.use[k] - s.made[k]) : 0));
    const p0 = openingPrices(), bills: Record<string, number> = {};
    for (const x of world.values()) bills[x.id] = STOCK_IDS.reduce((n, _, k) => n + Math.max(0, x.use[k] - x.made[k]) * p0[k], 0);
    useMarket.setState({ opening, openingFor: me, bills });
  }
  if (!useMarket.getState().price) setPrices(world);
  if (me && fresh) openingDeals(me, world);
}

/** A new campaign: what the country lives on from abroad is bought already, from whoever would most likely sell it: near, on good terms, with enough over. */
function openingDeals(me: string, world: Map<string, Side>): void {
  const mine = world.get(me); if (!mine || useMarket.getState().turn > 0 || !openWithDeals.on) return;
  const [least, most] = R.opening.terms, signed: Omit<Contract, 'turnsLeft' | 'term'>[] = [], { price, seq, turn } = useMarket.getState();
  STOCK_IDS.forEach((id, k) => {
    const gap = mine.use[k] - mine.made[k]; if (isMade(id) || gap <= 1e-6 || price?.[k] == null) return;
    const from = offersFor(id, world).filter((x) => x.ok && x.turn > 1e-6).sort((a, b) => a.each * (1 - a.regard / 400) - b.each * (1 - b.regard / 400) || (a.seller < b.seller ? -1 : 1));
    // the cheapest of those who can send a good part of it; where they are not enough, the largest of the others
    const big = from.filter((x) => x.turn >= gap / 4).slice(0, R.opening.sellers), pick = [...big]; let can = big.reduce((n, x) => n + x.turn, 0);
    for (const x of [...from].sort((a, b) => b.turn - a.turn)) { if (can >= gap) break; if (!pick.includes(x)) { pick.push(x); can += x.turn; } }
    const take = new Map<string, number>(); let left = gap;
    for (const cap of [R.opening.share * gap, Infinity]) for (const x of pick) { const had = take.get(x.seller) ?? 0, n = Math.min(left, cap - had, x.turn - had); if (n > 1e-6) { take.set(x.seller, had + n); left -= n; } }
    for (const x of from) { const n = take.get(x.seller); if (n) signed.push({ id: '', partner: x.seller, give: { money: (n / x.arrives) * x.each }, get: { bag: { [id]: n / x.arrives } }, since: turn, arrives: x.arrives }); }
  });
  const n = signed.length;
  useMarket.setState((s) => ({ seq: seq + n, contracts: [...s.contracts, ...signed.map((c, i) => { const term = Math.round(least + (most - least) * ((i * 0.618034) % 1)); return { ...c, id: `C${seq + 1 + i}`, turnsLeft: term, term }; })], openBill: STOCK_IDS.map((id) => signed.reduce((m, c) => m + (c.get.bag![id] ? c.give.money! * c.arrives : 0), 0)), price: null, last: null, n0: null, even: null }));
  setPrices(world);
}
/** (the checks of the bare market open without them) */
export const openWithDeals = { on: true };

/* ---- money and goods ------------------------------------------------------------------------------------------------ */

const treasury = () => useSimStore.getState().treasury;

/** Every import is paid for in full. People and firms go on paying the state what their normal imports cost when the campaign began, for as much of it as reaches them
 *  (whether it was bought or made at home): so at the start nothing changes, dearer goods hurt, and every new farm and well shows in the treasury. */
const grownSince = (nation: string): number => { const was = openingLedger(nation)?.gdp ?? 0; return was > 0 ? (nationLedger(nation)?.gdp ?? was) / was : 1; };
export function householdsPay(nation: string): number {
  ready();
  const { opening, openBill } = useMarket.getState(), unmet = useStockpiles.getState().unmet[nation] ?? {}, p0 = openingPrices();
  if (openBill) return grownSince(nation) * STOCK_IDS.reduce((n, id, k) => n + openBill[k] * (1 - (unmet[id] ?? 0)), 0);
  return opening ? R.freightUsual * grownSince(nation) * STOCK_IDS.reduce((n, id, k) => n + (opening[k] ?? 0) * p0[k] * (1 - (unmet[id] ?? 0)), 0) : 0;
}

function note(severity: 'LOW' | 'MEDIUM' | 'HIGH', headline: string, detail?: string, id?: string): void {
  useNotificationStore.getState().push({ id: id ?? crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'ECONOMIC', severity, headline, detail });
}

/** Move goods between two depots now; what arrives counts as imported. */
function ship(from: string, to: string, id: StockId, sent: number, arrived: number): void {
  const st = useStockpiles.getState(), me = playerActor();
  if (from === me) noteGoods({ [id]: -sent }, 'Sold abroad'); if (to === me) noteGoods({ [id]: arrived }, 'Bought abroad');
  const world = sides();
  const total = (n: string) => { const s = world.get(n); const k = STOCK_IDS.indexOf(id); return s ? s.own[k] + s.imp[k] : 0; };
  useStockpiles.setState({ stock: { ...st.stock, [from]: { ...st.stock[from], [id]: Math.max(0, total(from) - sent) }, [to]: { ...st.stock[to], [id]: total(to) + arrived } } });
  const imported = useMarket.getState().imported;
  useMarket.setState({ imported: { ...imported, [to]: { ...imported[to], [id]: (imported[to]?.[id] ?? 0) + arrived } } });
  touchStockpiles();
}

// cocoa of ours sweetens whoever we have a deal with (config/ores)
addOpinionTerm((a, b) => { const k = b === playerActor() ? oreOf(b, 'cocoa') : 0; return k > 0 && useMarket.getState().contracts.some((c) => c.partner === a) ? Math.round(k) : 0; }, 'Our cocoa');

/* ---- ending contracts ------------------------------------------------------------------------------------------------ */

/** Everything signed on the same paper. */
const familyOfDeal = (c: Contract): Contract[] => (c.family ? useMarket.getState().contracts.filter((x) => x.family === c.family) : [c]);
function dropContract(c: Contract, why: string): void {
  const st = useMarket.getState(), all = new Set(familyOfDeal(c).map((x) => x.id)); if (!st.contracts.some((x) => x.id === c.id)) return;
  useMarket.setState({ contracts: st.contracts.filter((x) => !all.has(x.id)), report: { ...st.report, ended: [...st.report.ended, { partner: c.partner, why }] } });
  const res = bagList(c.get.bag)[0];
  note('HIGH', `Deal with ${nameOf(c.partner)} ended`, `${why}.${res ? ` It brought us ${amountGoods(res, c.get.bag![res]!)} a turn.` : ''}`, `deal-over:${res ?? ''}:${c.id}`);
}

/** A deal broken costs whoever broke it trust and name, by how much of it was still to run. */
const owedBack = (c: Contract, kin: readonly Contract[]): number => { const l = kin.find((x) => x.owed); return l ? l.owed![Math.min(l.owed!.length - 1, Math.max(0, termOf(l) - l.turnsLeft))] : c.ahead?.money ?? 0; };
function wordBroken(by: string, c: Contract, kin: readonly Contract[] = [c]): void {
  const me = playerActor();
  if (!me || !by) return;
  const share = Math.max(R.cancelFloor, Math.min(1, c.turnsLeft / termOf(c))), other = by === me ? c.partner : me;
  // what was paid ahead for the turns that will not come goes back
  const back = owedBack(c, kin);
  if (by === me && back > 0) { spendTreasury(back, 'goods'); aiReceive(c.partner, back); } else if (by !== me && back < 0 && aiPay(c.partner, -back)) spendTreasury(back, 'goods');
  adjust(by, other, -HONOUR.broken.name * share, `Broke a trade deal with ${nameOf(other)}`, useSimStore.getState().gameHours, -HONOUR.broken.trust * share);
}

/** War, embargo and cut ties end what they touch the moment they happen. */
function closeForbidden(): void {
  const me = playerActor();
  const st = useMarket.getState();
  if (!me || !st.contracts.length) return;
  const link = links();
  for (const c of st.contracts) {
    const why = !useWorldStore.getState().nations.has(c.partner) || !isSovereign(c.partner) ? `${nameOf(c.partner)} is no longer a state` : link(me, c.partner).blocked;
    if (why) dropContract(c, why);
  }
}

let watching = false;
function watch(): void {
  if (watching) return;
  watching = true;
  useDiplomacyStore.subscribe((s, p) => { if (s.sanctions !== p.sanctions || s.wars !== p.wars || s.severed !== p.severed) closeForbidden(); });
}

/* ---- the turn ------------------------------------------------------------------------------------------------------- */

/** One turn (spec section 3): close, deliver contracts, match the market, burn and cap; then set up the next. Returns the new depots. */
type Depots = Record<string, Partial<Record<StockId, number>>>;
export const marketTurn = (flows: Map<string, Flow>, stock: Depots): { stock: Depots; unmet: Depots } => whole(marketSteps(flows, stock));
/** The market's turn in small bites: one good after another. */
export function* marketSteps(flows: Map<string, Flow>, stock: Depots): Bits<{ stock: Depots; unmet: Depots }> {
  ready();
  const me = playerActor();
  const byHand = useMarket.getState().report.bought.filter((b) => b.byHand).map(({ byHand: _, ...b }) => b);
  const soldByHand = useMarket.getState().report.sold.filter((b) => b.byHand).map(({ byHand: _, ...b }) => b);
  useMarket.setState({ report: { ...noReport(), bought: byHand, sold: soldByHand }, taken: {}, turn: useMarket.getState().turn + 1 });
  closeForbidden();

  const world = sides(flows, stock);
  const link = links();
  const made = new Map([...world.values()].map((s) => [s.id, [...s.made]]));
  const out = new Map([...world.keys()].map((n) => [n, new Array<number>(K).fill(0)]));
  const mine = me ? world.get(me) : undefined;
  const p0 = openingPrices();
  /** What trade brings each nation this turn. */
  const came0 = new Map([...world.keys()].map((n) => [n, new Array<number>(K).fill(0)]));
  const report = useMarket.getState().report;
  if (me && mine) { report.allowance = householdsPay(me); if (report.allowance > 0) spendTreasury(-report.allowance, 'goods'); }
  /** What the open market brought each country in money, and cost it. */
  const earned = new Map<string, number>(), spent = new Map<string, number>(), tally = (m: Map<string, number>, id: string, v: number) => m.set(id, (m.get(id) ?? 0) + v);
  /** Own goods (depot, then this turn's making) still there to leave. */
  const free = (s: Side, k: number) => s.own[k] + made.get(s.id)![k] - out.get(s.id)![k];

  const held = new Map<string, number>(), heldKin = new Set<string>();
  /* contracts, in the order signed: a promise comes before the supplier's own use */
  for (const c of [...useMarket.getState().contracts]) {
    const them = world.get(c.partner), kin = familyOfDeal(c);
    if (!mine || !them || (c.family && !kin.some((x) => x.id === c.id))) continue; // (its paper ended a moment ago)
    if (c.family && heldKin.has(c.family)) { held.set(c.id, (c.waited ?? 0) + 1); continue; }
    const l = link(mine.id, them.id);
    const short = (s: Side, o: Offer) => STOCK_IDS.some((id, k) => (o.bag?.[id] ?? 0) > free(s, k) + 1e-6);
    const pay = c.give.money ?? 0;
    if (l.arrives <= 0.005) { dropContract(c, 'Nothing gets through any more: the way is shut'); continue; }
    // no money: the seller sends nothing and waits a little
    if (pay > 0 && pay > treasury() && (c.waited ?? 0) < R.waitTurns) { held.set(c.id, (c.waited ?? 0) + 1); if (c.family) heldKin.add(c.family); continue; }
    if ((pay > 0 && pay > treasury()) || short(mine, c.give)) { dropContract(c, pay > treasury() ? 'We could not pay' : 'We did not have the goods'); shiftOpinion(c.partner, R.cancelOpinion); wordBroken(me!, c, kin); continue; }
    // what they pay for goods they are short of is in their budget already, like ours; the rest comes out of their reserves
    const due0 = c.get.money ?? 0, budget = STOCK_IDS.reduce((n, id, k) => n + Math.min(c.give.bag?.[id] ?? 0, Math.max(0, them.use[k] - them.made[k])) * p0[k], 0);
    if (due0 > budget && !aiPay(c.partner, due0 - budget)) { dropContract(c, `${nameOf(c.partner)} could not pay`); wordBroken(c.partner, c, kin); continue; }
    const lacking = short(them, c.get);
    let arrivedShare = l.arrives;
    STOCK_IDS.forEach((id, k) => {
      for (const [from, to, amount] of [[mine, them, c.give.bag?.[id] ?? 0], [them, mine, c.get.bag?.[id] ?? 0]] as const) {
        if (amount <= 0) continue;
        const sent = Math.min(amount, Math.max(0, free(from, k)));
        out.get(from.id)![k] += sent * l.arrives;
        to.imp[k] += sent * l.arrives;
        came0.get(to.id)![k] += sent * l.arrives;
        noteTrade(from.id, to.id, sent * l.arrives * p0[k], id, to.use[k] > to.made[k]);
        if (from === them) arrivedShare = (sent / amount) * l.arrives;
      }
    });
    const goodsIn = STOCK_IDS.some((id) => (c.get.bag?.[id] ?? 0) > 0);
    if (pay > 0) {
      const due = pay * (goodsIn ? arrivedShare : 1);
      spendTreasury(due, 'goods');
      aiReceive(c.partner, due);
      STOCK_IDS.forEach((id) => {
        const units = (c.get.bag?.[id] ?? 0) * arrivedShare;
        if (units > 0) report.bought.push({ from: c.partner, res: id, units, money: due });
      });
    }
    const receive = c.get.money ?? 0;
    if (receive > 0) {
      spendTreasury(-receive, 'goods');
      const gave = STOCK_IDS.find((id) => (c.give.bag?.[id] ?? 0) > 0);
      if (gave) report.sold.push({ to: c.partner, res: gave, units: c.give.bag![gave]!, money: receive });
    }
    useMarket.setState({ contracts: useMarket.getState().contracts.map((x) => (x.id === c.id ? { ...x, arrives: l.arrives } : x)) });
    if (lacking) { dropContract(c, `${nameOf(c.partner)} did not have the goods`); wordBroken(c.partner, c); }
  }

  /* the open market, at the prices fixed at the end of the last turn */
  const prices = useMarket.getState().price!;
  const aiStep = useMarket.getState().aiStep;
  for (const [k, id] of STOCK_IDS.entries()) {
    const price = prices[k];
    if (price === null) continue;
    yield;
    const sellers: Seller[] = [], buyers: Buyer[] = [];
    for (const s of world.values()) {
      const units = Math.min(listed(me, s, k), Math.max(0, free(s, k)));
      if (units > 0) sellers.push({ id: s.id === me ? ELSEWHERE : s.id, units, markup: aiStep[k] });
      const want = wantOf(me, s, k);
      if (want <= 1e-9) continue;
      if (s.id === me) continue; // we buy by deals alone
      const cover = s.use[k] > 0 ? (s.own[k] + s.imp[k]) / s.use[k] : Infinity;
      buyers.push({ id: s.id, want, ceiling: aiCeiling(cover), money: Infinity, cover });
    }
    const way = links(id), fills: Fill[] = match(buyers, sellers, price, (a, b) => (b !== ELSEWHERE ? way(a, b) : { blocked: a === me ? 'Ours' : null, distance: 1, bloc: false, sanctioned: false, arrives: 1 }));
    for (const f of fills) {
      if (f.seller !== ELSEWHERE) { out.get(f.seller)![k] += f.units; noteTrade(f.seller, f.buyer, f.units * price, id, true); }
      world.get(f.buyer)!.imp[k] += f.units;
      came0.get(f.buyer)![k] += f.units;
      if (f.seller !== ELSEWHERE) tally(earned, f.seller, f.units * price * (1 + aiStep[k]) * R.stateShare);
      tally(spent, f.buyer, f.units * f.paid);
    }
  }
  yield;

  /* the books of the others: what they sold, less what they bought past their normal imports */
  {
    const { bills, tradeNet } = useMarket.getState(), next: Record<string, number> = {};
    for (const id of world.keys()) {
      if (id === me) continue;
      const now = ((earned.get(id) ?? 0) + (bills[id] ?? 0) * R.freightUsual * grownSince(id) - (spent.get(id) ?? 0)) * 52, was = tradeNet[id];
      next[id] = was === undefined ? now : was + (now - was) / R.netTurns;
    }
    useMarket.setState({ tradeNet: next });
  }

  /* burn and cap */
  const next: Record<string, Partial<Record<StockId, number>>> = {};
  const unmet: Record<string, Partial<Record<StockId, number>>> = {};
  const imported: State['imported'] = {}, arrived: State['arrived'] = {}, left: State['left'] = {};
  for (const s of world.values()) {
    STOCK_IDS.forEach((id, k) => {
      const came = came0.get(s.id)![k];
      if (came > 1e-9) (arrived[s.id] ??= {})[id] = came;
      const went = out.get(s.id)![k];
      if (went > 1e-9) (left[s.id] ??= {})[id] = went;
    });
    const depot: Partial<Record<StockId, number>> = {}, imp: Partial<Record<StockId, number>> = {};
    let any = false;
    STOCK_IDS.forEach((id, k) => {
      const gone = out.get(s.id)![k];
      const fromOwn = Math.min(s.own[k], gone);
      const left = Math.max(0, made.get(s.id)![k] - (gone - fromOwn));
      // what is built and made is not burnt here: its goods stay in the depot until the bills are paid (store/works)
      const b = burn(s.own[k] - fromOwn, s.imp[k], left, s.use[k] - s.flow.make[k], s.cap[k] + s.flow.make[k]);
      depot[id] = b.own + b.imported;
      if (b.imported > 0) imp[id] = b.imported;
      if (b.unmet > 1e-9 && s.use[k] > 0) (unmet[s.id] ??= {})[id] = Math.min(1, b.unmet / s.use[k]);
      if (depot[id]! > 0) any = true;
    });
    if (any || stock[s.id]) next[s.id] = depot;
    if (Object.keys(imp).length) imported[s.id] = imp;
  }

  /* set up the next turn */
  const st = useMarket.getState();
  const contracts = st.contracts.map((c): Contract => held.has(c.id) ? { ...c, waited: held.get(c.id) } : ({ ...c, waited: undefined, turnsLeft: c.turnsLeft - 1, ...(c.ahead ? { ahead: c.ahead.turns > 1 ? { money: c.ahead.money * (1 - 1 / c.ahead.turns), turns: c.ahead.turns - 1 } : undefined } : {}) }));
  for (const c of contracts) {
    // a deal run to the end earns trust, a little as it goes and more when it is done; there is a ceiling on what deals alone can buy
    if (c.waited) continue;
    const run = termOf(c) - c.turnsLeft;
    const gain = c.turnsLeft <= 0 ? R.finishOpinion : run % R.keepEvery === 0 ? R.keepOpinion : 0;
    if (gain > 0) keepRegard(c.partner, gain);
    if (c.turnsLeft === R.endWarn && termOf(c) > R.endWarn && !c.keep) note('MEDIUM', `Deal with ${nameOf(c.partner)} ends in ${R.endWarn} turns`, `${bringsWords(c)} Renew it, or find another.`, `deal-end:${c.id}`);
    if (c.turnsLeft <= 0) st.report.ended.push({ partner: c.partner, why: 'The term is over' });
  }
  tellWaiting(contracts.filter((c) => c.waited));
  useMarket.setState({ imported, arrived, left, contracts: contracts.filter((c) => c.turnsLeft > 0) });
  yield;
  const after = sides(flows, { ...stock, ...next });
  setPrices(after);
  callBids(after);
  return { stock: next, unmet };
}

/** What the deals of ours bring next turn and take, by good: those the seller waits on bring nothing. */
export function dealFlows(): { in: number[]; out: number[] } {
  ready();
  const { contracts } = useMarket.getState(), wait = nextTurnHas.waiting(), on = contracts.filter((c) => !wait.has(c.id));
  return { in: STOCK_IDS.map((id) => on.reduce((n, c) => n + (c.get.bag?.[id] ?? 0) * (c.arrives ?? 1), 0)), out: STOCK_IDS.map((id) => on.reduce((n, c) => n + (c.give.bag?.[id] ?? 0) * (c.arrives ?? 1), 0)) };
}
/** "It brings us 85K barrels of oil a turn." */
const bringsWords = (c: Contract): string => { const say = (o: Offer) => [o.money ? money(o.money) : '', ...bagList(o.bag).map((id) => amountGoods(id, o.bag![id]!))].filter(Boolean).join(' and '); return `It brings us ${say(c.get) || 'nothing'} a turn${c.give.money || bagList(c.give.bag).length ? ` for ${say(c.give)}` : ''}.`; };
function tellWaiting(list: readonly Contract[]): void {
  const id = 'deals-wait'; if (!list.length) { useNotificationStore.getState().dismiss(id); return; }
  const last = Math.max(...list.map((c) => c.waited!)), left = R.waitTurns - last;
  useNotificationStore.getState().dismiss(id);
  note('HIGH', list.length === 1 ? `${nameOf(list[0].partner)} waits for our money` : `${list.length} sellers wait for our money`, `Nothing comes until we can pay ${money(list.reduce((n, c) => n + (c.give.money ?? 0), 0))} a turn. ${left > 0 ? `They wait ${left} more turn${left === 1 ? '' : 's'}, then the deal is over and they think less of us.` : 'If we cannot pay next turn, the deal is over and they think less of us.'}`, id);
}

/** Regard earned by keeping deals: only while what trade has bought with them is under the ceiling. */
function keepRegard(partner: string, by: number): void {
  const me = playerActor();
  if (!me) return;
  if ((useDiplomacyStore.getState().deltas[dirKey(partner, me)] ?? 0) >= R.keepCap) return;
  shiftOpinion(partner, by);
}

function shiftOpinion(partner: string, by: number): void {
  const me = playerActor();
  if (!me) return;
  const d = useDiplomacyStore.getState();
  const key = dirKey(partner, me);
  useDiplomacyStore.setState({ deltas: { ...d.deltas, [key]: (d.deltas[key] ?? 0) + by }, rev: d.rev + 1 });
}

/* ---- the player's market -------------------------------------------------------------------------------------------- */

export function marketView(_nation: string): MarketRow[] {
  ready();
  const st = useMarket.getState();
  return STOCK_IDS.map((id, k) => {
    const price = st.price?.[k] ?? null, last = st.last?.[k] ?? null;
    const sellers = st.sellers[k] ?? 0, offered = st.offered[k] ?? 0, wanted = st.wanted[k] ?? 0;
    const says = price === null ? 'Nobody is selling.' : offered > 1.25 * wanted ? 'More on sale than the world needs: cheap.' : wanted > 1.25 * offered ? 'More wanted than is on sale: dear.' : 'Supply and need are about even.';
    return { id, price, change: price && last ? price / last - 1 : 0, sellers, offered, wanted, says };
  });
}

export function listingsFor(buyer: string, res: StockId): Listing[] {
  ready();
  const me = playerActor();
  const k = STOCK_IDS.indexOf(res);
  const st = useMarket.getState();
  const price = st.price?.[k];
  if (price === null || price === undefined) return [];
  const link = links(res);
  const rows: Listing[] = [];
  for (const s of sides().values()) {
    if (s.id === buyer || s.id === me) continue;
    // buying now takes from what is already in their depot: this turn's making is not there yet
    const units = Math.max(0, Math.min(listed(me, s, k) - (st.taken[`${s.id}|${res}`] ?? 0), s.own[k]));
    if (units < 1) continue;
    const l = link(buyer, s.id), add = buyer === me ? askExtra(s.id, me) : 0;
    const markup = st.aiStep[k] ?? 0;
    const ask = price * (1 + markup);
    rows.push({ id: `${s.id}|${res}`, seller: s.id, res, units, markup, price: ask, delivered: deliveredPrice(ask, l) * (1 + (add ?? 0)), arrives: l.arrives, ok: !l.blocked && l.arrives > 0 && add !== null, reason: l.blocked ?? (l.arrives > 0 ? add === null ? 'Will not sell to us: they dislike us' : undefined : 'A blockade lets nothing through') });
  }
  return rows.sort((a, b) => Number(b.ok) - Number(a.ok) || a.delivered - b.delivered || a.seller.localeCompare(b.seller));
}

/** What a seller asks of us: at once out of its stores, and a turn out of what it makes more than it uses. A country that is cool to us asks more; one that dislikes us does not sell. */
export interface Seller1 { seller: string; /** Units to be had now, and a turn. */ once: number; turn: number; /** Dollars a unit, here. */ each: number; /** What they ask on top of (or under) the going price, for how they see us. */ add: number; arrives: number; regard: number; ok: boolean; reason?: string }
/** How they see us, as a share on the price; null: they will not sell. */
export const askExtra = (seller: string, me: string): number | null => R.premium.find((p) => useDiplomacyStore.getState().opinionOf(seller, me) >= p.from)?.add ?? null;
export function offersFor(res: StockId, world = sides()): Seller1[] {
  const me = playerActor(), k = STOCK_IDS.indexOf(res), st = useMarket.getState(), price = st.price?.[k];
  if (!me || price == null) return [];
  const link = links(res), out: Seller1[] = [], ask = price * (1 + (st.aiStep[k] ?? 0));
  for (const s of world.values()) {
    if (s.id === me) continue;
    const once = Math.max(0, Math.min(listed(me, s, k) - (st.taken[`${s.id}|${res}`] ?? 0), s.own[k])), turn = Math.max(0, s.made[k] - s.use[k] - contractFlow(me, s.id, k, 'out'));
    if (once < 1 && turn < 1) continue;
    const l = link(me, s.id), add = askExtra(s.id, me);
    out.push({ seller: s.id, once: once * l.arrives, turn: turn * l.arrives, each: deliveredPrice(ask, l) * (1 + (add ?? 0)), add: add ?? 0, arrives: l.arrives, regard: useDiplomacyStore.getState().opinionOf(s.id, me), ok: !l.blocked && l.arrives > 0 && add !== null, reason: l.blocked ?? (l.arrives > 0 ? add === null ? 'Will not sell to us: they dislike us' : undefined : 'A blockade lets nothing through') });
  }
  return out.sort((a, b) => Number(b.ok) - Number(a.ok) || a.each - b.each || (a.seller < b.seller ? -1 : 1));
}
/** The price of a good at the end of each turn, a year back at most. */
export const priceCurve = (res: StockId): number[] => { ready(); const k = STOCK_IDS.indexOf(res); return (useMarket.getState().curve ?? []).map((l) => l[k]).filter((p): p is number => p !== null && p !== undefined); };
/** Who needs the most of it and does not make enough: units a turn, ours left out. */
export function needing(res: StockId, most = 6): { nation: string; units: number; all: number }[] {
  ready(); const me = playerActor(), k = STOCK_IDS.indexOf(res);
  return [...sides().values()].filter((s) => s.id !== me).map((s) => ({ nation: s.id, units: wantOf(me, s, k), all: s.use[k] })).filter((x) => x.units >= 1).sort((a, b) => b.units - a.units || (a.nation < b.nation ? -1 : 1)).slice(0, most);
}
export const sellersOf = (res: StockId): Seller1[] => { ready(); return offersFor(res); };
/** What a seller asks for a unit here today, whether it has more to spare or not; null: it does not sell to us. */
export function askToday(res: StockId, seller: string): number | null {
  ready(); const me = playerActor(), k = STOCK_IDS.indexOf(res), st = useMarket.getState(), price = st.price?.[k], add = me ? askExtra(seller, me) : null; if (!me || price == null || add === null) return null;
  const l = links(res)(me, seller); return l.blocked || l.arrives <= 0 ? null : deliveredPrice(price * (1 + (st.aiStep[k] ?? 0)), l) * (1 + add);
}
/** So much a turn from one seller, for so many turns, starting with the turn that comes. `units`: what reaches us. */
export function buyATurn(res: StockId, seller: string, units: number, turns: number): Result & { id?: string } {
  const x = sellersOf(res).find((s) => s.seller === seller);
  if (!x) return { ok: false, reason: 'That offer is gone' };
  if (!x.ok) return { ok: false, reason: x.reason };
  if (units < 1) return { ok: false, reason: 'Pick an amount' };
  if (units > x.turn * (1 + 1e-6)) return { ok: false, reason: x.turn < 1 ? `${nameOf(seller)} uses all it makes: it can only sell once, out of its stores` : `${nameOf(seller)} can spare ${amountOf(res, Math.floor(x.turn))} a turn` };
  return { ok: true, id: signContract(seller, { money: (units / x.arrives) * x.each }, { bag: { [res]: units / x.arrives } }, turns) };
}

/* ---- what we put up for sale ------------------------------------------------------------------------------------------- */

/** The price a unit of a post asks for today. */
export const askOf = (res: StockId, markup: Markup): number => { ready(); const k = STOCK_IDS.indexOf(res); return (useMarket.getState().price?.[k] ?? openingPrices()[k]) * (1 + markup); };
export const posts = (): readonly Post[] => useMarket.getState().posts;
/** Units of our own we could still post (what was bought abroad is never sold on). */
export function canPost(res: StockId, aTurn = false): number {
  const me = playerActor(), s = me ? sideOf(me) : undefined;
  if (aTurn) return s ? Math.max(0, Math.floor(s.made[STOCK_IDS.indexOf(res)] - s.use[STOCK_IDS.indexOf(res)] - contractFlow(me, me!, STOCK_IDS.indexOf(res), 'out') - useMarket.getState().posts.reduce((n, p) => n + (p.res === res && p.turns ? p.units : 0), 0) + 1e-6)) : 0;
  return s ? Math.max(0, Math.floor((s.own[STOCK_IDS.indexOf(res)] - posted(res)) * (squeezed(res) === me ? RANK.squeeze.own : 1) + 1e-6)) : 0;
}
/** Put goods up for sale. Buyers come forward at the end of the turn. */
export function post(res: StockId, units: number, markup: Markup, turns?: number): Result {
  ready();
  const st = useMarket.getState(), n = Math.floor(units);
  if (n < 1) return { ok: false, reason: 'Pick an amount' };
  if (n > canPost(res, !!turns)) return { ok: false, reason: turns ? 'We do not make that much more than we use' : 'We do not have that much of our own' };
  if (st.posts.length >= R.post.atMost) return { ok: false, reason: `${R.post.atMost} offers are up already: take one down first` };
  useMarket.setState({ seq: st.seq + 1, posts: [...st.posts, { id: `P${st.seq + 1}`, res, units: n, markup, since: st.turn, bids: null, ...(turns ? { turns } : {}) }] });
  touchStockpiles();
  return { ok: true };
}
/** Ask another price: whoever had come forward goes, and the world answers anew at the end of the turn. */
export function reprice(id: string, markup: Markup): void {
  useMarket.setState((s) => ({ posts: s.posts.map((p) => (p.id === id ? { ...p, markup, bids: null } : p)) }));
  useNotificationStore.getState().dismiss(`post:${id}`);
}
export function withdraw(id: string): void {
  useMarket.setState((s) => ({ posts: s.posts.filter((p) => p.id !== id) }));
  useNotificationStore.getState().dismiss(`post:${id}`);
  touchStockpiles();
}

/** What a country would buy from us: what it lacks each turn, and shells and explosives while a war eats them. */
const lacks = (me: string, s: Side, k: number): number => {
  const war = s.flow.extra[k] - Math.max(0, s.made[k] - (s.use[k] - s.flow.extra[k]));
  return Math.max(wantOf(me, s, k), STOCK_IDS[k] === 'AMMO' || STOCK_IDS[k] === 'BLAST' ? war : 0);
};
const named = (id: StockId): number => 1 + rankPrice(playerActor() ?? '', id); // a name for it: whoever makes the most sells dearer
/** The end of a turn: who wants what we have up, and what each would pay. */
function callBids(world: Map<string, Side>): void {
  const me = playerActor(), st = useMarket.getState();
  if (!me || !st.posts.length) return;
  const p0 = openingPrices(), mine = world.get(me), opinion = useDiplomacyStore.getState().opinionOf;
  const next = st.posts.flatMap((p): Post[] => {
    const k = STOCK_IDS.indexOf(p.res), price = st.price?.[k] ?? p0[k], link = links(p.res), bids: Bid[] = [];
    // the country may have used some of it since
    const units = Math.min(p.units, Math.floor((p.turns ? Math.max(0, (mine?.made[k] ?? 0) - (mine?.use[k] ?? 0) - contractFlow(me, me, k, 'out')) : mine?.own[k] ?? 0) + 1e-6));
    if (units < 1) { note('LOW', `Our ${STOCKS[p.res].label.toLowerCase()} is no longer for sale`, p.turns ? 'We need what we make of it ourselves now.' : 'We have used what we had put up.', `unsold:${p.id}`); return []; }
    for (const s of world.values()) {
      if (s.id === me) continue;
      const need = lacks(me, s, k);
      if (need < 0.5 || (p.turns && opinion(s.id, me) < R.offerMinOpinion)) continue;
      const l = link(s.id, me);
      if (l.blocked || l.arrives <= 0) continue;
      const cover = s.use[k] > 0 ? (s.own[k] + s.imp[k]) / s.use[k] : Infinity, top = aiCeiling(cover) - (l.sanctioned ? R.sanction : 0) - (l.duty ?? 0);
      if (top < p.markup - 1e-9) continue;
      const each = named(p.res) * Math.max(price * (1 + p.markup), price * (1 + (p.markup + top) / 2) * (1 - (R.post.feeling * opinion(s.id, me)) / 100)), turns = Math.min(R.post.most, R.post.turns * (1 + Math.floor((top - p.markup) / 0.15 + 1e-6)));
      // what it lacks is in its budget already; past that it can put in a small part of a week's income
      const purse = s.use.reduce((n, u, i) => n + Math.max(0, u - s.made[i]) * p0[i], 0) + R.aiMoneyShare * weeklyRevenue(s.id);
      const n = Math.floor(p.turns ? Math.min(units, need, purse / each) : Math.min(units, need * turns, Math.max(0, s.cap[k] - s.own[k] - s.imp[k]) || need, purse / each));
      if (n >= 1) bids.push({ nation: s.id, units: n, each, arrives: l.arrives, regard: cover < 4 && n >= Math.min(units, need) });
    }
    bids.sort((a, b) => b.units * b.each - a.units * a.each || (a.nation < b.nation ? -1 : 1));
    const best = bids.slice(0, R.post.bids), what = STOCKS[p.res].label.toLowerCase();
    if (best.length) note('MEDIUM', `${best.length === 1 ? `${nameOf(best[0].nation)} wants` : `${best.length} countries want`} our ${what}`, 'Choose who gets it.', `post:${p.id}`);
    else { useNotificationStore.getState().dismiss(`post:${p.id}`); if (p.bids === null) note('LOW', `Nobody wants our ${what} at this price`, 'It stays up. A lower price brings more buyers.', `unsold:${p.id}`); }
    return [{ ...p, units, bids: best }];
  });
  useMarket.setState({ posts: next });
}
/** Sell to one of those who came forward: the goods go and the money comes now. What is left stays up for the others. */
export function sellTo(id: string, nation: string): Result {
  const me = playerActor(), st = useMarket.getState(), p = st.posts.find((x) => x.id === id), b = p?.bids?.find((x) => x.nation === nation);
  if (!me || !p || !b) return { ok: false, reason: 'That offer is gone' };
  const l = links(p.res)(nation, me), k = STOCK_IDS.indexOf(p.res);
  if (l.blocked) return { ok: false, reason: l.blocked };
  if (p.turns) return sellATurn(p, b, me);
  const units = Math.min(b.units, p.units, Math.floor((sides().get(me)?.own[k] ?? 0) + 1e-6));
  if (units < 1) return { ok: false, reason: 'We do not have it any more' };
  const money = units * b.each, left = p.units - units;
  spendTreasury(-money, 'goods');
  ship(me, nation, p.res, units, units * l.arrives);
  if (b.regard) keepRegard(nation, R.post.regard);
  const others = p.bids!.filter((x) => x.nation !== nation).map((x) => ({ ...x, units: Math.min(x.units, left) }));
  // what they needed they have now: they step back from our other posts of the same goods too
  const back = (x: Post): Post => (x.res === p.res && x.bids ? { ...x, bids: x.bids.filter((y) => y.nation !== nation) } : x);
  useMarket.setState((s) => ({
    posts: s.posts.filter((x) => x.id !== id || left >= 1).map((x) => (x.id === id ? { ...x, units: left, bids: others } : back(x))),
    report: { ...s.report, sold: [...s.report.sold, { to: nation, res: p.res, units, money, byHand: true }] },
  }));
  const open = new Set(useMarket.getState().posts.filter((x) => x.bids?.length).map((x) => x.id));
  for (const x of st.posts) if (!open.has(x.id)) useNotificationStore.getState().dismiss(`post:${x.id}`);
  touchStockpiles();
  return { ok: true };
}

/** The same, so much a turn: it becomes a deal, and what is left stays up. */
function sellATurn(p: Post, b: Bid, me: string): Result {
  const units = Math.min(b.units, p.units), left = p.units - units;
  signContract(b.nation, { bag: { [p.res]: units } }, { money: units * b.each }, p.turns!);
  if (b.regard) keepRegard(b.nation, R.post.regard);
  useMarket.setState((s) => ({ posts: s.posts.filter((x) => x.id !== p.id || left >= 1).map((x) => (x.id === p.id ? { ...x, units: left, bids: p.bids!.filter((y) => y.nation !== b.nation).map((y) => ({ ...y, units: Math.min(y.units, left) })) } : x)) }));
  if (!useMarket.getState().posts.find((x) => x.id === p.id)?.bids?.length) useNotificationStore.getState().dismiss(`post:${p.id}`);
  void me; touchStockpiles();
  return { ok: true };
}

/** Buy from one listing now, at the fixed price. */
export function buy(listingId: string, units: number): Result {
  const me = playerActor();
  if (!me) return { ok: false, reason: 'No campaign' };
  const res = listingId.slice(listingId.indexOf('|') + 1) as StockId;
  const k = STOCK_IDS.indexOf(res);
  const l = listingsFor(me, res).find((x) => x.id === listingId);
  if (!l) return { ok: false, reason: 'That offer is gone' };
  if (!l.ok) return { ok: false, reason: l.reason };
  const mine = sides().get(me)!;
  const room = mine.cap[k] - mine.own[k] - mine.imp[k];
  const n = Math.min(units, l.units * l.arrives);
  if (n <= 0) return { ok: false, reason: 'Pick an amount' };
  if (n > room + 1e-6) return { ok: false, reason: room < 1 ? 'Our depot is full' : `Our depot only has room for ${amountOf(res, Math.floor(room))}` };
  const money = n * l.delivered;
  if (money > treasury()) return { ok: false, reason: 'The treasury cannot pay that' };
  spendTreasury(money, 'goods');
  ship(l.seller, me, res, n, n);
  useMarket.setState((s) => ({ taken: { ...s.taken, [listingId]: (s.taken[listingId] ?? 0) + n }, report: { ...s.report, bought: [...s.report.bought, { from: l.seller, res, units: n, money, byHand: true }] } }));
  return { ok: true };
}

/** What trade should do to the treasury next turn with this much in it, and the deals that will have to wait: every contract at its price, and what people and firms pay for theirs. */
export function nextGoodsMoney(have = Infinity): { sum: number; waiting: ReadonlySet<string> } {
  ready(); // before the first look at the market nothing is signed
  const me = playerActor(), waiting = new Set<string>();
  if (!me || !sideOf(me)) return { sum: 0, waiting };
  let sum = householdsPay(me);
  for (const c of useMarket.getState().contracts) {
    const goods = STOCK_IDS.reduce((n, id) => n + (c.get.bag?.[id] ?? 0), 0), arrives = c.arrives ?? 1, pay = c.give.money ?? 0;
    if (pay > 0 && pay > have + sum) { waiting.add(c.id); continue; }
    sum += (c.get.money ?? 0) - pay * (goods > 0 ? arrives : 1);
  }
  return { sum, waiting };
}
/** (a deal is there from the first look, not from the first turn) */
export const openMarket = (): void => ready();
export const tradeReport = (): TradeReport => useMarket.getState().report;

/* ---- contracts ------------------------------------------------------------------------------------------------------ */

export const bagList = (bag?: Bag) => STOCK_IDS.filter((id) => (bag?.[id] ?? 0) > 0);

/** What a deal between us and `partner` has to go on: what each can spare, what they need, what things fetch (store/dealDesk weighs it). */
export interface TradeFacts {
  link: Link;
  /** Units a turn (`standing`) or at once that this side can let go. */
  spare: (who: 'us' | 'them', res: StockId, standing: boolean) => number;
  /** What they want of it a turn, their turns of cover, and the room left in their depot. */
  need: (res: StockId) => number;
  cover: (res: StockId) => number;
  room: (res: StockId) => number;
  price: (res: StockId) => number;
  opening: (res: StockId) => number;
  /** A week of their state income, and the share of their use of a good that comes from us. */
  weekly: number;
  fromUs: number;
}
export function tradeFacts(partner: string): TradeFacts | null {
  ready();
  const me = playerActor();
  if (!me) return null;
  const mine = sideOf(me), them = sideOf(partner);
  if (!mine || !them) return null;
  const at = (r: StockId) => STOCK_IDS.indexOf(r), prices = useMarket.getState().price!, p0 = openingPrices();
  return {
    link: links()(me, partner),
    spare: (who, r, standing) => {
      const s = who === 'us' ? mine : them, k = at(r), out = contractFlow(me, s.id, k, 'out'), flow = Math.max(0, s.made[k] - s.use[k] - out);
      return standing ? flow : Math.max(flow, spareOf(s.own[k], s.made[k], s.use[k], out));
    },
    need: (r) => wantOf(me, them, at(r)),
    cover: (r) => (them.use[at(r)] > 0 ? (them.own[at(r)] + them.imp[at(r)]) / them.use[at(r)] : Infinity),
    room: (r) => Math.max(0, them.cap[at(r)] - them.own[at(r)] - them.imp[at(r)]),
    price: (r) => prices[at(r)] ?? p0[at(r)] * R.hi,
    opening: (r) => p0[at(r)],
    weekly: weeklyRevenue(partner),
    fromUs: Math.max(0, ...STOCK_IDS.map((_, k) => (them.use[k] > 0 ? contractFlow(me, partner, k, 'in') / them.use[k] : 0))),
  };
}

/** Hand goods over now. */
export function shipNow(partner: string, give: Bag, get: Bag): void {
  const me = playerActor()!, l = links()(me, partner);
  for (const id of bagList(give)) ship(me, partner, id, give[id]!, give[id]! * l.arrives);
  for (const id of bagList(get)) ship(partner, me, id, get[id]! * l.arrives, get[id]! * l.arrives);
}
/** A standing deal: these goods and this money, each turn, for so many turns. */
export function signContract(partner: string, give: Offer, get: Offer, turns: number, ahead = 0, bond: { family?: string; owed?: number[] } = {}): string {
  ready();
  const st = useMarket.getState(), id = `C${st.seq + 1}`;
  useMarket.setState({ seq: st.seq + 1, contracts: [...st.contracts, { id, partner, give, get, turnsLeft: turns, term: turns, since: st.turn, arrives: links()(playerActor()!, partner).arrives, ...(Math.abs(ahead) > 1 ? { ahead: { money: ahead, turns } } : {}), ...bond }] });
  touchStockpiles();
  return id;
}

export const deals = (): Deal[] => { ready(); return useMarket.getState().contracts.map((c) => ({ id: c.id, partner: c.partner, give: c.give, get: c.get, turnsLeft: c.turnsLeft, since: c.since, term: termOf(c), served: Math.max(0, termOf(c) - c.turnsLeft), cancelCost: cancelCostOf(c), payBack: Math.max(0, owedBack(c, familyOfDeal(c))), family: c.family, arrives: c.arrives, waited: c.waited ?? 0, keep: !!c.keep })); };

/** Run a deal on for another term, on the same terms. Returns the turns added (0: no such deal, or the partner can no longer trade with us). */
export function renewDeal(id: string, /** Money a turn from now on, when the price has moved. */ pay?: number): number {
  const st = useMarket.getState();
  const c = st.contracts.find((x) => x.id === id);
  if (!c) return 0;
  const me = playerActor();
  if (me && links()(me, c.partner).blocked) return 0;
  const term = Math.max(1, Math.min(52, termOf(c)));
  useMarket.setState({ contracts: st.contracts.map((x) => (x.id === id ? { ...x, ...(pay ? { give: { ...x.give, money: pay } } : {}), turnsLeft: x.turnsLeft + term, term: termOf(x) + term } : x)) });
  useNotificationStore.getState().dismiss(`deal-end:${id}`); // renewed: it no longer ends
  touchStockpiles();
  return term;
}

/** A standing order: it is signed again by itself as it runs out, if they still will. */
export const keepDeal = (id: string, on: boolean): void => { useMarket.setState((s) => ({ contracts: s.contracts.map((c) => (c.id === id ? { ...c, keep: on ? true : undefined } : c)) })); touchStockpiles(); };
export const keptDeals = (): string[] => useMarket.getState().contracts.filter((c) => c.keep && c.turnsLeft <= 1).map((c) => c.id);
export function cancelDeal(id: string): void {
  const c = useMarket.getState().contracts.find((x) => x.id === id);
  if (!c) return;
  const kin = familyOfDeal(c), long = kin.reduce((a, b) => (b.turnsLeft > a.turnsLeft ? b : a));
  useMarket.setState((s) => ({ contracts: s.contracts.filter((x) => !kin.some((k) => k.id === x.id)) }));
  shiftOpinion(c.partner, cancelCostOf(long));
  wordBroken(playerActor() ?? '', long, kin);
}

/* ---- what others would like of us, and we of them ------------------------------------------------------------------------ */

export interface GoodsIdea { partner: string; res: StockId; units: number; toUs: boolean; value: number }
/** Whoever's need and our spare (or our need and theirs) match best, dearest first: what a standing deal could be about. */
export function goodsIdeas(most = 4, busy: ReadonlySet<string> = new Set()): GoodsIdea[] {
  ready();
  const me = playerActor(), world = sides(), mine = me ? world.get(me) : undefined;
  if (!me || !mine) return [];
  const dealing = new Set([...busy, ...useMarket.getState().contracts.map((c) => c.partner)]);
  const link = links(), prices = useMarket.getState().price!, opinion = useDiplomacyStore.getState().opinionOf;
  const out: GoodsIdea[] = [];
  STOCK_IDS.forEach((id, k) => {
    const price = prices[k];
    if (price === null) return;
    const mySpare = Math.max(0, mine.made[k] - mine.use[k] - contractFlow(me, me, k, 'out')), myGap = Math.max(0, mine.use[k] - mine.made[k]);
    const cover = mine.use[k] > 0 ? (mine.own[k] + mine.imp[k]) / mine.use[k] : Infinity, short = cover < R.reserveTurns;
    if (mySpare < 1 && !(short && myGap >= 1)) return;
    for (const them of world.values()) {
      if (them.id === me || dealing.has(them.id)) continue;
      const toThem = Math.floor(Math.min(Math.max(0, them.use[k] - them.made[k]), mySpare));
      const toUs = short ? Math.floor(Math.min(myGap, Math.max(0, them.made[k] - them.use[k] - contractFlow(me, them.id, k, 'out')))) : 0;
      const units = Math.max(toThem, toUs), value = units * price;
      if (units < 1 || (out.length >= most && value <= out[out.length - 1].value)) continue;
      if (opinion(them.id, me) < R.offerMinOpinion || link(me, them.id).blocked) continue;
      out.push({ partner: them.id, res: id, units, toUs: toUs > toThem, value });
      out.sort((x, y) => y.value - x.value || (x.partner < y.partner ? -1 : 1));
      if (out.length > most) out.pop();
    }
  });
  return out;
}
