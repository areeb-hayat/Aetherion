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

// ---- zone id raster: every step is bound to the ZONE it stands in (owner, 2026-12-18) -------------------------
// Zones nest inside provinces, so no step then crosses a zone border or a province border. Same equirectangular
// grid as the province raster; scanline even-odd fill of each zone's rings (zones_poly.bin, Equal-Earth XY).
const zdata = JSON.parse(fs.readFileSync(path.join(DATA, 'map/zones.json'), 'utf8')).zones;
const zid = new Int32Array(N);
for (let i = 0; i < N; i++) zid[i] = ids[i] > 0 ? ids[i] * 16 + 15 : 0; // fallback where a zone is skipped (antimeridian)
const zterrain = new Map(zdata.map((z) => [z.id, z.t]));
// every grid cell a zone border passes through, even where the zone is too small to own a cell of its own
const zb = new Uint8Array(N);
const zoneRings = new Map();
{
  const zp = f32(path.join(DATA, 'map/zones_poly.bin'));
  for (const z of zdata) {
    const rs = [];
    let o = z.po, wrapped = false;
    for (const n of z.pr) {
      const ring = [];
      for (let k = 0; k < n; k++) { const [lng, lat] = invEqualEarth(zp[o + k * 2], zp[o + k * 2 + 1]); ring.push([((lng / Math.PI + 1) / 2) * W, (0.5 - lat / Math.PI) * H]); }
      o += n * 2;
      for (let k = 0; k < n; k++) if (Math.abs(ring[k][0] - ring[(k + 1) % n][0]) > W / 2) wrapped = true;
      rs.push(ring);
    }
    zoneRings.set(z.id, { rs, wrapped });
    if (wrapped) continue;
    for (const r of rs) for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
      const [px, py] = r[b], [qx, qy] = r[a];
      const steps = Math.max(1, Math.ceil(Math.hypot(qx - px, qy - py) * 2));
      for (let s = 0; s <= steps; s++) { const x = Math.floor(px + ((qx - px) * s) / steps), y = Math.floor(py + ((qy - py) * s) / steps); if (x >= 0 && x < W && y >= 0 && y < H) zb[y * W + x] = 1; }
    }
    let y0 = H, y1 = -1;
    for (const r of rs) for (const p of r) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.max(0, Math.ceil(y0 - 0.5)); y <= Math.min(H - 1, Math.floor(y1 - 0.5)); y++) {
      const yy = y + 0.5, xs = [];
      for (const r of rs) for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
        const p = r[a], q = r[b];
        if (p[1] > yy !== q[1] > yy) xs.push(p[0] + ((yy - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.floor(xs[k + 1] - 0.5)); x++) zid[y * W + x] = z.id;
    }
  }
  log('zones rasterised', zdata.length);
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
// ---- step field: elevation only, zone by zone ----------------------------------------------------
const own = new Float32Array(N);
for (let i = 0; i < N; i++) own[i] = zid[i] ? CONTOUR.steps[zterrain.get(zid[i]) ?? classOf.get(ids[i])] ?? 0 : 0;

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
const mean = blur(dem, CONTOUR.local);
const dev = new Float32Array(N);
for (let i = 0; i < N; i++) dev[i] = (dem[i] - mean[i]) ** 2;
const spread = blur(dev, CONTOUR.local);
const raw = new Float32Array(N);
for (let i = 0; i < N; i++) {
  if (!own[i]) continue;
  const rel = Math.max(0, Math.min(1, 0.5 + (dem[i] - mean[i]) / (3 * Math.sqrt(spread[i]) + 0.008)));
  const inProvince = Math.max(0, Math.min(1, (dem[i] - low[i]) / Math.max(CONTOUR.minRange, high[i] - low[i])));
  raw[i] = own[i] * (rel * (1 - CONTOUR.ownShare) + inProvince * CONTOUR.ownShare) * 1.15;
}
log('step field');

// ---- one level per ZONE ---------------------------------------------------------------------------
// A step is the union of whole zone polygons: every zone stands as high as the ground under it (the mean of the step field over
// its cells, held to what its terrain allows), so every edge of every step lies ON a zone border (never across one, never
// across a province border or the coast) and the steps read at any zone size. Where two neighbouring zones differ, the higher
// one shows a side face and a small cast shadow over the lower (map/art/ContourLayer).
const maxZone = zdata.reduce((m, z) => Math.max(m, z.id), 0);
const sum = new Float64Array(maxZone + 1), cnt = new Int32Array(maxZone + 1);
for (let i = 0; i < N; i++) if (zid[i] && own[i]) { sum[zid[i]] += raw[i]; cnt[zid[i]]++; }
const level = new Map();
for (const z of zdata) {
  const t = zterrain.get(z.id), cap = CONTOUR.steps[t] ?? 0;
  const zr = zoneRings.get(z.id);
  if (!cap || !zr || zr.wrapped) continue;
  let v;
  if (cnt[z.id]) v = sum[z.id] / cnt[z.id];
  else { // a zone too small to own a cell: read the field under its middle
    const r0 = zr.rs[0]; let cx = 0, cy = 0; for (const p of r0) { cx += p[0]; cy += p[1]; }
    const i = Math.min(H - 1, Math.max(0, Math.floor(cy / r0.length))) * W + Math.min(W - 1, Math.max(0, Math.floor(cx / r0.length)));
    v = own[i] ? raw[i] : 0;
  }
  const n = Math.min(Math.ceil(Math.max(...Object.values(CONTOUR.steps))), Math.floor(v * CONTOUR.zoneLevel + 0.5));
  if (n > 0) level.set(z.id, n);
}
log('zone levels', level.size, 'of', zdata.length, 'zones stand above the plain');

const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const q16 = (x, size) => Math.round((x / size) * 65535);
const STEPS = Math.ceil(Math.max(...Object.values(CONTOUR.steps)));
const verts = [], zoneTris = [];
let nv = 0;
for (const [zId, n] of level) {
  const { rs } = zoneRings.get(zId);
  const sign = Math.sign(area(rs[0])) || 1;
  const outers = rs.filter((r) => Math.sign(area(r)) === sign).map((r) => ({ r, holes: [] }));
  for (const h of rs.filter((r) => Math.sign(area(r)) !== sign)) (outers.find((o) => inside(h[0], o.r)) ?? outers[0])?.holes.push(h);
  const tris = [];
  for (const o of outers) {
    const flat = [], at = [];
    // the same rounding the file stores, so neighbouring zones share their corners exactly
    const put = (p) => flat.push(q16(p[0], W) / 65535 * W, q16(p[1], H) / 65535 * H);
    for (const p of o.r) put(p);
    for (const h of o.holes) { at.push(flat.length / 2); for (const p of h) put(p); }
    const t = earcut(flat, at);
    for (let i = 0; i < flat.length; i += 2) verts.push(q16(flat[i], W), q16(flat[i + 1], H));
    for (const i of t) tris.push(nv + i);
    nv += flat.length / 2;
  }
  zoneTris.push({ n, tris });
}
const tris = [], levels = [];
let ni = 0;
for (let n = 1; n <= STEPS; n++) {
  const start = ni;
  for (const z of zoneTris) if (z.n >= n) { for (const i of z.tris) tris.push(i); ni += z.tris.length; }
  levels.push({ start, count: ni - start });
  log(`step ${n}: ${levels[n - 1].count / 3} triangles`);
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
