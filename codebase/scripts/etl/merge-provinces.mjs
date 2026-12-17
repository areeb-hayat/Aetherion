/**
 * MERGE-PROVINCES — cluster the ~49k ADM2 districts into game provinces.
 *
 * The data is district-grained (~49k land provinces); the game wants ~17k land
 * provinces (≈24k with the sea). This pass groups ADJACENT districts of the SAME
 * nation into compact, roughly equal-area clusters that follow the ground the
 * terrain model already measures. Full method, constants and rationale:
 * scripts/etl/merge-provinces.md.
 *
 * Called from build-map.mjs between triangulation and writing, in memory:
 *   1. district graph  — pairs from shared fill vertices (as build-adjacency)
 *   2. measurements    — the build-terrain rasterisation: per-district height,
 *                        per-border length / crest / river (same units, same
 *                        thresholds as config/terrain.ts RIVER / CREST / CHOKE)
 *   3. barriers        — a border that is a river border, a crest or a
 *                        chokehold is NEVER merged across (hard)
 *   4. per-nation K    — clamp(a·√area + b·√population)
 *   5. clustering      — smallest cluster first absorbs its best neighbour
 *                        (compactness, same terrain, similar height, balanced
 *                        size); cities seed clusters and are never lumped
 *                        together; deterministic (no RNG, ties by id)
 *
 * The union of the member polygons is realised by RELABELLING: the member
 * triangles keep their exact shared vertices (so the fill cannot crack) and
 * carry the cluster id; build-map then drops every border segment that lies
 * between two members of one cluster. The cluster's outline is therefore the
 * exact union boundary.
 */
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PATHS } from './config.mjs';
import { invEqualEarth } from './lib/projection.mjs';
import { log } from './lib/util.mjs';
import { classifyTerrain, loadVegetation } from './build-sea.mjs';

/* -------------------------------------------------------------------------- */
/*  Constants (every one documented in merge-provinces.md)                     */
/* -------------------------------------------------------------------------- */
const env = (k, d) => (process.env[k] != null ? Number(process.env[k]) : d);
export const MERGE = {
  /** K = round(A · (area / 1000 km²)^P · (population / 10⁶)^P), at least MIN, at most districts. */
  A: env('MERGE_A', 3.5),
  P: env('MERGE_P', 0.35),
  MIN_PER_NATION: 3,
  /** Mirrors SAVES.dataVersion in src/config/ui.ts (pnpm check fails if they differ). */
  DATA_VERSION: 4,
  /** Equal-Earth map area of the whole sphere (R = 1) → km². */
  KM2_PER_UNIT: 510.065e6 / (4 * Math.PI),
  // -- barriers: the SAME numbers config/terrain.ts uses ---------------------
  RIVER_GRADE: 0.35, // RIVER.river  — a river, not a stream
  RIVER_SHARE_MIN: 40, // RIVER.borderShareMin (0..255 share of the border)
  CREST_FROM: 14, // CREST.crestFrom (DEM steps)
  NECK_RATIO: 0.3, // CHOKE.neckRatio
  NECK_MAX_KM: 8 * 6, // CHOKE.narrowBrigades × kmPerBrigade
  NECK_MIN_KM2: 1500,
  CELL_KM: 40075 / 8192, // CHOKE.cellKm
  MIN_BORDER_CELLS: 3, // shorter raster contacts are too noisy to call a crest
  // -- clustering ---------------------------------------------------------
  /** Fraction of the shared border that may be a hard feature before the pair
   *  is a barrier. 0 = never merge across ANY river/crest/neck cell run. */
  HARD_FRAC_MAX: env('MERGE_HARD_FRAC', 0),
  /** A cluster may not grow past this × the nation's mean cluster area… */
  /** A province smaller than this × the nation mean is merged on if any neighbour allows it,
   *  even once the nation is at its target count. */
  FLOOR: env('MERGE_FLOOR', 0.3),
  CAP: env('MERGE_CAP', 2.4),
  /** …a city cluster (capital / ≥ MAJOR_POP) past this… */
  CAP_MAJOR: env('MERGE_CAP_MAJOR', 0.85),
  /** …except that a sliver this small × the mean is always absorbed. */
  SLIVER: 0.18,
  MAJOR_POP: 1_000_000,
  W_COMPACT: 1.6,
  W_TERRAIN: 1.2,
  W_ELEV: 0.8,
  W_SIZE: 0.7,
  W_SOFT: 2.5,
};

const W = 8192;
const H = 4096;

/* -------------------------------------------------------------------------- */
/*  1–2. graph + measurements                                                  */
/* -------------------------------------------------------------------------- */
function loadDem() {
  const { data } = jpeg.decode(fs.readFileSync(path.join(PATHS.mapOut, 'elevation.jpg')), {
    useTArray: true,
    maxMemoryUsageInMB: 2048,
    maxResolutionInMP: 64,
  });
  const elev = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) elev[i] = data[i * 4];
  return elev;
}

function measure({ fill, ids, idx, rivers, n }) {
  const nv = ids.length;
  const px = new Float32Array(nv);
  const py = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const ll = invEqualEarth(fill[2 * i], fill[2 * i + 1]);
    if (!ll) { px[i] = NaN; continue; }
    px[i] = ((ll[0] + 180) / 360) * W;
    py[i] = ((90 - ll[1]) / 180) * H;
  }
  const elev = loadDem();

  // rasterise the district ids
  const owner = new Int32Array(W * H);
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const id = ids[a];
    const ax = px[a], ay = py[a], bx = px[b], by = py[b], cx = px[c], cy = py[c];
    if (!(ax === ax && bx === bx && cx === cx)) continue;
    if (Math.max(ax, bx, cx) - Math.min(ax, bx, cx) > W / 2) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5));
    const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + 0.5));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + 0.5));
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-9) continue;
    const eps = -1e-3;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const sx = x + 0.5, sy = y + 0.5;
        const l1 = ((by - cy) * (sx - cx) + (cx - bx) * (sy - cy)) / den;
        const l2 = ((cy - ay) * (sx - cx) + (ax - cx) * (sy - cy)) / den;
        if (l1 < eps || l2 < eps || 1 - l1 - l2 < eps) continue;
        owner[y * W + x] = id;
      }
    }
  }

  // rivers on the same grid (importance 1..255)
  const river = new Uint8Array(W * H);
  for (let o = 0; o + 1 < rivers.length; ) {
    const cnt = rivers[o];
    if (!(cnt >= 2)) break;
    const imp = Math.max(1, Math.round(rivers[o + 1] * 255));
    let prev = null;
    for (let k = 0; k < cnt; k++) {
      const ll = invEqualEarth(rivers[o + 2 + 2 * k], rivers[o + 3 + 2 * k]);
      const cur = ll ? [((ll[0] + 180) / 360) * W, ((90 - ll[1]) / 180) * H] : null;
      if (prev && cur && Math.abs(cur[0] - prev[0]) < W / 2) {
        const steps = Math.max(1, Math.ceil(Math.hypot(cur[0] - prev[0], cur[1] - prev[1])));
        for (let s = 0; s <= steps; s++) {
          const x = Math.floor(prev[0] + ((cur[0] - prev[0]) * s) / steps);
          const y = Math.floor(prev[1] + ((cur[1] - prev[1]) * s) / steps);
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const i = y * W + x;
          if (imp > river[i]) river[i] = imp;
        }
      }
      prev = cur;
    }
    o += 2 + 2 * cnt;
  }

  // per district: cells, mean height
  const N = n + 1;
  const cells = new Float64Array(N), hSum = new Float64Array(N);
  for (let i = 0; i < W * H; i++) {
    const id = owner[i];
    if (!id) continue;
    cells[id]++;
    hSum[id] += elev[i];
  }
  const meanH = new Float64Array(N);
  for (let id = 1; id < N; id++) meanH[id] = cells[id] ? hSum[id] / cells[id] : NaN;

  // per border (raster contact)
  const E = new Map();
  const touch = (a, b, hi, ri) => {
    if (a === b || !a || !b) return;
    const key = a < b ? a * 1048576 + b : b * 1048576 + a;
    let e = E.get(key);
    if (!e) E.set(key, (e = [0, 0, 0, 0]));
    e[0]++;
    e[1] += hi;
    if (ri > e[2]) e[2] = ri;
    if (ri) e[3]++;
  };
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const i = y * W + x;
      const a = owner[i];
      if (!a) continue;
      const r = owner[i + 1];
      const d = owner[i + W];
      if (r && r !== a) touch(a, r, (elev[i] + elev[i + 1]) / 2, Math.max(river[i], river[i + 1]));
      if (d && d !== a) touch(a, d, (elev[i] + elev[i + W]) / 2, Math.max(river[i], river[i + W]));
    }
  }

  // vertex-sharing pairs (the war graph's definition of adjacent)
  const key = new Float64Array(nv);
  for (let i = 0; i < nv; i++)
    key[i] = (Math.round(fill[2 * i] * 1e5) + 300000) * 1e6 + (Math.round(fill[2 * i + 1] * 1e5) + 300000);
  const order = new Uint32Array(nv);
  for (let i = 0; i < nv; i++) order[i] = i;
  order.sort((a, b) => key[a] - key[b] || a - b);
  const shared = new Map(); // a*2^20+b → shared vertex count
  for (let i = 0; i < nv; ) {
    let j = i;
    const k = key[order[i]];
    while (j < nv && key[order[j]] === k) j++;
    if (j - i > 1) {
      const here = [...new Set(Array.from({ length: j - i }, (_, t) => ids[order[i + t]]))].sort((a, b) => a - b);
      for (let s = 0; s < here.length; s++)
        for (let t = s + 1; t < here.length; t++) {
          const kk = here[s] * 1048576 + here[t];
          shared.set(kk, (shared.get(kk) || 0) + 1);
        }
    }
    i = j;
  }
  return { E, shared, meanH, cells, elevAt: (lng, lat) => {
    let u = (lng + 180) / 360, v = (90 - lat) / 180;
    u = Math.min(0.999999, Math.max(0, u)); v = Math.min(0.999999, Math.max(0, v));
    return elev[((v * H) | 0) * W + ((u * W) | 0)] / 255;
  } };
}

/* -------------------------------------------------------------------------- */
/*  3. K per nation                                                            */
/* -------------------------------------------------------------------------- */
export function targetCount(areaUnits, popMillions, districts) {
  const km2 = areaUnits * MERGE.KM2_PER_UNIT;
  const k = Math.round(MERGE.A * (km2 / 1000) ** MERGE.P * Math.max(0.01, popMillions) ** MERGE.P);
  return Math.max(Math.min(MERGE.MIN_PER_NATION, districts), Math.min(districts, k));
}

/* -------------------------------------------------------------------------- */
/*  Binary min-heap keyed (area, tie)                                          */
/* -------------------------------------------------------------------------- */
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  less(x, y) { return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]); }
  push(it) {
    const a = this.a;
    a.push(it);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

/* -------------------------------------------------------------------------- */
/*  Main                                                                       */
/* -------------------------------------------------------------------------- */
/**
 * @param {object} in
 *   fill/ids/idx  — the district-level triangulated fill (ids are 1-based)
 *   rivers        — rivers2.bin stream
 *   districts[i]  — { nation, area (map units), pop, cityPop, capital, cx, cy (projected centroid), name }
 * @returns {{ clusterOf:Int32Array, clusters:object[], report:object }}
 *   clusterOf[i] = final province id (1-based) of district i
 */
export function mergeProvinces({ fill, ids, idx, rivers, districts }) {
  const t0 = Date.now();
  const n = districts.length;
  log.step(`MERGE PROVINCES — ${n} districts → clusters`);
  const m = measure({ fill, ids, idx, rivers, n });
  log.info(`measured in ${((Date.now() - t0) / 1000).toFixed(1)}s (${m.E.size} raster borders, ${m.shared.size} vertex pairs)`);

  // terrain class per district at its centroid (same classifier as build-sea)
  const veg = loadVegetation();
  const elevSampler = { at: m.elevAt };
  const cls = new Array(n);
  for (let i = 0; i < n; i++) {
    const ll = invEqualEarth(districts[i].cx, districts[i].cy);
    cls[i] = ll ? classifyTerrain(elevSampler, veg, ll[0], ll[1], false) : 'GRASSLAND';
  }
  const GROUP = {
    MOUNTAINS: 'm', ALPINE: 'm', HIGHLANDS: 'h', HILLS: 'h', POLAR: 'c', TUNDRA: 'c', TAIGA: 'c',
    DESERT: 'd', STEPPE: 'd', SAVANNA: 'd', GRASSLAND: 'g', FOREST: 'g', WETLAND: 'w', SWAMP: 'w', MANGROVE: 'w', RAINFOREST: 'r',
  };

  // -- district edges ---------------------------------------------------------
  // edge record: [len cells, ridge, riverMax, riverShare, hard(0/1), softRiver, softRidge, kind]
  const nbr = Array.from({ length: n }, () => new Map()); // district → Map(other, rec)
  const keys = new Set([...m.E.keys(), ...m.shared.keys()]);
  const cellKm = MERGE.CELL_KM;
  let nEdges = 0;
  const kindCount = { river: 0, crest: 0, neck: 0, soft: 0, plain: 0 };
  for (const k of [...keys].sort((x, y) => x - y)) {
    const a = Math.floor(k / 1048576), b = k % 1048576;
    const da = a - 1, db = b - 1;
    if (da < 0 || db < 0 || da >= n || db >= n) continue;
    if (districts[da].nation !== districts[db].nation) continue; // never across nations
    const e = m.E.get(k);
    // two districts that only touch at one corner point are not neighbours
    // for merging: a union through a single vertex pinches the outline.
    if (!e && (m.shared.get(k) || 0) < 2) continue;
    const len = e ? e[0] : Math.max(1, (m.shared.get(k) || 1) * 0.5);
    let ridge = 0, rMax = 0, rShare = 0;
    if (e) {
      const bh = e[1] / e[0];
      const around = ((m.meanH[a] || bh) + (m.meanH[b] || bh)) / 2;
      ridge = Math.round(bh - around);
      rMax = e[2];
      rShare = Math.min(255, Math.round((e[3] / e[0]) * 255));
    }
    const measured = len >= MERGE.MIN_BORDER_CELLS;
    const isRiver = rMax >= MERGE.RIVER_GRADE * 255 && rShare >= MERGE.RIVER_SHARE_MIN;
    const isCrest = measured && ridge >= MERGE.CREST_FROM;
    const lenKm = len * cellKm;
    const minKm2 = Math.min(districts[da].area, districts[db].area) * MERGE.KM2_PER_UNIT;
    // A neck is a chokehold only between provinces big enough for 48 km to be a neck: between
    // two ~10 km districts it is noise, and the war model re-measures real chokeholds on the
    // final provinces anyway.
    const isNeck = lenKm <= MERGE.NECK_MAX_KM && minKm2 >= MERGE.NECK_MIN_KM2 && lenKm / Math.sqrt(minKm2) < MERGE.NECK_RATIO;
    const hard = isRiver || isCrest || isNeck;
    // soft: a stream-grade river clipping the border, or a half-crest
    const softRiver = !isRiver && rMax > 0 && rShare >= 12 ? 1 : 0;
    const softRidge = !isCrest && measured && ridge >= 7 ? 1 : 0;
    const rec = { len, hard: hard ? len : 0, soft: (softRiver + softRidge) * len, river: isRiver, crest: isCrest, neck: isNeck };
    nbr[da].set(db, rec);
    nbr[db].set(da, rec);
    nEdges++;
    if (isRiver) kindCount.river++; else if (isCrest) kindCount.crest++; else if (isNeck) kindCount.neck++; else if (softRiver || softRidge) kindCount.soft++; else kindCount.plain++;
  }
  log.info(`${nEdges} same-nation district borders: ${kindCount.river} river, ${kindCount.crest} crest, ${kindCount.neck} chokehold, ${kindCount.soft} soft, ${kindCount.plain} plain`);

  // -- per nation -------------------------------------------------------------
  const byNation = new Map();
  districts.forEach((d, i) => (byNation.get(d.nation) ?? byNation.set(d.nation, []).get(d.nation)).push(i));
  const nationCodes = [...byNation.keys()].sort();

  const rep = new Int32Array(n).fill(-1); // district → surviving cluster root (district index)
  const outClusters = []; // { root, members[], nation }
  const nationStats = new Map();
  let crossed = 0;

  for (const code of nationCodes) {
    const list = byNation.get(code);
    const nd = list.length;
    const nationArea = list.reduce((s, i) => s + districts[i].area, 0);
    const nationPop = list.reduce((s, i) => s + districts[i].pop, 0) / 1e6;
    const K = targetCount(nationArea, nationPop, nd);
    const mean = nationArea / K;

    // cluster state keyed by root district index
    const c = new Map();
    for (const i of list) {
      const d = districts[i];
      c.set(i, {
        id: i,
        members: [i],
        area: d.area,
        hArea: (m.meanH[i + 1] || 0) * d.area,
        terr: new Map([[cls[i], d.area]]),
        major: d.capital || d.cityPop >= MERGE.MAJOR_POP,
        nbr: new Map(),
        ver: 0,
        alive: true,
      });
    }
    for (const i of list) {
      for (const [j, rec] of nbr[i]) c.get(i).nbr.set(j, { len: rec.len, hard: rec.hard, soft: rec.soft });
    }
    // Reusing records across both endpoints would alias; each side got its own copy above.

    const heap = new Heap();
    for (const i of list) heap.push([c.get(i).area, i, i, 0]);
    let alive = nd;
    const dom = (cl) => {
      let best = null, bv = -1;
      for (const [t, v] of cl.terr) if (v > bv || (v === bv && t < best)) { bv = v; best = t; }
      return best;
    };

    // A nation whose source is already as coarse as its target (Canada: 76 huge districts) is left as it is.
    const floor = nd <= K ? nd : Math.min(3, nd); // never below the per-nation minimum
    while (alive > floor && heap.size) {
      const [, , id, ver] = heap.pop();
      const S = c.get(id);
      if (!S || !S.alive || S.ver !== ver) continue;
      // Count reached AND nothing left that is a sliver: stop. (Nations whose source districts are
      // wildly uneven — a few desert giants and a crowd of Nile-valley slivers — would otherwise stop
      // at K with the crowd intact, because the giants cannot be split.)
      if (alive <= K && S.area >= MERGE.FLOOR * mean) break;
      const sDom = dom(S);
      const sPerim = [...S.nbr.values()].reduce((s, r) => s + r.len, 0) || 1;
      let best = null, bestCost = Infinity;
      for (const [nid, rec] of [...S.nbr].sort((x, y) => x[0] - y[0])) {
        const N = c.get(nid);
        if (!N || !N.alive) continue;
        if (rec.hard > MERGE.HARD_FRAC_MAX * rec.len) continue; // river / crest / chokehold
        if (S.major && N.major) continue; // two cities never share a province
        const union = S.area + N.area;
        const sliver = Math.min(S.area, N.area) <= MERGE.SLIVER * mean;
        const cap = (S.major || N.major ? MERGE.CAP_MAJOR : MERGE.CAP) * mean;
        if (union > cap && !(sliver && (!(S.major || N.major) || union <= 1.6 * mean))) continue;
        const nDom = dom(N);
        const terr = sDom === nDom ? 0 : GROUP[sDom] === GROUP[nDom] ? 0.5 : 1;
        const elev = Math.min(2, Math.abs(S.hArea / S.area - N.hArea / N.area) / 64);
        const cost =
          MERGE.W_COMPACT * (1 - rec.len / sPerim) +
          MERGE.W_TERRAIN * terr +
          MERGE.W_ELEV * elev +
          MERGE.W_SIZE * (union / mean) +
          MERGE.W_SOFT * (rec.soft / Math.max(1, rec.len));
        if (cost < bestCost - 1e-12) { bestCost = cost; best = nid; }
      }
      if (best == null) continue; // stuck for now: re-queued if a neighbour changes
      const N = c.get(best);
      // merge S into N
      for (const [x, rec] of S.nbr) {
        if (x === best) continue;
        const X = c.get(x);
        const have = N.nbr.get(x);
        if (have) { have.len += rec.len; have.hard += rec.hard; have.soft += rec.soft; }
        else N.nbr.set(x, { len: rec.len, hard: rec.hard, soft: rec.soft });
        X.nbr.delete(id);
        const xr = X.nbr.get(best);
        if (xr) { xr.len += rec.len; xr.hard += rec.hard; xr.soft += rec.soft; }
        else X.nbr.set(best, { len: rec.len, hard: rec.hard, soft: rec.soft });
      }
      N.nbr.delete(id);
      for (const mem of S.members) N.members.push(mem);
      N.area += S.area;
      N.hArea += S.hArea;
      for (const [t, v] of S.terr) N.terr.set(t, (N.terr.get(t) || 0) + v);
      N.major = N.major || S.major;
      S.alive = false;
      N.ver++;
      alive--;
      heap.push([N.area, N.id, N.id, N.ver]);
      for (const x of N.nbr.keys()) {
        const X = c.get(x);
        X.ver++;
        heap.push([X.area, X.id, X.id, X.ver]);
      }
    }

    const live = [...c.values()].filter((x) => x.alive);
    for (const cl of live) {
      cl.members.sort((x, y) => x - y);
      outClusters.push({ nation: code, members: cl.members, area: cl.area, terrain: dom(cl) });
    }
    nationStats.set(code, { districts: nd, K, got: live.length, areas: live.map((x) => x.area * MERGE.KM2_PER_UNIT) });
  }

  // -- stable ids: by first member's district index ---------------------------
  outClusters.sort((a, b) => a.members[0] - b.members[0]);
  const clusterOf = new Int32Array(n);
  outClusters.forEach((cl, k) => {
    cl.id = k + 1;
    for (const mem of cl.members) clusterOf[mem] = cl.id;
  });

  // -- quality: every district border the merge swallowed ---------------------
  const swallowed = { all: 0, river: 0, crest: 0, neck: 0, soft: 0, cells: 0, riverCells: 0, crestCells: 0, neckCells: 0 };
  for (let i = 0; i < n; i++)
    for (const [j, rec] of nbr[i]) {
      if (j < i || clusterOf[i] !== clusterOf[j]) continue;
      swallowed.all++;
      swallowed.cells += rec.len;
      if (rec.river) { swallowed.river++; swallowed.riverCells += rec.len; }
      if (rec.crest) { swallowed.crest++; swallowed.crestCells += rec.len; }
      if (rec.neck) { swallowed.neck++; swallowed.neckCells += rec.len; }
      if (rec.soft) swallowed.soft++;
    }
  const sizes = outClusters.map((x) => x.members.length);
  const merged = outClusters.filter((x) => x.members.length > 1).length;
  const report = {
    districts: n,
    clusters: outClusters.length,
    merged,
    singletons: outClusters.length - merged,
    meanDistrictsPerCluster: n / outClusters.length,
    maxMembers: Math.max(...sizes),
    swallowed,
    nationStats,
    kindCount,
    seconds: (Date.now() - t0) / 1000,
  };
  const sumK = [...nationStats.values()].reduce((a, x) => a + x.K, 0);
  log.ok(`sum of nation targets ${sumK}; achieved ${outClusters.length}`);
  log.ok(`${n} districts → ${outClusters.length} provinces (${merged} merged groups, ${report.singletons} kept whole) in ${report.seconds.toFixed(1)}s`);
  let slivers = 0;
  for (const cl of outClusters) {
    const st = nationStats.get(cl.nation);
    if (cl.area * MERGE.KM2_PER_UNIT < 0.05 * (st.areas.reduce((a, b) => a + b, 0) / st.K)) slivers++;
  }
  report.slivers = slivers;
  log.ok(`provinces under 5% of their nation mean target area: ${slivers}`);
  log.ok(
    `district borders swallowed: ${swallowed.all} — river-grade ${swallowed.river}, crests ${swallowed.crest}, chokeholds ${swallowed.neck}, soft ${swallowed.soft}`,
  );
  return { clusterOf, clusters: outClusters, report, cls };
}

/** Printed per-nation table: the largest nations' counts and area spread. */
export function printTable(report, nameOf, topN = 15) {
  const rows = [...report.nationStats.entries()]
    .map(([code, s]) => ({ code, ...s, total: s.areas.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, topN);
  const q = (arr, p) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
  };
  const fmt = (v) => (v >= 1e4 ? `${(v / 1e3).toFixed(0)}k` : v >= 100 ? v.toFixed(0) : v.toFixed(1));
  const lines = ['nation                 districts → provinces (target)   cluster area km²: min / p10 / median / p90 / max   p90÷p10'];
  for (const r of rows)
    lines.push(
      `${(nameOf(r.code) + ' ' + r.code).slice(0, 24).padEnd(24)} ${String(r.districts).padStart(5)} → ${String(r.got).padStart(4)} (${String(r.K).padStart(4)})` +
        `   ${fmt(Math.min(...r.areas)).padStart(6)} ${fmt(q(r.areas, 0.1)).padStart(6)} ${fmt(q(r.areas, 0.5)).padStart(6)} ${fmt(q(r.areas, 0.9)).padStart(6)} ${fmt(Math.max(...r.areas)).padStart(7)}   ×${(q(r.areas, 0.9) / q(r.areas, 0.1)).toFixed(1)}`,
    );
  return lines.join('\n');
}
