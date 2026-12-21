/**
 * The open market, contracts and AI offers (docs/SPEC_MARKET.md): the state, the turn, and what the screens call.
 * Screens reach all of it through `store/stockpiles`, which re-exports the views below. The arithmetic is sim/stockMarket.
 * Stock itself stays in `useStockpiles`; what arrived by trade is remembered here as `imported` and can never be sold on.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { STOCK_IDS, STOCKS, type Bag, type StockId, AMMO_RULES } from '@/config/stockpiles';
import { MARKET_RULES as R, type Markup, type Share } from '@/config/stockMarket';
import { RESOURCE } from '@/config/economy';
import { standardPrice, wantedOf, spareOf, aiCeiling, aiMarkup, burn, match, premiumFor, deliveredPrice, type Link, type Fill, type Seller, type Buyer } from '@/sim/stockMarket';
import { worldMaking, capOf, openingOf, type Flow } from '@/sim/stockpiles';
import { priceIndex, marketScale } from '@/sim/market';
import { resourceById } from '@/config/resources';
import { nationStatsMap } from '@/features/menu/nationStats';
import { nationLedger } from '@/sim/nationLedger';
import { isSovereign, hasNoGovernment } from '@/sim/sovereignty';
import { reachBetween } from '@/sim/war';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { yearsElapsed } from '@/sim/growth';
import { spendTreasury } from '@/engine/engineSingleton';
import { flowsNow, useStockpiles, touchStockpiles, type Offer, type Deal, type Result } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useOrgStore, allOrgs } from '@/store/orgStore';
import { mapSides } from '@/store/unitStore';
import { blockadeShareOf } from '@/store/marketWatch';
import { borderNations } from '@/store/tradeViews';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';

const K = STOCK_IDS.length;

/* ---- shapes the screens see ---------------------------------------------------------------------------------------- */

export interface Sale { res: StockId; amount: Share; markup: Markup; turnsLeft: number | null }
export interface BuyOrder { res: StockId; on: boolean; maxMarkup: Markup }
export interface MarketRow { id: StockId; price: number | null; change: number; sellers: number; offered: number; wanted: number; says: string }
export interface Listing { id: string; seller: string; res: StockId; units: number; markup: Markup; price: number; delivered: number; arrives: number; ok: boolean; reason?: string }
export interface DealOffer { id: string; partner: string; give: Offer; get: Offer; turns: number; expiresIn: number; says: string }
/** A contract may be refused with other terms the partner would take. */
export type Quote = Result & { counter?: { give: Offer; get: Offer } };
export interface TradeReport {
  sold: { to: string; res: StockId; units: number; money: number }[];
  bought: { from: string; res: StockId; units: number; money: number; byHand?: boolean }[];
  allowance: number;
  ended: { partner: string; why: string }[];
}

interface Contract { id: string; partner: string; give: Offer; get: Offer; turnsLeft: number; since: number; arrives: number; /** turns in the term (older saves: worked out) */ term?: number }
const termOf = (c: Contract): number => Math.max(1, c.term ?? useMarket.getState().turn - c.since + c.turnsLeft);
/** What ending `c` now costs in regard: the whole of it at the start, a quarter of it in the last stretch. */
const cancelCostOf = (c: Contract): number => Math.round(R.cancelOpinion * Math.max(R.cancelFloor, Math.min(1, c.turnsLeft / termOf(c)))) || R.cancelOpinion;

interface State {
  /** The player's standing listings and buy orders; absent = the default (on). null = switched off. */
  sales: Partial<Record<StockId, Omit<Sale, 'res'> | null>>;
  orders: Partial<Record<StockId, Omit<BuyOrder, 'res'>>>;
  contracts: Contract[];
  offers: DealOffer[];
  seq: number;
  turn: number;
  /** Standard price by stock, fixed until the next turn (null: no sellers), and the turn before's. */
  price: (number | null)[] | null;
  last: (number | null)[] | null;
  sellers: number[];
  offered: number[];
  wanted: number[];
  aiStep: Markup[];
  /** Sellers that counted on day one. */
  n0: number[] | null;
  /** The player's gap (burns more than it makes) on day one: what its budget already pays for. */
  opening: number[] | null;
  openingFor: string | null;
  /** What the last turn brought each nation by trade, and what left it. */
  arrived: Record<string, Partial<Record<StockId, number>>>;
  left: Record<string, Partial<Record<StockId, number>>>;
  /** What of each depot arrived by trade. */
  imported: Record<string, Partial<Record<StockId, number>>>;
  /** Bought from a seller's listing by the player since the last turn: "seller|res". */
  taken: Record<string, number>;
  /** Import allowance not yet used this turn. */
  allowanceLeft: number[];
  report: TradeReport;
}

const noReport = (): TradeReport => ({ sold: [], bought: [], allowance: 0, ended: [] });
const fresh = (): State => ({
  sales: {}, orders: {}, contracts: [], offers: [], seq: 0, turn: 0, price: null, last: null,
  sellers: [], offered: [], wanted: [], aiStep: [], n0: null, opening: null, openingFor: null, arrived: {}, left: {}, imported: {}, taken: {}, allowanceLeft: [], report: noReport(),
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
    if (!isSovereign(id) || hasNoGovernment(id) || nameOf(id) === 'Disputed Territory') continue;
    const s: Side = { id, made: [], use: [], cap: [], flow: f, own: [], imp: [] };
    STOCK_IDS.forEach((r, k) => {
      const have = stock[id]?.[r] ?? openingOf(f, k);
      const imp = Math.min(have, imported[id]?.[r] ?? 0);
      s.made[k] = f.made[k];
      s.use[k] = f.base[k] + f.extra[k];
      s.cap[k] = capOf(f, k);
      s.imp[k] = imp;
      s.own[k] = have - imp;
    });
    out.set(id, s);
  }
  return out;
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

type Kept = Link & { land: boolean };
/** The pairs worked out so far, kept while nothing that decides them (sanctions, cut ties, wars, clubs) has changed: only the blockade
 *  share, which moves week to week, is looked at again. Building every pair afresh each turn cost most of the market's time. */
let kept: { key: unknown[]; memo: Map<string, Map<string, Kept>> } | null = null;

function links(): (a: string, b: string) => Link {
  const turn = useMarket.getState().turn;
  const d = useDiplomacyStore.getState();
  // who is at war with whom, not the war records (those are new objects every day of a war)
  const sides = Object.values(d.wars).map((w) => `${w.attacker}>${w.defender}:${w.attackerAllies.join()}/${w.defenderAllies.join()}`).join(';');
  const key = [sigOf(d.sanctions), sigOf(d.severed), sides, useOrgStore.getState().custom, Math.floor(turn / 52)];
  if (!kept || kept.key.some((x, n) => x !== key[n])) kept = { key, memo: new Map() };
  const memo = kept.memo;
  const bloc = blocPairs();
  let foes: Set<string> | null = null;
  const foesOf = () => {
    if (foes) return foes;
    foes = new Set<string>();
    for (const w of Object.values(d.wars)) {
      const { attackers, defenders } = mapSides(w);
      for (const a of attackers) for (const b of defenders) foes.add(pairKey(a, b));
    }
    return foes;
  };
  const shut = new Map<string, number>();
  const open = (n: string) => {
    let v = shut.get(n);
    if (v === undefined) shut.set(n, (v = 1 - Math.min(1, Math.max(0, blockadeShareOf(n)))));
    return v;
  };
  return (a, b) => {
    let row = memo.get(a);
    if (!row) memo.set(a, (row = new Map()));
    let l = row.get(b);
    if (l) { l.arrives = l.land ? 1 : open(a) * open(b); return l; }
    const ab = d.sanctions[dirKey(a, b)] ?? [], ba = d.sanctions[dirKey(b, a)] ?? [];
    const { land, distance } = geoOf(a, b, turn);
    l = {
      blocked: foesOf().has(pairKey(a, b)) ? `We are at war with ${nameOf(b)}` : ab.includes('EMBARGO') ? `We embargo ${nameOf(b)}` : ba.includes('EMBARGO') ? `${nameOf(b)} embargoes us` : d.severed[pairKey(a, b)] ? `Ties with ${nameOf(b)} are cut` : null,
      distance,
      bloc: bloc(a, b),
      sanctioned: ab.includes('SANCTIONS') || ba.includes('SANCTIONS'),
      arrives: land ? 1 : open(a) * open(b),
      land,
    };
    row.set(b, l);
    return l;
  };
}

/* ---- prices --------------------------------------------------------------------------------------------------------- */

let p0Cache: { key: number; p0: number[] } | null = null;
/** The price of a unit on day one: the basket's deposits at their catalogue value, a week of it, at the state's cut. */
function openingPrices(): number[] {
  const key = useWorldStore.getState().provinceCount;
  if (p0Cache?.key === key) return p0Cache.p0;
  const value = new Array<number>(K).fill(0), points = new Array<number>(K).fill(0);
  for (const s of nationStatsMap().values()) {
    for (const [r, n] of Object.entries(s.resourceTotals)) {
      const k = STOCK_IDS.findIndex((id) => STOCKS[id].from.includes(r));
      const def = resourceById.get(r);
      if (k < 0 || !def) continue;
      value[k] += n * def.value * 1e6;
      points[k] += n;
    }
  }
  const scale = (marketScale() * RESOURCE.royalty) / 52.2;
  const p0 = value.map((v, k) => (points[k] > 0 ? (v / points[k]) * scale : 0));
  p0[STOCK_IDS.indexOf('AMMO')] = 2 * p0[STOCK_IDS.indexOf('METAL')]; // made, not mined: priced off its metal
  p0Cache = { key, p0 };
  return p0Cache.p0;
}

/** The long-run and war-shock price level of each basket (1 on day one). */
function basket(years: number): number[] {
  return STOCK_IDS.map((id) => {
    const from = STOCKS[id === 'AMMO' ? 'METAL' : id].from; // ammunition moves with metal
    let sum = 0;
    for (const r of from) sum += priceIndex(r, years);
    return sum / from.length;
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

const saleOf = (res: StockId): Omit<Sale, 'res'> | null => {
  const s = useMarket.getState().sales[res];
  return s === undefined ? { amount: 1, markup: 0, turnsLeft: null } : s;
};
const orderOf = (res: StockId): Omit<BuyOrder, 'res'> => useMarket.getState().orders[res] ?? { on: true, maxMarkup: R.buyCeiling };

/** The market covers the PEACETIME gap (brief 3): what war and units raised since burn on top comes out of the depot, and the depot is
 *  only rebuilt once nothing extra is being burnt. Ground lost does not add to the order, ground taken does not shrink it. */
const wantOf = (me: string | null, s: Side, k: number): number => {
  const extra = s.flow.extra[k];
  return wantedOf(s.use[k] - extra, s.flow.home[k], contractFlow(me, s.id, k, 'in'), extra > 1e-9 ? Infinity : s.own[k] + s.imp[k]);
};

/** Units `s` has on the market this turn: nothing while it is itself short of the thing. */
function listed(me: string | null, s: Side, k: number): number {
  if (wantOf(me, s, k) > 1e-9 || contractFlow(me, s.id, k, 'in') > 0) return 0;
  const id = STOCK_IDS[k];
  const sale = s.id === me ? saleOf(id) : { amount: 1 as Share };
  if (!sale) return 0;
  // uranium and ammunition have no home use: a nation's opening stock is its reserve
  const reserve = id === 'URANIUM' || id === 'AMMO' ? (s.id === me ? 0 : Math.max(openingOf(s.flow, k), id === 'AMMO' ? AMMO_RULES.depot : 0)) : undefined;
  return sale.amount * spareOf(s.own[k], s.made[k], s.use[k], contractFlow(me, s.id, k, 'out'), reserve);
}

/** Units a nation has on the market this turn (the top bar and the trade screen). */
export function listedNow(nation: string, res: StockId): number {
  const s = sides().get(nation);
  return s ? listed(playerActor(), s, STOCK_IDS.indexOf(res)) : 0;
}

/** What trade brought `nation` last turn and took from it. Before the first turn, a gap is expected to be bought. */
export function lastTrade(nation: string, res: StockId, gap: number): { in: number; out: number } {
  const st = useMarket.getState();
  if (!st.turn) return { in: nation === playerActor() && !orderOf(res).on ? 0 : Math.max(0, gap), out: 0 };
  return { in: st.arrived[nation]?.[res] ?? 0, out: st.left[nation]?.[res] ?? 0 };
}

/** Set the standard price, the AI's asking step and the day-one counts from the depots as they stand. */
function setPrices(world = sides()): void {
  const st = useMarket.getState();
  const me = playerActor();
  const p0 = openingPrices();
  const index = basket(yearsElapsed(useSimStore.getState().gameHours));
  const making = worldMaking();
  const sellers: number[] = [], offered: number[] = [], wanted: number[] = [], price: (number | null)[] = [], aiStep: Markup[] = [], n0: number[] = [];
  STOCK_IDS.forEach((id, k) => {
    let off = 0, want = 0, n = 0;
    for (const s of world.values()) {
      const u = listed(me, s, k);
      off += u;
      if (u >= R.countedSeller * making[k] && u > 0) n++;
      want += wantOf(me, s, k);
    }
    if (id === 'URANIUM') want = off;
    sellers[k] = n; offered[k] = off; wanted[k] = want;
    n0[k] = st.n0?.[k] ?? n;
    price[k] = standardPrice(p0[k], index[k], want, off, n, n0[k]);
    aiStep[k] = aiMarkup(n, n0[k], off, want);
  });
  useMarket.setState({ sellers, offered, wanted, price, last: st.price ?? price, aiStep, n0 });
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
  const world = sides();
  if (me && st.openingFor !== me) {
    const s = world.get(me);
    const opening = STOCK_IDS.map((_, k) => (s ? Math.max(0, s.use[k] - s.made[k]) : 0));
    useMarket.setState({ opening, openingFor: me, allowanceLeft: [...opening] });
  }
  if (!useMarket.getState().price) setPrices(world);
}

/* ---- money and goods ------------------------------------------------------------------------------------------------ */

const treasury = () => useSimStore.getState().treasury;

/** The budget gives back what the country's normal imports were already costing it. */
function allowance(k: number, units: number, paidEach: number, need: number): number {
  const left = [...useMarket.getState().allowanceLeft];
  const covered = Math.max(0, Math.min(units, left[k] ?? 0, need));
  if (covered <= 0) return 0;
  left[k] -= covered;
  useMarket.setState({ allowanceLeft: left });
  return covered * Math.min(paidEach, openingPrices()[k]);
}

function note(severity: 'LOW' | 'MEDIUM' | 'HIGH', headline: string, detail?: string, id?: string): void {
  useNotificationStore.getState().push({ id: id ?? crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'ECONOMIC', severity, headline, detail });
}

/** Move goods between two depots now; what arrives counts as imported. */
function ship(from: string, to: string, id: StockId, sent: number, arrived: number): void {
  const st = useStockpiles.getState();
  const world = sides();
  const total = (n: string) => { const s = world.get(n); const k = STOCK_IDS.indexOf(id); return s ? s.own[k] + s.imp[k] : 0; };
  useStockpiles.setState({ stock: { ...st.stock, [from]: { ...st.stock[from], [id]: Math.max(0, total(from) - sent) }, [to]: { ...st.stock[to], [id]: total(to) + arrived } } });
  const imported = useMarket.getState().imported;
  useMarket.setState({ imported: { ...imported, [to]: { ...imported[to], [id]: (imported[to]?.[id] ?? 0) + arrived } } });
  touchStockpiles();
}

/* ---- ending contracts ------------------------------------------------------------------------------------------------ */

function dropContract(c: Contract, why: string): void {
  const st = useMarket.getState();
  useMarket.setState({ contracts: st.contracts.filter((x) => x.id !== c.id), report: { ...st.report, ended: [...st.report.ended, { partner: c.partner, why }] } });
  note('HIGH', `Deal with ${nameOf(c.partner)} ended`, why);
}

/** War, embargo and cut ties end what they touch the moment they happen. */
function closeForbidden(): void {
  const me = playerActor();
  const st = useMarket.getState();
  if (!me || (!st.contracts.length && !st.offers.length)) return;
  const link = links();
  for (const c of st.contracts) {
    const why = !useWorldStore.getState().nations.has(c.partner) || !isSovereign(c.partner) ? `${nameOf(c.partner)} is no longer a state` : link(me, c.partner).blocked;
    if (why) dropContract(c, why);
  }
  const offers = useMarket.getState().offers.filter((o) => !link(me, o.partner).blocked);
  if (offers.length !== useMarket.getState().offers.length) useMarket.setState({ offers });
}

let watching = false;
function watch(): void {
  if (watching) return;
  watching = true;
  useDiplomacyStore.subscribe((s, p) => { if (s.sanctions !== p.sanctions || s.wars !== p.wars || s.severed !== p.severed) closeForbidden(); });
}

/* ---- the turn ------------------------------------------------------------------------------------------------------- */

/** One turn (spec section 3): close, deliver contracts, match the market, burn and cap; then set up the next. Returns the new depots. */
export function marketTurn(flows: Map<string, Flow>, stock: Record<string, Partial<Record<StockId, number>>>): { stock: Record<string, Partial<Record<StockId, number>>>; unmet: Record<string, Partial<Record<StockId, number>>> } {
  ready();
  const me = playerActor();
  const byHand = useMarket.getState().report.bought.filter((b) => b.byHand).map(({ byHand: _, ...b }) => b);
  useMarket.setState({ report: { ...noReport(), bought: byHand }, taken: {}, turn: useMarket.getState().turn + 1, allowanceLeft: [...(useMarket.getState().opening ?? new Array<number>(K).fill(0))] });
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
  const gapValue = (s: Side) => s.use.reduce((n, u, k) => n + Math.max(0, u - s.made[k]) * p0[k], 0);
  /** What each AI can still pay the player this turn. */
  const purse = new Map<string, number>();
  const purseOf = (n: string) => purse.get(n) ?? (purse.set(n, gapValue(world.get(n)!) + R.aiMoneyShare * weeklyRevenue(n)), purse.get(n)!);
  /** Own goods (depot, then this turn's making) still there to leave. */
  const free = (s: Side, k: number) => s.own[k] + made.get(s.id)![k] - out.get(s.id)![k];

  /* contracts, in the order signed: a promise comes before the supplier's own use */
  for (const c of [...useMarket.getState().contracts]) {
    const them = world.get(c.partner);
    if (!mine || !them) continue;
    const l = link(mine.id, them.id);
    const short = (s: Side, o: Offer) => STOCK_IDS.some((id, k) => (o.bag?.[id] ?? 0) > free(s, k) + 1e-6);
    const pay = c.give.money ?? 0;
    if (pay > treasury() || short(mine, c.give)) { dropContract(c, pay > treasury() ? 'We could not pay' : 'We did not have the goods'); shiftOpinion(c.partner, R.cancelOpinion); continue; }
    const lacking = short(them, c.get);
    let arrivedShare = l.arrives;
    STOCK_IDS.forEach((id, k) => {
      for (const [from, to, amount] of [[mine, them, c.give.bag?.[id] ?? 0], [them, mine, c.get.bag?.[id] ?? 0]] as const) {
        if (amount <= 0) continue;
        const sent = Math.min(amount, Math.max(0, free(from, k)));
        out.get(from.id)![k] += sent * l.arrives;
        to.imp[k] += sent * l.arrives;
        came0.get(to.id)![k] += sent * l.arrives;
        if (from === them) arrivedShare = (sent / amount) * l.arrives;
      }
    });
    const goodsIn = STOCK_IDS.some((id) => (c.get.bag?.[id] ?? 0) > 0);
    if (pay > 0) {
      const due = pay * (goodsIn ? arrivedShare : 1);
      spendTreasury(due);
      STOCK_IDS.forEach((id, k) => {
        const units = (c.get.bag?.[id] ?? 0) * arrivedShare;
        if (units > 0) { const back = allowance(k, units, due / units, Math.max(0, mine.use[k] - mine.made[k])); if (back > 0) { spendTreasury(-back); report.allowance += back; } report.bought.push({ from: c.partner, res: id, units, money: due }); }
      });
    }
    const receive = c.get.money ?? 0;
    if (receive > 0) {
      spendTreasury(-receive);
      const gave = STOCK_IDS.find((id) => (c.give.bag?.[id] ?? 0) > 0);
      if (gave) report.sold.push({ to: c.partner, res: gave, units: c.give.bag![gave]!, money: receive });
      purse.set(c.partner, Math.max(0, purseOf(c.partner) - receive));
    }
    useMarket.setState({ contracts: useMarket.getState().contracts.map((x) => (x.id === c.id ? { ...x, arrives: l.arrives } : x)) });
    if (lacking) { dropContract(c, `${nameOf(c.partner)} did not have the goods`); shiftOpinion(c.partner, R.cancelOpinion); }
  }

  /* the open market, at the prices fixed at the end of the last turn */
  const prices = useMarket.getState().price!;
  const aiStep = useMarket.getState().aiStep;
  STOCK_IDS.forEach((id, k) => {
    const price = prices[k];
    if (price === null) return;
    const sale = saleOf(id);
    const sellers: Seller[] = [], buyers: Buyer[] = [];
    for (const s of world.values()) {
      const units = Math.min(listed(me, s, k), Math.max(0, free(s, k)));
      if (units > 0) sellers.push({ id: s.id, units, markup: s.id === me ? sale!.markup : aiStep[k] });
      const want = wantOf(me, s, k);
      if (want <= 1e-9) continue;
      const cover = s.use[k] > 0 ? (s.own[k] + s.imp[k]) / s.use[k] : Infinity;
      if (s.id === me) {
        const order = orderOf(id);
        if (order.on) buyers.push({ id: s.id, want: Math.min(want, Math.max(0, s.cap[k] - s.own[k] - s.imp[k] + s.use[k])), ceiling: order.maxMarkup, money: Math.max(0, treasury()), cover });
      } else buyers.push({ id: s.id, want, ceiling: aiCeiling(cover), money: Infinity, cover });
    }
    const fills: Fill[] = match(buyers, sellers, price, link, me && sale ? { seller: me, limit: purseOf } : undefined);
    for (const f of fills) {
      out.get(f.seller)![k] += f.units;
      world.get(f.buyer)!.imp[k] += f.units;
      came0.get(f.buyer)![k] += f.units;
      if (f.buyer === me) {
        const money = f.units * f.paid;
        spendTreasury(money);
        const back = allowance(k, f.units, f.paid, Math.max(0, mine!.use[k] - mine!.made[k]));
        if (back > 0) { spendTreasury(-back); report.allowance += back; }
        report.bought.push({ from: f.seller, res: id, units: f.units, money });
      } else if (f.seller === me) {
        const money = f.units * f.ask;
        spendTreasury(-money);
        purse.set(f.buyer, Math.max(0, purseOf(f.buyer) - money));
        report.sold.push({ to: f.buyer, res: id, units: f.units, money });
      }
    }
  });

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
      const b = burn(s.own[k] - fromOwn, s.imp[k], left, s.use[k], s.cap[k]);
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
  const contracts = st.contracts.map((c) => ({ ...c, turnsLeft: c.turnsLeft - 1 }));
  for (const c of contracts) {
    // a deal run to the end earns trust, a little as it goes and more when it is done; there is a ceiling on what deals alone can buy
    const run = termOf(c) - c.turnsLeft;
    const gain = c.turnsLeft <= 0 ? R.finishOpinion : run % R.keepEvery === 0 ? R.keepOpinion : 0;
    if (gain > 0) keepRegard(c.partner, gain);
    if (c.turnsLeft === 2) note('MEDIUM', `Deal with ${nameOf(c.partner)} ends in 2 turns`, undefined, `deal-end:${c.id}`);
    if (c.turnsLeft <= 0) st.report.ended.push({ partner: c.partner, why: 'The term is over' });
  }
  const sales: State['sales'] = { ...st.sales };
  for (const id of STOCK_IDS) {
    const s = sales[id];
    if (s && s.turnsLeft !== null) sales[id] = s.turnsLeft > 1 ? { ...s, turnsLeft: s.turnsLeft - 1 } : null;
  }
  useMarket.setState({ imported, arrived, left, contracts: contracts.filter((c) => c.turnsLeft > 0), sales, offers: st.offers.map((o) => ({ ...o, expiresIn: o.expiresIn - 1 })).filter((o) => o.expiresIn > 0) });
  const after = sides(flows, { ...stock, ...next });
  setPrices(after);
  makeOffer(after);
  return { stock: next, unmet };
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
  const link = links();
  const rows: Listing[] = [];
  for (const s of sides().values()) {
    if (s.id === buyer) continue;
    // buying now takes from what is already in their depot: this turn's making is not there yet
    const units = Math.max(0, Math.min(listed(me, s, k) - (st.taken[`${s.id}|${res}`] ?? 0), s.own[k]));
    if (units < 1) continue;
    const l = link(buyer, s.id);
    const markup = s.id === me ? saleOf(res)!.markup : (st.aiStep[k] ?? 0);
    const ask = price * (1 + markup);
    rows.push({ id: `${s.id}|${res}`, seller: s.id, res, units, markup, price: ask, delivered: deliveredPrice(ask, l), arrives: l.arrives, ok: !l.blocked && l.arrives > 0, reason: l.blocked ?? (l.arrives > 0 ? undefined : 'A blockade lets nothing through') });
  }
  return rows.sort((a, b) => Number(b.ok) - Number(a.ok) || a.delivered - b.delivered || a.seller.localeCompare(b.seller));
}

export const myListing = (res: StockId): Sale | null => { const s = saleOf(res); return s ? { res, ...s } : null; };

export function setListing(res: StockId, amount: Share, markup: Markup, turns: number | null): Result {
  ready();
  useMarket.setState((s) => ({ sales: { ...s.sales, [res]: { amount, markup, turnsLeft: turns } } }));
  setPrices();
  return { ok: true };
}
export function cancelListing(res: StockId): void {
  useMarket.setState((s) => ({ sales: { ...s.sales, [res]: null } }));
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
  if (n > room + 1e-6) return { ok: false, reason: room < 1 ? 'Our depot is full' : `Our depot only has room for ${Math.floor(room)}` };
  const money = n * l.delivered;
  if (money > treasury()) return { ok: false, reason: 'The treasury cannot pay that' };
  spendTreasury(money);
  const back = allowance(k, n, l.delivered, Math.max(0, mine.use[k] - mine.made[k]));
  if (back > 0) spendTreasury(-back);
  ship(l.seller, me, res, n, n);
  useMarket.setState((s) => ({ taken: { ...s.taken, [listingId]: (s.taken[listingId] ?? 0) + n }, report: { ...s.report, allowance: s.report.allowance + back, bought: [...s.report.bought, { from: l.seller, res, units: n, money, byHand: true }] } }));
  return { ok: true };
}

export const buyOrder = (res: StockId): BuyOrder => ({ res, ...orderOf(res) });
export function setBuyOrder(res: StockId, on: boolean, maxMarkup: Markup): Result {
  useMarket.setState((s) => ({ orders: { ...s.orders, [res]: { on, maxMarkup } } }));
  return { ok: true };
}
export const tradeReport = (): TradeReport => useMarket.getState().report;

/* ---- contracts ------------------------------------------------------------------------------------------------------ */

const bagList = (bag?: Bag) => STOCK_IDS.filter((id) => (bag?.[id] ?? 0) > 0);
const money$ = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : `$${Math.max(1, Math.round(n / 1e6))}M`);

/** Would `partner` take `give` for `get`, once or every turn for `turns`? */
export function tradeQuote(partner: string, give: Offer, get: Offer, turns = 1): Quote {
  ready();
  const me = playerActor();
  if (!me || partner === me || !useWorldStore.getState().nations.has(partner) || !isSovereign(partner)) return { ok: false, reason: 'Pick another country' };
  if (!(give.money ?? 0) && !bagList(give.bag).length) return { ok: false, reason: 'Offer something' };
  if (!(get.money ?? 0) && !bagList(get.bag).length) return { ok: false, reason: 'Ask for something' };
  const l = links()(me, partner);
  if (l.blocked) return { ok: false, reason: l.blocked };
  const world = sides();
  const mine = world.get(me), them = world.get(partner);
  if (!mine || !them) return { ok: false, reason: 'Trade is not possible' };
  const spare = (s: Side, k: number) => {
    const flow = Math.max(0, s.made[k] - s.use[k] - contractFlow(me, s.id, k, 'out'));
    return turns > 1 ? flow : Math.max(flow, spareOf(s.own[k], s.made[k], s.use[k], contractFlow(me, s.id, k, 'out')));
  };
  for (const id of bagList(give.bag)) {
    const k = STOCK_IDS.indexOf(id);
    if (give.bag![id]! > spare(mine, k) + 1e-6) return { ok: false, reason: `We only have ${Math.floor(spare(mine, k))} ${STOCKS[id].label.toLowerCase()} to spare` };
  }
  if ((give.money ?? 0) > treasury()) return { ok: false, reason: 'The treasury cannot pay that' };
  const premium = premiumFor(useDiplomacyStore.getState().opinionOf(partner, me), l.bloc);
  if (premium === null) return { ok: false, reason: `${nameOf(partner)} will not deal with us` };

  // what they are asked for, cut to what they can spare
  const asked: Offer = { money: get.money, bag: { ...get.bag } };
  let cut = false;
  for (const id of bagList(get.bag)) {
    const k = STOCK_IDS.indexOf(id);
    const can = Math.floor(spare(them, k));
    if (get.bag![id]! > can) { asked.bag![id] = can; cut = true; }
    if (can < 1) return { ok: false, reason: `${nameOf(partner)} has no ${STOCKS[id].label.toLowerCase()} to spare` };
  }
  const prices = useMarket.getState().price!, p0 = openingPrices();
  const std = (k: number) => prices[k] ?? p0[k] * R.hi;
  const need = (k: number) => wantOf(me, them, k);
  const offered = (give.money ?? 0) + bagList(give.bag).reduce((n, id) => {
    const k = STOCK_IDS.indexOf(id);
    const room = them.own[k] + them.imp[k] < them.cap[k];
    return n + give.bag![id]! * std(k) * (need(k) > 0 ? 1 : room ? R.unwantedValue : 0);
  }, 0);
  const wantedValue = (asked.money ?? 0) + bagList(asked.bag).reduce((n, id) => n + asked.bag![id]! * std(STOCK_IDS.indexOf(id)), 0);
  const price = wantedValue * (1 + premium) * (l.bloc ? 1 : 1 + R.freight * l.distance) * (l.sanctioned ? 1 + R.sanction : 1);
  if ((asked.money ?? 0) > 0) {
    const limit = bagList(give.bag).reduce((n, id) => n + Math.min(give.bag![id]!, need(STOCK_IDS.indexOf(id))) * p0[STOCK_IDS.indexOf(id)], 0) + R.aiMoneyShare * weeklyRevenue(partner);
    if (bagList(give.bag).some((id) => need(STOCK_IDS.indexOf(id)) <= 0)) return { ok: false, reason: `${nameOf(partner)} only pays for what it is short of` };
    if (asked.money! > limit) return { ok: false, reason: `${nameOf(partner)} cannot pay more than ${money$(limit)} a turn` };
  }
  if (offered >= price - 1) return cut ? { ok: false, reason: `${nameOf(partner)} can spare less than that`, counter: { give, get: asked } } : { ok: true };
  if ((asked.money ?? 0) > 0) return { ok: false, reason: 'They will not pay that much for it' };
  const money = Math.ceil(((give.money ?? 0) + price - offered) / 1e6) * 1e6;
  return { ok: false, reason: `${nameOf(partner)} wants more: ${money$(money)}${turns > 1 ? ' a turn' : ''}`, counter: { give: { money, bag: give.bag }, get: asked } };
}

/** Do the trade now (turns = 1) or sign a contract for `turns` turns. */
export function trade(partner: string, give: Offer, get: Offer, turns = 1): Quote {
  const q = tradeQuote(partner, give, get, turns);
  if (!q.ok) return q;
  const me = playerActor()!;
  if (turns <= 1) {
    const l = links()(me, partner);
    const mine = sides().get(me)!;
    for (const id of bagList(give.bag)) ship(me, partner, id, give.bag![id]!, give.bag![id]! * l.arrives);
    for (const id of bagList(get.bag)) ship(partner, me, id, get.bag![id]! * l.arrives, get.bag![id]! * l.arrives);
    if (give.money) {
      spendTreasury(give.money);
      for (const id of bagList(get.bag)) {
        const k = STOCK_IDS.indexOf(id), units = get.bag![id]! * l.arrives;
        const back = allowance(k, units, give.money / Math.max(1, units), Math.max(0, mine.use[k] - mine.made[k]));
        if (back > 0) spendTreasury(-back);
      }
    }
    if (get.money) spendTreasury(-get.money);
  } else {
    const st = useMarket.getState();
    useMarket.setState({ seq: st.seq + 1, contracts: [...st.contracts, { id: `C${st.seq + 1}`, partner, give, get, turnsLeft: turns, term: turns, since: st.turn, arrives: links()(me, partner).arrives }] });
    touchStockpiles();
  }
  return { ok: true };
}

export const deals = (): Deal[] => { watch(); return useMarket.getState().contracts.map((c) => ({ id: c.id, partner: c.partner, give: c.give, get: c.get, turnsLeft: c.turnsLeft, since: c.since, term: termOf(c), served: Math.max(0, termOf(c) - c.turnsLeft), cancelCost: cancelCostOf(c), arrives: c.arrives })); };

/** Run a deal on for another term, on the same terms. Returns the turns added (0: no such deal, or the partner can no longer trade with us). */
export function renewDeal(id: string): number {
  const st = useMarket.getState();
  const c = st.contracts.find((x) => x.id === id);
  if (!c) return 0;
  const me = playerActor();
  if (me && links()(me, c.partner).blocked) return 0;
  const term = Math.max(1, Math.min(52, termOf(c)));
  useMarket.setState({ contracts: st.contracts.map((x) => (x.id === id ? { ...x, turnsLeft: x.turnsLeft + term, term: termOf(x) + term } : x)) });
  touchStockpiles();
  return term;
}

export function cancelDeal(id: string): void {
  const c = useMarket.getState().contracts.find((x) => x.id === id);
  if (!c) return;
  useMarket.setState((s) => ({ contracts: s.contracts.filter((x) => x.id !== id) }));
  shiftOpinion(c.partner, cancelCostOf(c));
}

/* ---- AI offers ------------------------------------------------------------------------------------------------------- */

/** At most one new offer a turn, one open per country: whoever's need and our spare (or ours and theirs) match best. */
function makeOffer(world: Map<string, Side>): void {
  const me = playerActor();
  const mine = me ? world.get(me) : undefined;
  if (!me || !mine) return;
  const st = useMarket.getState();
  const busy = new Set([...st.offers.map((o) => o.partner), ...st.contracts.map((c) => c.partner)]);
  const link = links();
  const opinion = useDiplomacyStore.getState().opinionOf;
  const prices = st.price!;
  let best: { score: number; offer: Omit<DealOffer, 'id'> } | null = null;
  for (const them of world.values()) {
    if (them.id === me || busy.has(them.id) || opinion(them.id, me) < R.offerMinOpinion) continue;
    const l = link(me, them.id);
    if (l.blocked) continue;
    const premium = premiumFor(opinion(them.id, me), l.bloc) ?? 0;
    STOCK_IDS.forEach((id, k) => {
      const price = prices[k];
      if (price === null) return;
      const promised = st.offers.reduce((n, o) => n + (o.give.bag?.[id] ?? 0), 0);
      const mySpare = Math.max(0, mine.made[k] - mine.use[k] - contractFlow(me, me, k, 'out') - promised);
      const theirSpare = Math.max(0, them.made[k] - them.use[k] - contractFlow(me, them.id, k, 'out'));
      const theirGap = Math.max(0, them.use[k] - them.made[k]);
      const myGap = Math.max(0, mine.use[k] - mine.made[k]);
      const cover = mine.use[k] > 0 ? (mine.own[k] + mine.imp[k]) / mine.use[k] : Infinity;
      for (const [units, sellingToUs] of [[Math.floor(Math.min(theirGap, mySpare)), false], [cover < R.reserveTurns ? Math.floor(Math.min(myGap, theirSpare)) : 0, true]] as const) {
        const value = units * price;
        if (units < 1 || (best && value <= best.score)) continue;
        const money = Math.ceil((value * (sellingToUs ? 1 + premium : 1 - premium)) / 1e6) * 1e6;
        const goods = { bag: { [id]: units } };
        const says = sellingToUs ? `${nameOf(them.id)} offers ${units} ${STOCKS[id].label.toLowerCase()} a turn for ${money$(money)}.` : `${nameOf(them.id)} asks to buy ${units} ${STOCKS[id].label.toLowerCase()} a turn for ${money$(money)}.`;
        best = { score: value, offer: { partner: them.id, give: sellingToUs ? { money } : goods, get: sellingToUs ? goods : { money }, turns: R.offerTurns, expiresIn: R.offerLapses, says } };
      }
    });
  }
  const found = best as { score: number; offer: Omit<DealOffer, 'id'> } | null;
  if (!found) return;
  useMarket.setState({ seq: st.seq + 1, offers: [...st.offers, { id: `O${st.seq + 1}`, ...found.offer }] });
  note('LOW', 'A trade offer', found.offer.says, `trade:O${st.seq + 1}`);
}

export const offers = (): DealOffer[] => useMarket.getState().offers;

export function answerOffer(id: string, accept: boolean): Result {
  const st = useMarket.getState();
  const o = st.offers.find((x) => x.id === id);
  if (!o) return { ok: false, reason: 'That offer has lapsed' };
  useMarket.setState({ offers: st.offers.filter((x) => x.id !== id) });
  if (!accept) return { ok: true };
  const me = playerActor();
  if (!me) return { ok: false, reason: 'No campaign' };
  const blocked = links()(me, o.partner).blocked;
  if (blocked) return { ok: false, reason: blocked };
  if ((o.give.money ?? 0) > treasury()) return { ok: false, reason: 'The treasury cannot pay that' };
  const now = useMarket.getState();
  useMarket.setState({ seq: now.seq + 1, contracts: [...now.contracts, { id: `C${now.seq + 1}`, partner: o.partner, give: o.give, get: o.get, turnsLeft: o.turns, term: o.turns, since: now.turn, arrives: links()(me, o.partner).arrives }] });
  return { ok: true };
}
