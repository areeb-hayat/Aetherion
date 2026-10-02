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
}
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
      if (made > 0) prod.set(`${n}|${i}`, made);
      self.set(`${n}|${i}`, useShare > 0 ? Math.min(1, made / useShare) : 1);
    }
  }
  base = { key, nations, share, self, prod };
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
  const quiet = inp.idle.length === 0 && inp.blockaded.size === 0 && inp.embargoedBy.size === 0 && inp.shock.lost.size === 0;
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

  const output = new Map<string, number>();
  const out = (n: string, g: Good) => output.get(`${n}|${g}`) ?? 1;
  const worldLost = new Map<Good, number>();
  const embargoed = (n: string, i: string) => {
    if (!isGood(i) || GOODS[i].tier < INDUSTRY.embargoFromTier) return 0;
    const by = inp.embargoedBy.get(n);
    if (!by?.length) return 0;
    const mine = b.prod.get(`${n}|${i}`) ?? 0;
    let theirs = 0;
    for (const e of by) theirs += b.prod.get(`${e}|${i}`) ?? 0;
    return Math.min(1, theirs / Math.max(1e-9, 1 - mine));
  };

  for (const g of GOOD_ORDER) {
    let lost = 0;
    for (const n of b.nations) {
      let avail = 1;
      for (const i of Object.keys(GOODS[g].inputs)) {
        const s = b.self.get(`${n}|${i}`) ?? 1;
        const own = isGood(i) ? out(n, i) : 1 - (inp.shock.nationLost.get(`${n}|${i}`) ?? 0);
        const abroad = isGood(i) ? 1 - (worldLost.get(i) ?? 0) : 1 - (inp.shock.lost.get(i) ?? 0);
        const imports = (1 - s) * Math.max(0, abroad) * (1 - embargoed(n, i)) * (1 - (inp.blockaded.get(n) ?? 0));
        avail = Math.min(avail, s * own + imports);
      }
      const o = Math.max(0, (1 - idleFrac(n)) * avail);
      if (o < 1 - 1e-9) {
        output.set(`${n}|${g}`, o);
        lost += (b.share.get(`${n}|${g}`) ?? 0) * (1 - o);
      }
    }
    if (lost > 1e-9) worldLost.set(g, lost);
  }

  const gdpMult = new Map<string, number>();
  for (const n of b.nations) {
    let made = 0;
    let short = 0;
    for (const g of GOOD_ORDER) {
      const v = (b.share.get(`${n}|${g}`) ?? 0) * GOODS[g].worldValue;
      made += v;
      short += v * (1 - out(n, g));
    }
    if (made > 0 && short > 1e-12) gdpMult.set(n, 1 - manufacturingShare(n) * (short / made));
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
