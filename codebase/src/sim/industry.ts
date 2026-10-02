/**
 * ============================================================================
 *  AETHERION — THE INDUSTRIAL CASCADE  (GDD 14.1)
 * ============================================================================
 *  "Every factory needs specific inputs." A nation makes each processed good
 *  (config/industry GOODS) at the rate its SCARCEST input allows — a Leontief
 *  limit — and of each input it has:
 *
 *      what it makes itself     self-sufficiency s, less what of its own
 *                               output is behind the lines or knocked out
 *    + what it buys abroad      (1 - s), less the world's shortage of it,
 *                               less what the nations embargoing it make
 *                               (technology only — config/industry),
 *                               less what a blockade keeps out of its ports
 *
 *  Goods are computed in tier order (GOOD_ORDER), so a shortage climbs the
 *  chain: occupied oilfields -> less refined fuel; a Taiwan war -> fewer chips
 *  -> fewer cars, fewer missiles, for everyone who buys them. The factories
 *  themselves stop where the province is occupied or its grid is down (GDD
 *  18.3's tier 3), weighted by each province's industry.
 *
 *  Pure, and a function of today's saved state, like sim/shock. In a world at
 *  peace with no embargo every output is exactly 1 and nothing here touches a
 *  ledger — the validated opening figures stand.
 */
import { GOODS, GOOD_ORDER, MAKERS, MANUFACTURING_SHARE, MANUFACTURING_FALLBACK, INDUSTRY, type Good } from '@/config/industry';
import { resourceById } from '@/config/resources';
import { devIndex } from '@/config/economy';
import { nationStatsMap } from '@/features/menu/nationStats';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { baseline as rawBaseline, worldShare, type Shock } from '@/sim/shock';
import { baseInfra } from '@/sim/infrastructure';
import { perCapitaFor } from '@/sim/economy';

export interface IndustryInputs {
  shock: Shock;
  /** Provinces whose factories stand idle: occupied, or the grid knocked out. */
  idle: readonly number[];
  /** nation -> share of its ports shut by blockade. */
  blockaded: ReadonlyMap<string, number>;
  /** nation -> the nations that embargo it. */
  embargoedBy: ReadonlyMap<string, readonly string[]>;
  /** GDD 14.2's trade priority queue: buyer -> the producers that serve it
   *  before the open market (a trade treaty or alliance, a pact or a
   *  partnership, a shared bloc, a shared border). Absent: nobody is
   *  favoured, and a shortage falls evenly. */
  favouredBy?: ReadonlyMap<string, ReadonlySet<string>>;
  /** Nations that have chosen autarky (GDD 14.2): their factories run on home
   *  inputs only — no import shock, embargo or blockade reaches them — at
   *  `INDUSTRY.autarkyPenalty` of their manufacturing's efficiency. */
  autarkic?: ReadonlySet<string>;
}

export interface Industry {
  /** "NATION|GOOD" -> output as a share of capacity (absent: 1). */
  output: Map<string, number>;
  /** good -> share of world output lost. */
  worldLost: Map<Good, number>;
  /** nation -> GDP multiplier from idle manufacturing (absent: 1). */
  gdpMult: Map<string, number>;
}

export const FULL_INDUSTRY: Industry = { output: new Map(), worldLost: new Map(), gdpMult: new Map() };

const isGood = (k: string): k is Good => k in GOODS;

/* ---- the static picture: who makes and who uses what ---------------------- */

interface Base {
  key: string;
  nations: string[];
  /** "NATION|GOOD" -> share of world output of the good. */
  share: Map<string, number>;
  /** "NATION|INPUT" -> self-sufficiency in the input, 0..1. */
  self: Map<string, number>;
  /** "NATION|INPUT" -> share of world production of the input. */
  prod: Map<string, number>;
  /** The same, flat, for the daily cascade (index = position in `nations`). */
  at: Map<string, number>;
  shareOf: Record<string, Float64Array>;
  selfOf: Record<string, Float64Array>;
  prodOf: Record<string, Float64Array>;
  /** Each nation's share of world use of each input. */
  useOf: Record<string, Float64Array>;
  /** The producers of each input big enough to ration by (≥ MAJOR). */
  majorsOf: Record<string, number[]>;
}

/** A producer of at least this share of world output is one whose customers
 *  the priority queue tracks; smaller ones are the open market. Half a
 *  percent: below it the named producer lists (config) stop. */
const MAJOR = 0.005;
let base: Base | null = null;

export const manufacturingShare = (n: string) => MANUFACTURING_SHARE[n] ?? MANUFACTURING_FALLBACK;

function picture(): Base {
  const w = useWorldStore.getState();
  const key = `${w.provinceCount}:${w.sovereigntyRev}`;
  if (base?.key === key) return base;
  const stats = nationStatsMap();
  const nations = [...stats.keys()].sort();
  const raw = rawBaseline();
  const share = new Map<string, number>();
  for (const g of GOOD_ORDER) {
    const named = MAKERS[g];
    const rest = Math.max(0, 1 - Object.values(named).reduce((a, b) => a + b, 0));
    let unnamed = 0;
    for (const n of nations) if (named[n] === undefined) unnamed += (stats.get(n)!.gdp ?? 0) * manufacturingShare(n);
    for (const n of nations) {
      const v = named[n] ?? (unnamed > 0 ? (rest * (stats.get(n)!.gdp ?? 0) * manufacturingShare(n)) / unnamed : 0);
      if (v > 0) share.set(`${n}|${g}`, v);
    }
  }
  // Every input any good uses, and the world's use of it (Σ value × weight).
  const inputs = new Set<string>();
  for (const g of GOOD_ORDER) for (const i of Object.keys(GOODS[g].inputs)) inputs.add(i);
  const prod = new Map<string, number>();
  const self = new Map<string, number>();
  const uses = new Map<string, number>();
  for (const n of nations) {
    const stat = stats.get(n)!;
    for (const i of inputs) {
      const made = isGood(i) ? share.get(`${n}|${i}`) ?? 0 : worldShare(n, i, stat.resourceTotals[i] ?? 0, raw.residualPoints.get(i) ?? 0);
      let use = 0;
      let world = 0;
      for (const g of GOOD_ORDER) {
        const wgt = GOODS[g].inputs[i];
        if (!wgt) continue;
        use += (share.get(`${n}|${g}`) ?? 0) * GOODS[g].worldValue * wgt;
        world += GOODS[g].worldValue * wgt;
      }
      const useShare = world > 0 ? use / world : 0;
      if (useShare > 0) uses.set(`${n}|${i}`, useShare);
      if (made > 0) prod.set(`${n}|${i}`, made);
      self.set(`${n}|${i}`, useShare > 0 ? Math.min(1, made / useShare) : 1);
    }
  }
  const at = new Map(nations.map((n, k) => [n, k]));
  const flat = (m: Map<string, number>, keys: Iterable<string>, dflt: number) => {
    const out: Record<string, Float64Array> = {};
    for (const i of keys) {
      const a = new Float64Array(nations.length).fill(dflt);
      nations.forEach((n, k) => {
        const v = m.get(`${n}|${i}`);
        if (v !== undefined) a[k] = v;
      });
      out[i] = a;
    }
    return out;
  };
  const prodOf = flat(prod, inputs, 0);
  const majorsOf: Record<string, number[]> = {};
  for (const i of inputs) majorsOf[i] = [...prodOf[i].keys()].filter((k) => prodOf[i][k] >= MAJOR);
  base = { key, nations, share, self, prod, at, shareOf: flat(share, GOOD_ORDER, 0), selfOf: flat(self, inputs, 1), prodOf, useOf: flat(uses, inputs, 0), majorsOf };
  return base;
}

/** Each nation's industrial weight by province — where its factories are:
 *  the industry tier the province starts with, or its people where a nation
 *  has no industry tier anywhere. */
const weights = new Map<string, { key: string; total: number; at: Map<number, number> }>();
function factoryWeights(n: string) {
  const w = useWorldStore.getState();
  const key = `${w.provinceCount}:${w.sovereigntyRev}`;
  const hit = weights.get(n);
  if (hit?.key === key) return hit;
  const dev = devIndex(perCapitaFor(n));
  const at = new Map<number, number>();
  let total = 0;
  for (const pid of provincesOf(n)) {
    const p = w.provinces.get(pid);
    if (!p) continue;
    const v = baseInfra(p, dev).industry;
    if (v > 0) at.set(pid, v);
    total += v;
  }
  if (total === 0) {
    for (const pid of provincesOf(n)) {
      const v = w.provinces.get(pid)?.data.population ?? 0;
      at.set(pid, v);
      total += v;
    }
  }
  const out = { key, total, at };
  weights.set(n, out);
  return out;
}

/* ---- the cascade ---------------------------------------------------------- */

export function computeIndustry(inp: IndustryInputs): Industry {
  const quiet = inp.idle.length === 0 && inp.blockaded.size === 0 && inp.embargoedBy.size === 0 && inp.shock.lost.size === 0 && !inp.autarkic?.size;
  if (quiet) return FULL_INDUSTRY;
  const b = picture();
  const world = useWorldStore.getState().provinces;

  // Idle factory share, per nation.
  const idleSum = new Map<string, number>();
  for (const pid of new Set(inp.idle)) {
    const n = world.get(pid)?.nationId;
    if (!n) continue;
    const w = factoryWeights(n).at.get(pid) ?? 0;
    if (w > 0) idleSum.set(n, (idleSum.get(n) ?? 0) + w);
  }
  const idleFrac = (n: string) => {
    const s = idleSum.get(n);
    return s ? Math.min(1, s / Math.max(1e-12, factoryWeights(n).total)) : 0;
  };

  // The cascade runs on flat arrays: 280 nations, seven goods, every day the
  // map changes — string-keyed lookups here were most of its cost.
  const N = b.nations.length;
  const idle = new Float64Array(N);
  for (const [n] of idleSum) {
    const k = b.at.get(n);
    if (k !== undefined) idle[k] = idleFrac(n);
  }
  const shut = new Float64Array(N);
  for (const [n, v] of inp.blockaded) {
    const k = b.at.get(n);
    if (k !== undefined) shut[k] = v;
  }
  // Own raw output off the market, per input, only where there is some.
  const ownLost: Record<string, Map<number, number>> = {};
  for (const [key, v] of inp.shock.nationLost) {
    const bar = key.indexOf('|');
    const k = b.at.get(key.slice(0, bar));
    if (k === undefined) continue;
    const r = key.slice(bar + 1);
    (ownLost[r] ??= new Map()).set(k, v);
  }
  // What the embargoers make of each controlled technology, per target.
  const embargo: Record<string, Map<number, number>> = {};
  for (const [n, by] of inp.embargoedBy) {
    const k = b.at.get(n);
    if (k === undefined) continue;
    for (const g of GOOD_ORDER) {
      if (GOODS[g].tier < INDUSTRY.embargoFromTier) continue;
      const prod = b.prodOf[g];
      if (!prod) continue;
      let theirs = 0;
      for (const e of by) {
        const ek = b.at.get(e);
        if (ek !== undefined) theirs += prod[ek];
      }
      if (theirs > 0) (embargo[g] ??= new Map()).set(k, Math.min(1, theirs / Math.max(1e-9, 1 - prod[k])));
    }
  }

  // GDD 14.2's trade priority queue. In a shortage a producer serves the
  // buyers it favours first; what is short falls on open-market purchases,
  // at the rate that keeps the world's total loss what it actually is:
  //   w_n  = the share of the world's remaining supply from producers that
  //          favour n            (served in full)
  //   L'   = L × D / Σ_n D_n (1 - w_n)        (D_n: n's import demand)
  //   n receives 1 - (1 - w_n) L' of what it buys abroad.
  // Each buyer's favouring producers, as indices (sparse: most have a few).
  const favIdx: number[][] = [];
  if (inp.favouredBy) {
    for (let n = 0; n < N; n++) {
      const set = inp.favouredBy.get(b.nations[n]);
      const list: number[] = [];
      if (set) for (const p of set) {
        const k = b.at.get(p);
        if (k !== undefined && k !== n) list.push(k);
      }
      favIdx.push(list);
    }
  }
  const abroadOf = (i: string, L: number, remaining: (k: number) => number): Float64Array => {
    const a = new Float64Array(N).fill(Math.max(0, 1 - L));
    if (L <= 1e-9 || !inp.favouredBy) return a;
    const prod = b.prodOf[i];
    const self = b.selfOf[i];
    const use = b.useOf[i];
    const left = Math.max(1e-9, 1 - L);
    const w = new Float64Array(N);
    let D = 0;
    let open = 0;
    for (let n = 0; n < N; n++) {
      const demand = (1 - self[n]) * use[n];
      if (demand <= 0) continue;
      let favoured = 0;
      for (const p of favIdx[n]) if (prod[p] >= MAJOR) favoured += prod[p] * remaining(p);
      w[n] = Math.min(1, favoured / left);
      D += demand;
      open += demand * (1 - w[n]);
    }
    if (D <= 0) return a;
    const rate = open > 1e-12 ? Math.min(1, (L * D) / open) : 0;
    for (let n = 0; n < N; n++) a[n] = 1 - (1 - w[n]) * rate;
    return a;
  };

  const autarky = new Uint8Array(N);
  for (const n of inp.autarkic ?? []) {
    const k = b.at.get(n);
    if (k !== undefined) autarky[k] = 1;
  }

  const outOf: Partial<Record<Good, Float64Array>> = {};
  const output = new Map<string, number>();
  const worldLost = new Map<Good, number>();
  for (const g of GOOD_ORDER) {
    const o = new Float64Array(N);
    const share = b.shareOf[g];
    const inputs = Object.keys(GOODS[g].inputs).map((i) => {
      const lost = isGood(i) ? worldLost.get(i) ?? 0 : inp.shock.lost.get(i) ?? 0;
      return {
        self: b.selfOf[i],
        ownOut: isGood(i) ? outOf[i]! : null,
        ownLost: isGood(i) ? undefined : ownLost[i],
        abroad: abroadOf(i, lost, isGood(i) ? (k: number) => outOf[i]![k] : (k: number) => 1 - (ownLost[i]?.get(k) ?? 0)),
        embargo: isGood(i) ? embargo[i] : undefined,
      };
    });
    let lost = 0;
    for (let k = 0; k < N; k++) {
      let avail = 1;
      const closed = autarky[k] === 1;
      for (const inp2 of inputs) {
        const s = closed ? 1 : inp2.self[k];
        const own = inp2.ownOut ? inp2.ownOut[k] : 1 - (inp2.ownLost?.get(k) ?? 0);
        const imports = (1 - s) * inp2.abroad[k] * (1 - (inp2.embargo?.get(k) ?? 0)) * (1 - shut[k]);
        const a = s * own + imports;
        if (a < avail) avail = a;
      }
      const v = Math.max(0, (1 - idle[k]) * avail);
      o[k] = v;
      if (v < 1 - 1e-9) {
        output.set(`${b.nations[k]}|${g}`, v);
        lost += share[k] * (1 - v);
      }
    }
    outOf[g] = o;
    if (lost > 1e-9) worldLost.set(g, lost);
  }
  const out = (n: string, g: Good) => output.get(`${n}|${g}`) ?? 1;

  const gdpMult = new Map<string, number>();
  for (const n of b.nations) {
    let made = 0;
    let short = 0;
    for (const g of GOOD_ORDER) {
      const v = (b.share.get(`${n}|${g}`) ?? 0) * GOODS[g].worldValue;
      made += v;
      short += v * (1 - out(n, g));
    }
    let m = made > 0 && short > 1e-12 ? 1 - manufacturingShare(n) * (short / made) : 1;
    // Autarky's price: its factories, cut off from specialised suppliers, work
    // at a loss of efficiency on everything they make (GDD 14.2).
    if (inp.autarkic?.has(n)) m *= 1 - manufacturingShare(n) * INDUSTRY.autarkyPenalty;
    if (m < 1 - 1e-12) gdpMult.set(n, m);
  }
  return { output, worldLost, gdpMult };
}

/* ---- today's industry, published once a game-day (store/marketWatch) ------ */
let current: Industry = FULL_INDUSTRY;
export function publishIndustry(i: Industry) {
  current = i;
}
export const industryNow = (): Industry => current;
/** How much of its capacity `n` is making of `g` today, 0..1. */
export const outputOf = (n: string, g: Good): number => current.output.get(`${n}|${g}`) ?? 1;
/** What idle factories cost `n`'s output today (1: nothing). */
export const industryGdpMult = (n: string): number => current.gdpMult.get(n) ?? 1;
/** `n`'s share of world output of `g`. */
export const makerShare = (n: string, g: Good): number => picture().share.get(`${n}|${g}`) ?? 0;

/* ---- Self-check ---------------------------------------------------------- */
export function industrySelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`industry self-check failed: ${what}`);
  };
  const nations = useWorldStore.getState().nations;
  for (const g of GOOD_ORDER) {
    const named = MAKERS[g];
    const sum = Object.values(named).reduce((a, c) => a + c, 0);
    ok(sum <= 1 + 1e-9, `${g}: the named makers make no more than the world (${sum.toFixed(3)})`);
    for (const n of Object.keys(named)) ok(nations.has(n), `${g}: ${n} is a nation on the map`);
    for (const i of Object.keys(GOODS[g].inputs)) {
      ok(isGood(i) ? GOOD_ORDER.indexOf(i) < GOOD_ORDER.indexOf(g) : resourceById.has(i), `${g}: input ${i} exists and comes earlier in the chain`);
    }
    let total = 0;
    for (const n of picture().nations) total += makerShare(n, g);
    ok(Math.abs(total - 1) < 1e-6, `${g}: the world's makers add up to the world (${total.toFixed(4)})`);
  }
  return true;
}
