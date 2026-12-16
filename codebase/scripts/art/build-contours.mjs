/**
 * Bakes the stepped-terrain outlines:  node --max-old-space-size=8192 scripts/art/build-contours.mjs
 *   public/data/map/contours.json   per step: where its vertices and triangles sit in the .bin
 *   public/data/map/rivers_paper.bin   [points, importance, headwater, x,y …] per river, source first
 *   public/data/map/contours.bin    vertices (Uint16 x,y over the equirectangular grid) and triangle indices
 *
 * DEM → downsample + light gaussian → per-terrain step field → marching squares per step →
 * drop specks → Ramer-Douglas-Peucker → triangulate. Deterministic.
 * The method follows the common terrain-layering pipeline; the code is our own. See CONTOUR in src/config/mapArt.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import earcut from 'earcut';
import { CONTOUR } from '../../src/config/mapArt.ts';
import { invEqualEarth } from '../../src/map/art/eqearth.ts';

const DATA = path.resolve(import.meta.dirname, '../../public/data');
const { w: W, h: H } = CONTOUR.grid;
const N = W * H;
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

// ---- province id raster (same projection the shader samples) -----------------------------------
const f32 = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const u32 = (f) => { const b = fs.readFileSync(f); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const world = JSON.parse(fs.readFileSync(path.join(DATA, 'world.json'), 'utf8'));
const classOf = new Map(world.provinces.map((p) => [p.id, p.data?.terrain]));
const ids = new Int32Array(N);
{
  const fill = f32(path.join(DATA, 'map/fill.bin')), fid = f32(path.join(DATA, 'map/fill_id.bin')), idx = u32(path.join(DATA, 'map/fill_idx.bin'));
  const nv = fill.length / 2, vx = new Float32Array(nv), vy = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const [lng, lat] = invEqualEarth(fill[i * 2], fill[i * 2 + 1]);
    vx[i] = ((lng / Math.PI + 1) / 2) * W; vy[i] = (0.5 - lat / Math.PI) * H;
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const minx = Math.min(vx[a], vx[b], vx[c]), maxx = Math.max(vx[a], vx[b], vx[c]);
    if (maxx - minx > W / 2) continue;
    const den = (vy[b] - vy[c]) * (vx[a] - vx[c]) + (vx[c] - vx[b]) * (vy[a] - vy[c]);
    if (Math.abs(den) < 1e-12) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(vy[a], vy[b], vy[c]) - 0.5)); y <= Math.min(H - 1, Math.floor(Math.max(vy[a], vy[b], vy[c]) - 0.5)); y++) {
      for (let x = Math.max(0, Math.ceil(minx - 0.5)); x <= Math.min(W - 1, Math.floor(maxx - 0.5)); x++) {
        const l1 = ((vy[b] - vy[c]) * (x + 0.5 - vx[c]) + (vx[c] - vx[b]) * (y + 0.5 - vy[c])) / den;
        const l2 = ((vy[c] - vy[a]) * (x + 0.5 - vx[c]) + (vx[a] - vx[c]) * (y + 0.5 - vy[c])) / den;
        if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) ids[y * W + x] = fid[a] | 0;
      }
    }
  }
  log('provinces rasterised');
}

// ---- heights -------------------------------------------------------------------------------------
function blur(src, sigma) {
  const r = Math.ceil(sigma * 2.5), ker = [];
  let ks = 0;
  for (let k = -r; k <= r; k++) { const v = Math.exp(-(k * k) / (2 * sigma * sigma)); ker.push(v); ks += v; }
  const tmp = new Float32Array(N), out = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) a += src[y * W + ((x + k + W) % W)] * ker[k + r]; tmp[y * W + x] = a / ks; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) a += tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x] * ker[k + r]; out[y * W + x] = a / ks; }
  return out;
}
let dem = new Float32Array(N);
{
  const d = jpeg.decode(fs.readFileSync(path.join(DATA, 'map/elevation.jpg')), { useTArray: true, maxMemoryUsageInMB: 3000 });
  const sx = d.width / W, sy = d.height / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { s += d.data[((y * sy + j) * d.width + (x * sx + i)) * 4]; n++; }
    dem[y * W + x] = s / n / 255;
  }
  dem = blur(dem, CONTOUR.smooth);
  log('heights');
}

// ---- step field: how many steps high each cell stands, held to what its terrain allows ----------
// ---- step field: elevation only, province by province -------------------------------------------
const own = new Float32Array(N);
for (let i = 0; i < N; i++) own[i] = CONTOUR.steps[classOf.get(ids[i])] ?? 0;

// each province's own low and high ground (5th and 95th percentile), softened so neighbours meet without a cliff
let low = new Float32Array(N), high = new Float32Array(N);
{
  const cells = new Map();
  for (let i = 0; i < N; i++) if (own[i]) { let a = cells.get(ids[i]); if (!a) cells.set(ids[i], (a = [])); a.push(dem[i]); }
  const span = new Map();
  for (const [id, a] of cells) { a.sort((x, y) => x - y); span.set(id, [a[(a.length * 0.05) | 0], a[(a.length * 0.95) | 0]]); }
  for (let i = 0; i < N; i++) { const s = own[i] ? span.get(ids[i]) : null; low[i] = s ? s[0] : dem[i]; high[i] = s ? s[1] : dem[i]; }
  low = blur(low, 3); high = blur(high, 3);
}
// how far inside its own ground a cell is, measured from any flat or lower neighbour
const dist = new Float32Array(N).fill(1e9);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x;
  if (!own[i]) { dist[i] = 0; continue; }
  for (const j of [y * W + ((x + 1) % W), y * W + ((x + W - 1) % W), y ? i - W : i, y < H - 1 ? i + W : i]) if (own[j] < own[i]) dist[i] = 1;
}
for (let pass = 0; pass < 2; pass++) {
  for (let i = W + 1; i < N; i++) dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - W] + 1, dist[i - W - 1] + 1.414, dist[i - W + 1] + 1.414);
  for (let i = N - W - 2; i >= 0; i--) dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + W] + 1, dist[i + W + 1] + 1.414, dist[i + W - 1] + 1.414);
}
const mean = blur(dem, CONTOUR.local);
const dev = new Float32Array(N);
for (let i = 0; i < N; i++) dev[i] = (dem[i] - mean[i]) ** 2;
const spread = blur(dev, CONTOUR.local);
let field = new Float32Array(N);
for (let i = 0; i < N; i++) {
  if (!own[i]) continue;
  const rel = Math.max(0, Math.min(1, 0.5 + (dem[i] - mean[i]) / (3 * Math.sqrt(spread[i]) + 0.008)));
  const inProvince = Math.max(0, Math.min(1, (dem[i] - low[i]) / Math.max(CONTOUR.minRange, high[i] - low[i])));
  const t = Math.min(1, dist[i] / CONTOUR.fade);
  field[i] = own[i] * t * (2 - t) * (rel * (1 - CONTOUR.ownShare) + inProvince * CONTOUR.ownShare) * 1.15;
}
field = blur(field, CONTOUR.round);
for (let i = 0; i < N; i++) if (!own[i]) field[i] = 0; // flat terrain stays flat to the border
log('step field');

// ---- marching squares, one threshold at a time ---------------------------------------------------
function rings(t) {
  const v = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : field[y * W + x]) - t;
  // an edge of the padded grid: horizontal (d 0) or vertical (d 1) from node (x, y)
  const key = (x, y, d) => (((y + 1) * (W + 2) + (x + 1)) * 2 + d);
  const next = new Map(), pt = new Map();
  const point = (x, y, d) => {
    const k = key(x, y, d);
    if (!pt.has(k)) {
      const a = v(x, y), b = d ? v(x, y + 1) : v(x + 1, y), f = Math.max(0.02, Math.min(0.98, a / (a - b)));
      pt.set(k, d ? [x + 0.5, y + f + 0.5] : [x + f + 0.5, y + 0.5]);
    }
    return k;
  };
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
    const a = v(x, y) >= 0, b = v(x + 1, y) >= 0, c = v(x + 1, y + 1) >= 0, d = v(x, y + 1) >= 0;
    const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const T = () => point(x, y, 0), R = () => point(x + 1, y, 1), B = () => point(x, y + 1, 0), Lf = () => point(x, y, 1);
    const seg = (p, q) => next.set(p, q);
    const centre = v(x, y) + v(x + 1, y) + v(x + 1, y + 1) + v(x, y + 1) >= 0;
    switch (code) {
      case 1: seg(T(), Lf()); break;
      case 2: seg(R(), T()); break;
      case 3: seg(R(), Lf()); break;
      case 4: seg(B(), R()); break;
      case 5: if (centre) { seg(T(), R()); seg(B(), Lf()); } else { seg(T(), Lf()); seg(B(), R()); } break;
      case 6: seg(B(), T()); break;
      case 7: seg(B(), Lf()); break;
      case 8: seg(Lf(), B()); break;
      case 9: seg(T(), B()); break;
      case 10: if (centre) { seg(R(), B()); seg(Lf(), T()); } else { seg(R(), T()); seg(Lf(), B()); } break;
      case 11: seg(R(), B()); break;
      case 12: seg(Lf(), R()); break;
      case 13: seg(T(), R()); break;
      case 14: seg(Lf(), T()); break;
    }
  }
  const out = [], seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const ring = [];
    for (let k = start; k !== undefined && !seen.has(k); k = next.get(k)) { seen.add(k); ring.push(pt.get(k)); }
    if (ring.length > 2) out.push(ring);
  }
  return out;
}

const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
function rdp(ring, eps) {
  // a closed ring: split at the point farthest from the first, then simplify both halves
  let far = 0, fd = -1;
  for (let i = 1; i < ring.length; i++) { const d = (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const pts = [...ring, ring[0]], keep = new Uint8Array(pts.length);
  keep[0] = keep[far] = keep[pts.length - 1] = 1;
  const stack = [[0, far], [far, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy) || 1;
    let at = -1, max = eps;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dx * (pts[i][1] - ay) - dy * (pts[i][0] - ax)) / len; if (d > max) { max = d; at = i; } }
    if (at >= 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.slice(0, -1).filter((_, i) => keep[i]);
}
const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

// ---- per step: tidy, nest holes, triangulate ------------------------------------------------------
const verts = [], tris = [], levels = [];
let nv = 0, ni = 0;
const STEPS = Math.ceil(Math.max(...Object.values(CONTOUR.steps)));
for (let n = 1; n <= STEPS; n++) {
  const all = rings(n - 0.5)
    .map((r) => ({ r, a: area(r) }))
    // no specks and no slivers
    .filter((o) => Math.abs(o.a) >= CONTOUR.minArea && Math.abs(o.a) / o.r.reduce((s, p, i) => s + Math.hypot(p[0] - o.r[(i + 1) % o.r.length][0], p[1] - o.r[(i + 1) % o.r.length][1]), 0) >= CONTOUR.minWidth)
    .map((o) => ({ ...o, r: rdp(o.r, CONTOUR.simplify) }))
    .filter((o) => o.r.length > 3);
  for (const o of all) {
    o.x0 = Math.min(...o.r.map((p) => p[0])); o.x1 = Math.max(...o.r.map((p) => p[0]));
    o.y0 = Math.min(...o.r.map((p) => p[1])); o.y1 = Math.max(...o.r.map((p) => p[1]));
  }
  const outers = all.filter((o) => o.a > 0).sort((p, q) => p.a - q.a), holes = all.filter((o) => o.a < 0);
  for (const o of outers) o.holes = [];
  for (const h of holes) {
    const home = outers.find((o) => o.a > -h.a && h.x0 >= o.x0 - 1 && h.x1 <= o.x1 + 1 && h.y0 >= o.y0 - 1 && h.y1 <= o.y1 + 1 && inside(h.r[0], o.r));
    home?.holes.push(h.r);
  }
  const start = ni;
  for (const o of outers) {
    const flat = [], at = [];
    for (const p of o.r) flat.push(p[0], p[1]);
    for (const h of o.holes) { at.push(flat.length / 2); for (const p of h) flat.push(p[0], p[1]); }
    const t = earcut(flat, at);
    for (let i = 0; i < flat.length; i += 2) verts.push(Math.round((flat[i] / W) * 65535), Math.round((flat[i + 1] / H) * 65535));
    for (const i of t) tris.push(nv + i);
    nv += flat.length / 2; ni += t.length;
  }
  levels.push({ start, count: ni - start });
  log(`step ${n}: ${outers.length} patches, ${holes.length} holes, ${(ni - start) / 3} triangles`);
}
const v = Uint16Array.from(verts), t = Uint32Array.from(tris);
fs.writeFileSync(path.join(DATA, 'map/contours.bin'), Buffer.concat([Buffer.from(v.buffer), Buffer.from(t.buffer)]));
fs.writeFileSync(path.join(DATA, 'map/contours.json'), JSON.stringify({ vertices: nv, indices: ni, levels }));
log('wrote', ((v.byteLength + t.byteLength) / 1e6).toFixed(1), 'MB');

// ---- rivers: the same straight-run treatment -------------------------------------------------------
{
  const R = CONTOUR.river, s = f32(path.join(DATA, 'map/rivers2.bin')), lines = [];
  for (let i = 0; i + 2 <= s.length;) {
    const n = Math.round(s[i]), imp = s[i + 1];
    if (n < 2) break;
    const pts = [];
    for (let k = 0; k < n; k++) { const [lng, lat] = invEqualEarth(s[i + 2 + k * 2], s[i + 3 + k * 2]); pts.push([((lng / Math.PI + 1) / 2) * W, (0.5 - lat / Math.PI) * H]); }
    i += 2 + n * 2;
    if (imp >= R.minImportance) lines.push({ imp, pts });
  }
  const height = ([x, y]) => dem[Math.min(H - 1, Math.max(0, y | 0)) * W + (((x | 0) % W) + W) % W];
  for (const l of lines) if (height(l.pts[0]) < height(l.pts[l.pts.length - 1])) l.pts.reverse();
  const near = new Map(), key = (x, y) => (x >> 2) + ':' + (y >> 2);
  lines.forEach((l, k) => l.pts.forEach(([x, y]) => { const c = key(x, y); (near.get(c) ?? near.set(c, new Set()).get(c)).add(k); }));
  const meets = ([x, y], self) => [-4, 0, 4].some((dx) => [-4, 0, 4].some((dy) => [...(near.get(key(x + dx, y + dy)) ?? [])].some((k) => k !== self)));
  const open = (pts, eps) => {
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, c] = stack.pop();
      const [ax, ay] = pts[a], dx = pts[c][0] - ax, dy = pts[c][1] - ay, len = Math.hypot(dx, dy) || 1;
      let at = -1, max = eps;
      for (let i = a + 1; i < c; i++) { const d = Math.abs(dx * (pts[i][1] - ay) - dy * (pts[i][0] - ax)) / len; if (d > max) { max = d; at = i; } }
      if (at >= 0) { keep[at] = 1; stack.push([a, at], [at, c]); }
    }
    return pts.filter((_, i) => keep[i]);
  };
  const out = [];
  let heads = 0;
  lines.forEach((l, k) => {
    const head = meets(l.pts[0], k) ? 0 : 1, pts = open(l.pts, R.simplify);
    heads += head;
    out.push(pts.length, l.imp, head);
    for (const [x, y] of pts) out.push(x / W, y / H);
  });
  fs.writeFileSync(path.join(DATA, 'map/rivers_paper.bin'), Buffer.from(Float32Array.from(out).buffer));
  const q = lines.map((l) => l.imp).sort((a, b) => a - b);
  log(`rivers: ${lines.length} lines, ${heads} headwaters, importance median ${q[q.length >> 1]} p90 ${q[(q.length * 0.9) | 0]}`);
}
