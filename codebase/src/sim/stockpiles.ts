/**
 * ============================================================================
 *  AETHERION — STOCKPILES: WHAT A NATION MAKES, BURNS AND CAN BUY  (pure; one turn = one week)
 * ============================================================================
 *  config/stockpiles has the rules and the calibration. Per turn and per resource a nation
 *
 *    MAKES   its deposits, in the provinces it CONTROLS: the owner's own at full yield, ground it holds as an
 *            occupier at OCCUPIED.yield (the owner gets none), cut where an enemy fleet blockades it or a strike
 *            has knocked something out. Times `yield follows use` (below).
 *    BURNS   what its people and industry really use (config/realGoods), its armed forces' part by defence
 *            budget. At year zero world use == world making.
 *            Plus whatever the caller says it burns beyond that (units raised this campaign, war tempo).
 *    TRADES  nothing arrives without a seller: the open market and contracts are sim/stockMarket and store/stockTrade.
 *
 *  `yield follows use`: new mines and wells open as fast as the world's use grows, so the world's making is
 *  scaled each turn by (world baseline use now / at year zero). Peace never starves the world; war does.
 *  Everything here is a function of state that is saved, so a reloaded game flows exactly as the running one.
 */
import { foundPoints } from '@/sim/findsChannel';
import { angryYield, atHome } from '@/sim/homeChannel';
import { STOCK_IDS, STOCKS, STOCK_USE, STOCK_RULES, UNIT_INTENSITY, BURN_PER_WEIGHT, WAR_TEMPO, BOOM_USE, RECIPE_TURNS, RECIPE_STOCKS, URANIUM_LOT, AMMO_RULES, type Bag, type StockId } from '@/config/stockpiles';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { OCCUPIED } from '@/config/hardWar';
import { isMade, MADE_DEPOT, WORKS, type MadeStock } from '@/config/armsDictionary';
import { nationStatsMap } from '@/features/menu/nationStats';
import { forcesOf } from '@/sim/military';
import { growthFactor, populationFactor } from '@/sim/growth';
import { useWorldStore } from '@/store/worldStore';
import { SAVES_FUEL, WORKS_BONUS } from '@/config/buildings';
import { goodOf } from '@/config/ores';
import { oreOf } from '@/sim/oreChannel';
import { REAL_KEYS, REAL_ROWS, RICH_GROUND, TO_TURN, WORLD } from '@/config/realGoods';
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
  const at = new Map<number, Float64Array>(), owned = new Map<string, Float64Array>(), ownerOf = new Map<number, string>(), R = realNow();
  useWorldStore.getState().provinces.forEach((p) => {
    const y = R.at.get(p.id);
    if (!y || p.isSea || !p.nationId) return;
    at.set(p.id, y);
    ownerOf.set(p.id, p.nationId);
    let o = owned.get(p.nationId);
    if (!o) owned.set(p.nationId, (o = new Float64Array(N)));
    for (let k = 0; k < N; k++) o[k] += y[k];
  });
  ground = { key, at, owned, ownerOf };
  return ground;
}

/* ---- real amounts: what each ground gives and each people uses (config/realGoods), by whose it was when the world began ------------------------- */

interface Real {
  key: number;
  /** province -> units a turn. */
  at: Map<number, Float64Array>;
  /** country as the world began -> units a turn for one point of a deposit; and what its people used a turn. */
  point: Map<string, Float64Array>;
  used: Map<string, Float64Array>;
  people: Map<string, number>;
  /** What the world makes a turn (and uses: the same). */
  world: Float64Array;
  /** Units a turn for one point, the world over. */
  mean: Float64Array;
}
let real: Real | null = null;
const homeOf = (pid: number, now: string): string => useWorldStore.getState().home.get(pid) ?? now;
function realNow(): Real {
  const w = useWorldStore.getState();
  if (real?.key === w.provinceCount) return real;
  const points = new Map<string, Float64Array>(), people = new Map<string, number>(), biggest = new Map<string, { id: number; area: number }>(), all = new Float64Array(N);
  const raw = new Map<number, Float64Array>(), whose = new Map<number, string>();
  w.provinces.forEach((p) => {
    if (p.isSea || !p.nationId) return;
    const h = homeOf(p.id, p.nationId);
    whose.set(p.id, h);
    people.set(h, (people.get(h) ?? 0) + Math.max(0, p.data.population));
    if ((biggest.get(h)?.area ?? -1) < (p.data.area ?? 0)) biggest.set(h, { id: p.id, area: p.data.area ?? 0 });
    let sum = points.get(h);
    if (!sum) points.set(h, (sum = new Float64Array(N)));
    for (const [r, pts] of Object.entries(p.data.resources ?? {})) {
      const k = FEEDS.get(r);
      if (k === undefined || !(pts > 0)) continue;
      let y = raw.get(p.id);
      if (!y) raw.set(p.id, (y = new Float64Array(N)));
      const p1 = pts * goodOf(r); // a point of tea is worth less food than a point of wheat
      y[k] += p1; sum[k] += p1; all[k] += p1;
    }
  });
  const point = new Map<string, Float64Array>(), used = new Map<string, Float64Array>(), world = new Float64Array(N), mean = new Float64Array(N), at = new Map<number, Float64Array>();
  for (const n of points.keys()) { point.set(n, new Float64Array(N)); used.set(n, new Float64Array(N)); }
  const stats = nationStatsMap(), rest = [...points.keys()].filter((n) => !REAL_ROWS.has(n));
  const restPeople = rest.reduce((n, id) => n + people.get(id)!, 0) || 1, gdpOf = (id: string) => people.get(id)! * (stats.get(id)?.gdpPerCapita ?? 0), restGdp = rest.reduce((n, id) => n + gdpOf(id), 0) || 1;
  REAL_KEYS.forEach(({ key, id }, row) => {
    const k = STOCK_AT[id], turn = TO_TURN[key];
    let made = 0, need = 0, loose = 0;
    for (const [n, r] of REAL_ROWS) if (points.has(n)) { made += r.made[row] * turn; need += r.used[row] * turn; }
    for (const n of rest) loose += points.get(n)![k];
    mean[k] = all[k] > 0 ? (WORLD[key] * turn) / all[k] : 0;
    // what the listed countries leave, over the deposits of the rest, but never a richer ground than the world's
    const each = loose > 0 ? Math.min(mean[k], Math.max(0, WORLD[key] * turn - made) / loose) : 0;
    for (const [n, pts] of points) {
      const r = REAL_ROWS.get(n);
      point.get(n)![k] = r ? (pts[k] > 0 ? (r.made[row] * turn) / pts[k] : 0) : each;
      // it does make it, and the map shows no ground for it: it comes out of its largest province
      if (r && pts[k] <= 0 && r.made[row] > 0) { const b = biggest.get(n)!.id; let y = at.get(b); if (!y) at.set(b, (y = new Float64Array(N))); y[k] += r.made[row] * turn; }
    }
    world[k] = made + loose * each;
    if (!STOCK_USE[id]) return;
    // use: the rest by people and output; then all of it to what is made
    const u = STOCK_USE[id]!, left = Math.max(0.02 * world[k], world[k] - need), fit = world[k] / (need + left);
    for (const n of points.keys()) {
      const r = REAL_ROWS.get(n);
      used.get(n)![k] = fit * (r ? r.used[row] * turn : left * (u.pop * (people.get(n)! / restPeople) + (1 - u.pop) * (gdpOf(n) / restGdp)));
    }
  });
  raw.forEach((y, pid) => { const f = point.get(whose.get(pid)!)!; let row = at.get(pid); if (!row) at.set(pid, (row = new Float64Array(N))); for (let k = 0; k < N; k++) row[k] += y[k] * f[k]; });
  real = { key: w.provinceCount, at, point, used, people, world, mean };
  return real;
}
/** What a deposit gives a turn as it lies, before any new works. */
export function groundYield(pid: number, res: string): number {
  const p = useWorldStore.getState().provinces.get(pid), k = FEEDS.get(res), pts = p?.data.resources?.[res] ?? 0;
  return p && k !== undefined && pts > 0 ? pts * goodOf(res) * (realNow().point.get(homeOf(pid, p.nationId))?.[k] ?? 0) : 0;
}
/** All a place gives of a good as it lies, by the good's number: what comes out of a country with no ground for it on the map is dug in its largest province. */
export const groundOf = (pid: number, k: number): number => realNow().at.get(pid)?.[k] ?? 0;
/** What new works on ALL of a deposit add a turn: as much as such ground gives in the world, or in this country where it is richer (config/realGoods RICH_GROUND). */
export function worksYield(pid: number, res: string): number {
  const p = useWorldStore.getState().provinces.get(pid), k = FEEDS.get(res), pts = (p?.data.resources?.[res] ?? 0) + foundPoints(pid, res);
  if (!p || k === undefined || !(pts > 0)) return 0;
  const R = realNow(), here = R.point.get(homeOf(pid, p.nationId))?.[k] ?? 0;
  return pts * goodOf(res) * WORKS_BONUS * Math.max(R.mean[k], Math.min(here, R.mean[k] * RICH_GROUND));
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
  /** what each nation's people and industry use a turn, by stock, as the borders stand. */
  use: Float64Array[];
  /** what the world makes and (the five that are burnt) burns a turn at year zero. */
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
  const R = realNow(), world = R.world, use = ids.map(() => new Float64Array(N)), at = new Map(ids.map((id, i) => [id, i]));
  let sp = 0, sg = 0, sb = 0;
  ids.forEach((id, i) => {
    const s = stats.get(id)!;
    pop[i] = Math.max(0, s.population);
    gdp[i] = Math.max(0, s.gdp);
    bud[i] = Math.max(0, forcesOf(id, 0).budget);
    sp += pop[i]; sg += gdp[i]; sb += bud[i];
  });
  // people carry their use with them: a province taken brings the needs of those who live in it
  useWorldStore.getState().provinces.forEach((p) => {
    if (p.isSea || !p.nationId || !(p.data.population > 0)) return;
    const h = homeOf(p.id, p.nationId), u = R.used.get(h), row = use[at.get(p.nationId) ?? -1];
    if (u && row) for (let k = 0; k < N; k++) row[k] += (u[k] * p.data.population) / R.people.get(h)!;
  });
  for (let i = 0; i < ids.length; i++) {
    if (sp > 0) pop[i] /= sp;
    if (sg > 0) gdp[i] /= sg;
    if (sb > 0) bud[i] /= sb;
  }
  shares = { key, ids, at, pop, gdp, bud, use, world };
  return shares;
}

/** What the world makes a turn at year zero, by stock (config/realGoods). */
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
      if (lot > 0) r[id] = Math.max(0.1, Math.round(lot * 10) / 10);
    }
    recipes.set(type, r);
  }
  return r;
}

/** What every nation burns a turn at home, baseline only, by stock (all of it, and the military part alone), and the factor by which the world's use has grown since year zero. */
/** An army never takes more than this share of what its country uses of a thing in peace. */
const ARMY_MOST = 0.5;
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
      const all = s.use[i][k], armed = Math.min(all * ARMY_MOST, s.world[k] * u.mil * s.bud[i]);
      army[k] = armed * G;
      row[k] = (all - armed) * (u.pop * P + (1 - u.pop) * G) + army[k];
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
  works?: readonly { pid: number; /** Whoever it works for; default whoever holds the province. */ holder?: string; needs: readonly string[]; /** the share of each deposit's points this works draws (one of the zones it lies on): default all */ share?: number }[];
  /** Deposits an enemy brigade stands on inside a province it has not taken: this share of the deposit is his. */
  taken?: readonly { pid: number; res: string; share: number; holder: string }[];
  /** Raw ground struck flat (store/groundHurt): this share of the deposit gives nobody anything. */
  down?: readonly { pid: number; res: string; share: number }[];
  /** What power stations and refineries save their holder (config/buildings SAVES_FUEL): never more than a share of what the country uses. */
  saved?: readonly { holder: string; k: number; amount: number }[];
  /** Working ammunition factories: the province of each, and whoever it works for. */
  arsenals?: readonly { pid: number; holder: string }[];
  /** Working steelworks, smelters, electronics plants and chemical works: the province, what it makes, and how much of a full turn's worth. */
  makers?: readonly { pid: number; holder: string; id: MadeStock; share: number; /** The part of it that rests, for the store is full. */ rest?: number }[];
  /** nation -> what the developments it built this campaign burn a turn (config/developments `run`). */
  built?: ReadonlyMap<string, Float64Array>;
  /** nation -> what its works and factories ask a turn (store/works): wanted like the rest, but drawn from the depot only when the bill is paid whole. */
  making?: ReadonlyMap<string, Float64Array>;
}

export interface Flow {
  made: Float64Array;
  /** The baseline and the extras it burns. */
  base: Float64Array;
  extra: Float64Array;
  /** The part of the extras that building and making asks for. */
  make: Float64Array;
  /** What its works could make besides and do not, for the store is full: they rest, and burn nothing for it. */
  rested?: Float64Array;
  /** What the open market brings in. */
  bought: Float64Array;
  /** What its OWN ground makes at full yield: the market covers the peacetime gap to this, so ground lost falls on the depot and
   *  ground taken fills it. */
  home: Float64Array;
}

/** What one works of this kind makes a full turn, with the ores its country digs. */
export const worksMakes = (id: MadeStock, nation: string): number => WORKS[id].makes * (1 + (id === 'ALLOY' ? oreOf(nation, 'bauxite') : id === 'CHIPS' ? oreOf(nation, 'tin') : 0));
/** ...and the share it burns of each good for it. */
export const worksBurns = (id: MadeStock, k: StockId, nation: string): number => (WORKS[id].burns[k] ?? 0) * (id === 'STEEL' && k === 'METAL' ? 1 - oreOf(nation, 'iron') : 1);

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
      const owner = p?.nationId; // (a rig stands in waters, which are no ground of the table)
      if (!p || !owner) continue;
      const holder = w.holder ?? inp.control[w.pid] ?? owner;
      const share = (w.share ?? 1) * (holder === owner ? 1 : OCCUPIED.yield * angryYield(w.pid));
      for (const r of w.needs) {
        const k = FEEDS.get(r);
        if (k !== undefined) rowOf(holder)[k] += worksYield(w.pid, r) * share;
      }
    }
  }
  // ammunition comes out of factories, to whoever holds them
  for (const { pid, holder } of inp.arsenals ?? []) {
    const owner = useWorldStore.getState().provinces.get(pid)?.nationId;
    if (!owner) continue;
    rowOf(holder)[STOCK_AT.AMMO] += AMMO_RULES.perFactory * atHome(holder).shells * (holder === owner ? 1 : OCCUPIED.yield * angryYield(pid));
  }
  const rested = new Map<string, Float64Array>();
  for (const m of inp.makers ?? []) {
    const owner = useWorldStore.getState().provinces.get(m.pid)?.nationId;
    if (!owner) continue;
    const { holder } = m;
    const all = worksMakes(m.id, holder) * m.share * (holder === owner ? 1 : OCCUPIED.yield * angryYield(m.pid)), off = m.rest ?? 0;
    rowOf(holder)[STOCK_AT[m.id]] += all * (1 - off);
    if (off > 0) (rested.get(holder) ?? rested.set(holder, new Float64Array(N)).get(holder)!)[STOCK_AT[m.id]] += all * off;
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

  // ...and a deposit an enemy brigade stands on is his while he stands there
  for (const x of inp.taken ?? []) {
    const owner = g.ownerOf.get(x.pid), k = FEEDS.get(x.res);
    if (!owner || k === undefined) continue;
    const from = inp.control[x.pid] ?? owner, part = (n: string) => (n === owner ? 1 : OCCUPIED.yield * angryYield(x.pid));
    const all = groundYield(x.pid, x.res) * x.share * (1 - STOCK_RULES.blockadeCut * (inp.blockaded.get(x.pid) ?? 0)) * (knocked.has(x.pid) ? 1 - STOCK_RULES.damageCut : 1);
    rowOf(from)[k] -= all * part(from);
    rowOf(x.holder)[k] += all * part(x.holder);
  }

  // ...and a deposit that was struck flat gives nobody anything until it is put right
  for (const x of inp.down ?? []) {
    const owner = g.ownerOf.get(x.pid), k = FEEDS.get(x.res);
    if (!owner || k === undefined) continue;
    const from = inp.control[x.pid] ?? owner, part = from === owner ? 1 : OCCUPIED.yield * angryYield(x.pid);
    rowOf(from)[k] -= groundYield(x.pid, x.res) * x.share * (1 - STOCK_RULES.blockadeCut * (inp.blockaded.get(x.pid) ?? 0)) * (knocked.has(x.pid) ? 1 - STOCK_RULES.damageCut : 1) * part;
  }

  // ...and new mines open as fast as the world's use grows
  const spared = new Map<string, Float64Array>();
  for (const x of inp.saved ?? []) { let r = spared.get(x.holder); if (!r) spared.set(x.holder, (r = new Float64Array(N))); r[x.k] += x.amount; }
  const flows = new Map<string, Flow>();
  for (const n of new Set([...use.keys(), ...made.keys()])) {
    const m = made.get(n) ?? new Float64Array(N);
    for (let k = 0; k < N; k++) m[k] = Math.max(0, m[k]) * (STOCK_USE[STOCK_IDS[k]] ? grown[k] : 1);
    m[STOCK_AT.FOOD] *= 1 + oreOf(n, 'phosphate'); // fertiliser for all its farms
    const less = spared.get(n);
    const base = Float64Array.from(use.get(n) ?? new Float64Array(N)); // a copy: a dependency's use is added to it below, and the baseline is kept for the day
    // beyond its baseline: what units raised this campaign burn, and the tempo of a war on all its forces
    const extra = new Float64Array(N);
    const war = inp.atWar?.has(n) ? WAR_TEMPO : 0;
    const raised = inp.raised?.get(n);
    const army = mil.get(n);
    const boom = inp.boom?.get(n) ?? 0;
    const built = inp.built?.get(n), make = Float64Array.from(inp.making?.get(n) ?? new Float64Array(N));
    for (let k = 0; k < N; k++) extra[k] = (built ? built[k] : 0) + make[k] + (raised ? raised[k] * (1 + war) : 0) + (army ? army[k] * war : 0) + (boom > 0 && STOCK_USE[STOCK_IDS[k]] ? base[k] * boom * BOOM_USE : 0);
    // what the power stations and refineries save counts as made: it is that much less to dig or buy
    if (less) for (let k = 0; k < N; k++) if (less[k] > 0) m[k] += Math.min(less[k], (base[k] + extra[k]) * (SAVES_FUEL.most[STOCK_IDS[k] as 'OIL'] ?? 0));
    const home = new Float64Array(N);
    const owned = g.owned.get(n);
    if (owned) for (let k = 0; k < N; k++) home[k] = owned[k] * (STOCK_USE[STOCK_IDS[k]] ? grown[k] : 1);
    flows.set(n, { made: m, base, extra, make, bought: new Float64Array(N), home, ...(rested.has(n) ? { rested: rested.get(n)! } : {}) });
  }
  // a dependency's ground and people are its sovereign's: one depot, one market seat
  for (const [n, f] of flows) {
    if (isSovereign(n)) continue;
    const home = flows.get(sovereignOf(n));
    if (!home || home === f) continue;
    for (let k = 0; k < N; k++) { home.made[k] += f.made[k]; home.base[k] += f.base[k]; home.extra[k] += f.extra[k]; home.make[k] += f.make[k]; home.home[k] += f.home[k]; }
    flows.delete(n);
  }
  return flows;
}

/** The most a depot holds of a stock, given what its nation makes and burns. */
export const capOf = (f: Flow, k: number): number => Math.max(STOCK_IDS[k] === 'AMMO' ? AMMO_RULES.depot : isMade(STOCK_IDS[k]) ? MADE_DEPOT.least : STOCK_RULES.least[STOCK_IDS[k]] ?? 0, STOCK_RULES.capTurns * Math.max(f.made[k] + (f.rested?.[k] ?? 0), f.base[k]));
/** Wheat keeps: how much more its food stores hold (config/ores). */
export const keeps = (nation: string, id: StockId): number => (id === 'FOOD' ? 1 + oreOf(nation, 'wheat') : 1);
/** What a nation's depot holds when the campaign opens. */
export const openingOf = (f: Flow, k: number): number => Math.min(capOf(f, k), (isMade(STOCK_IDS[k]) ? MADE_DEPOT.opening : 0) + STOCK_RULES.startTurns * (f.base[k] > 0 ? f.base[k] : f.made[k]));
