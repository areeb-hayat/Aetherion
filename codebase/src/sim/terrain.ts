/**
 * ============================================================================
 *  AETHERION — THE GROUND  (config/terrain.ts is the law; this reads it)
 * ============================================================================
 *  Three questions, one answer each, so the march, the battle, the supply line,
 *  the road bill and the trade route can never disagree about the same ground:
 *
 *   WHAT IS THIS PROVINCE GOOD FOR?   `groundOf` — the terrain's scores, plus
 *        a city's density and a river that runs through it. `effectOf` turns a
 *        score into the number a system needs; `polarity` into the word a
 *        panel shows. Both come from the same score.
 *   WHAT LIES BETWEEN TWO PROVINCES?  `borderOf` — a mountain crest, a river
 *        (graded, and navigable or not), a valley, and how wide the gap is.
 *        Measured by `scripts/etl/build-terrain.mjs` from the elevation model
 *        and the river lines.
 *   WHERE DOES A FRONT NARROW?        `brigadesAbreast`, `chokeholdsBetween` —
 *        a pass or a bridge limits how many can fight at once, whoever they are.
 *
 *  Pure: no store of its own, no dice. A bridge is a road, so a crossing's cost
 *  falls as the roads at both ends improve — the player's own development
 *  decides how much of the river is a barrier.
 */
import {
  AXES,
  AXIS_ORDER,
  CHOKE,
  CREST,
  NEUTRAL_BAND,
  PASS,
  RIVER,
  RIVER_BORDER,
  TERRAINS,
  TERRAIN_EFFECTS,
  TERRAIN_NAMES,
  TERRAIN_WORDS,
  TERRAIN_SCORES,
  TERRAIN_TRADE,
  URBAN_SCORES,
  type AxisId,
  type TerrainId,
  type TerrainScores,
} from '@/config/terrain';
import { URBAN_DENSITY } from '@/config/combat';
import { REACH as RIVER_REACH } from '@/config/reaches';
import { reachCrossing, riverPortTier } from '@/sim/reaches';
import { KM_PER_UNIT, TRACKED, type UnitType } from '@/config/units';
import { edgeIndex, forEachEdge, neighbours } from '@/sim/graph';
import { provinceCoastal } from '@/sim/geography';
import { useWorldStore } from '@/store/worldStore';
import type { Province } from '@/types';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/* ---- the measurements ------------------------------------------------------ */

interface Planes {
  maxId: number;
  elev: Uint8Array;
  relief: Uint8Array;
  rough: Uint8Array;
  riverMax: Uint8Array;
  riverShare: Uint8Array;
}
interface EdgePlanes {
  count: number;
  len: Uint16Array;
  ridge: Int8Array;
  riverMax: Uint8Array;
  riverShare: Uint8Array;
}
let prov: Planes | null = null;
let edge: EdgePlanes | null = null;

/** Load `terrain_prov.bin` and `terrain_edge.bin` (build-terrain.mjs). Either
 *  may be absent: the ground then reads as its terrain type alone. */
export function setTerrainFeatures(provBuf: ArrayBuffer | null, edgeBuf: ArrayBuffer | null) {
  groundCache.length = 0;
  edgeCache.length = 0;
  frontierMemo = null;
  prov = null;
  edge = null;
  if (provBuf && provBuf.byteLength > 8) {
    const maxId = new DataView(provBuf).getUint32(0, true);
    const n = maxId + 1;
    const at = (k: number) => new Uint8Array(provBuf, 4 + k * n, n);
    prov = { maxId, elev: at(0), relief: at(1), rough: at(2), riverMax: at(3), riverShare: at(4) };
  }
  if (edgeBuf && edgeBuf.byteLength > 8) {
    const count = new DataView(edgeBuf).getUint32(0, true);
    // The u16 plane is first, so the rest are unaligned bytes: copy it out.
    const len = new Uint16Array(count);
    new Uint8Array(len.buffer).set(new Uint8Array(edgeBuf, 4, 2 * count));
    edge = {
      count,
      len,
      ridge: new Int8Array(edgeBuf, 4 + 2 * count, count),
      riverMax: new Uint8Array(edgeBuf, 4 + 3 * count, count),
      riverShare: new Uint8Array(edgeBuf, 4 + 4 * count, count),
    };
  }
}
export const hasTerrainFeatures = () => !!prov && !!edge;

const provinceOf = (pid: number): Province | undefined => useWorldStore.getState().provinces.get(pid);

/* ---- the province ------------------------------------------------------------ */

export type RiverGrade = 'none' | 'stream' | 'river' | 'great';
export const riverGrade = (importance01: number): RiverGrade =>
  importance01 >= RIVER.great ? 'great' : importance01 >= RIVER.river ? 'river' : importance01 >= RIVER.stream ? 'stream' : 'none';

export interface Ground {
  terrain: TerrainId | null;
  urban: boolean;
  /** A navigable river runs through it. */
  navigableRiver: boolean;
  /** Any river of note runs through it. */
  riverGrade: RiverGrade;
  scores: TerrainScores;
}

const REACH = Object.fromEntries(AXIS_ORDER.map((a) => [a, AXES[a].reach])) as Record<AxisId, number>;
const ZERO = Object.fromEntries(AXIS_ORDER.map((a) => [a, 0])) as TerrainScores;
// Dense by province id: the march and the supply trace ask this millions of
// times a campaign, and a Map lookup was the largest single cost.
const groundCache: (Ground | undefined)[] = [];

/** A province's own river: its grade, and whether barges use it. */
function riverOf(pid: number): { grade: RiverGrade; navigable: boolean } {
  if (!prov || pid > prov.maxId || prov.riverShare[pid] < RIVER.provinceShareMin) return { grade: 'none', navigable: false };
  const imp = prov.riverMax[pid] / 255;
  const grade = riverGrade(imp);
  const navigable = imp >= RIVER.navigableFrom && prov.rough[pid] <= RIVER.navigableMaxRough && prov.elev[pid] <= RIVER.navigableMaxElev;
  return { grade, navigable };
}

export function groundOf(pid: number): Ground {
  const hit = groundCache[pid];
  if (hit) return hit;
  const p = provinceOf(pid);
  const terrain = p && (TERRAINS as readonly string[]).includes(p.data.terrain) ? (p.data.terrain as TerrainId) : null;
  const s: TerrainScores = { ...(terrain ? TERRAIN_SCORES[terrain] : ZERO) };
  const areaKm2 = (p?.data.area ?? 0) * KM_PER_UNIT * KM_PER_UNIT;
  const urban = !!p && areaKm2 > 0 && p.data.population / areaKm2 >= URBAN_DENSITY;
  if (urban) for (const [k, v] of Object.entries(URBAN_SCORES)) s[k as AxisId] += v as number;
  const { grade, navigable } = riverOf(pid);
  if (navigable) {
    s.transit += 0.45;
    s.logistics += 0.35;
    s.harbour += 0.3;
    s.farming += 0.2;
    s.defence += 0.1;
  } else if (grade === 'river' || grade === 'great') {
    s.farming += 0.1;
    s.defence += 0.1;
  }
  for (const a of AXIS_ORDER) s[a] = clamp(s[a], -1, 1);
  const g: Ground = { terrain, urban, navigableRiver: navigable, riverGrade: grade, scores: s };
  groundCache[pid] = g;
  return g;
}

/** The best a march can do on any ground: an upper bound for route search. */
export function fastestGround(tracked: boolean): number {
  let m = 0;
  for (const t of TERRAINS) {
    const s = TERRAIN_SCORES[t];
    m = Math.max(m, (1 + s.walk * AXES.walk.reach) * (tracked ? 1 + s.drive * AXES.drive.reach : 1));
  }
  // Overlays only ever slow a march (a city); a valley is the one way a border
  // quickens it.
  return m * PASS.cross;
}

/** "Positive for X, neutral for X, negative for X." */
export type Polarity = 'positive' | 'neutral' | 'negative';
export const polarity = (score: number): Polarity => (score > NEUTRAL_BAND ? 'positive' : score < -NEUTRAL_BAND ? 'negative' : 'neutral');

/** How much the ground improves (>1) or hurts (<1) what the axis names. */
export const effectOf = (pid: number, axis: AxisId): number => 1 + groundOf(pid).scores[axis] * REACH[axis];

/** The same for a kind of ground by itself: one zone of a province (store/zoneFight). */
export const effectOfKind = (t: TerrainId, axis: AxisId): number => 1 + TERRAIN_SCORES[t][axis] * REACH[axis];

/** What it costs to do the axis's thing here: the reciprocal of what it serves.
 *  Held to a sensible band so no one project is free or ruinous. */
export const costOf = (pid: number, axis: AxisId): number =>
  clamp(1 / effectOf(pid, axis), TERRAIN_EFFECTS.costMin, TERRAIN_EFFECTS.costMax);

/** Rows for a panel: every axis, its score, the verdict, the effect. */
export function describeGround(pid: number) {
  const g = groundOf(pid);
  return AXIS_ORDER.map((id) => ({
    axis: id,
    domain: AXES[id].domain,
    label: AXES[id].label,
    score: g.scores[id],
    polarity: polarity(g.scores[id]),
    meaning: g.scores[id] > NEUTRAL_BAND ? AXES[id].good : g.scores[id] < -NEUTRAL_BAND ? AXES[id].bad : '',
  }));
}

/* ---- the border ---------------------------------------------------------------- */

export interface Border {
  /** Measured at all? An unmeasured border (a sliver of a province) is neutral. */
  measured: boolean;
  /** km of frontier between the two. */
  km: number;
  /** 0..1: how much of a crest it follows; 0 when it does not. */
  crest: number;
  /** 0..1: how much of a valley or a plain it follows. */
  valley: number;
  river: RiverGrade;
  navigable: boolean;
  /** Mean ground height of b above a, in DEM steps. */
  climb: number;
  /** Brigades that can deploy abreast across it. */
  brigades: number;
  /** Its length over the width of the smaller province: a pinch is short. */
  neck: number;
}

// Dense by the border's slot in the neighbour list (so it is directional).
const edgeCache: (Border | undefined)[] = [];
const UNMEASURED: Border = { measured: false, km: 0, crest: 0, valley: 0, river: 'none', navigable: false, climb: 0, brigades: CHOKE.maxBrigades, neck: 1 };

/** Border a→b (km and brigades are symmetric; `climb` is from a to b). */
export function borderOf(a: number, b: number): Border {
  if (!edge || !prov) return UNMEASURED;
  const i = edgeIndex(a, b);
  if (i < 0 || i >= edge.count || edge.len[i] === 0) return UNMEASURED;
  const hit = edgeCache[i];
  if (hit) return hit;
  const ridge = edge.ridge[i];
  const imp = edge.riverMax[i] / 255;
  const grade = edge.riverShare[i] >= RIVER.borderShareMin ? riverGrade(imp) : 'none';
  const pa = provinceOf(a);
  const cs = Math.cos(Math.asin(clamp((pa?.centroid?.[1] ?? 0) / 1.2, -1, 1)));
  const km = edge.len[i] * CHOKE.cellKm * (1 + cs) * 0.5;
  const b2: Border = {
    measured: true,
    km,
    crest: clamp((ridge - CREST.crestFrom) / (CREST.fullCrest - CREST.crestFrom), 0, 1),
    valley: ridge <= PASS.valleyFrom ? clamp((PASS.valleyFrom - ridge) / 30, 0, 1) : 0,
    river: grade,
    navigable: grade !== 'none' && imp >= RIVER.navigableFrom && (prov.rough[a] + prov.rough[b]) / 2 <= RIVER.navigableMaxRough && (prov.elev[a] + prov.elev[b]) / 2 <= RIVER.navigableMaxElev,
    climb: prov.elev[b] - prov.elev[a],
    brigades: clamp(Math.round(km / CHOKE.kmPerBrigade), 1, CHOKE.maxBrigades),
    neck: widthOf(a, b) > 0 ? km / widthOf(a, b) : 1,
  };
  edgeCache[i] = b2;
  return b2;
}

/** km across the smaller of two provinces (√area). */
function widthOf(a: number, b: number): number {
  const area = Math.min(provinceOf(a)?.data.area ?? 0, provinceOf(b)?.data.area ?? 0);
  return Math.sqrt(area) * KM_PER_UNIT;
}

const riverRow = (g: RiverGrade) => (g === 'none' ? null : RIVER_BORDER[g]);
/** How completely roads at both ends have bridged the barrier (0..1). */
const bridged = (tierA: number, tierB: number) => clamp((tierA + tierB) / 2 / RIVER_BORDER.bridgedAtRoadTier, 0, 1);

/** Speed multiplier for a force crossing a→b: a ford is slow until a road
 *  bridges it; a crest is slow until a road tunnels it; a valley is the easy
 *  way through. */
export function crossingSpeed(a: number, b: number, tierA = 0, tierB = 0): number {
  const rc = reachCrossing(a, b, tierA, tierB).speed;
  const e = borderOf(a, b);
  if (!e.measured) return rc;
  const f = bridged(tierA, tierB);
  let m = 1;
  const r = riverRow(e.river);
  if (r) m *= r.cross + (1 - r.cross) * f;
  if (e.crest > 0) m *= 1 - (1 - CREST.cross) * e.crest * (1 - 0.5 * f);
  if (e.valley > 0) m *= 1 + (PASS.cross - 1) * e.valley;
  // A navigable reach between the banks bites too; whichever is harsher applies.
  return Math.min(m, m * rc);
}

/** Cost multiplier for a supply line over a→b. */
export function crossingSupplyCost(a: number, b: number, tierA = 0, tierB = 0): number {
  const e = borderOf(a, b);
  if (!e.measured) return 1;
  const f = bridged(tierA, tierB);
  let m = 1;
  const r = riverRow(e.river);
  // A navigable river on the border is a supply road for whoever holds both
  // banks, but it is still a river to cross.
  if (r) m *= 1 + (r.supply - 1) * (1 - f);
  if (e.crest > 0) m *= 1 + (CREST.supply - 1) * e.crest * (1 - 0.5 * f);
  if (isChokehold(a, b)) m *= CHOKE.supplyCost;
  return m;
}

/** What it does for the DEFENDER of b when a force comes at it from a: the
 *  river it must cross, and any height it must climb. */
export function crossingDefence(a: number, b: number, tierA = 0, tierB = 0): number {
  const rd = reachCrossing(a, b, tierA, tierB).defence;
  const e = borderOf(a, b);
  if (!e.measured) return rd;
  const f = bridged(tierA, tierB);
  let m = 1;
  const r = riverRow(e.river);
  if (r) m *= 1 + (r.defence - 1) * (1 - 0.6 * f);
  if (e.climb > 0) m *= 1 + CREST.highGround * clamp(e.climb / CREST.heightStepFull, 0, 1);
  return Math.max(m, rd);
}

/** What the border does to trade across it (1 = nothing). */
export function crossingTrade(a: number, b: number): number {
  const e = borderOf(a, b);
  if (!e.measured) return 1;
  let m = 1;
  if (e.river !== 'none') m += e.navigable ? RIVER_BORDER.navigableTrade : RIVER_BORDER.unnavigableTrade;
  if (e.crest > 0) m += CREST.trade * e.crest;
  if (e.valley > 0) m += PASS.trade * e.valley;
  return Math.max(0.2, m);
}

/** How a force attacking `pid` from `froms` meets the ground: the defender's
 *  multiplier (the river and the height, averaged over the approaches by how
 *  wide each is) and the most brigades that can bring their fire to bear (the
 *  frontage of all approaches together). No approaches (a landing, a drop):
 *  no barrier and no limit. */
export function approachTo(pid: number, froms: readonly number[], tier: (pid: number) => number = () => 0) {
  let w = 0;
  let def = 0;
  let abreast = 0;
  let high = 0;
  for (const f of froms) {
    const e = borderOf(f, pid);
    const share = e.measured ? e.brigades : CHOKE.maxBrigades;
    high += (e.measured ? clamp(e.climb / CREST.heightStepFull, -1, 1) : 0) * share;
    def += crossingDefence(f, pid, tier(f), tier(pid)) * share;
    w += share;
    abreast += e.measured ? e.brigades * clamp(crossingSpeed(f, pid, tier(f), tier(pid)), 0.4, 1) : CHOKE.maxBrigades;
  }
  if (!w) return { defence: 1, abreast: Infinity, height: 0 };
  // `height`: how far the defender stands above the attackers, -1..1 (negative: they come down on it), averaged over the approaches by width
  return { defence: def / w, abreast: Math.max(1, Math.round(abreast)), height: high / w };
}

/* ---- chokeholds ------------------------------------------------------------------ */

/** A neck: short beside the provinces it joins, and too narrow to deploy
 *  many abreast through — the pass, the bridgehead, the isthmus. */
export const isChokehold = (a: number, b: number): boolean => {
  const e = borderOf(a, b);
  return e.measured && e.neck <= CHOKE.neckRatio && e.brigades <= CHOKE.narrowBrigades;
};

/** The ways through the frontier between two nations, narrowest first. */
export function crossingsBetween(x: string, y: string): { a: number; b: number; border: Border }[] {
  const provs = useWorldStore.getState().provinces;
  const out: { a: number; b: number; border: Border }[] = [];
  for (const [pid, p] of provs) {
    if (p.nationId !== x) continue;
    for (const nb of neighbours(pid)) {
      if (provs.get(nb)?.nationId !== y) continue;
      const border = borderOf(pid, nb);
      if (border.measured) out.push({ a: pid, b: nb, border });
    }
  }
  return out.sort((p, q) => p.border.brigades - q.border.brigades || p.a - q.a || p.b - q.b);
}

/** Brigades per day the frontier can pass, all crossings together, after what
 *  the river and the crest do to each. */
export function frontierThroughput(x: string, y: string): number {
  return crossingsBetween(x, y).reduce((n, c) => n + c.border.brigades * clamp(crossingSpeed(c.a, c.b), 0.4, 1.2), 0);
}

/* ---- trade across the ground -------------------------------------------------------- */

interface Frontiers {
  key: string;
  open: Map<string, number>;
  hinterland: Map<string, number>;
}
let frontierMemo: Frontiers | null = null;

/** Both measures, for every nation and every pair that touches, computed once
 *  per `key` (the trade pass's own memo key — borders only change when ground
 *  changes hands, and trade is re-priced monthly). */
function frontiers(key: string): Frontiers {
  if (frontierMemo && frontierMemo.key === key) return frontierMemo;
  const provs = useWorldStore.getState().provinces;
  // Pair openness: length-weighted permeability of every shared border.
  const acc = new Map<string, { w: number; s: number }>();
  forEachEdge((a, b) => {
    const pa = provs.get(a);
    const pb = provs.get(b);
    if (!pa?.nationId || !pb?.nationId || pa.nationId === pb.nationId) return;
    const e = borderOf(a, b);
    const w = e.measured ? e.km : 1;
    const t = crossingTrade(a, b) * ((effectOf(a, 'transit') + effectOf(b, 'transit')) / 2);
    const k = pa.nationId < pb.nationId ? `${pa.nationId}|${pb.nationId}` : `${pb.nationId}|${pa.nationId}`;
    const r = acc.get(k) ?? { w: 0, s: 0 };
    r.w += w;
    r.s += w * t;
    acc.set(k, r);
  });
  const open = new Map<string, number>();
  for (const [k, r] of acc) open.set(k, r.s / r.w);
  // Hinterland: population-weighted ease of moving goods inside a nation, how
  // much of it a coast reaches, how much of it a barge river reaches.
  const raw = new Map<string, { w: number; s: number }>();
  for (const [pid, p] of provs) {
    if (!p.nationId || p.isSea) continue;
    const w = Math.max(1, p.data.population || 0);
    const g = groundOf(pid);
    const v =
      TERRAIN_TRADE.transitWeight * g.scores.transit +
      TERRAIN_TRADE.coastWeight * (provinceCoastal(p) ? 1 : 0) +
      TERRAIN_TRADE.riverWeight * (g.navigableRiver ? 1 : 0) +
      RIVER_REACH.portHinterland * TERRAIN_TRADE.riverWeight * (riverPortTier(pid) / 3);
    const r = raw.get(p.nationId) ?? { w: 0, s: 0 };
    r.w += w;
    r.s += w * v;
    raw.set(p.nationId, r);
  }
  let tw = 0;
  let ts = 0;
  for (const r of raw.values()) {
    tw += r.w;
    ts += r.s;
  }
  const mean = tw > 0 ? ts / tw : 0;
  const hinterland = new Map<string, number>();
  for (const [n, r] of raw) {
    const v = r.s / r.w;
    hinterland.set(n, clamp(1 + TERRAIN_TRADE.hinterlandWeight * (v - mean) * 2, 0.8, 1.25));
  }
  frontierMemo = { key, open, hinterland };
  return frontierMemo;
}

/** The pull multiplier the ground puts on trade between two nations: how open
 *  their shared frontier is (if they have one) and how well each can move
 *  goods inside itself. 1 where nothing is known. */
export function terrainTradePull(a: string, b: string, key: string): number {
  if (!prov && !edge) return 1;
  const f = frontiers(key);
  const o = f.open.get(a < b ? `${a}|${b}` : `${b}|${a}`);
  const border = o === undefined ? 1 : clamp(1 + TERRAIN_TRADE.borderWeight * (o - 1), 0.5, 1.5);
  return border * Math.sqrt((f.hinterland.get(a) ?? 1) * (f.hinterland.get(b) ?? 1));
}

/** What a unit standing on foreign ground loses to the ground itself in a day:
 *  cold, heat, disease, bog. Less the line that feeds it; none on home soil. */
export function attritionOf(pid: number, supply: number): number {
  const s = groundOf(pid).scores.attrition;
  if (s >= 0) return 0;
  return -s * AXES.attrition.reach * (1 - TERRAIN_EFFECTS.attritionSupplyRelief * clamp(supply, 0, 1));
}

/** The ground's name for a province: the class the map art draws. */
export const terrainName = (pid: number): string => {
  const t = groundOf(pid).terrain;
  return t ? TERRAIN_NAMES[t] : 'Open water';
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Plain-words lines about what the ground does ("Mountains: brigades march at 40%..."),
 *  only the effects that matter (more than 10% off or on), strongest first. */
export function terrainWords(pid: number): string[] {
  const g = groundOf(pid);
  if (!g.terrain) return [];
  const out: { d: number; line: string }[] = [];
  for (const w of TERRAIN_WORDS) {
    const e = w.axis === 'logistics' ? costOf(pid, 'logistics') : effectOf(pid, w.axis);
    if (Math.abs(e - 1) < 0.1) continue;
    out.push({ d: Math.abs(e - 1), line: `${w.slow} ${pct(e)} of normal` });
  }
  return out.sort((a, b) => b.d - a.d).map((o) => `${TERRAIN_NAMES[g.terrain!]}${g.urban ? ' (built up)' : ''}: ${o.line}`);
}

/** Why a march into `to` is slow or quick, in one sentence (null: nothing to say). */
export function legReason(type: UnitType, from: number, to: number): string | null {
  const g = groundOf(to);
  if (!g.terrain) return null;
  let m = effectOf(to, 'walk');
  if (TRACKED.has(type)) m *= effectOf(to, 'drive');
  const b = borderOf(from, to);
  const bits: string[] = [];
  if (m < 0.9) bits.push(`${TERRAIN_NAMES[g.terrain]} slows the march to ${pct(Math.max(TERRAIN_EFFECTS.minSpeed, m))}`);
  else if (m > 1.1) bits.push(`${TERRAIN_NAMES[g.terrain]} is open going (${pct(m)})`);
  const cross = crossingSpeed(from, to, 0, 0);
  if (b.measured && cross < 0.95) bits.push(`the border is hard to cross (${pct(cross)})`);
  return bits.length ? bits.join('; ') : null;
}

/* ---- the self-check ---------------------------------------------------------------------- */

export function terrainSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`terrain self-check failed: ${w}`);
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 0.011;
  const eff = (t: TerrainId, axis: AxisId) => 1 + TERRAIN_SCORES[t][axis] * AXES[axis].reach;
  // GDD 18.1's rows, reproduced exactly by the scores (it is the anchor).
  ok(near(eff('MOUNTAINS', 'walk'), 0.4) && near(eff('ALPINE', 'walk'), 0.4), 'mountain passes: −60% speed');
  for (const t of ['RAINFOREST', 'SWAMP', 'WETLAND', 'MANGROVE'] as const) ok(near(eff(t, 'walk'), 0.5), `${t}: −50% movement`);
  for (const t of ['GRASSLAND', 'STEPPE', 'SAVANNA'] as const) ok(near(eff(t, 'drive'), 2), `${t}: armour speed ×2`);
  ok(near(eff('MOUNTAINS', 'defence'), 1.8) && near(eff('ALPINE', 'defence'), 1.8), 'mountains: +80% entrenchment');
  for (const t of ['RAINFOREST', 'SWAMP', 'WETLAND', 'MANGROVE'] as const) ok(near(eff(t, 'defence'), 1.2), `${t}: +20% concealment`);
  // Who each terrain serves.
  const pol = (t: TerrainId, a: AxisId) => polarity(TERRAIN_SCORES[t][a]);
  ok(pol('MOUNTAINS', 'defence') === 'positive' && pol('MOUNTAINS', 'transit') === 'negative', 'a mountain serves the defender and hurts trade');
  ok(pol('GRASSLAND', 'transit') === 'positive' && pol('GRASSLAND', 'concealment') === 'negative', 'a plain serves trade and hides nothing');
  ok(pol('DESERT', 'attrition') === 'negative' && pol('DESERT', 'farming') === 'negative', 'a desert wears an army down and grows nothing');
  ok(pol('GRASSLAND', 'defence') === 'neutral', 'open ground favours neither side in a fight');
  // Every score is a score.
  for (const t of TERRAINS) for (const a of AXIS_ORDER) ok(Math.abs(TERRAIN_SCORES[t][a]) <= 1, `${t}.${a} is within −1..+1`);
  // Every terrain on the map is one the table knows.
  let unknown = '';
  for (const p of useWorldStore.getState().provinces.values()) {
    if (!p.isSea && !(TERRAINS as readonly string[]).includes(p.data.terrain)) {
      unknown = p.data.terrain;
      break;
    }
  }
  ok(!unknown, `the map has a terrain type the table does not (${unknown})`);
  return true;
}

export { AXES, AXIS_ORDER };
