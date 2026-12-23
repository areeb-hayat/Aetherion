/**
 * ============================================================================
 *  AETHERION — STOCKPILES: WHAT A NATION MAKES, BURNS AND CAN BUY  (pure; one turn = one week)
 * ============================================================================
 *  config/stockpiles has the rules and the calibration. Per turn and per resource a nation
 *
 *    MAKES   its deposits, in the provinces it CONTROLS: the owner's own at full yield, ground it holds as an
 *            occupier at OCCUPIED.yield (the owner gets none), cut where an enemy fleet blockades it or a strike
 *            has knocked something out. Times `yield follows use` (below).
 *    BURNS   the baseline of its provinces and industry (by people and GDP) and its armed forces (by defence
 *            budget), split from what the whole world burns so that, at year zero, world use == world making.
 *            Plus whatever the caller says it burns beyond that (units raised this campaign, war tempo).
 *    TRADES  nothing arrives without a seller: the open market and contracts are sim/stockMarket and store/stockTrade.
 *
 *  `yield follows use`: new mines and wells open as fast as the world's use grows, so the world's making is
 *  scaled each turn by (world baseline use now / at year zero). Peace never starves the world; war does.
 *  Everything here is a function of state that is saved, so a reloaded game flows exactly as the running one.
 */
import { angryYield, atHome } from '@/sim/homeChannel';
import { STOCK_IDS, STOCKS, STOCK_USE, STOCK_RULES, UNIT_INTENSITY, BURN_PER_WEIGHT, WAR_TEMPO, BOOM_USE, RECIPE_TURNS, RECIPE_STOCKS, URANIUM_LOT, AMMO_RULES, type Bag, type StockId } from '@/config/stockpiles';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { OCCUPIED } from '@/config/hardWar';
import { isMade, MADE_DEPOT, WORKS, type MadeStock } from '@/config/armsDictionary';
import { nationStatsMap } from '@/features/menu/nationStats';
import { forcesOf } from '@/sim/military';
import { growthFactor, populationFactor } from '@/sim/growth';
import { useWorldStore } from '@/store/worldStore';
import { WORKS_BONUS } from '@/config/buildings';
import { isSovereign, sovereignOf } from '@/sim/sovereignty';

export const N = STOCK_IDS.length;
/** The stock ids by array position, and the other way. */
export const STOCK_AT: Readonly<Record<string, number>> = Object.fromEntries(STOCK_IDS.map((id, k) => [id, k]));
const FEEDS = new Map<string, number>();
STOCK_IDS.forEach((id, k) => STOCKS[id].from.forEach((r) => FEEDS.set(r, k)));
/** Which stock a raw resource feeds. */
export const stockFed = (res: string): StockId | undefined => { const k = FEEDS.get(res); return k === undefined ? undefined : STOCK_IDS[k]; };

/* ---- the map: what the ground makes ------------------------------------------------------------------------------ */

interface Ground {
  key: string;
  /** province -> yield by stock, for the land provinces that hold any deposit of a stock. */
  at: Map<number, Float64Array>;
  /** nation -> what all its provinces make, by stock. */
  owned: Map<string, Float64Array>;
  ownerOf: Map<number, string>;
}
let ground: Ground | null = null;
const worldKey = () => {
  const w = useWorldStore.getState();
  return `${w.provinceCount}:${w.sovereigntyRev}`;
};
function groundNow(): Ground {
  const key = worldKey();
  if (ground?.key === key) return ground;
  const at = new Map<number, Float64Array>();
  const owned = new Map<string, Float64Array>();
  const ownerOf = new Map<number, string>();
  useWorldStore.getState().provinces.forEach((p) => {
    if (p.isSea || !p.nationId || !p.data.resources) return;
    let y: Float64Array | undefined;
    for (const [r, pts] of Object.entries(p.data.resources)) {
      const k = FEEDS.get(r);
      if (k === undefined || !(pts > 0)) continue;
      (y ??= new Float64Array(N))[k] += pts;
    }
    if (!y) return;
    at.set(p.id, y);
    ownerOf.set(p.id, p.nationId);
    let o = owned.get(p.nationId);
    if (!o) owned.set(p.nationId, (o = new Float64Array(N)));
    for (let k = 0; k < N; k++) o[k] += y[k];
  });
  ground = { key, at, owned, ownerOf };
  return ground;
}

/* ---- the baseline: who burns what -------------------------------------------------------------------------------- */

interface Shares {
  key: string;
  ids: string[];
  at: Map<string, number>;
  /** each nation's share of the world's people, GDP and defence budget (each sums to 1). */
  pop: Float64Array;
  gdp: Float64Array;
  bud: Float64Array;
  /** the world's deposit points by stock: what it makes and (the five that are burnt) burns at year zero. */
  world: Float64Array;
}
let shares: Shares | null = null;
function sharesNow(): Shares {
  const key = worldKey();
  if (shares?.key === key) return shares;
  const stats = nationStatsMap();
  const ids = [...stats.keys()].sort();
  const pop = new Float64Array(ids.length);
  const gdp = new Float64Array(ids.length);
  const bud = new Float64Array(ids.length);
  const world = new Float64Array(N);
  let sp = 0, sg = 0, sb = 0;
  ids.forEach((id, i) => {
    const s = stats.get(id)!;
    pop[i] = Math.max(0, s.population);
    gdp[i] = Math.max(0, s.gdp);
    bud[i] = Math.max(0, forcesOf(id, 0).budget);
    sp += pop[i]; sg += gdp[i]; sb += bud[i];
    for (const [r, pts] of Object.entries(s.resourceTotals)) {
      const k = FEEDS.get(r);
      if (k !== undefined) world[k] += pts;
    }
  });
  for (let i = 0; i < ids.length; i++) {
    if (sp > 0) pop[i] /= sp;
    if (sg > 0) gdp[i] /= sg;
    if (sb > 0) bud[i] /= sb;
  }
  shares = { key, ids, at: new Map(ids.map((id, i) => [id, i])), pop, gdp, bud, world };
  return shares;
}

/** The world's deposit points by stock (what it makes a turn at year zero): the figures in config/stockpiles. */
export const worldMaking = (): Float64Array => sharesNow().world;

/** What a unit of this type burns a turn at full strength: FOOD, OIL and METAL (config/stockpiles). */
const burns = new Map<UnitType, Float64Array>();
export function unitBurn(type: UnitType): Float64Array {
  let b = burns.get(type);
  if (!b) {
    b = new Float64Array(N);
    const w = UNIT_TYPES[type].weight;
    const i = UNIT_INTENSITY[type] ?? {};
    for (const id of ['FOOD', 'OIL', 'METAL'] as const) b[STOCK_AT[id]] = BURN_PER_WEIGHT[id] * w * (i[id] ?? 0);
    burns.set(type, b);
  }
  return b;
}

/** What raising one unit of this type costs in stock (config/stockpiles RECIPE_*): its burn for RECIPE_TURNS turns, whole units, at least 1. */
const recipes = new Map<UnitType, Bag>();
export function recipeOf(type: UnitType): Bag {
  let r = recipes.get(type);
  if (!r) {
    r = {};
    const w = UNIT_TYPES[type].weight;
    const i = UNIT_INTENSITY[type] ?? {};
    for (const id of RECIPE_STOCKS[type] ?? []) {
      const lot = id === 'URANIUM' ? URANIUM_LOT[type] ?? 0 : RECIPE_TURNS * BURN_PER_WEIGHT[id as 'FOOD'] * w * (i[id as 'FOOD'] ?? 0);
      if (lot > 0) r[id] = Math.max(1, Math.round(lot));
    }
    recipes.set(type, r);
  }
  return r;
}

/** What every nation burns a turn at home, baseline only, by stock (all of it, and the military part alone), and the factor by which the world's use has grown since year zero. */
type Baseline = { use: Map<string, Float64Array>; mil: Map<string, Float64Array>; grown: Float64Array };
let baseMemo: { key: string; out: Baseline } | null = null;
export function baseline(years: number): Baseline {
  const s = sharesNow();
  const key = `${s.key}|${years}`;
  if (baseMemo?.key === key) return baseMemo.out;
  const out = baselineAt(years, s);
  baseMemo = { key, out };
  return out;
}
function baselineAt(years: number, s: Shares): Baseline {
  const use = new Map<string, Float64Array>();
  const mil = new Map<string, Float64Array>();
  const total = new Float64Array(N);
  s.ids.forEach((id, i) => {
    const row = new Float64Array(N);
    const army = new Float64Array(N);
    const P = populationFactor(id, years);
    const G = growthFactor(id, years, 1);
    for (let k = 0; k < N; k++) {
      const u = STOCK_USE[STOCK_IDS[k]];
      if (!u) continue;
      const civil = (1 - u.mil) * (u.pop * s.pop[i] * P + (1 - u.pop) * s.gdp[i] * G);
      army[k] = s.world[k] * u.mil * s.bud[i] * G;
      row[k] = s.world[k] * civil + army[k];
      total[k] += row[k];
    }
    use.set(id, row);
    mil.set(id, army);
  });
  const grown = new Float64Array(N).fill(1);
  for (let k = 0; k < N; k++) if (STOCK_USE[STOCK_IDS[k]] && s.world[k] > 0) grown[k] = total[k] / s.world[k];
  return { use, mil, grown };
}

/* ---- one turn's flows --------------------------------------------------------------------------------------------- */

export interface Inputs {
  years: number;
  /** province -> who holds it, where that is not its owner. */
  control: Readonly<Record<number, string>>;
  /** Province -> share of its shipping a blockade stops. */
  blockaded: ReadonlyMap<number, number>;
  knocked: Iterable<number>;
  /** nation -> the nations that are at war with it or embargo it. */
  hostile: ReadonlyMap<string, ReadonlySet<string>>;
  /** share (0..1) of a nation's ports an enemy fleet blockades. */
  shut: (nation: string) => number;
  /** nation -> what the units it raised this campaign burn a turn (store/stockpiles). */
  raised?: ReadonlyMap<string, Float64Array>;
  /** Nations at war: their forces burn WAR_TEMPO more. */
  atWar?: ReadonlySet<string>;
  /** nation -> the share of its output its buildings add (they burn stock for it). */
  boom?: ReadonlyMap<string, number>;
  /** Finished resource buildings: the province and the deposits each works. */
  works?: readonly { pid: number; needs: readonly string[]; /** the share of each deposit's points this works draws (one of the zones it lies on): default all */ share?: number }[];
  /** Working ammunition factories: the province of each. */
  arsenals?: readonly number[];
  /** Working steelworks, smelters, electronics plants and chemical works: the province, what it makes, and how much of a full turn's worth. */
  makers?: readonly { pid: number; id: MadeStock; share: number }[];
  /** nation -> what the developments it built this campaign burn a turn (config/developments `run`). */
  built?: ReadonlyMap<string, Float64Array>;
}

export interface Flow {
  made: Float64Array;
  /** The baseline and the extras it burns. */
  base: Float64Array;
  extra: Float64Array;
  /** What the open market brings in. */
  bought: Float64Array;
  /** What its OWN ground makes at full yield: the market covers the peacetime gap to this, so ground lost falls on the depot and
   *  ground taken fills it. */
  home: Float64Array;
}

export function computeFlows(inp: Inputs): Map<string, Flow> {
  const g = groundNow();
  const { use, mil, grown } = baseline(inp.years);
  const knocked = new Set<number>(inp.knocked);

  // what the ground makes, to whoever holds it today
  const made = new Map<string, Float64Array>();
  for (const [n, r] of g.owned) made.set(n, Float64Array.from(r));
  const rowOf = (n: string) => {
    let r = made.get(n);
    if (!r) made.set(n, (r = new Float64Array(N)));
    return r;
  };
  // a finished resource building draws more of its deposits, for whoever holds the ground
  if (inp.works?.length) {
    const provinces = useWorldStore.getState().provinces;
    for (const w of inp.works) {
      const p = provinces.get(w.pid);
      const owner = g.ownerOf.get(w.pid);
      if (!p || !owner) continue;
      const holder = inp.control[w.pid] ?? owner;
      const share = WORKS_BONUS * (w.share ?? 1) * (holder === owner ? 1 : OCCUPIED.yield * angryYield(w.pid));
      for (const r of w.needs) {
        const k = FEEDS.get(r);
        const pts = p.data.resources?.[r] ?? 0;
        if (k !== undefined && pts > 0) rowOf(holder)[k] += pts * share;
      }
    }
  }
  // ammunition comes out of factories, to whoever holds them
  for (const pid of inp.arsenals ?? []) {
    const owner = useWorldStore.getState().provinces.get(pid)?.nationId;
    if (!owner) continue;
    const holder = inp.control[pid] ?? owner;
    rowOf(holder)[STOCK_AT.AMMO] += AMMO_RULES.perFactory * atHome(holder).shells * (holder === owner ? 1 : OCCUPIED.yield * angryYield(pid));
  }
  for (const m of inp.makers ?? []) {
    const owner = useWorldStore.getState().provinces.get(m.pid)?.nationId;
    if (!owner) continue;
    const holder = inp.control[m.pid] ?? owner;
    rowOf(holder)[STOCK_AT[m.id]] += WORKS[m.id].makes * m.share * (holder === owner ? 1 : OCCUPIED.yield * angryYield(m.pid));
  }
  const deviant = new Set<number>(Object.keys(inp.control).map(Number));
  for (const p of inp.blockaded.keys()) deviant.add(p);
  knocked.forEach((p) => deviant.add(p));
  for (const pid of deviant) {
    const y = g.at.get(pid);
    const owner = g.ownerOf.get(pid);
    if (!y || !owner) continue;
    const holder = inp.control[pid] ?? owner;
    const cut = (1 - STOCK_RULES.blockadeCut * (inp.blockaded.get(pid) ?? 0)) * (knocked.has(pid) ? 1 - STOCK_RULES.damageCut : 1);
    const share = holder === owner ? 1 : OCCUPIED.yield * angryYield(pid);
    const o = rowOf(owner);
    const h = rowOf(holder);
    for (let k = 0; k < N; k++) {
      o[k] -= y[k];
      h[k] += y[k] * share * cut;
    }
  }

  // ...and new mines open as fast as the world's use grows
  const flows = new Map<string, Flow>();
  for (const n of new Set([...use.keys(), ...made.keys()])) {
    const m = made.get(n) ?? new Float64Array(N);
    for (let k = 0; k < N; k++) m[k] = Math.max(0, m[k]) * (STOCK_USE[STOCK_IDS[k]] ? grown[k] : 1);
    const base = Float64Array.from(use.get(n) ?? new Float64Array(N)); // a copy: a dependency's use is added to it below, and the baseline is kept for the day
    // beyond its baseline: what units raised this campaign burn, and the tempo of a war on all its forces
    const extra = new Float64Array(N);
    const war = inp.atWar?.has(n) ? WAR_TEMPO : 0;
    const raised = inp.raised?.get(n);
    const army = mil.get(n);
    const boom = inp.boom?.get(n) ?? 0;
    const built = inp.built?.get(n);
    for (let k = 0; k < N; k++) extra[k] = (built ? built[k] : 0) + (raised ? raised[k] * (1 + war) : 0) + (army ? army[k] * war : 0) + (boom > 0 && STOCK_USE[STOCK_IDS[k]] ? base[k] * boom * BOOM_USE : 0);
    const home = new Float64Array(N);
    const owned = g.owned.get(n);
    if (owned) for (let k = 0; k < N; k++) home[k] = owned[k] * (STOCK_USE[STOCK_IDS[k]] ? grown[k] : 1);
    flows.set(n, { made: m, base, extra, bought: new Float64Array(N), home });
  }
  // a dependency's ground and people are its sovereign's: one depot, one market seat
  for (const [n, f] of flows) {
    if (isSovereign(n)) continue;
    const home = flows.get(sovereignOf(n));
    if (!home || home === f) continue;
    for (let k = 0; k < N; k++) { home.made[k] += f.made[k]; home.base[k] += f.base[k]; home.extra[k] += f.extra[k]; home.home[k] += f.home[k]; }
    flows.delete(n);
  }
  return flows;
}

/** The most a depot holds of a stock, given what its nation makes and burns. */
export const capOf = (f: Flow, k: number): number => Math.max(STOCK_IDS[k] === 'AMMO' ? AMMO_RULES.depot : isMade(STOCK_IDS[k]) ? MADE_DEPOT.least : 0, STOCK_RULES.capTurns * Math.max(f.made[k], f.base[k]));
/** What a nation's depot holds when the campaign opens. */
export const openingOf = (f: Flow, k: number): number => Math.min(capOf(f, k), (isMade(STOCK_IDS[k]) ? MADE_DEPOT.opening : 0) + STOCK_RULES.startTurns * (f.base[k] > 0 ? f.base[k] : f.made[k]));
