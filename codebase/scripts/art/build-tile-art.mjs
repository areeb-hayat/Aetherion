/**
 * Bakes the tile map art:  node --max-old-space-size=8192 scripts/art/build-tile-art.mjs
 *   public/assets/tiles/atlas.png    painted tiles + modern/ruined city repaints, packed
 *   public/assets/tiles/layout.json  cell table, chunks, thresholds, a hash of the province set
 *   public/assets/tiles/layout.bin   baked, polygon-clipped pieces (vertices + indices)
 *
 * The layout is decided once, here, with a seeded RNG mixed with each province's own
 * geometry (never its id), so re-running after the province ids change (the merge) lays
 * out the new provinces and leaves an unchanged province exactly as it was. Runtime has
 * no randomness at all. See src/config/mapArt.ts for every tunable.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import earcut from 'earcut';
import { PNG } from 'pngjs';
import polygonClipping from 'polygon-clipping';
import { buildAtlas } from './atlas.mjs';
import { RECIPES, WASTE, FOREST_TILES, TALL_TILES, CITY, VOLCANOES, LAYOUT, DESIGN, FEATURES } from '../../src/config/mapArt.ts';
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
const cities = JSON.parse(fs.readFileSync(path.join(DATA, 'map/cities.json'), 'utf8'));
const fill = f32(path.join(DATA, 'map/fill.bin'));
const fillId = f32(path.join(DATA, 'map/fill_id.bin'));
const fillIdx = u32(path.join(DATA, 'map/fill_idx.bin'));
const tokens = fs.readFileSync(path.join(ROOT, 'src/config/tokens.ts'), 'utf8');
const MAJOR_MIN = +/majorMinPop:\s*([\d_]+)/.exec(tokens)[1].replace(/_/g, '');
const TOWN_MIN = +/townMinPop:\s*([\d_]+)/.exec(tokens)[1].replace(/_/g, '');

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

const terrainOf = new Map(world.provinces.map((p) => [p.id, p.data?.terrain ?? null]));
const cityClass = new Map(); // province → 0|1|2
for (const c of cities) {
  if (!c.province) continue;
  const k = c.cap || c.pop >= MAJOR_MIN ? 2 : c.pop >= TOWN_MIN ? 1 : 0;
  if (k > (cityClass.get(c.province) ?? 0)) cityClass.set(c.province, k);
}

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

/** Push every vertex of a ring (interior on its left) outward by d, along the mitred normal. */
function grow(r, d) {
  const n = r.length;
  return r.map((p, i) => {
    const a = r[(i + n - 1) % n], b = r[(i + 1) % n];
    let n1x = p[1] - a[1], n1y = -(p[0] - a[0]), n2x = b[1] - p[1], n2y = -(b[0] - p[0]);
    const l1 = Math.hypot(n1x, n1y) || 1, l2 = Math.hypot(n2x, n2y) || 1;
    n1x /= l1; n1y /= l1; n2x /= l2; n2y /= l2;
    let mx = n1x + n2x, my = n1y + n2y;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-9) return p;
    mx /= ml; my /= ml;
    const k = Math.min(2, 1 / Math.max(0.5, mx * n1x + my * n1y));
    return [p[0] + mx * d * k, p[1] + my * d * k];
  });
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
const featuresAt = new Map(); // province id → [[x, y, tile]]
for (const [lng, lat, tile] of FEATURES) {
  const [x, y] = equalEarth((lng * Math.PI) / 180, (lat * Math.PI) / 180);
  for (const p of provs) {
    if (x < p.bbox[0] || x > p.bbox[2] || y < p.bbox[1] || y > p.bbox[3]) continue;
    if (inRings(x, y, p.rings)) { (featuresAt.get(p.id) ?? featuresAt.set(p.id, []).get(p.id)).push([x, y, tile]); break; }
  }
}

// ---- pieces ----------------------------------------------------------------
const STAND = new Set([...TALL_TILES, 'hills', 'highlands', 'hillsMine', 'woodlands', 'forestForester', 'cityVillage', 'cityCompound', 'volcanoActive']);
const pieces = []; // {chunk, key, x[], y[], u[], v[], idx[], prov, cn, cw, shade, flag}
let clipFail = 0;
const CH = LAYOUT.chunk;
const chunkOf = (cx, cy) => `${Math.floor(cx / CH)},${Math.floor(cy / CH)}`;

function emit(prov, geom, quad, cn, cw, kind, rng) {
  // quad: {cx, base, w, h, flip}
  const hw = quad.w / 2, hh = quad.h / 2;
  const x0 = quad.cx - hw, x1 = quad.cx + hw, y0 = quad.base, y1 = quad.base + quad.h;
  const rot = quad.rot || 0, ccx = quad.cx, ccy = quad.base + hh, cr = Math.cos(rot), sr = Math.sin(rot);
  const corner = (lx, ly) => [ccx + lx * cr - ly * sr, ccy + lx * sr + ly * cr];
  let res;
  // Tall tiles keep their 3D: only the ground square is clipped to the province; the painted
  // relief above it (peaks, roofs, trees) stands free over the border, as in the pack.
  const stand = quad.tall && !rot && quad.h > quad.w * 1.2;
  const yTop = y0 + quad.w; // top of the ground square
  try {
    res = polygonClipping.intersection(stand ? [[[x0, y0], [x1, y0], [x1, yTop], [x0, yTop], [x0, y0]]] : [[corner(-hw, -hh), corner(hw, -hh), corner(hw, hh), corner(-hw, hh), corner(-hw, -hh)]], geom);
  } catch { clipFail++; return; }
  if (stand) res.push([[[x0, yTop], [x1, yTop], [x1, y1], [x0, y1], [x0, yTop]]]);
  if (!res.length) return;
  const piece = { chunk: chunkOf(prov.cx, prov.cy), key: quad.base, x: [], y: [], u: [], v: [], idx: [], prov: prov.id, cn, cw, shade: Math.floor(rng() * 255), kind, cx: prov.cx, cy: prov.cy };
  for (const poly of res) {
    const flat = []; const holes = [];
    poly.forEach((ring, ri) => {
      if (ri > 0) holes.push(flat.length / 2);
      const m = ring.length - 1; // closed: last repeats first
      for (let i = 0; i < m; i++) flat.push(ring[i][0], ring[i][1]);
    });
    const tri = earcut(flat, holes);
    if (!tri.length) continue;
    const base = piece.x.length;
    for (let i = 0; i < flat.length; i += 2) {
      const px = flat[i] - ccx, py = flat[i + 1] - ccy;
      const lx = px * cr + py * sr, ly = -px * sr + py * cr; // inverse rotation
      let u = (lx + hw) / quad.w; const v = (hh - ly) / quad.h;
      if (quad.flip) u = 1 - u;
      piece.x.push(flat[i]); piece.y.push(flat[i + 1]); piece.u.push(u); piece.v.push(v);
    }
    for (const t of tri) piece.idx.push(base + t);
  }
  if (piece.idx.length) pieces.push(piece);
}

function polyGeom(prov, rings) {
  // outers (CCW, positive area) and holes (CW). Assign each hole to the outer that contains it.
  const outers = [], holes = [];
  for (const r of rings) (signedArea(r) > 0 ? outers : holes).push(r);
  const polys = outers.map((r) => [r.concat([r[0]])]);
  for (const h of holes) {
    const o = outers.findIndex((r) => inRings(h[0][0], h[0][1], [r]));
    if (o >= 0) polys[o].push(h.concat([h[0]]));
  }
  return polys;
}

function poisson(rng, prov, rings, r, cap) {
  const [minX, minY, maxX, maxY] = prov.bbox;
  const out = [];
  const tries = Math.min(40000, cap * 40 + 200);
  const cell = r / Math.SQRT2, gw = Math.ceil((maxX - minX) / cell) + 1, gh = Math.ceil((maxY - minY) / cell) + 1;
  const grid = new Map();
  const near = (x, y) => {
    const gx = Math.floor((x - minX) / cell), gy = Math.floor((y - minY) / cell);
    for (let i = gx - 2; i <= gx + 2; i++) for (let j = gy - 2; j <= gy + 2; j++) {
      const q = grid.get(i * gh + j); if (q && Math.hypot(q[0] - x, q[1] - y) < r) return true;
    }
    return false;
  };
  const add = (x, y) => { out.push([x, y]); grid.set(Math.floor((x - minX) / cell) * gh + Math.floor((y - minY) / cell), [x, y]); };
  // small province: just the centroid, or the nearest interior point
  if (inRings(prov.cx, prov.cy, rings)) add(prov.cx, prov.cy);
  for (let t = 0; t < tries && out.length < cap; t++) {
    const x = minX + rng() * (maxX - minX), y = minY + rng() * (maxY - minY);
    if (!inRings(x, y, rings) || near(x, y)) continue;
    add(x, y);
  }
  if (!out.length) { // sliver: take any ring vertex pulled in
    const v = rings[0][0]; out.push([prov.cx * 0.5 + v[0] * 0.5, prov.cy * 0.5 + v[1] * 0.5]);
  }
  return out;
}

function waste(tile, rng) {
  if (TALL_TILES.has(tile) && !FOREST_TILES.has(tile)) return pick(rng, WASTE.tall);
  if (FOREST_TILES.has(tile)) return pick(rng, WASTE.forest);
  return pick(rng, WASTE.ground);
}

// The designed region a province falls in (config/mapArt DESIGN): its terrain class may be re-cast
// (Saharan dunes, red outback...) so the world reads as drawn, not as a data dump.
function designedTerrain(prov, T) {
  const [lng, lat] = invEqualEarth(prov.cx, prov.cy).map((v) => (v * 180) / Math.PI);
  for (const d of DESIGN) {
    if (lng < d.box[0] || lng > d.box[2] || lat < d.box[1] || lat > d.box[3]) continue;
    if (d.when.includes(T)) return d.use;
  }
  return T;
}
const hash2 = (i, j, k = 0) => { let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k + LAYOUT.seed, 83492791)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pickBy = (u, list) => { let tot = 0; for (const [, w] of list) tot += w; let r = u * tot; for (const [t, w] of list) { r -= w; if (r <= 0) return t; } return list[list.length - 1][0]; };

// ONE fixed tile size and a plain square lattice over the whole map (a designed board, not a scatter):
// tile size never depends on the province, nothing is stretched to fit one. Neighbouring cells share a
// patch pick (PATCH x PATCH cells) so the ground reads in calm, coherent drifts rather than noise.
function layoutProvince(prov) {
  const T0 = terrainOf.get(prov.id);
  const T = designedTerrain(prov, T0);
  const recipe = RECIPES[T];
  if (!recipe) return;
  const rng = mulberry32((LAYOUT.seed ^ (Math.floor(prov.cx * 1e5) * 73856093) ^ (Math.floor(prov.cy * 1e5) * 19349663)) >>> 0);
  const s = LAYOUT.tile;
  const step = s * LAYOUT.step;
  const tol = LAYOUT.simplify * s;
  const rings = prov.rings.map((r) => grow(simplify(r, tol), tol * 1.3)); // a hair outward: neighbours overlap under the border line, never leave a gap
  const geom = polyGeom(prov, rings);
  const isle = prov.coastShare > 0.995 && prov.area < LAYOUT.isleMaxArea;
  const [minX, minY, maxX, maxY] = prov.bbox;
  const pts = [];
  for (let i = Math.floor(minX / step); i <= Math.ceil(maxX / step); i++) for (let j = Math.floor(minY / step); j <= Math.ceil(maxY / step); j++) {
    const x = (i + 0.5) * step, y = (j + 0.5) * step;
    if (x < minX || x > maxX || y < minY || y > maxY || !inRings(x, y, rings)) continue;
    pts.push([x, y, i, j]);
  }
  if (!pts.length && inRings(prov.cx, prov.cy, rings)) pts.push([prov.cx, prov.cy, Math.floor(prov.cx / step), Math.floor(prov.cy / step)]);
  if (!pts.length) { const v = rings[0][0]; pts.push([prov.cx * 0.5 + v[0] * 0.5, prov.cy * 0.5 + v[1] * 0.5, Math.floor(prov.cx / step), Math.floor(prov.cy / step)]); }
  // Coverage guarantee: wherever the polygon is still bare (edges, slivers), drop one more tile (off the lattice).
  {
    const g = s * 0.3, half = s * 0.4;
    const gw = Math.ceil((maxX - minX) / g) + 1, gh = Math.ceil((maxY - minY) / g) + 1;
    if (gw * gh <= 400000) {
      const cov = new Uint8Array(gw * gh);
      const mark = (x, y) => {
        for (let gx = Math.max(0, Math.floor((x - half - minX) / g)); gx <= Math.min(gw - 1, Math.floor((x + half - minX) / g)); gx++)
          for (let gy = Math.max(0, Math.floor((y - half - minY) / g)); gy <= Math.min(gh - 1, Math.floor((y + half - minY) / g)); gy++) cov[gx * gh + gy] = 1;
      };
      for (const [x, y] of pts) mark(x, y);
      const probes = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];
      for (let gx = 0; gx < gw; gx++) for (let gy = 0; gy < gh; gy++) {
        if (cov[gx * gh + gy]) continue;
        let hit = null;
        for (const [a, b] of probes) { const x = minX + (gx + a) * g, y = minY + (gy + b) * g; if (inRings(x, y, rings)) { hit = [x, y]; break; } }
        if (hit && pts.length < LAYOUT.maxPieces) { pts.push([hit[0], hit[1], Math.floor(hit[0] / step), Math.floor(hit[1] / step)]); mark(hit[0], hit[1]); }
      }
    }
  }
  const place = (cx, cy, size, tile, cw, k, flip, extraBase) => {
    const asp = cellAspect(tile);
    const w = size, h = size * asp;
    const base = extraBase ?? cy - size / 2;
    emit(prov, geom, { cx, base, w, h, flip, tall: STAND.has(tile) }, cellIx[tile], cw == null ? 255 : cellIx[cw], k, rng);
  };
  const vol = volcanoAt.get(prov.id);
  for (const [px, py, i, j] of pts) {
    // the patch decides the ground, a quarter of cells take a neighbouring pick: calm drifts, no confetti
    const patch = LAYOUT.patch;
    const u = hash2(Math.floor(i / patch), Math.floor(j / patch));
    let tile = isle ? 'islandCore' : pickBy(hash2(i, j, 7) < LAYOUT.mix ? hash2(i, j, 3) : u, recipe.ground);
    if (isle && hash2(i, j, 5) < 0.4) tile = 'sandPalms';
    // a tiny offset so the lattice never reads as a ruler line, never more than a tenth of a tile
    const ox = (hash2(i, j, 11) - 0.5) * s * LAYOUT.wobble, oy = (hash2(i, j, 13) - 0.5) * s * LAYOUT.wobble;
    place(px + ox, py + oy, s, tile, waste(tile, rng), 0, hash2(i, j, 17) < 0.5);
    if (hash2(i, j, 19) < WASTE.burnedTree[0] * 0.25) {
      const ex0 = px + (rng() - 0.5) * s * 0.7, ey0 = py + (rng() - 0.5) * s * 0.6;
      const w = s * WASTE.burnedTree[1];
      emit(prov, geom, { cx: ex0, base: ey0, w, h: w * cellAspect('burnedTree'), flip: rng() < 0.5 }, 255, cellIx.burnedTree, 3, rng);
    }
  }
  for (const [fx, fy, ftile] of featuresAt.get(prov.id) ?? []) place(fx, fy, s, ftile, ftile, 1, false);
  if (vol) {
    const [vx, vy] = vol;
    place(vx, vy, s * 1.5, 'volcanoActive', 'volcanoActive', 1, false);
    for (let k = 0; k < 2; k++) place(vx + (rng() - 0.5) * s * 1.2, vy - s * 0.4 - rng() * s * 0.2, s * 0.5, 'lavaCone', 'lavaCone', 1, rng() < 0.5, vy - s * 0.5);
  }
}

function perimeter(r) { let p = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; p += Math.hypot(a[0] - b[0], a[1] - b[1]); } return p; }

// ---- shore strips ------------------------------------------------------------
// Strips are long quads along a coastline: sand on the land side, shallows on the water side.
// prov field carries 0 (plain coast) or 1 (river mouth tile) — strips need no province id.
const strips = []; // {chunk, x[4], y[4], prov, ux, uy, len, cx, cy}
const SH = LAYOUT.shore;
function walk(pts, chunk, reverse) {
  if (reverse) pts = pts.slice().reverse();
  let carry = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 1e-9) continue;
    let d = carry;
    for (; d < l; d += SH.step) {
      const px = a[0] + (dx / l) * d, py = a[1] + (dy / l) * d;
      const ux = dx / l, uy = dy / l; // along
      const nx = uy, ny = -ux; // water side (right of travel)
      const halfL = SH.step * 0.62, th = SH.width;
      const lx = px - ux * halfL, ly = py - uy * halfL, rx = px + ux * halfL, ry = py + uy * halfL;
      strips.push({
        chunk,
        x: [lx - nx * th * 0.8, rx - nx * th * 0.8, rx + nx * th * 0.2, lx + nx * th * 0.2],
        y: [ly - ny * th * 0.8, ry - ny * th * 0.8, ry + ny * th * 0.2, ly + ny * th * 0.2],
        prov: 0, ux, uy, len: halfL * 2, cx: px, cy: py, nx, ny,
      });
    }
    carry = d - l;
  }
}
function shore() {
  for (const prov of provs) for (const run of prov.runs) if (run.pts.length >= 2) walk(run.pts, chunkOf(prov.cx, prov.cy), false);
  // lakes: rings of the lake polygons, walked so the water is on the strip's water side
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
      walk(pts, chunkOf(cx / pts.length, cy / pts.length), true); // CCW ring: water left → walk reversed so it is on the right
      lakeRings++;
    }
  }
  log('lake rings', lakeRings);
  // river mouths: where a river ends at a coast strip, swap in the strip with the outlet
  const grid = new Map();
  const gk = (x, y) => Math.floor(x / 0.02) * 100003 + Math.floor(y / 0.02);
  strips.forEach((st, i) => { const k = gk(st.cx, st.cy); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); });
  const used = new Set();
  let mouths = 0;
  for (const r of rivers) {
    if (r.imp < 0.4) continue;
    for (const end of [r.pts[0], r.pts[r.pts.length - 1]]) {
      let best = -1, bd = SH.step * 1.5;
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        for (const i of grid.get(gk(end[0] + gx * 0.02, end[1] + gy * 0.02)) ?? []) {
          const st = strips[i]; const d = Math.hypot(st.cx - end[0], st.cy - end[1]);
          if (d < bd && !used.has(i)) { bd = d; best = i; }
        }
      }
      if (best < 0) continue;
      used.add(best); mouths++;
      const st = strips[best];
      // slide the strip along the coast so its drawn outlet lands on the river's end
      const outX = st.cx + (OUTLET_U - 0.5) * st.len * st.ux, outY = st.cy + (OUTLET_U - 0.5) * st.len * st.uy;
      const sh = (end[0] - outX) * st.ux + (end[1] - outY) * st.uy;
      for (let k = 0; k < 4; k++) { st.x[k] += st.ux * sh; st.y[k] += st.uy * sh; }
      st.prov = 1;
    }
  }
  log('river mouths', mouths);
}

// ---- run ------------------------------------------------------------------------
log('layout…');
let done = 0;
for (const prov of provs) {
  layoutProvince(prov);
  if (++done % 4000 === 0) log(`  ${done}/${provs.length} provinces, ${pieces.length} pieces`);
}
shore();
log('pieces', pieces.length, 'strips', strips.length, 'clip failures', clipFail);

// ---- write --------------------------------------------------------------------------
const chunkMap = new Map();
for (const p of pieces) { if (!chunkMap.has(p.chunk)) chunkMap.set(p.chunk, { pieces: [], strips: [] }); chunkMap.get(p.chunk).pieces.push(p); }
for (const s of strips) { if (!chunkMap.has(s.chunk)) chunkMap.set(s.chunk, { pieces: [], strips: [] }); chunkMap.get(s.chunk).strips.push(s); }
const keys = [...chunkMap.keys()].sort();

// vertex count
let nV = 0, nI = 0, nSV = 0, nSI = 0;
for (const c of chunkMap.values()) {
  for (const p of c.pieces) { nV += p.x.length; nI += p.idx.length; }
  nSV += c.strips.length * 4; nSI += c.strips.length * 6;
}
const pos = new Float32Array(nV * 2), uv = new Uint16Array(nV * 2), info = new Uint8Array(nV * 4), prov = new Float32Array(nV), idx = new Uint32Array(nI);
const spos = new Float32Array(nSV * 2), suv = new Uint16Array(nSV * 2), sprov = new Float32Array(nSV), sidx = new Uint32Array(nSI);
const chunks = [];
let vo = 0, io = 0, svo = 0, sio = 0;
const q16 = (v) => Math.max(0, Math.min(65535, Math.round(v * 65535)));
for (const key of keys) {
  const { pieces: ps, strips: ss } = chunkMap.get(key);
  // north first, so southern pieces paint over northern ones; city buildings and bridges paint last, never buried under a mountain
  const late = (p) => (p.kind === 2 || p.cn === cellIx.bridgeEW ? 1 : 0);
  ps.sort((a, b) => late(a) - late(b) || b.key - a.key);
  const v0 = vo, i0 = io, sv0 = svo, si0 = sio;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of ps) {
    const base = vo;
    for (let k = 0; k < p.x.length; k++) {
      pos[vo * 2] = p.x[k]; pos[vo * 2 + 1] = p.y[k];
      uv[vo * 2] = q16(p.u[k]); uv[vo * 2 + 1] = q16(p.v[k]);
      info[vo * 4] = p.cn; info[vo * 4 + 1] = p.cw; info[vo * 4 + 2] = p.shade; info[vo * 4 + 3] = p.kind;
      prov[vo] = p.prov;
      minX = Math.min(minX, p.x[k]); maxX = Math.max(maxX, p.x[k]); minY = Math.min(minY, p.y[k]); maxY = Math.max(maxY, p.y[k]);
      vo++;
    }
    for (const t of p.idx) idx[io++] = base + t - v0;
  }
  for (const s of ss) {
    const base = svo;
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let k = 0; k < 4; k++) {
      spos[svo * 2] = s.x[k]; spos[svo * 2 + 1] = s.y[k];
      suv[svo * 2] = q16(uvs[k][0]); suv[svo * 2 + 1] = q16(uvs[k][1]);
      sprov[svo] = s.prov;
      minX = Math.min(minX, s.x[k]); maxX = Math.max(maxX, s.x[k]); minY = Math.min(minY, s.y[k]); maxY = Math.max(maxY, s.y[k]);
      svo++;
    }
    for (const t of [0, 1, 2, 0, 2, 3]) sidx[sio++] = base + t - sv0;
  }
  const [cx, cy, cz] = toSphere((minX + maxX) / 2, (minY + maxY) / 2);
  let rad = 0;
  for (const [x, y] of [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]]) {
    const [a, b, c] = toSphere(x, y); rad = Math.max(rad, Math.hypot(a - cx, b - cy, c - cz));
  }
  chunks.push({ key, c: [cx, cy, cz], r: rad + 0.01, v: [v0, vo - v0], i: [i0, io - i0], sv: [sv0, svo - sv0], si: [si0, sio - si0] });
}

// layout.bin: pos | uv | info | prov | idx | spos | suv | sprov | sidx (each 4-byte aligned)
const parts = [pos, uv, info, prov, idx, spos, suv, sprov, sidx].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength));
fs.writeFileSync(path.join(OUT, 'layout.bin'), Buffer.concat(parts));
const hash = crypto.createHash('sha1');
for (const p of provs) hash.update(`${p.id}:${p.area.toFixed(9)};`);
const meta = {
  version: 1,
  counts: { verts: nV, idx: nI, sverts: nSV, sidx: nSI, pieces: pieces.length, strips: strips.length, provinces: provs.length },
  cells: atlas.cells,
  atlas: atlas.size,
  chunks,
  /** The city thresholds the layout was baked with: the check fails if tokens.ts moves them. */
  majorMinPop: MAJOR_MIN,
  townMinPop: TOWN_MIN,
  provinceHash: hash.digest('hex'),
  /** city class per province (0 none, 1 town, 2 major) so the runtime need not re-derive it */
  cityProvinces: Object.fromEntries([...cityClass]),
};
fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify(meta));
log('wrote', (fs.statSync(path.join(OUT, 'layout.bin')).size / 1e6).toFixed(1), 'MB bin;', nV, 'verts');
