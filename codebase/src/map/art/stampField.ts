/**
 * StampField — scatters small objects (trees, cactus, rocks, crags) inside every
 * land province, deterministically, from the province's own geometry.
 *
 *  - Independent of province ids: the random seed is the province centroid, so a
 *    re-merged province set re-plants itself and an unchanged province keeps
 *    exactly the same stamps.
 *  - A stamp never crosses a border: every candidate point is kept a clearance
 *    away from every boundary edge of ITS province (boundary edges = edges used
 *    by exactly one triangle).
 *  - Stamps never overlap each other and keep out of a disc around the centroid,
 *    where unit tokens and labels sit.
 *  - Built in the background, a few hundred provinces per frame, so the map is
 *    interactive at once; stamps pop in as their province is done.
 */
import { MAP_ART, type MapArtTier } from '@/config/mapTheme';
import { STAMP_SPECS } from './stampSpecs';
import { spherifyPoint } from '@/map/data/sphere';

/** Radius of the stamp shell: just above the fill. */
const STAMP_R = 1.00085;
/** Equal-Earth units → globe units at mid latitudes (the projection is ~0.84 of a radian per unit). */
const PROJ_TO_GLOBE = 1.19;

export interface StampSource {
  fill: Float32Array; // [x,y] per vertex
  fillId: Float32Array; // province id per vertex
  fillIdx: Uint32Array; // triangle indices
  provinces: ReadonlyArray<{ id: number; terrain: string | null }>;
}

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class StampField {
  /** xyz on the globe, per stamp. */
  readonly pos: Float32Array;
  /** cell, world size, shade seed, flip (-1 | 1). */
  readonly info: Float32Array;
  count = 0;
  done = false;

  private readonly src: StampSource;
  private readonly share: number;
  private readonly cap: number;
  private order: Uint32Array; // triangle ids grouped by province
  private start: Uint32Array; // per province id: first slot in `order`
  private next = 0; // cursor into `provList`
  private provList: number[] = [];
  private onGrow?: () => void;

  constructor(src: StampSource, tier: MapArtTier, onGrow?: () => void) {
    this.src = src;
    const T = MAP_ART.tiers[tier];
    this.share = T.share;
    this.cap = T.maxStamps;
    this.pos = new Float32Array(this.cap * 3);
    this.info = new Float32Array(this.cap * 4);
    this.onGrow = onGrow;
    if (this.cap === 0) { this.done = true; this.order = new Uint32Array(0); this.start = new Uint32Array(0); return; }

    // Counting sort of triangles by province id.
    const { fillId, fillIdx } = src;
    const nTri = fillIdx.length / 3;
    let maxId = 0;
    for (const p of src.provinces) if (p.id > maxId) maxId = p.id;
    const counts = new Uint32Array(maxId + 2);
    for (let t = 0; t < nTri; t++) counts[fillId[fillIdx[t * 3]] + 1]++;
    for (let i = 1; i < counts.length; i++) counts[i] += counts[i - 1];
    this.start = counts; // start[id] .. start[id+1]
    const fill = counts.slice();
    this.order = new Uint32Array(nTri);
    for (let t = 0; t < nTri; t++) this.order[fill[fillId[fillIdx[t * 3]]]++] = t;
    for (const p of src.provinces) if (p.terrain && STAMP_SPECS[p.terrain]) this.provList.push(p.id);
  }

  /** Plant provinces for up to `ms` milliseconds. Returns true while work remains. */
  step(ms: number): boolean {
    if (this.done) return false;
    const before = this.count;
    const t0 = performance.now();
    while (this.next < this.provList.length && performance.now() - t0 < ms) {
      for (let i = 0; i < 16 && this.next < this.provList.length; i++) this.plant(this.provList[this.next++]);
    }
    if (this.next >= this.provList.length) this.done = true;
    if (this.count !== before) this.onGrow?.();
    return !this.done;
  }

  private plant(pid: number) {
    const a = this.start[pid], b = this.start[pid + 1];
    const nT = b - a;
    if (nT <= 0 || this.count >= this.cap) return;
    const { fill, fillIdx } = this.src;
    const terrain = this.terrainOf(pid);
    const spec = terrain ? STAMP_SPECS[terrain] : undefined;
    if (!spec) return;

    // Triangle areas, cumulative, and area-weighted centroid.
    const cum = new Float64Array(nT);
    let A = 0, cx = 0, cy = 0;
    const edgeKeys = new Float64Array(nT * 3);
    const N = this.src.fill.length / 2 + 1; // vertex count bound: keeps the pair key exact
    for (let k = 0; k < nT; k++) {
      const t = this.order[a + k] * 3;
      const i0 = fillIdx[t], i1 = fillIdx[t + 1], i2 = fillIdx[t + 2];
      const x0 = fill[i0 * 2], y0 = fill[i0 * 2 + 1], x1 = fill[i1 * 2], y1 = fill[i1 * 2 + 1], x2 = fill[i2 * 2], y2 = fill[i2 * 2 + 1];
      const ar = Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) * 0.5;
      A += ar; cum[k] = A;
      cx += ((x0 + x1 + x2) / 3) * ar; cy += ((y0 + y1 + y2) / 3) * ar;
      // Undirected edge key (smaller index first) — one number per edge.
      edgeKeys[k * 3] = Math.min(i0, i1) * N + Math.max(i0, i1);
      edgeKeys[k * 3 + 1] = Math.min(i1, i2) * N + Math.max(i1, i2);
      edgeKeys[k * 3 + 2] = Math.min(i2, i0) * N + Math.max(i2, i0);
    }
    if (A <= 0) return;
    cx /= A; cy /= A;
    const root = Math.sqrt(A);

    const S = MAP_ART.size;
    const s = Math.min(S.max, Math.max(S.min, S.k * root));
    // Expected count, stochastic remainder (so small provinces get a stamp sometimes, not never).
    const rng = mulberry32(Math.floor(cx * 100000) * 73856093 ^ Math.floor(cy * 100000) * 19349663);
    const want = MAP_ART.coverage * spec.dens * this.share * (A / (s * s));
    let n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
    n = Math.min(n, MAP_ART.perProvinceMax, this.cap - this.count);
    if (n <= 0) return;

    // Boundary segments: edges seen exactly once.
    edgeKeys.sort();
    const seg: number[] = [];
    for (let i = 0; i < edgeKeys.length; ) {
      let j = i + 1;
      while (j < edgeKeys.length && edgeKeys[j] === edgeKeys[i]) j++;
      if (j - i === 1) {
        const key = edgeKeys[i];
        const lo = Math.floor(key / N), hi = key - lo * N;
        seg.push(fill[lo * 2], fill[lo * 2 + 1], fill[hi * 2], fill[hi * 2 + 1]);
      }
      i = j;
    }

    const clear = s * 0.7; // from any border
    const apart = s * (1 + MAP_ART.margin * 0.4); // between stamps
    const hub = MAP_ART.centreClear * root;
    const placed: number[] = [];
    const tryPlace = (useHub: boolean, tries: number) => {
      for (let tr = 0; tr < tries && placed.length / 2 < n; tr++) {
        // Pick a triangle by area, then a uniform point in it.
        const r = rng() * A;
        let lo = 0, hi = nT - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
        const t = this.order[a + lo] * 3;
        const i0 = fillIdx[t], i1 = fillIdx[t + 1], i2 = fillIdx[t + 2];
        let u = rng(), v = rng();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const x = fill[i0 * 2] + u * (fill[i1 * 2] - fill[i0 * 2]) + v * (fill[i2 * 2] - fill[i0 * 2]);
        const y = fill[i0 * 2 + 1] + u * (fill[i1 * 2 + 1] - fill[i0 * 2 + 1]) + v * (fill[i2 * 2 + 1] - fill[i0 * 2 + 1]);
        if (useHub && Math.hypot(x - cx, y - cy) < hub + s * 0.5) continue;
        let ok = true;
        for (let q = 0; q < placed.length; q += 2) {
          if (Math.hypot(x - placed[q], y - placed[q + 1]) < apart) { ok = false; break; }
        }
        if (!ok) continue;
        for (let q = 0; q < seg.length; q += 4) {
          if (distSeg(x, y, seg[q], seg[q + 1], seg[q + 2], seg[q + 3]) < clear) { ok = false; break; }
        }
        if (ok) placed.push(x, y);
      }
    };
    tryPlace(n >= 3, n * 14);
    if (placed.length === 0) tryPlace(false, 24);

    // Choose the kind per stamp from the terrain's mix.
    for (let q = 0; q < placed.length; q += 2) {
      let r = rng(), cell = spec.mix[0][0];
      for (const [c, w] of spec.mix) { if ((r -= w) <= 0) { cell = c; break; } }
      const [px, py, pz] = spherifyPoint(placed[q], placed[q + 1], STAMP_R);
      const o = this.count++;
      this.pos[o * 3] = px; this.pos[o * 3 + 1] = py; this.pos[o * 3 + 2] = pz;
      // Per-stamp size varies a little (+-18%) so a wood is not a stencil.
      this.info[o * 4] = cell;
      this.info[o * 4 + 1] = s * PROJ_TO_GLOBE * (0.82 + rng() * 0.36);
      this.info[o * 4 + 2] = rng();
      this.info[o * 4 + 3] = rng() < 0.5 ? -1 : 1;
    }
  }

  private terrains?: Map<number, string | null>;
  private terrainOf(pid: number): string | null {
    if (!this.terrains) this.terrains = new Map(this.src.provinces.map((p) => [p.id, p.terrain]));
    return this.terrains.get(pid) ?? null;
  }
}

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
