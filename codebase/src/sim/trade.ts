/**
 * ============================================================================
 *  AETHERION — BILATERAL TRADE  (pure math; state lives in economyStore)
 * ============================================================================
 *  A gravity model over five categories — the four the ground produces and the
 *  one a factory does. For each seller and each
 *  category, its supply is divided among every buyer in proportion to that
 *  buyer's PULL — its demand, discounted by distance and multiplied by whatever
 *  institutions or hostilities stand between them.
 *
 *      pull(a→b, c) = demand_b(c) × friction(a,b) / reach(a,b)^decay
 *      flow(a→b, c) = supply_a(c) × pull(a→b,c) / Σ_k pull(a→k,c)
 *
 *  Because the shares are normalised, every seller's output is exactly
 *  allocated: the world's sales equal the world's purchases, which is the same
 *  identity `sim/market.marketScale` is built on. Nothing is invented and
 *  nothing evaporates.
 *
 *  Readers are INJECTED (`TradeView`) — the same arrangement `sim/dialogue` and
 *  `sim/peace` use, and for the same reason: the stores that hold sanctions,
 *  treaties and tariffs need to ask these questions, and a module a store
 *  imports cannot import the store back.
 *
 *  The whole matrix is built once per `view.key` and memoised. It is O(N²·C)
 *  and the key only turns when something that MOVES trade turns: a tariff, a
 *  sanction, a war, or the campaign year (prices).
 */
import { orgTradePull } from '@/sim/orgChannel';
import { TRADE_MODEL } from '@/config/trade';
import { terrainTradePull } from '@/sim/terrain';
import type { ResourceCategory } from '@/config/resources';

/** What moves between nations. The four the ground produces, plus the one it
 *  does not — GDD 11.3's civilian technology and everything else a factory
 *  makes. See `MANUFACTURES` in config/trade for why it has to exist. */
export type TradeCategory = ResourceCategory | 'MANUFACTURES';

export const TRADE_CATEGORIES: readonly TradeCategory[] = [
  'FUEL',
  'INDUSTRIAL',
  'AGRICULTURE',
  'STRATEGIC',
  'MANUFACTURES',
];

const G = TRADE_MODEL.gravity;

/** Everything the model needs about the world, from whoever is asking. */
export interface TradeView {
  /** The nations that trade. Everyone else follows their sovereign or is too
   *  small to appear in anybody's top ten (see the ceiling in config/trade). */
  powers: readonly string[];
  /** Value of what `id` can sell in this category, $/yr at today's prices. */
  supplyOf: (id: string, category: TradeCategory) => number;
  /** Value of what `id` needs to buy in this category, $/yr. */
  demandOf: (id: string, category: TradeCategory) => number;
  /** Distance in `WAR_RULES.projectionRange` units. */
  reach: (a: string, b: string) => number;
  /** What REDIRECTS trade between the two: treaties and shared blocs. A seller
   *  shut out of one market sends its goods to another, so this moves trade
   *  around without changing how much of it there is. */
  friction: (a: string, b: string) => number;
  /** What DESTROYS trade between them: sanctions, embargoes, severed ties, war
   *  and tariffs, as a multiplier on the flow that would otherwise have moved.
   *  Applied AFTER the allocation is balanced — which is the only way an
   *  embargoed state actually goes short rather than being topped up by
   *  whoever is left. */
  /** One number for every category, or one each in the order of TRADE_CATEGORIES (sanctions aimed at some goods only). */
  barrier: (buyer: string, seller: string) => number | readonly number[];
  /** The tariff `buyer` levies on `seller`'s goods, 0..1 — reported separately
   *  from `barrier` because the customs house levies on what still arrives.
   *
   *  Tariffs were the first thing found to need the barrier treatment rather
   *  than the friction one: inside friction, a 35% American duty cut Canada's
   *  shipments to America by 16% instead of 70%, because Canada has nowhere
   *  else to send them and the normalisation handed almost all of it straight
   *  back. That is the right answer to "where does Canada sell instead" and the
   *  wrong answer to "what does a tariff do". */
  tariffOn: (buyer: string, seller: string) => number;
  /** Every (buyer, seller) pair `barrier` or `tariffOn` could say anything but
   *  "passes freely" about. Almost every pair in the world trades unobstructed,
   *  so the build asks only these rather than all ten thousand. */
  obstructed: () => Iterable<readonly [string, string]>;
  /** Bumps whenever anything above changes. The memo key. */
  key: string;
  /** Changes only when `friction` or `reach` could — who is trading. Distance
   *  and blocs never move, so the per-pair pull is kept across rebuilds while
   *  this holds. */
  pullKey: string;
  /** Pairs with a bilateral TRADE treaty — the one institution that changes
   *  mid-campaign, applied on top of the kept pull (`G.treatyPull`). */
  tradeTreaties: () => Iterable<readonly [string, string]>;
}

/** One partner in a nation's trade. */
export interface Partner {
  id: string;
  /** What we sell them, $/yr. */
  exports: number;
  /** What we buy from them, $/yr. */
  imports: number;
  /** Their share of our total trade, 0..1. */
  share: number;
  /** Their share of our IMPORTS — what a sanction from them would cut off.
   *  This is the leverage number GDD Ch.11 is about. */
  dependency: number;
}

export interface TradeProfile {
  exports: number;
  imports: number;
  volume: number;
  partners: Partner[];
  /** The largest single-partner share of our imports: how concentrated our
   *  supply is, and therefore how exposed. */
  concentration: number;
}

/* -- the matrix, built once per key ------------------------------------------ */

interface Matrix {
  key: string;
  /** a → b → { exports, imports } from a's point of view. */
  flows: Map<string, Map<string, { exports: number; imports: number }>>;
  /** What each nation WOULD have imported with no sanctions, war or tariffs in
   *  the way — the balanced allocation before the barriers are applied.
   *
   *  Measured against total demand instead, every nation showed an identical
   *  11–15% "shortfall", which is not a shortfall at all: it is the units
   *  mismatch between a supply side counted from deposits and a demand side
   *  counted from GDP. What GDD 11.1 actually means by an import shock is what
   *  somebody STOPPED, and that is this. */
  entitled: Map<string, number>;
  /** The same bookkeeping per CATEGORY, so a food embargo is felt as a food
   *  embargo rather than as a cut to an aggregate in which wheat and machine
   *  tools are one number. Indexed by `index`. */
  index: Map<string, number>;
  byCategory: Map<TradeCategory, CategoryBooks>;
  /** Food only: seller i → buyer j before the barriers, flat n×n. Who feeds
   *  whom, which is the question "drop food imports" needs answered. */
  foodFrom: Float64Array;
  /** Share of each nation's trade that still moves: what arrives over what would have. Its own duties are left out (it chose them, and keeps the money);
   *  duties on its goods count. */
  kept: Float64Array;
}

interface CategoryBooks {
  /** What would have arrived with nothing in the way. */
  owed: Float64Array;
  /** What did arrive. */
  got: Float64Array;
  /** What the nation consumes of it, from home and abroad. */
  need: Float64Array;
  /** Seller i to buyer j, what arrived, flat n×n. */
  sent: Float64Array;
}

let memo: Matrix | null = null;

/** Distance and institutions per PAIR, flat — kept while `view.pullKey` holds.
 *  The DIAGONAL is the home market, and it has to be in the fit. Without it a
 *  nation could not sell to itself: America had to import its entire food
 *  demand while exporting its entire harvest, and the balancing then filled
 *  that phantom hole from whoever had spare — Brazil came out as a $580B
 *  partner and China outranked Canada. Structural gravity models include
 *  internal trade for exactly this reason. Home is as near as anything can be
 *  (`minReach`) and carries every institution at once; no new constant. */
let pullMemo: { key: string; pull: Float64Array } | null = null;
function pullFor(view: TradeView): Float64Array {
  if (pullMemo && pullMemo.key === view.pullKey) return pullMemo.pull;
  const ids = view.powers;
  const n = ids.length;
  const pull = new Float64Array(n * n);
  const homePull = (G.treatyPull * G.blocPull) / Math.pow(G.minReach, G.distanceDecay);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        pull[i * n + j] = homePull;
        continue;
      }
      const reach = Math.max(G.minReach, view.reach(ids[i], ids[j]));
      // ...and the ground between them: a mountain wall or a shared river, and how
      // freely each moves goods inside itself (config/terrain, TERRAIN_TRADE).
      pull[i * n + j] = (view.friction(ids[i], ids[j]) * terrainTradePull(ids[i], ids[j], view.pullKey) * orgTradePull(ids[i], ids[j])) / Math.pow(reach, G.distanceDecay);
    }
  }
  pullMemo = { key: view.pullKey, pull };
  return pull;
}

function build(view: TradeView): Matrix {
  const ids = view.powers;
  // Distance and institutions per pair, including the home market — see
  // `pullFor`.
  // ...times the treaties signed since, on the few pairs that have one. Kept
  // out of the cached pull because the AI signs them often, and rebuilding
  // ten thousand pairs for one signature was half of every rebuild.
  const pullBase = Float64Array.from(pullFor(view));
  {
    const index = new Map(ids.map((id, k) => [id, k]));
    const n0 = ids.length;
    for (const [a, b] of view.tradeTreaties()) {
      const i = index.get(a);
      const j = index.get(b);
      if (i === undefined || j === undefined) continue;
      pullBase[i * n0 + j] *= G.treatyPull;
      pullBase[j * n0 + i] *= G.treatyPull;
    }
  }

  const n = ids.length;
  const grid = new Float64Array(n * n);
  const colSum = new Float64Array(n);
  const colScale = new Float64Array(n);

  // What survives the barriers, per pair: a sanction, a war and a tariff do not
  // depend on the category, so they are asked once here rather than five times
  // below. Asked per category, the monthly rebuild was 45ms of string keys and
  // store reads — a dropped frame every thirty days. And almost every pair
  // passes freely, so only the obstructed ones are asked at all.
  const passes = new Float64Array(n * n).fill(1), duty = new Float64Array(n * n).fill(1);
  const bySort = new Map<number, readonly number[]>();
  const index = new Map(ids.map((id, i) => [id, i]));
  for (const [buyer, seller] of view.obstructed()) {
    const i = index.get(seller);
    const j = index.get(buyer);
    if (i === undefined || j === undefined || i === j) continue;
    const b = view.barrier(buyer, seller);
    if (typeof b === 'number') passes[i * n + j] = b; else bySort.set(i * n + j, b);
    duty[i * n + j] = tariffFlowMult(view.tariffOn(buyer, seller));
  }
  // Seller i → buyer j, summed over categories; turned into maps once, at the end.
  const shipped = new Float64Array(n * n);
  const owed = new Float64Array(n);
  const due = new Float64Array(n), moved = new Float64Array(n);
  const byCategory = new Map<TradeCategory, CategoryBooks>();
  const foodFrom = new Float64Array(n * n);

  for (const category of TRADE_CATEGORIES) {
    const books: CategoryBooks = { owed: new Float64Array(n), got: new Float64Array(n), need: new Float64Array(n), sent: new Float64Array(n * n) };
    byCategory.set(category, books);
    const supply = new Float64Array(n);
    const demand = new Float64Array(n);
    let totalSupply = 0;
    let totalDemand = 0;
    for (let i = 0; i < n; i++) {
      supply[i] = Math.max(0, view.supplyOf(ids[i], category));
      demand[i] = Math.max(0, view.demandOf(ids[i], category));
      totalSupply += supply[i];
      totalDemand += demand[i];
    }
    if (totalSupply <= 0 || totalDemand <= 0) continue;

    // The world can only buy what it sells. Targets are scaled to whichever
    // side is scarcer, so both margins are feasible before the fitting starts.
    const scale = Math.min(1, totalSupply / totalDemand);
    for (let j = 0; j < n; j++) books.need[j] = demand[j] * scale;

    // The seed: pure gravity, before either margin is imposed.
    grid.fill(0);
    for (let i = 0; i < n; i++) {
      if (supply[i] <= 0) continue;
      for (let j = 0; j < n; j++) {
        if (demand[j] <= 0) continue;
        grid[i * n + j] = demand[j] * (pullBase[i * n + j] ?? 0);
      }
    }

    // ITERATIVE PROPORTIONAL FITTING. Scale rows to each seller's output, then
    // columns to each buyer's need, and repeat. See `balanceRounds`.
    // Both passes walk the grid ROW-major: summing a column by striding down
    // it was most of the rebuild's cost, for the same arithmetic.
    for (let round = 0; round < G.balanceRounds; round++) {
      for (let i = 0; i < n; i++) {
        let row = 0;
        for (let j = 0; j < n; j++) row += grid[i * n + j];
        if (row <= 0) continue;
        const f = supply[i] / row;
        for (let j = 0; j < n; j++) grid[i * n + j] *= f;
      }
      colSum.fill(0);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) colSum[j] += grid[i * n + j];
      for (let j = 0; j < n; j++) colScale[j] = colSum[j] > 0 ? (demand[j] * scale) / colSum[j] : 1;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) grid[i * n + j] *= colScale[j];
    }

    // ...and only now the BARRIERS. Both sides of the same flow shrink
    // together, so the world's sales still equal its purchases — there is
    // simply less of both, which is what a sanction is for.
    // The diagonal is what a nation keeps for itself — not trade, and not
    // anything a sanction could stop.
    if (bySort.size) for (const [at, l] of bySort) passes[at] = l[TRADE_CATEGORIES.indexOf(category)];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = grid[i * n + j];
        if (v <= 0 || i === j) continue;
        const free = v * passes[i * n + j], kept = free * duty[i * n + j];
        due[i] += v;
        due[j] += v;
        moved[i] += kept;
        moved[j] += free;
        books.sent[i * n + j] = kept;
        owed[j] += v;
        shipped[i * n + j] += kept;
        books.owed[j] += v;
        books.got[j] += kept;
        if (category === 'AGRICULTURE') foodFrom[i * n + j] = v;
      }
    }
  }

  const flows = new Map<string, Map<string, { exports: number; imports: number }>>();
  const entitled = new Map<string, number>();
  const cell = (a: string, b: string) => {
    let row = flows.get(a);
    if (!row) flows.set(a, (row = new Map()));
    let c = row.get(b);
    if (!c) row.set(b, (c = { exports: 0, imports: 0 }));
    return c;
  };
  for (let i = 0; i < n; i++) {
    if (owed[i] > 0) entitled.set(ids[i], owed[i]);
    for (let j = 0; j < n; j++) {
      const kept = shipped[i * n + j];
      if (kept <= 0) continue;
      cell(ids[i], ids[j]).exports += kept;
      cell(ids[j], ids[i]).imports += kept;
    }
  }

  return { key: view.key, flows, entitled, index: new Map(ids.map((id, i) => [id, i])), byCategory, foodFrom, kept: moved.map((m, i) => (due[i] > 0 ? Math.min(1, m / due[i]) : 1)) };
}

function matrix(view: TradeView): Matrix {
  if (!memo || memo.key !== view.key) memo = build(view);
  return memo;
}

/** Drop the memo — for a fresh campaign, or a check that changes the world
 *  underneath a key that would not otherwise turn. */
export function resetTrade() {
  memo = null;
  pullMemo = null;
  live = null;
}

/* -- the live view, for callers that cannot build one ------------------------
 * `diplomacyStore` needs dependency figures (GDD 6.2's compliance term) and
 * cannot ask `sim/tradeView` for them: that module reads the diplomacy store,
 * so importing it back would be a cycle. Whoever owns the view publishes it
 * here instead — the same arrangement `sim/regime` uses for legitimacy and the
 * purge, and `sim/economy` for the government override. */
let live: TradeView | null = null;
export function publishTradeView(view: TradeView | null) {
  live = view;
}
/** Dependency off the published view, or 0 before one exists. */
export function liveDependency(a: string, b: string): number {
  return live ? dependencyOn(a, b, live) : 0;
}

/** GDD 11.1's import shock off the published view — what `sim/pops` turns into
 *  hungry labourers. 0 before a view exists, which is a peaceful world. */
export function liveShortfall(id: string): number {
  return live ? supplyShortfall(id, live) : 0;
}
/** The two halves of an import shock off the published view: FOOD, which is
 *  hunger, and everything else, which is a lower standard of living. */
export function liveFoodShock(id: string): number {
  return live ? importShock(id, 'AGRICULTURE', live) : 0;
}
export function liveGoodsShock(id: string): number {
  return live ? goodsShock(id, live) : 0;
}

/* -- what anyone actually asks ----------------------------------------------- */

export function tradeOf(id: string, view: TradeView): TradeProfile {
  const row = matrix(view).flows.get(id);
  if (!row) return { exports: 0, imports: 0, volume: 0, partners: [], concentration: 0 };

  let exports = 0;
  let imports = 0;
  for (const c of row.values()) {
    exports += c.exports;
    imports += c.imports;
  }
  const volume = exports + imports;

  const partners: Partner[] = [];
  for (const [pid, c] of row) {
    const v = c.exports + c.imports;
    if (v <= 0) continue;
    partners.push({
      id: pid,
      exports: c.exports,
      imports: c.imports,
      share: volume > 0 ? v / volume : 0,
      dependency: imports > 0 ? c.imports / imports : 0,
    });
  }
  // Ties broken by id so a replayed campaign lists the same partners in the
  // same order.
  partners.sort((x, y) => y.share - x.share || (x.id < y.id ? -1 : 1));
  const kept = partners.slice(0, G.partnersKept);

  return {
    exports,
    imports,
    volume,
    partners: kept,
    concentration: partners.length > 0 ? Math.max(...partners.map((p) => p.dependency)) : 0,
  };
}

/** How much of `a`'s imports come from `b`, 0..1 — what `b` could cut off.
 *
 *  THE number this chapter exists to produce. It replaces "how big is `b`
 *  relative to `a`", which said that sanctioning a country you have never
 *  traded with costs exactly as much as losing your largest supplier. */
export function dependencyOn(a: string, b: string, view: TradeView): number {
  const row = matrix(view).flows.get(a);
  if (!row) return 0;
  const cell = row.get(b);
  if (!cell) return 0;
  let imports = 0;
  for (const c of row.values()) imports += c.imports;
  return imports > 0 ? cell.imports / imports : 0;
}

/** `issuer`'s economic hold on `a` once its camp's sanctions are counted as
 *  the leverage they are: the share of `a`'s WOULD-BE imports that the issuer
 *  supplies, plus what its camp withholds. `barrierOf(s)` is the sanction
 *  barrier between `a` and camp member `s` (1 for none, and for anyone outside
 *  the camp). With no sanctions this is `dependencyOn` exactly; a sanction can
 *  only raise it, because barriers apply after the flows balance — the flow
 *  that would come back is the flow there is, divided by its barrier. */
export function holdOn(a: string, issuer: string, barrierOf: (s: string) => number, view: TradeView): number {
  const row = matrix(view).flows.get(a);
  if (!row) return 0;
  let imports = 0;
  let restored = 0;
  let held = 0;
  for (const [s, c] of row) {
    imports += c.imports;
    const b = barrierOf(s);
    const back = b < 1 && b > 0 ? c.imports * (1 / b - 1) : 0;
    restored += back;
    if (s === issuer) held += c.imports + back;
    else held += back;
  }
  const total = imports + restored;
  return total > 0 ? held / total : 0;
}

/** GDD 11.1's IMPORT SHOCK, as one number: the share of what `a` needs to buy
 *  that did not arrive, 0..1.
 *
 *  It emerges rather than being declared — the gravity model allocates each
 *  seller's output across its buyers, so a state whose suppliers are sanctioned,
 *  at war, tariffed or simply distant gets less than it needs, and the gap is
 *  this. It is what `sim/pops` turns into hungry labourers. */
export function supplyShortfall(a: string, view: TradeView): number {
  const m = matrix(view);
  const owed = m.entitled.get(a) ?? 0;
  if (owed <= 0) return 0;
  let imports = 0;
  const row = m.flows.get(a);
  if (row) for (const c of row.values()) imports += c.imports;
  return Math.max(0, Math.min(1, 1 - imports / owed));
}

/** An import shock in ONE category, as the nation feels it: the share of what
 *  it consumes of that category that did not arrive, 0..1.
 *
 *  That is the shortfall in its IMPORTS times how much of its consumption is
 *  imported at all. A country that grows nine tenths of its own food and loses
 *  its whole import bill is short a tenth of its food, not all of it — the
 *  aggregate `supplyShortfall` cannot say so, and it is the difference between
 *  a hard winter and a famine. */
export function importShock(a: string, category: TradeCategory, view: TradeView): number {
  const m = matrix(view);
  const i = m.index.get(a);
  const b = m.byCategory.get(category);
  if (i === undefined || !b || b.need[i] <= 0 || b.owed[i] <= 0) return 0;
  const reliance = Math.min(1, b.owed[i] / b.need[i]);
  const lost = Math.max(0, Math.min(1, 1 - b.got[i] / b.owed[i]));
  return lost * reliance;
}

/** Share of `a`'s consumption that is IMPORTED food, 0..1, with nothing in the way. */
export function foodReliance(a: string, view: TradeView): number {
  const m = matrix(view);
  const i = m.index.get(a);
  const b = m.byCategory.get('AGRICULTURE');
  if (i === undefined || !b || b.need[i] <= 0) return 0;
  return Math.min(1, b.owed[i] / b.need[i]);
}

/** Share of `a`'s trade that still moves, 0..1; undefined for a country outside the model. */
export function tradeKept(a: string, view: TradeView): number | undefined {
  const m = matrix(view), i = m.index.get(a);
  return i === undefined ? undefined : m.kept[i];
}

/** Share of `a`'s trade, both ways, that is trade with `b` in these sorts of goods. */
export function flowShare(a: string, b: string, categories: readonly TradeCategory[], view: TradeView): number {
  const m = matrix(view), i = m.index.get(a), j = m.index.get(b), n = view.powers.length;
  if (i === undefined || j === undefined) return 0;
  let with_ = 0, all = 0;
  for (const c of m.flows.get(a)?.values() ?? []) all += c.exports + c.imports;
  for (const c of categories) { const s = m.byCategory.get(c)?.sent; if (s) with_ += s[i * n + j] + s[j * n + i]; }
  return all > 0 ? with_ / all : 0;
}

/** The sort of goods `seller` sends `buyer` most of, or null. */
export function topGoods(seller: string, buyer: string, view: TradeView): TradeCategory | null {
  const m = matrix(view), i = m.index.get(seller), j = m.index.get(buyer);
  if (i === undefined || j === undefined) return null;
  let best: TradeCategory | null = null, most = 0;
  for (const c of TRADE_CATEGORIES) { const v = m.byCategory.get(c)?.sent[i * view.powers.length + j] ?? 0; if (v > most) { most = v; best = c; } }
  return best;
}

/** Who `a` gets a sort of goods from, and what share of all it uses each brings, largest first. */
export function suppliersOf(a: string, category: TradeCategory, view: TradeView): { id: string; share: number }[] {
  const m = matrix(view), j = m.index.get(a), b = m.byCategory.get(category), n = view.powers.length;
  if (j === undefined || !b || b.need[j] <= 0) return [];
  const out: { id: string; share: number }[] = [];
  for (let i = 0; i < n; i++) { const v = b.sent[i * n + j]; if (v > 0) out.push({ id: view.powers[i], share: v / b.need[j] }); }
  return out.sort((x, y) => y.share - x.share || (x.id < y.id ? -1 : 1));
}
/** Who uses `a`'s goods of a sort, and what share of all they use it is, largest first. */
export function customersOf(a: string, category: TradeCategory, view: TradeView): { id: string; share: number }[] {
  const m = matrix(view), i = m.index.get(a), b = m.byCategory.get(category), n = view.powers.length;
  if (i === undefined || !b) return [];
  const out: { id: string; share: number }[] = [];
  for (let j = 0; j < n; j++) { const v = b.sent[i * n + j]; if (v > 0 && b.need[j] > 0) out.push({ id: view.powers[j], share: v / b.need[j] }); }
  return out.sort((x, y) => y.share - x.share || (x.id < y.id ? -1 : 1));
}

/** Who feeds `a`, largest first — what "drop food imports" has to cut. */
export function foodSuppliers(a: string, view: TradeView): string[] {
  const m = matrix(view);
  const j = m.index.get(a);
  if (j === undefined) return [];
  const n = view.powers.length;
  const out: { id: string; v: number }[] = [];
  for (let i = 0; i < n; i++) {
    const v = m.foodFrom[i * n + j];
    if (v > 0 && i !== j) out.push({ id: view.powers[i], v });
  }
  return out.sort((x, y) => y.v - x.v || (x.id < y.id ? -1 : 1)).map((x) => x.id);
}

/** Everything but food, as the nation feels it: each category's `importShock`
 *  weighted by its share of the nation's non-food consumption. */
export function goodsShock(a: string, view: TradeView): number {
  const m = matrix(view);
  const i = m.index.get(a);
  if (i === undefined) return 0;
  let felt = 0;
  let total = 0;
  for (const category of TRADE_CATEGORIES) {
    if (category === 'AGRICULTURE') continue;
    const need = m.byCategory.get(category)?.need[i] ?? 0;
    felt += need * importShock(a, category, view);
    total += need;
  }
  return total > 0 ? felt / total : 0;
}

/** `b`'s share of ALL of `a`'s trade, both directions — what a rupture costs
 *  `a` in total commerce rather than in supply specifically. */
export function tradeShare(a: string, b: string, view: TradeView): number {
  const row = matrix(view).flows.get(a);
  if (!row) return 0;
  const cell = row.get(b);
  if (!cell) return 0;
  let volume = 0;
  for (const c of row.values()) volume += c.exports + c.imports;
  return volume > 0 ? (cell.exports + cell.imports) / volume : 0;
}

/* -- tariffs ------------------------------------------------------------------ */

/** What a tariff does to the flow it is levied on. Elasticity above 1 means the
 *  trade falls faster than the rate rises, which is the honest shape and the
 *  reason revenue has a peak the player can miss in both directions. */
export function tariffFlowMult(rate: number): number {
  return Math.max(0, 1 - Math.min(1, rate * TRADE_MODEL.tariff.elasticity));
}

/** Tariff receipts from one partner, given what we still buy from them. */
export function tariffRevenue(rate: number, importsFrom: number): number {
  return rate * importsFrom * TRADE_MODEL.tariff.collection;
}

/** The rate that raises the most money against a given un-tariffed flow.
 *
 *  Closed form, because the shape is a parabola: revenue ∝ r·(1 − e·r), which
 *  peaks at r = 1/(2e). Worth naming rather than leaving the player to bisect
 *  it, and worth checking — a "revenue" lever whose maximum sits outside the
 *  band it can be set in would be a lever with one setting. */
export const revenueMaximisingTariff = () =>
  Math.min(TRADE_MODEL.tariff.max, 1 / (2 * TRADE_MODEL.tariff.elasticity));

/* -- self-check ---------------------------------------------------------------- */

export function tradeSelfCheck(view?: TradeView): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`trade self-check failed: ${what}`);
  };

  /* -- the tariff curve --------------------------------------------------- */
  ok(tariffFlowMult(0) === 1, 'no tariff, no effect');
  ok(tariffFlowMult(0.2) < 1 && tariffFlowMult(0.2) > 0, 'a tariff cuts the flow without killing it');
  ok(
    tariffFlowMult(0.4) < tariffFlowMult(0.2),
    'and a bigger one cuts more',
  );
  // The peak has to be REACHABLE, or the lever has one useful setting. This is
  // the same class of check the peace pipeline needed three times.
  const peak = revenueMaximisingTariff();
  ok(peak > 0 && peak < TRADE_MODEL.tariff.max, `the revenue peak is inside the band (${peak.toFixed(2)})`);
  const rev = (r: number) => tariffRevenue(r, 1e11 * tariffFlowMult(r));
  ok(rev(peak) > rev(peak / 2), 'raising a low tariff raises money');
  ok(rev(peak) > rev(TRADE_MODEL.tariff.max), 'and raising it past the peak loses money');

  if (!view) return true;

  /* -- the gravity model against the real world ---------------------------- */
  resetTrade();

  // Supply is ALLOCATED, not invented: what the world sells it also buys.
  let sold = 0;
  let bought = 0;
  for (const id of view.powers) {
    const t = tradeOf(id, view);
    sold += t.exports;
    bought += t.imports;
  }
  ok(sold > 0, 'the world trades at all');
  ok(
    Math.abs(sold - bought) / Math.max(sold, 1) < 1e-6,
    `the world's sales equal its purchases (${sold.toFixed(0)} vs ${bought.toFixed(0)})`,
  );

  // Distance has to bite, or it is not a gravity model. Canada's trade should
  // run to its neighbour, not to the other side of the planet.
  const shares = (a: string, b: string) => tradeShare(a, b, view);
  if (view.powers.includes('CAN') && view.powers.includes('USA') && view.powers.includes('AUS')) {
    ok(shares('CAN', 'USA') > shares('CAN', 'AUS'), 'Canada trades with its neighbour, not the antipodes');
  }

  // Dependency is DIRECTED and asymmetric, which is the entire point: a small
  // country can depend utterly on a large one that barely notices it.
  if (view.powers.includes('USA') && view.powers.includes('CAN')) {
    ok(
      dependencyOn('CAN', 'USA', view) > dependencyOn('USA', 'CAN', view),
      'the smaller partner is the dependent one',
    );
  }

  // A tariff DESTROYS trade rather than merely moving it. The case that made
  // this matter: a supplier with nowhere else to go keeps selling into a
  // tariffed market, so a model that only redirected barely touched the flow.
  // Every share is a share.
  for (const id of view.powers.slice(0, 20)) {
    const t = tradeOf(id, view);
    const sum = t.partners.reduce((n, p) => n + p.dependency, 0);
    ok(sum <= 1.0001, `${id}'s dependencies do not exceed its imports (${sum.toFixed(3)})`);
    ok(t.concentration <= 1.0001, `${id}'s concentration is a share (${t.concentration.toFixed(3)})`);
  }
  return true;
}
