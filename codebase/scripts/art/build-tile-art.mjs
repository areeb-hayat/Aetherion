/**
 * Bakes the tile map art:  node --max-old-space-size=8192 scripts/art/build-tile-art.mjs
 *   public/assets/tiles/atlas.png    painted terrain tiles, packed
 *   public/assets/tiles/layout.json  cell table, chunks, thresholds, a hash of the province set
 *   public/assets/tiles/layout-pos.bin, layout-meta.bin   one record per piece (instanced draw)
 *
 * The layout is decided once, here, with a seeded RNG mixed with each province's own
 * geometry (never its id), so re-running after the province ids change (the merge) lays
 * out the new provinces and leaves an unchanged province exactly as it was. Runtime has
 * no randomness at all. See src/config/mapArt.ts for every tunable.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { buildAtlas } from './atlas.mjs';
import { RECIPES, WASTE, FOREST_TILES, TALL_TILES, VOLCANOES, LAYOUT, FARM, LADDERS } from '../../src/config/mapArt.ts';
import { equalEarth, invEqualEarth, toSphere } from '../../src/map/art/eqearth.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = path.join(ROOT, 'public/data');
const OUT = path.join(ROOT, 'public/assets/tiles');
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

// ---- inputs --------------------------------------------------------------
const f32 = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const u32 = (f) => { const b = fs.readFileSync(f); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const world = JSON.parse(fs.readFileSync(path.join(DATA, 'world.json'), 'utf8'));
const fill = f32(path.join(DATA, 'map/fill.bin'));
const fillId = f32(path.join(DATA, 'map/fill_id.bin'));
const fillIdx = u32(path.join(DATA, 'map/fill_idx.bin'));

// rivers: [nPts, imp, x0,y0, ...] repeated
const rivers = [];
{
  const rb = f32(path.join(DATA, 'map/rivers2.bin'));
  for (let o = 0; o < rb.length; ) {
    const n = rb[o], imp = rb[o + 1], pts = [];
    for (let k = 0; k < n; k++) pts.push([rb[o + 2 + k * 2], rb[o + 3 + k * 2]]);
    rivers.push({ imp, pts, bbox: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] });
    o += 2 + n * 2;
  }
}
// where the river outlet sits along the river-mouth strip (0..1): mean x of blue in its top rows
const OUTLET_U = (() => {
  const p = PNG.sync.read(fs.readFileSync(path.join(OUT, 'coast1000-river1000-00.png')));
  let sx = 0, c = 0;
  for (let y = 117; y < 128; y++) for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4; if (p.data[i + 3] > 128 && p.data[i + 2] > p.data[i] + 30) { sx += x; c++; } }
  return c ? sx / c / 256 : 0.5;
})();
const atlas = buildAtlas();
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'atlas.png'), atlas.png);
const cellIx = Object.fromEntries(atlas.cells.map((c, i) => [c.name, i]));
const cellAspect = (name) => atlas.cells[cellIx[name]].ph / atlas.cells[cellIx[name]].pw;
log('atlas', atlas.size.join('x'), atlas.cells.length, 'cells');

const nationOf = new Map(world.provinces.map((p) => [p.id, p.nationId ?? null]));
const terrainOf = new Map(world.provinces.map((p) => [p.id, p.data?.terrain ?? null]));
// ---- rng -----------------------------------------------------------------
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, list) => {
  let tot = 0; for (const [, w] of list) tot += w;
  let r = rng() * tot;
  for (const [t, w] of list) { if ((r -= w) <= 0) return t; }
  return list[list.length - 1][0];
};

// ---- group triangles by province -----------------------------------------
const nTri = fillIdx.length / 3;
let maxId = 0;
for (const p of world.provinces) if (p.id > maxId) maxId = p.id;
const cnt = new Uint32Array(maxId + 2);
for (let t = 0; t < nTri; t++) cnt[fillId[fillIdx[t * 3]] + 1]++;
for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];
const start = cnt.slice();
const fillPos = cnt.slice();
const order = new Uint32Array(nTri);
for (let t = 0; t < nTri; t++) order[fillPos[fillId[fillIdx[t * 3]]]++] = t;
const NV = fill.length / 2 + 1;
const Q = 1e6;
const qk = (x, y) => (Math.round(x * Q) + 4e6) * 8e6 + (Math.round(y * Q) + 4e6);

// ---- rings ----------------------------------------------------------------
/** Boundary of one province: directed edges (interior on the left), chained into rings.
 *  Each segment keeps its endpoint keys so coast (no twin in another province) can be told from border. */
function boundary(pid) {
  const a0 = start[pid], a1 = start[pid + 1];
  const seen = new Map(); // undirected key → [a, b] directed, or null if cancelled
  for (let k = a0; k < a1; k++) {
    const t = order[k] * 3;
    let i0 = fillIdx[t], i1 = fillIdx[t + 1], i2 = fillIdx[t + 2];
    const ar = (fill[i1 * 2] - fill[i0 * 2]) * (fill[i2 * 2 + 1] - fill[i0 * 2 + 1]) - (fill[i2 * 2] - fill[i0 * 2]) * (fill[i1 * 2 + 1] - fill[i0 * 2 + 1]);
    if (ar < 0) { const s = i1; i1 = i2; i2 = s; }
    for (const [a, b] of [[i0, i1], [i1, i2], [i2, i0]]) {
      const key = Math.min(a, b) * NV + Math.max(a, b);
      if (seen.has(key)) seen.set(key, null); else seen.set(key, [a, b]);
    }
  }
  const out = new Map(); // a → [b...]
  for (const e of seen.values()) if (e) { if (!out.has(e[0])) out.set(e[0], []); out.get(e[0]).push(e[1]); }
  const rings = [];
  for (const [a0v] of out) {
    while (out.get(a0v)?.length) {
      const ring = [a0v];
      let cur = a0v;
      for (;;) {
        const nx = out.get(cur);
        if (!nx?.length) break;
        const n = nx.pop();
        if (n === a0v) break;
        ring.push(n); cur = n;
      }
      if (ring.length >= 3) rings.push(ring);
    }
  }
  return rings;
}

const signedArea = (pts) => { let s = 0; for (let i = 0, n = pts.length; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

function simplify(pts, tol) {
  const n = pts.length;
  if (n <= 8) return pts;
  // split the closed ring at vertex 0 and the vertex farthest from it
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n); keep[0] = 1; keep[far] = 1;
  const stack = [[0, far], [far, n]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const A = pts[i], B = pts[j % n];
    const dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy;
    let md = -1, mi = -1;
    for (let k = i + 1; k < j; k++) {
      const P = pts[k];
      let t = l2 > 0 ? ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(P[0] - (A[0] + t * dx), P[1] - (A[1] + t * dy));
      if (d > md) { md = d; mi = k; }
    }
    if (md > tol) { keep[mi] = 1; stack.push([i, mi], [mi, j]); }
  }
  const out = pts.filter((_, i) => keep[i]);
  return out.length >= 3 ? out : pts;
}

function inRings(x, y, rings) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i], b = r[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
  }
  return inside;
}

// ---- pass 1: rings + coast classification --------------------------------
log('rings…');
const provs = []; // {id, rings, area, bbox, cx, cy, coastRuns, allCoast}
const landIds = [];
for (const p of world.provinces) {
  const T = terrainOf.get(p.id);
  if (!T || T === 'OCEAN' || start[p.id + 1] === start[p.id]) continue;
  landIds.push(p.id);
}
// global directed boundary edges by coordinate key, to tell coast from a shared border
const edgeMap = new Map(); // ka → Set(kb)
const rawRings = new Map();
for (const id of landIds) {
  const rings = boundary(id);
  rawRings.set(id, rings);
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const ka = qk(fill[a * 2], fill[a * 2 + 1]), kb = qk(fill[b * 2], fill[b * 2 + 1]);
    let s = edgeMap.get(ka); if (!s) edgeMap.set(ka, (s = new Set())); s.add(kb);
  }
}
log('edges', edgeMap.size);
for (const id of landIds) {
  const raw = rawRings.get(id);
  const rings = raw.map((r) => r.map((i) => [fill[i * 2], fill[i * 2 + 1]]));
  let area = 0, cx = 0, cy = 0, minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const r of rings) {
    const a = signedArea(r); area += a;
    for (const p of r) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  }
  if (area <= 0) continue;
  // area-weighted centroid from the triangles
  let A = 0;
  for (let k = start[id]; k < start[id + 1]; k++) {
    const t = order[k] * 3, i0 = fillIdx[t], i1 = fillIdx[t + 1], i2 = fillIdx[t + 2];
    const ar = Math.abs((fill[i1 * 2] - fill[i0 * 2]) * (fill[i2 * 2 + 1] - fill[i0 * 2 + 1]) - (fill[i2 * 2] - fill[i0 * 2]) * (fill[i1 * 2 + 1] - fill[i0 * 2 + 1])) / 2;
    A += ar; cx += ((fill[i0 * 2] + fill[i1 * 2] + fill[i2 * 2]) / 3) * ar; cy += ((fill[i0 * 2 + 1] + fill[i1 * 2 + 1] + fill[i2 * 2 + 1]) / 3) * ar;
  }
  cx /= A; cy /= A;
  // coast runs: maximal chains of segments with no twin in another province
  const runs = [];
  let coastLen = 0, totLen = 0;
  raw.forEach((r) => {
    const flags = r.map((a, i) => {
      const b = r[(i + 1) % r.length];
      const ka = qk(fill[a * 2], fill[a * 2 + 1]), kb = qk(fill[b * 2], fill[b * 2 + 1]);
      const len = Math.hypot(fill[a * 2] - fill[b * 2], fill[a * 2 + 1] - fill[b * 2 + 1]);
      totLen += len;
      const twin = edgeMap.get(kb)?.has(ka);
      if (!twin) coastLen += len;
      return !twin;
    });
    const n = r.length;
    let s0 = flags.findIndex((f, i) => f && !flags[(i + n - 1) % n]);
    if (s0 < 0) { if (flags.every(Boolean)) runs.push({ pts: r.map((i) => [fill[i * 2], fill[i * 2 + 1]]), closed: true }); return; }
    for (let c = 0; c < n; ) {
      const i = (s0 + c) % n;
      if (flags[i]) {
        const pts = [[fill[r[i] * 2], fill[r[i] * 2 + 1]]];
        let k = 0;
        while (flags[(i + k) % n] && k < n) { const nb = r[(i + k + 1) % n]; pts.push([fill[nb * 2], fill[nb * 2 + 1]]); k++; }
        runs.push({ pts, closed: false }); c += k;
      } else c++;
    }
  });
  provs.push({ id, rings, area, bbox: [minX, minY, maxX, maxY], cx, cy, runs, coastShare: totLen > 0 ? coastLen / totLen : 0 });
}
rawRings.clear();
log('provinces', provs.length);

// volcano lookup
const volcanoAt = new Map(); // province id → [x, y]
for (const [lng, lat] of VOLCANOES) {
  const [x, y] = equalEarth((lng * Math.PI) / 180, (lat * Math.PI) / 180);
  for (const p of provs) {
    if (x < p.bbox[0] || x > p.bbox[2] || y < p.bbox[1] || y > p.bbox[3]) continue;
    if (inRings(x, y, p.rings)) { volcanoAt.set(p.id, [x, y]); break; }
  }
}
log('volcano provinces', volcanoAt.size);

// elevation (equirectangular grey, 0 = sea, 255 = highest): decides low or high ground inside a province
const ELEV = jpeg.decode(fs.readFileSync(path.join(DATA, 'map/elevation.jpg')), { useTArray: true, maxMemoryUsageInMB: 2000 });
function elevAt(x, y) {
  const [lng, lat] = invEqualEarth(x, y);
  const px = Math.max(0, Math.min(ELEV.width - 1, Math.floor(((lng / Math.PI + 1) / 2) * ELEV.width)));
  const py = Math.max(0, Math.min(ELEV.height - 1, Math.floor((0.5 - lat / Math.PI) * ELEV.height)));
  return ELEV.data[(py * ELEV.width + px) * 4] / 255;
}

// the baked splat ground (build-ground.mjs): what is under every point, so props go where the ground says
const GDIR = path.join(ROOT, 'public/assets/ground');
const GA = PNG.sync.read(fs.readFileSync(path.join(GDIR, 'weights-a.png'))), GB = PNG.sync.read(fs.readFileSync(path.join(GDIR, 'weights-b.png'))), GC = PNG.sync.read(fs.readFileSync(path.join(GDIR, 'weights-c.png'))), GD = PNG.sync.read(fs.readFileSync(path.join(GDIR, 'dem.png')));
function lonLatPx(x, y, w, h) { const [lng, lat] = invEqualEarth(x, y); return [Math.max(0, Math.min(w - 1, Math.floor(((lng / Math.PI + 1) / 2) * w))), Math.max(0, Math.min(h - 1, Math.floor((0.5 - lat / Math.PI) * h)))]; }
function groundAt(x, y) { // material weights 0..1: grass, scrub, dirt, sand, forest, highland, rock, snow, marsh, red, jungle, tundra
  const [px, py] = lonLatPx(x, y, GA.width, GA.height), o = (py * GA.width + px) * 4, [qx, qy] = lonLatPx(x, y, GC.width, GC.height), oc = (qy * GC.width + qx) * 4;
  return [GA.data[o], GA.data[o + 1], GA.data[o + 2], GA.data[o + 3], GB.data[o], GB.data[o + 1], GB.data[o + 2], GB.data[o + 3], GC.data[oc], GC.data[oc + 1], GC.data[oc + 2], GC.data[oc + 3]].map((v) => v / 255);
}
function demAt(x, y) { const [lng, lat] = invEqualEarth(x, y); const px = Math.max(0, Math.min(GD.width - 1, Math.floor(((lng / Math.PI + 1) / 2) * GD.width))), py = Math.max(0, Math.min(GD.height - 1, Math.floor((0.5 - lat / Math.PI) * GD.height))); const o = (py * GD.width + px) * 4; return (GD.data[o] + GD.data[o + 1] / 255) / 255; }
function ridgeAt(x, y) { // how far this spot stands above the land around it: a crest line scores high
  const e = demAt(x, y), R = 0.022; let m = 0; for (const [dx, dy] of [[R, 0], [-R, 0], [0, R], [0, -R]]) m += demAt(x + dx, y + dy); return Math.max(0, e - m / 4);
}

// ---- rivers (farmland hints) ------------------------------------------------
// rivers resampled into points with their flow direction, bucketed on a coarse grid
const RGRID = 0.02;
const riverGrid = new Map();
const rgk = (x, y) => Math.floor(x / RGRID) * 100003 + Math.floor(y / RGRID);
for (const r of rivers) {
  if (r.imp < FARM.riverMinImp) continue;
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < l; d += 0.003) {
      const k = d / l, p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const key = rgk(p[0], p[1]); (riverGrid.get(key) ?? riverGrid.set(key, []).get(key)).push(p);
    }
  }
}
function riverNear(x, y, d) {
  for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++)
    for (const p of riverGrid.get(rgk(x + gx * RGRID, y + gy * RGRID)) ?? []) if (Math.hypot(p[0] - x, p[1] - y) < d) return true;
  return false;
}

// ---- pieces ----------------------------------------------------------------
// Dense, painted fill: every province is covered with many overlapping pieces of a few curated tiles,
// Poisson-disc spaced so there is no grid, scaled and mirrored for variety, y-sorted north to south.
// Pieces keep their full painted height (relief stands over the neighbours). Only pieces whose ground
// would hang far over the province edge are dropped, so borders stay readable.
const pieces = []; // {x, y (base centre), key, prov, cn, cw, shade, kind, scale, flip, hash, shadow}
const CH = LAYOUT.chunk;
const chunkOf = (x, y) => `${Math.floor(x / CH)},${Math.floor(y / CH)}`;
const S = LAYOUT.piece;

function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + seed) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, wave, seed) {
  const fx = x / wave, fy = y / wave, ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// the province as a bitmap (even-odd scanline fill), so "is this point inside" is one lookup
const RG = S * 0.125;
let rbits = new Uint8Array(1 << 20);
function raster(rings, bbox) {
  const x0 = bbox[0], y0 = bbox[1];
  const w = Math.ceil((bbox[2] - x0) / RG) + 1, h = Math.ceil((bbox[3] - y0) / RG) + 1;
  if (rbits.length < w * h) rbits = new Uint8Array(w * h * 1.5);
  else rbits.fill(0, 0, w * h);
  const rows = new Array(h);
  for (const r of rings) {
    for (let i = 0, n = r.length; i < n; i++) {
      const a = r[i], b = r[(i + 1) % n];
      if (a[1] === b[1]) continue;
      const lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]);
      const j0 = Math.max(0, Math.ceil((lo - y0) / RG - 0.5)), j1 = Math.min(h - 1, Math.floor((hi - y0) / RG - 0.5));
      for (let j = j0; j <= j1; j++) {
        const yc = y0 + (j + 0.5) * RG;
        if ((a[1] <= yc) === (b[1] <= yc)) continue;
        (rows[j] ??= []).push(a[0] + ((yc - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
  }
  for (let j = 0; j < h; j++) {
    const xs = rows[j]; if (!xs) continue;
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / RG - 0.5)), i1 = Math.min(w - 1, Math.floor((xs[k + 1] - x0) / RG - 0.5));
      for (let i = i0; i <= i1; i++) rbits[j * w + i] = 1;
    }
  }
  return (x, y) => { const i = Math.floor((x - x0) / RG), j = Math.floor((y - y0) / RG); return i >= 0 && j >= 0 && i < w && j < h && rbits[j * w + i] === 1; };
}

function wasteOf(tile, rng) {
  if (TALL_TILES.has(tile) && !FOREST_TILES.has(tile)) return pick(rng, WASTE.tall);
  if (FOREST_TILES.has(tile)) return pick(rng, WASTE.forest);
  return pick(rng, WASTE.ground);
}
const TALL_SET = TALL_TILES;
const STATS = { cover: 0, total: 0, provs: 0 };

function layoutProvince(prov) {
  const T = terrainOf.get(prov.id);
  const recipe = RECIPES[T];
  if (!recipe) return;
  const seed = (LAYOUT.seed ^ (Math.floor(prov.cx * 1e5) * 73856093) ^ (Math.floor(prov.cy * 1e5) * 19349663)) >>> 0;
  const rng = mulberry32(seed);
  const inside = raster(prov.rings, prov.bbox);
  // piece size: standard, shrunk in small provinces so they still hold a natural handful
  const tiny = prov.area < S * S * 0.3;
  const ps = tiny ? Math.max(0.3, Math.min(LAYOUT.minScale, Math.sqrt(prov.area) / (S * 0.8))) : Math.max(LAYOUT.minScale, Math.min(1, Math.sqrt(prov.area / (LAYOUT.fullSizeAt * S * S))));
  const s = S * ps;
  const ladderOf = (x, y) => { // latitude picks the ladder: far north or south, temperate and wooded land turns to the cold one
    const lat = Math.abs(invEqualEarth(x, y)[1]) * 57.29578;
    return lat > LAYOUT.coldLat && (recipe.ladder === 'temperate' || recipe.ladder === 'wooded') ? LADDERS.cold : LADDERS[recipe.ladder];
  };
  const homeLadder = LADDERS[recipe.ladder];
  const tallish = TALL_TILES.has(homeLadder[Math.max(0, Math.min(homeLadder.length - 1, Math.round(recipe.at)))]);
  const spacing = tallish ? LAYOUT.spacing.tall : LAYOUT.spacing.flat;
  const r0 = s * spacing;
  const [minX, minY, maxX, maxY] = prov.bbox;
  // jittered lattice of candidates, shuffled, thinned by Poisson-disc distance
  const step = Math.max(RG * 2, Math.min(r0 * 0.33, Math.min(maxX - minX, maxY - minY) / 4)), cand = []; // slivers get a finer lattice
  for (let yy = minY; yy < maxY; yy += step) for (let xx = minX; xx < maxX; xx += step) {
    const x = xx + rng() * step, y = yy + rng() * step;
    if (inside(x, y)) cand.push(x, y);
  }
  if (!cand.length && inside(prov.cx, prov.cy)) cand.push(prov.cx, prov.cy);
  for (let i = cand.length / 2 - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); for (let k = 0; k < 2; k++) { const t = cand[i * 2 + k]; cand[i * 2 + k] = cand[j * 2 + k]; cand[j * 2 + k] = t; } }
  const cell = r0 * 1.2, gh = Math.ceil((maxY - minY) / cell) + 2;
  const grid = new Map();
  const spots = [], weak = [];
  const probe = s * (0.5 - LAYOUT.rim);
  for (let i = 0; i < cand.length; i += 2) {
    const x = cand[i], y = cand[i + 1];
    const gx = Math.floor((x - minX) / cell), gy = Math.floor((y - minY) / cell);
    const r = r0 * (0.88 + 0.24 * rng());
    let ok = true;
    for (let a = gx - 1; a <= gx + 1 && ok; a++) for (let b = gy - 1; b <= gy + 1 && ok; b++) {
      const q = grid.get(a * gh + b); if (!q) continue;
      for (const o of q) if (Math.hypot(o[0] - x, o[1] - y) < r) { ok = false; break; }
    }
    if (!ok) continue;
    let n = 0; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (inside(x + a * probe, y + b * probe)) n++;
    if (n < 2) { weak.push([x, y]); continue; } // would hang far over the border: kept only if it fills a hole
    const key = gx * gh + gy; (grid.get(key) ?? grid.set(key, []).get(key)).push([x, y]);
    spots.push([x, y, n]);
  }
  // holes along narrow edges: a smaller piece may take them if nothing is near
  for (const [x, y] of weak) {
    const gx = Math.floor((x - minX) / cell), gy = Math.floor((y - minY) / cell);
    let ok = true;
    for (let a = gx - 1; a <= gx + 1 && ok; a++) for (let b = gy - 1; b <= gy + 1 && ok; b++)
      for (const o of grid.get(a * gh + b) ?? []) if (Math.hypot(o[0] - x, o[1] - y) < r0 * 0.8) { ok = false; break; }
    if (!ok) continue;
    const key = gx * gh + gy; (grid.get(key) ?? grid.set(key, []).get(key)).push([x, y]);
    spots.push([x, y, 1]);
  }
  if (!spots.length && cand.length) spots.push([cand[0], cand[1], 4]);
  if (!spots.length) spots.push([prov.cx, prov.cy, 4]); // a speck of a province still gets its one small piece
  if (prov.id % 40 === 0) { // coverage estimate on a sample of provinces
    let c = 0, t = 0;
    for (let i = 0; i < Math.min(cand.length, 120); i += 2) {
      t++;
      for (const [x, y] of spots) if (Math.abs(x - cand[i]) < s * 0.5 && Math.abs(y - cand[i + 1]) < s * 0.5) { c++; break; }
    }
    STATS.cover += c; STATS.total += t; STATS.provs++;
  }
  // low-frequency fields: clump noise and a ridge direction
  const nseed = seed >>> 3, theta = rng() * Math.PI, ph = rng() * 6.28;
  const farmy = recipe.ladder === 'temperate' || recipe.ladder === 'savanna';
  // how high this province stands: its own spread of elevation, so foothills come before peaks
  let eSum = 0, eN = 0; const eAll = [];
  for (let i = 0; i < spots.length; i += Math.max(1, Math.floor(spots.length / 60))) { const e = elevAt(spots[i][0], spots[i][1]); eAll.push(e); eSum += e; eN++; }
  eAll.sort((a, b) => a - b);
  const eMean = eN ? eSum / eN : 0, eSpan = Math.max(0.06, eAll.length ? eAll[Math.floor(eAll.length * 0.92)] - eAll[Math.floor(eAll.length * 0.08)] : 0.06);
  const push = (x, y, key, tile, cw, kind, scale, flip, shadow) => {
    pieces.push({ x, y, key,  prov: prov.id, cn: tile == null ? 255 : cellIx[tile], cw: cw == null ? 255 : cellIx[cw], shade: Math.floor(rng() * 256), kind,
      scale: Math.max(1, Math.min(255, Math.round(scale * 64))), flip: flip ? 1 : 0, hash: Math.floor(rng() * 256), shadow });
  };
  const place = (x, y, tile, scale = 1, kind = 0) => { // a ground tile whose footprint is centred on (x, y)
    const w = s * scale, base = y - w / 2;
    const tw = TALL_SET.has(tile);
    push(x, base, base, tile, wasteOf(tile, rng), kind, w / S, rng() < 0.5, tw ? 1 : 0);
    return base;
  };
  const object = (x, y, parentKey, tile, cw, kind, w, shadow, scaleOverride) => { // small thing standing at (x, y)
    push(x, y, parentKey - 1e-7, tile, cw, kind, w / S, rng() < 0.5, shadow);
  };
  const jit = () => 1 + (rng() * 2 - 1) * LAYOUT.scaleJitter;
  const vol = volcanoAt.get(prov.id);
  // fields first, so the rung can be chosen by RANK inside the province: its own class is always the middle
  // 60% of the ground (the dominant terrain equals the data class); the rest steps one or two rungs either way
  const flds = spots.map(([x, y]) => {
    const nz = 0.55 * vnoise(x, y, LAYOUT.clump, nseed) + 0.45 * vnoise(x, y, LAYOUT.clump * 3.2, nseed + 7); // clumps inside broader regions
    const rel = Math.max(0, Math.min(1, 0.5 + (elevAt(x, y) - eMean) / (1.7 * eSpan)));
    if (recipe.mode === 'ridge') {
      const perp = -Math.sin(theta) * x + Math.cos(theta) * y;
      const ridge = 0.5 + 0.5 * Math.sin((2 * Math.PI * perp) / LAYOUT.ridge + ph + (nz - 0.5) * 4);
      return 0.5 * rel + 0.32 * ridge + 0.18 * nz + (rng() - 0.5) * 0.05;
    }
    return 0.5 * nz + 0.38 * rel + 0.12 * rng();
  });
  const sorted = flds.slice().sort((a, b) => a - b);
  const rankOf = (v) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return sorted.length > 1 ? lo / (sorted.length - 1) : 0.5; };
  let si = -1;
  for (const [x, y, nProbe] of spots) {
    si++;
    const edge = nProbe < 2 ? 0.78 : 1; // hole fillers are a little smaller
    if (vol && Math.hypot(x - vol[0], y - vol[1]) < s * 0.9) continue; // room for the cone
    // pick a rung on the province's ladder: soft clumps, local height and (for ranges) ridges decide, so
    // the terrain changes gradually and a province is a mix with its own class in the middle
    // hero props only, placed by what the ground and the height map say; the ground itself carries the look
    const gw = groundAt(x, y);
    const [wG, wS, wD, wN, wF, wH, wM, wW, wB, wR, wJ, wT] = gw;
    const rg = Math.min(1, ridgeAt(x, y) * 14), eh = demAt(x, y);
    const lat = Math.abs(invEqualEarth(x, y)[1]) * 57.29578;
    const cl = vnoise(x, y, LAYOUT.clump * 1.7, nseed + 3); // clump mask: forests grow in irregular stands with clearings
    let tile = null, scl = 1;
    const mount = wM + wW;
    if (mount > 0.3 && rng() < Math.min(1, (mount - 0.2) * 1.5) * (0.12 + 0.55 * rg * rg + 0.2 * Math.max(0, eh - 0.35))) {
      tile = (wW > 0.5 || eh > 0.7 || lat > 66) ? 'mountainSnow' : (wR + wN > 0.3 ? 'desertRedMountains' : 'mountain');
      scl = (0.5 + 0.75 * Math.min(1, rg * 0.8 + eh * 0.6)) * (0.75 + 0.5 * rng()) + 0.1 * rng(); // taller toward the crest, no two alike
      if (rng() < 0.18) tile = tile === 'mountain' ? 'mountainSnow' : tile === 'mountainSnow' ? 'mountain' : tile;
    } else if (wJ > 0.4 && cl > 0.45) { tile = 'jungle'; scl = 0.8 + 0.25 * rng();
    } else if (wF > 0.35 && cl > 0.42) { tile = (lat > 48 || wT > 0.2) ? 'forestPine' : 'forestBroadleaf'; scl = 0.75 + 0.3 * rng();
    } else if (wB > 0.5 && cl > 0.5 && rng() < 0.5) { tile = 'swamp'; scl = 0.8;
    } else if (wG > 0.55 && wM + wH < 0.2 && (riverNear(x, y, FARM.riverNear) ? rng() < FARM.chance : rng() < 0.05)) { tile = 'plainsFarm'; scl = 0.85 + 0.2 * rng(); }
    if (!tile) continue;
    if (riverNear(x, y, LAYOUT.riverClear)) continue; // nothing stands in a river corridor: the water lies in the land, props never float over it
    const sc = jit() * edge * scl;
    const base = place(x, y, tile, sc);
    if (tile === 'plainsFarm') {
      for (const [ex, chance, rel] of recipe.extras ?? []) {
        if (rng() < chance * (tile === 'plainsFarm' ? 1.4 : 0.4)) object(x + (rng() - 0.5) * s * 0.55, y + (rng() - 0.5) * s * 0.4, base, ex, null, 1, s * rel * jit(), 0);
      }
    }
    if (rng() < WASTE.burnedTree[0] * 0.09) object(x + (rng() - 0.5) * s * 0.7, y + (rng() - 0.5) * s * 0.55, base, null, 'burnedTree', 3, s * WASTE.burnedTree[1], 2);
  }
  if (vol) {
    const [vx, vy] = vol;
    place(vx, vy, 'volcanoActive', 1.2);
    for (let k = 0; k < 2; k++) object(vx + (rng() - 0.5) * s * 0.9, vy - s * 0.2 + rng() * s * 0.3, vy - s * 0.6 - 1e-3, 'lavaCone', 'lavaCone', 1, s * 0.3, 2);
  }
}

function perimeter(r) { let p = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; p += Math.hypot(a[0] - b[0], a[1] - b[1]); } return p; }

// ---- shore ribbons -------------------------------------------------------------
// One continuous ribbon along every coast and big lake: sand on the land side, shallows on the water
// side, the painted strip tiled along its length (u repeats once per SH.tile). A coast tile with a
// river outlet is laid over the ribbon where a river reaches the sea. Written to shore*.bin.
const SH = LAYOUT.shore;
const shoreChunks = new Map(); // chunk key → {x,y,u,v,s,idx}
const coastSamples = []; // {x, y, tx, ty, chunk}
const sc = (key) => shoreChunks.get(key) ?? shoreChunks.set(key, { x: [], y: [], u: [], v: [], s: [], b: [], idx: [] }).get(key);
// bank treatment by the land behind the water: colour, how much the painted strip's light and dark is kept, and width
const BANKS = {
  sand: { c: [0.86, 0.78, 0.58], k: 0.0, w: 1.0 },
  dirt: { c: [0.56, 0.44, 0.30], k: 0.2, w: 0.85 },
  grass: { c: [0.40, 0.50, 0.24], k: 0.3, w: 0.8 },
  veg: { c: [0.20, 0.34, 0.16], k: 0.4, w: 0.75 },
  marsh: { c: [0.34, 0.41, 0.27], k: 0.2, w: 1.15 },
  rock: { c: [0.50, 0.49, 0.47], k: 0.9, w: 0.65 },
  snow: { c: [0.86, 0.9, 0.94], k: 0.5, w: 0.7 },
  ash: { c: [0.20, 0.19, 0.19], k: 0.5, w: 0.75 },
};
const BANK_NAMES = Object.keys(BANKS);
function bankType(T, x, y, volcanic) {
  const lat = Math.abs(invEqualEarth(x, y)[1]) * 57.29578, e = elevAt(x, y);
  if (volcanic) return 'ash';
  if (T === 'MOUNTAINS' || T === 'ALPINE' || T === 'HIGHLANDS' || e > 0.3) return lat > 68 || T === 'ALPINE' && lat > 55 ? 'snow' : 'rock';
  if (T === 'POLAR' || T === 'TUNDRA' || lat > 68) return 'snow';
  if (T === 'TAIGA') return lat > 62 ? 'rock' : 'veg';
  if (T === 'FOREST' || T === 'RAINFOREST' || T === 'MANGROVE') return 'veg';
  if (T === 'SWAMP' || T === 'WETLAND') return 'marsh';
  if (T === 'DESERT') return 'sand';
  if (T === 'SAVANNA') return lat > 8 && lat < 28 ? 'sand' : 'dirt';
  if (T === 'STEPPE') return 'dirt';
  if (T === 'HILLS') return e > 0.2 ? 'rock' : 'grass';
  return 'grass'; // grassland is grassy; real sand is for desert and dry savanna
}
const bankRuns = []; // {cls, type, verts}: what each stretch of bank was made of, for the checks
let nearProv = null;
function provNear(x, y) { // nearest province by centroid, for lakes and river mouths that belong to no run
  if (!nearProv) { nearProv = new Map(); for (const p of provs) { const k = Math.floor(p.cx / 0.05) * 10007 + Math.floor(p.cy / 0.05); (nearProv.get(k) ?? nearProv.set(k, []).get(k)).push(p); } }
  let best = null, bd = 1e9;
  for (let gx = -2; gx <= 2; gx++) for (let gy = -2; gy <= 2; gy++) for (const p of nearProv.get(Math.floor(x / 0.05 + gx) * 10007 + Math.floor(y / 0.05 + gy)) ?? []) { const d = Math.hypot(p.cx - x, p.cy - y); if (d < bd) { bd = d; best = p; } }
  return best;
}
function ribbon(pts, chunk, reverse, prov) {
  if (reverse) pts = pts.slice().reverse();
  // resample at a fixed spacing so the ribbon is smooth and light
  const P = [pts[0]]; let carry = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-12) continue;
    for (let d = SH.sample - carry; d <= l; d += SH.sample) P.push([a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l]);
    carry = (carry + l) % SH.sample;
  }
  P.push(pts[pts.length - 1]);
  if (P.length < 3) return;
  const c = sc(chunk), base = c.x.length;
  prov = prov ?? provNear(P[0][0], P[0][1]);
  const T = prov ? terrainOf.get(prov.id) : 'GRASSLAND', volc = prov ? volcanoAt.has(prov.id) : false;
  let len = 0, lastType = null, runStart = c.x.length;
  for (let i = 0; i < P.length; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[Math.min(P.length - 1, i + 1)];
    let tx = p1[0] - p0[0], ty = p1[1] - p0[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = ty, ny = -tx; // water side = right of travel
    if (i) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const u = len / SH.tile;
    const bt = bankType(T, P[i][0], P[i][1], volc), B = BANKS[bt];
    if (bt !== lastType) { if (lastType) bankRuns.push({ cls: T, type: lastType, verts: c.x.length - runStart }); lastType = bt; runStart = c.x.length; }
    const W = SH.width * B.w;
    c.x.push(P[i][0] - nx * W * 0.4, P[i][0] + nx * W * 0.6);
    c.y.push(P[i][1] - ny * W * 0.4, P[i][1] + ny * W * 0.6);
    c.u.push(u, u); c.v.push(0, 1); c.s.push(0, 0);
    for (let q = 0; q < 2; q++) c.b.push(Math.round(B.c[0] * 255), Math.round(B.c[1] * 255), Math.round(B.c[2] * 255), Math.round(B.k * 255));
    if (i) { const k = base + (i - 1) * 2; c.idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    if (i % 2 === 0) coastSamples.push({ x: P[i][0], y: P[i][1], tx, ty, chunk, bank: B });
  }
  if (lastType) bankRuns.push({ cls: T, type: lastType, verts: c.x.length - runStart });
}
function shore() {
  for (const prov of provs) for (const run of prov.runs) if (run.pts.length >= 2) ribbon(run.pts, chunkOf(prov.cx, prov.cy), false, prov);
  // lakes: rings of the lake polygons; walked so the water is on the ribbon's water side
  const lk = f32(path.join(DATA, 'map/lakes.bin')), li = u32(path.join(DATA, 'map/lakes_idx.bin'));
  const NL = lk.length / 2 + 1, seen = new Map();
  for (let t = 0; t < li.length; t += 3) {
    let i0 = li[t], i1 = li[t + 1], i2 = li[t + 2];
    const ar = (lk[i1 * 2] - lk[i0 * 2]) * (lk[i2 * 2 + 1] - lk[i0 * 2 + 1]) - (lk[i2 * 2] - lk[i0 * 2]) * (lk[i1 * 2 + 1] - lk[i0 * 2 + 1]);
    if (ar < 0) { const q = i1; i1 = i2; i2 = q; }
    for (const [a, b] of [[i0, i1], [i1, i2], [i2, i0]]) {
      const key = Math.min(a, b) * NL + Math.max(a, b);
      seen.set(key, seen.has(key) ? null : [a, b]);
    }
  }
  const out = new Map();
  for (const e of seen.values()) if (e) { if (!out.has(e[0])) out.set(e[0], []); out.get(e[0]).push(e[1]); }
  let lakeRings = 0;
  for (const [a0] of out) {
    while (out.get(a0)?.length) {
      const ring = [a0]; let cur = a0;
      for (;;) { const nx = out.get(cur); if (!nx?.length) break; const n = nx.pop(); if (n === a0) break; ring.push(n); cur = n; }
      const pts = ring.map((i) => [lk[i * 2], lk[i * 2 + 1]]);
      if (pts.length < 4 || perimeter(pts) < SH.minRing) continue;
      pts.push(pts[0]);
      let cx = 0, cy = 0; for (const p of pts) { cx += p[0]; cy += p[1]; }
      ribbon(pts, chunkOf(cx / pts.length, cy / pts.length), true); // CCW ring: water on its left → walk it reversed
      lakeRings++;
    }
  }
  log('lake rings', lakeRings);
  // river mouths: the coast tile with an outlet, laid over the ribbon where a river ends at the sea
  const grid = new Map();
  const gk = (x, y) => Math.floor(x / 0.02) * 100003 + Math.floor(y / 0.02);
  coastSamples.forEach((st, i) => { const k = gk(st.x, st.y); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); });
  const used = new Set(), placed = [];
  let mouths = 0;
  for (const r of rivers) {
    if (r.imp < 0.85) continue; // only the great rivers get a drawn mouth: graceful, not busy
    for (const end of [r.pts[0], r.pts[r.pts.length - 1]]) {
      let best = -1, bd = SH.tile * 0.8;
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        for (const i of grid.get(gk(end[0] + gx * 0.02, end[1] + gy * 0.02)) ?? []) {
          const st = coastSamples[i]; const d = Math.hypot(st.x - end[0], st.y - end[1]);
          if (d < bd && !used.has(i)) { bd = d; best = i; }
        }
      }
      if (best < 0) continue;
      if (placed.some((q) => Math.hypot(q[0] - end[0], q[1] - end[1]) < 0.05)) continue; // one mouth per delta
      placed.push(end); used.add(best); mouths++;
      const st = coastSamples[best];
      const nx = st.ty, ny = -st.tx, L = SH.tile;
      // slide the tile along the coast so its drawn outlet lands on the river's end
      const outAlong = (OUTLET_U - 0.5) * L;
      const sh = (end[0] - st.x) * st.tx + (end[1] - st.y) * st.ty - outAlong;
      const cx = st.x + st.tx * sh, cy = st.y + st.ty * sh;
      const c = sc(st.chunk), base = c.x.length;
      for (const [ua, vb] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const along = (ua - 0.5) * L, across = vb === 0 ? -SH.width * 0.4 : SH.width * 0.6;
        c.x.push(cx + st.tx * along + nx * across); c.y.push(cy + st.ty * along + ny * across);
        c.u.push(ua); c.v.push(vb); c.s.push(1);
        c.b.push(Math.round(st.bank.c[0] * 255), Math.round(st.bank.c[1] * 255), Math.round(st.bank.c[2] * 255), Math.round(st.bank.k * 255));
      }
      c.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  log('river mouths', mouths);
}

function writeShore() {
  const keys = [...shoreChunks.keys()].sort();
  let nv = 0, ni = 0;
  for (const c of shoreChunks.values()) { nv += c.x.length; ni += c.idx.length; }
  const pos = new Float32Array(nv * 2), uv = new Float32Array(nv * 3), bnk = new Uint8Array(nv * 4), idx = new Uint32Array(ni);
  const chunks = []; let vo = 0, io = 0;
  for (const key of keys) {
    const c = shoreChunks.get(key), v0 = vo, i0 = io;
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (let k = 0; k < c.x.length; k++, vo++) {
      pos[vo * 2] = c.x[k]; pos[vo * 2 + 1] = c.y[k];
      bnk.set(c.b.slice(k * 4, k * 4 + 4), vo * 4);
      uv[vo * 3] = c.u[k]; uv[vo * 3 + 1] = c.v[k]; uv[vo * 3 + 2] = c.s[k];
      minX = Math.min(minX, c.x[k]); maxX = Math.max(maxX, c.x[k]); minY = Math.min(minY, c.y[k]); maxY = Math.max(maxY, c.y[k]);
    }
    for (const t of c.idx) idx[io++] = t;
    const [cx, cy, cz] = toSphere((minX + maxX) / 2, (minY + maxY) / 2);
    let rad = 0;
    for (const [x, y] of [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]]) { const [a, b, d] = toSphere(x, y); rad = Math.max(rad, Math.hypot(a - cx, b - cy, d - cz)); }
    chunks.push({ key, c: [cx, cy, cz], r: rad + 0.01, v: [v0, vo - v0], i: [i0, io - i0] });
  }
  const buf = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  fs.writeFileSync(path.join(OUT, 'shore-pos.bin'), buf(pos));
  fs.writeFileSync(path.join(OUT, 'shore-uv.bin'), buf(uv));
  fs.writeFileSync(path.join(OUT, 'shore-idx.bin'), buf(idx));
  fs.writeFileSync(path.join(OUT, 'shore-bank.bin'), buf(bnk));
  fs.writeFileSync(path.join(OUT, 'shore.json'), JSON.stringify({ version: 2, counts: { verts: nv, idx: ni }, banks: BANK_NAMES, runs: bankRuns, cells: atlas.cells, atlas: atlas.size, tile: SH.tile, chunks }));
  log('shore', nv, 'verts');
}

// ---- run ------------------------------------------------------------------------
const SHORE_ONLY = !!process.env.SHORE_ONLY; // fast path: redo only the coast ribbons
let done = 0;
if (!SHORE_ONLY) {
  log('layout…');
  for (const prov of provs) {
    layoutProvince(prov);
    if (++done % 4000 === 0) log(`  ${done}/${provs.length} provinces, ${pieces.length} pieces`);
  }
  log(`coverage of the sampled provinces: ${((100 * STATS.cover) / Math.max(1, STATS.total)).toFixed(0)}% (${STATS.provs} provinces)`);
}
shore();
writeShore();
log('pieces', pieces.length);
if (SHORE_ONLY) process.exit(0);

// ---- tone match: each ground piece's colour is pulled toward the mean of its neighbours', so the
// world has no green-versus-grey patchwork. Stored as a small signed shift per piece.
{
  const avg = (p) => atlas.cells[p.cn !== 255 ? p.cn : p.cw]?.avg ?? [0.5, 0.5, 0.5];
  const TG = LAYOUT.toneRadius, grid = new Map();
  const gk2 = (x, y) => Math.floor(x / TG) * 100003 + Math.floor(y / TG);
  for (const p of pieces) if (p.kind === 0) { const k = gk2(p.x, p.y); (grid.get(k) ?? grid.set(k, []).get(k)).push(p); }
  for (const p of pieces) {
    p.tone = [128, 128, 128];
    if (p.kind !== 0) continue;
    { // how near a border with another nation: 1 on the line, fading to 0 about two and a half piece-widths in
      const my = nationOf.get(p.prov); let dmin = TG;
      if (my) for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++)
        for (const q of grid.get(gk2(p.x + gx * TG, p.y + gy * TG)) ?? []) { const nq = nationOf.get(q.prov); if (nq && nq !== my) dmin = Math.min(dmin, Math.hypot(q.x - p.x, q.y - p.y)); }
      p.edge = Math.round(255 * Math.max(0, 1 - dmin / TG));
    }
    const A = avg(p); let m = [0, 0, 0], n = 0;
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++)
      for (const q of grid.get(gk2(p.x + gx * TG, p.y + gy * TG)) ?? []) {
        if (q === p || Math.hypot(q.x - p.x, q.y - p.y) > TG) continue;
        const B = avg(q); m[0] += B[0]; m[1] += B[1]; m[2] += B[2]; n++;
      }
    if (!n) continue;
    for (let c = 0; c < 3; c++) p.tone[c] = Math.max(0, Math.min(255, Math.round(128 + (LAYOUT.toneLerp * (m[c] / n - A[c])) * 255)));
  }
  log('tone matched');
}

// ---- write: one instance record per piece, chunked, north first ----------------------
const chunkMap = new Map();
for (const p of pieces) { const k = chunkOf(p.x, p.y); if (!chunkMap.has(k)) chunkMap.set(k, []); chunkMap.get(k).push(p); }
const keys = [...chunkMap.keys()].sort();
const N = pieces.length;
const pos = new Float32Array(N * 3), meta8 = new Uint8Array(N * 12);
const chunks = [];
let o = 0;
const aspectMax = 1.6;
for (const key of keys) {
  const ps = chunkMap.get(key);
  ps.sort((a, b) => b.key - a.key); // north first, so southern pieces paint over northern ones; bridges last
  const o0 = o;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of ps) {
    pos[o * 3] = p.x; pos[o * 3 + 1] = p.y; pos[o * 3 + 2] = p.prov;
    meta8.set([p.cn, p.cw, p.shade, p.kind, p.scale, p.flip, p.hash, p.shadow, p.tone[0], p.tone[1], p.tone[2], p.edge ?? 0], o * 12);
    const w = (p.scale / 64) * S;
    minX = Math.min(minX, p.x - w); maxX = Math.max(maxX, p.x + w); minY = Math.min(minY, p.y - w * 0.3); maxY = Math.max(maxY, p.y + w * aspectMax);
    o++;
  }
  const [cx, cy, cz] = toSphere((minX + maxX) / 2, (minY + maxY) / 2);
  let rad = 0;
  for (const [x, y] of [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]]) { const [a, b, c] = toSphere(x, y); rad = Math.max(rad, Math.hypot(a - cx, b - cy, c - cz)); }
  chunks.push({ key, c: [cx, cy, cz], r: rad + 0.005, o: o0, n: o - o0 });
}
const buf = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
for (const f of ['uv', 'info', 'prov', 'idx']) fs.rmSync(path.join(OUT, `layout-${f}.bin`), { force: true });
fs.rmSync(path.join(OUT, 'layout.bin'), { force: true });
fs.writeFileSync(path.join(OUT, 'layout-pos.bin'), buf(pos));
fs.writeFileSync(path.join(OUT, 'layout-meta.bin'), buf(meta8));
const hash = crypto.createHash('sha1');
for (const p of provs) hash.update(`${p.id}:${p.area.toFixed(9)};`);
fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify({
  version: 2, piece: S, counts: { inst: N, provinces: provs.length }, cells: atlas.cells, atlas: atlas.size, chunks, provinceHash: hash.digest('hex'),
}));
log('wrote', ((pos.byteLength + meta8.byteLength) / 1e6).toFixed(1), 'MB;', N, 'pieces in', chunks.length, 'chunks');
