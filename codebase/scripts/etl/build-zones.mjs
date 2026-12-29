/**
 * BUILD-ZONES — cut every land province into straight-edged building zones.
 * (P-042, docs/PROVINCES_AND_ZONES.md section 2)
 *
 * A province gets 2 to 9 zones by its size, its people and its deposits (ZONE_COUNTS
 * in src/config/zones.ts, the one table), all of the SAME size (SPEC_DOMINATION 3.2). The cuts are the straight
 * edges of a power diagram: zone SEEDS with weights, moved until every part is equally large and as round as it
 * can be, measured on the ground and not on the flat map. The outer edge is the province's own outline,
 * point for point, so fill, borders, zones and clicks share one shape. Great rivers are province borders already
 * (build-land.mjs).
 *
 * NO RIVER CROSSES A ZONE (owner rule): zone borders are shared exactly between
 * neighbours, and every river line is then re-laid along those borders
 * (rivers_zone.bin, what the map draws). Both banks carry the 'river' tag.
 * The largest cities have a zone of their own among these, tagged 'urban' and named
 * (townsFor), and every province has at least one: the first urban zone is its centre.
 *
 * Each zone stores: its centre (the middle of its largest circle) and that
 * circle's radius, the polygon (rings of straight runs), neighbours (inside and
 * across the border), its OWN terrain (from the elevation of the ground under
 * it, on the province's dominant class), and tags coast / river / lake / frontier.
 *
 *   zone id = province id * 16 + k      (k = 0..8; a stable derivation)
 *
 * Output (public/data/map/):
 *   zones.json      { meta, zones: [{id,p,k,c:[x,y],r,a,t,g[],nb[],e,rv,po,pr[]}] }
 *                   a = km2, e = mean elevation (0..255 DEM steps), rv = strongest river
 *                   (0..255), po = float offset of its rings in zones_poly.bin,
 *                   pr = points in each ring (CCW outer, CW holes)
 *   zones_poly.bin  Float32 [x,y,...] Equal-Earth XY of every ring, back to back
 *   rivers_zone.bin the rivers along zone borders, same stream format as rivers2.bin
 *
 * Needs: etl:build (fills, rivers), etl:elev (DEM), etl:sea (sea fill). Re-run after ANY province change.
 * Usage: node --max-old-space-size=8192 scripts/etl/build-zones.mjs   (a few minutes)
 */
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PATHS } from './config.mjs';
import { equalEarth, invEqualEarth } from './lib/projection.mjs';
import { log } from './lib/util.mjs';
import { townsFor, zoneCountFor } from '../../src/config/zones.ts';

const W = 8192, H = 4096;
const KM = 6371;
const RIVER_MIN = 0.2 * 255; // the smallest river a zone edge follows
/** DEM steps (0..255, ocean 0). Calibrated by the table the run prints. */
const T = { alpine: 130, mountain: 75, highland: 45, hill: 28, hillRelief: 25 };
const HEIGHT = new Set(['MOUNTAINS', 'ALPINE', 'HIGHLANDS', 'HILLS']);
const KEEP = new Set(['POLAR', 'TUNDRA']);

const readF32 = (n) => { const b = fs.readFileSync(path.join(PATHS.mapOut, n)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const readU32 = (n) => { const b = fs.readFileSync(path.join(PATHS.mapOut, n)); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/* -- a tiny deterministic hash, so a re-bake is identical -------------------------------- */
const hash = (n) => { let h = (n ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function buildZones() {
  const t0 = Date.now();
  log.step('BUILD ZONES — straight-edged building zones in every land province');
  const world = JSON.parse(fs.readFileSync(path.resolve(PATHS.mapOut, '../world.json'), 'utf8'));
  const land = world.provinces.filter((p) => !p.isSea);
  const maxId = Math.max(...land.map((p) => p.id));
  const prov = new Array(maxId + 1).fill(null);
  for (const p of land) prov[p.id] = p;

  /* -- 1. the land triangles, grouped by province ------------------------------------------ */
  const fill = readF32('fill.bin'), ids = readF32('fill_id.bin'), idx = readU32('fill_idx.bin');
  const nT = idx.length / 3;
  const triCount = new Int32Array(maxId + 2);
  const triPid = new Int32Array(nT);
  for (let t = 0; t < nT; t++) { const id = ids[idx[3 * t]] | 0; triPid[t] = id; if (id > 0 && id <= maxId) triCount[id + 1]++; }
  for (let i = 1; i < triCount.length; i++) triCount[i] += triCount[i - 1];
  const triStart = triCount; // triStart[id]..triStart[id+1]
  const fillAt = new Int32Array(maxId + 2).fill(0);
  const triList = new Int32Array(triStart[maxId + 1]);
  for (let t = 0; t < nT; t++) { const id = triPid[t]; if (id > 0 && id <= maxId) triList[triStart[id] + fillAt[id]++] = t; }
  const X = (v) => fill[2 * v], Y = (v) => fill[2 * v + 1];
  const triArea = (t) => { const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2]; return 0.5 * ((X(b) - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (Y(b) - Y(a))); };

  /* -- 2. rasters: land owner, sea, lakes, rivers, elevation (plate carree, 8192 x 4096) --------- */
  // fill is Equal-Earth; the rasters are lng/lat: vertices are converted once per layer
  const toPix = (arr, n) => { const o = new Float32Array(2 * n); for (let i = 0; i < n; i++) { const ll = invEqualEarth(arr[2 * i], arr[2 * i + 1]); if (!ll) { o[2 * i] = NaN; continue; } o[2 * i] = ((ll[0] + 180) / 360) * W; o[2 * i + 1] = ((90 - ll[1]) / 180) * H; } return o; };
  const rasterTris = (verts, tri, write, idOf) => {
    const p = toPix(verts, verts.length / 2);
    for (let t = 0; t + 2 < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2];
      const ax = p[2 * a], ay = p[2 * a + 1], bx = p[2 * b], by = p[2 * b + 1], cx = p[2 * c], cy = p[2 * c + 1];
      if (!(ax === ax && bx === bx && cx === cx)) continue;
      if (Math.max(ax, bx, cx) - Math.min(ax, bx, cx) > W / 2) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + 0.5));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + 0.5));
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) < 1e-9) continue;
      const id = idOf(t / 3, a);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const sx = x + 0.5, sy = y + 0.5;
        const l1 = ((by - cy) * (sx - cx) + (cx - bx) * (sy - cy)) / den, l2 = ((cy - ay) * (sx - cx) + (ax - cx) * (sy - cy)) / den;
        if (l1 < -1e-3 || l2 < -1e-3 || 1 - l1 - l2 < -1e-3) continue;
        write(y * W + x, id);
      }
    }
  };
  const owner = new Int32Array(W * H);
  rasterTris(fill, idx, (i, id) => { owner[i] = id; }, (_, a) => ids[a] | 0);
  const sea = new Uint8Array(W * H);
  rasterTris(readF32('sea_fill.bin'), readU32('sea_idx.bin'), (i) => { sea[i] = 1; }, () => 1);
  const lake = new Uint8Array(W * H);
  const lk = readF32('lakes.bin');
  rasterTris(lk, readU32('lakes_idx.bin'), (i) => { lake[i] = 1; }, () => 1);
  const { data } = jpeg.decode(fs.readFileSync(path.join(PATHS.mapOut, 'elevation.jpg')), { useTArray: true, maxMemoryUsageInMB: 2048, maxResolutionInMP: 64 });
  const elev = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) elev[i] = data[i * 4];
  const river = new Uint8Array(W * H);
  const lines = []; // every river polyline, to be re-laid along zone borders
  { const rb = fs.readFileSync(path.join(PATHS.mapOut, 'rivers2.bin')); const rv = new Float32Array(rb.buffer.slice(rb.byteOffset, rb.byteOffset + rb.byteLength));
    for (let o = 0; o + 1 < rv.length;) {
      const n = rv[o]; if (!(n >= 2)) break;
      const imp = Math.max(1, Math.round(rv[o + 1] * 255));
      lines.push({ imp: rv[o + 1], pts: Array.from({ length: n }, (_, k) => [rv[o + 2 + 2 * k], rv[o + 3 + 2 * k]]) });
      let prev = null;
      for (let k = 0; k < n; k++) {
        const ll = invEqualEarth(rv[o + 2 + 2 * k], rv[o + 3 + 2 * k]);
        const cur = ll ? [((ll[0] + 180) / 360) * W, ((90 - ll[1]) / 180) * H] : null;
        if (prev && cur && Math.abs(cur[0] - prev[0]) < W / 2) {
          const steps = Math.max(1, Math.ceil(Math.hypot(cur[0] - prev[0], cur[1] - prev[1])));
          for (let s = 0; s <= steps; s++) { const x = Math.floor(prev[0] + ((cur[0] - prev[0]) * s) / steps), y = Math.floor(prev[1] + ((cur[1] - prev[1]) * s) / steps); if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = y * W + x; if (imp > river[i]) river[i] = imp; }
        }
        prev = cur;
      }
      o += 2 + 2 * n;
    } }
  log.info('rasters ready');

  // EE coordinates of a cell centre (row constants hoisted: x = lng * f(lat))
  const rowF = new Float64Array(H), rowY = new Float64Array(H);
  for (let y = 0; y < H; y++) { const [x1, y1] = equalEarth(1, 90 - ((y + 0.5) / H) * 180); const [x0] = equalEarth(0, 90 - ((y + 0.5) / H) * 180); rowF[y] = x1 - x0; rowY[y] = y1; }
  const cellX = (x, y) => (((x + 0.5) / W) * 360 - 180) * rowF[y];

  /* -- 4. seeds per province ------------------------------------------------------------------- */
  const seeds = new Array(maxId + 1).fill(null);
  const provArea = new Float64Array(maxId + 1);
  let zonesTotal = 0; const ratios = [];
  const cityOf = new Map(), urban = new Map();
  for (const c of JSON.parse(fs.readFileSync(path.join(PATHS.mapOut, 'cities.json'), 'utf8'))) {
    if (c.province > 0 && prov[c.province]) (cityOf.get(c.province) ?? cityOf.set(c.province, []).get(c.province)).push(c);
  }
  for (const p of land) {
    const id = p.id; const a0 = triStart[id], a1 = triStart[id + 1];
    if (a1 === a0) continue;
    const m = a1 - a0; const cx = new Float64Array(m), cy = new Float64Array(m), w = new Float64Array(m);
    let A = 0;
    for (let j = 0; j < m; j++) { const t = triList[a0 + j]; const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2]; cx[j] = (X(a) + X(b) + X(c)) / 3; cy[j] = (Y(a) + Y(b) + Y(c)) / 3; w[j] = Math.abs(triArea(t)); A += w[j]; }
    provArea[id] = A;
    const km2 = A * KM * KM, kinds = Object.values(p.data.resources ?? {}).filter((v) => v > 0).length, k = zoneCountFor(km2, p.data.population, kinds);
    // the province on the ground: a small flat piece of its own, so that round is round on the globe
    const [cx0, cy0] = p.centroid, ll = invEqualEarth(cx0, cy0) ?? [0, 0], d = 0.05, e = equalEarth(ll[0] + d, ll[1]), g = equalEarth(ll[0], ll[1] + (ll[1] > 80 ? -d : d)), sg = ll[1] > 80 ? -1 : 1, cl = Math.max(0.02, Math.cos((ll[1] * Math.PI) / 180)) * d;
    const J = [(e[0] - cx0) / cl, (sg * (g[0] - cx0)) / d, (e[1] - cy0) / cl, (sg * (g[1] - cy0)) / d], det = J[0] * J[3] - J[1] * J[2], T2 = [J[3] / det, -J[1] / det, -J[2] / det, J[0] / det];
    const loc = (x, y) => [T2[0] * (x - cx0) + T2[1] * (y - cy0), T2[2] * (x - cx0) + T2[3] * (y - cy0)];
    // points spread evenly over it
    const dots = (n) => { const out = []; let A2 = 0; const L = []; for (let j = 0; j < m; j++) { const t = triList[a0 + j], q = [0, 1, 2].map((v) => loc(X(idx[3 * t + v]), Y(idx[3 * t + v]))); L.push(q); A2 += Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])) / 2; } const s = Math.sqrt(A2 / n); let carry = 0.5; for (const q of L) { const a = Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])) / 2, den = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1]); if (!a || !den) continue; const got = out.length;
      for (let x = Math.ceil(Math.min(q[0][0], q[1][0], q[2][0]) / s); x * s <= Math.max(q[0][0], q[1][0], q[2][0]); x++) for (let y = Math.ceil(Math.min(q[0][1], q[1][1], q[2][1]) / s); y * s <= Math.max(q[0][1], q[1][1], q[2][1]); y++) { const l1 = ((q[1][1] - q[2][1]) * (x * s - q[2][0]) + (q[2][0] - q[1][0]) * (y * s - q[2][1])) / den, l2 = ((q[2][1] - q[0][1]) * (x * s - q[2][0]) + (q[0][0] - q[2][0]) * (y * s - q[2][1])) / den; if (l1 >= 0 && l2 >= 0 && l1 + l2 < 1) out.push(x * s, y * s); } carry += a / (s * s); if (out.length === got && carry >= 1) out.push((q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3); if (out.length > got) carry -= Math.min(carry, (out.length - got) / 2); } return { q: out, s }; };
    const towns = (cityOf.get(id) ?? []).slice().sort((a, b) => b.pop - a.pop); if (!towns.length) towns.push({ name: p.name, x: cx0, y: cy0 });
    const home = loc(towns[0].x, towns[0].y), { q: Q, s } = dots(k * 130), n = Q.length / 2, who = new Uint8Array(n);
    const near = (S, x, y) => { let b = 0, bd = Infinity; for (let z = 0; z < k; z++) { const v = (S[z][0] - x) ** 2 + (S[z][1] - y) ** 2 - S[z][2]; if (v < bd) { bd = v; b = z; } } return b; };
    let best = null, bestE = Infinity; const unit = s * s;
    for (let go = 0; go < 4; go++) { const S = [[home[0], home[1], 0]]; while (S.length < k) { let bi = 0, bv = -1; for (let j = 0; j < n; j++) { const v = Math.min(...S.map((c) => (c[0] - Q[2 * j]) ** 2 + (c[1] - Q[2 * j + 1]) ** 2)) * (0.4 + hash(id * 131 + j + go * 7919)); if (v > bv) { bv = v; bi = j; } } S.push([Q[2 * bi], Q[2 * bi + 1], 0]); }
      let ar; for (let it = 0; it < 60; it++) { ar = new Float64Array(k); const mx = new Float64Array(k), my = new Float64Array(k); for (let j = 0; j < n; j++) { const z = near(S, Q[2 * j], Q[2 * j + 1]); who[j] = z; ar[z]++; mx[z] += Q[2 * j]; my[z] += Q[2 * j + 1]; } if (it === 59) break; for (let z = 0; z < k; z++) { S[z][2] += 0.35 * (n / k - ar[z]) * unit; if (it < 45 && ar[z]) { S[z][0] += 0.7 * (mx[z] / ar[z] - S[z][0]); S[z][1] += 0.7 * (my[z] / ar[z] - S[z][1]); } } }
      // how uneven, how long, how torn, and whether the town lies near the edge of its zone
      let worst = 1; for (let z = 0; z < k; z++) { let a = 0, b = 0, c = 0, sx = 0, sy = 0; for (let j = 0; j < n; j++) if (who[j] === z) { sx += Q[2 * j]; sy += Q[2 * j + 1]; } sx /= ar[z] || 1; sy /= ar[z] || 1; for (let j = 0; j < n; j++) if (who[j] === z) { const u = Q[2 * j] - sx, v = Q[2 * j + 1] - sy; a += u * u; b += v * v; c += u * v; } const h = (a + b) / 2, r = Math.sqrt(((a - b) / 2) ** 2 + c * c); worst = Math.max(worst, Math.sqrt((h + r) / Math.max(1e-30, h - r))); }
      const E = Math.max(...ar) / Math.max(1, Math.min(...ar)) + 1.5 * worst + 0.4 * Math.hypot(S[near(S, ...home)][0] - home[0], S[near(S, ...home)][1] - home[1]) / Math.sqrt((n / k) * unit); if (E < bestE) { bestE = E; best = S; } }
    ratios.push(bestE);
    const S = best; { const a = near(S, ...home); [S[0], S[a]] = [S[a], S[0]]; }
    // each large city has the zone it lies in; every province has a centre: its largest city first, else its own middle
    let named = 0; for (const c of towns) { if (named >= townsFor(k, kinds)) break; const z = named ? near(S, ...loc(c.x, c.y)) : 0; if (urban.has(id * 16 + z)) continue; urban.set(id * 16 + z, c.name); named++; }
    S.loc = loc; S.near = (x, y) => { const q = loc(x, y); return near(S, q[0], q[1]); };
    seeds[id] = S; zonesTotal += S.length;
  }
  log.info(`${zonesTotal} zones in ${land.length} provinces`);

  /* -- 5. zone raster: nearest seed of the cell's province ------------------------------------- */
  const zone = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; const id = owner[i]; if (!id) continue;
    const S = seeds[id]; if (!S) continue;
    const ex = cellX(x, y), ey = rowY[y];
    zone[i] = id * 16 + S.near(ex, ey);
  }
  const NZ = (maxId + 1) * 16;
  const cnt = new Float64Array(NZ), sum = new Float64Array(NZ), mn = new Uint8Array(NZ).fill(255), mx = new Uint8Array(NZ);
  const rMax = new Uint8Array(NZ), rCells = new Float64Array(NZ), coastC = new Float64Array(NZ), lakeC = new Float64Array(NZ);
  const front = new Uint8Array(NZ), nb = new Map();
  const nationOf = prov.map((p) => (p ? p.nationId : ''));
  const link = (a, b) => { const k = a < b ? a * NZ + b : b * NZ + a; if (!nb.has(k)) nb.set(k, 1); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; const z = zone[i]; if (!z) continue;
    const h = elev[i]; cnt[z]++; sum[z] += h; if (h < mn[z]) mn[z] = h; if (h > mx[z]) mx[z] = h;
    if (river[i] >= RIVER_MIN) { rCells[z]++; if (river[i] > rMax[z]) rMax[z] = river[i]; }
    if (lake[i]) lakeC[z]++;
    for (const j of [x + 1 < W ? i + 1 : -1, y + 1 < H ? i + W : -1, x > 0 ? i - 1 : -1, y > 0 ? i - W : -1]) {
      if (j < 0) continue;
      if (sea[j] && !owner[j]) coastC[z]++;
      else if (lake[j] && !lake[i]) lakeC[z]++;
      const z2 = zone[j];
      if (z2 && z2 !== z) { link(z, z2); const pa = z >> 4, pb = z2 >> 4; if (pa !== pb && nationOf[pa] !== nationOf[pb]) front[z] = 1; }
    }
  }
  const nbOf = new Map();
  for (const k of nb.keys()) { const a = Math.floor(k / NZ), b = k % NZ; (nbOf.get(a) ?? nbOf.set(a, []).get(a)).push(b); (nbOf.get(b) ?? nbOf.set(b, []).get(b)).push(a); }
  log.info('zone raster measured');

  /* -- 6. geometry: clip the province's triangles to each cell, join the pieces ----------------- */
  const raw = [];
  const polyOut = [];
  let polyLen = 0;
  const zones = [];
  const terrTally = {};
  for (const p of land) {
    const id = p.id, S = seeds[id]; if (!S) continue;
    const k = S.length;
    const vmap = new Map(); const vx = [], vy = [];
    const vid = (x, y) => { const key = Math.round(x * 1e6) * 8388608 + Math.round(y * 1e6); let v = vmap.get(key); if (v === undefined) { v = vx.length; vmap.set(key, v); vx.push(x); vy.push(y); } return v; };
    const edges = Array.from({ length: k }, () => new Map()); // directed edge -> how many
    const areas = new Float64Array(k), gx = new Float64Array(k), gy = new Float64Array(k);
    const addPiece = (z, pts) => {
      let a = 0, sx = 0, sy = 0; const n = pts.length;
      for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n]; const cr = x0 * y1 - x1 * y0; a += cr; sx += (x0 + x1) * cr; sy += (y0 + y1) * cr; }
      if (a === 0) return;
      areas[z] += a / 2; gx[z] += sx / 6; gy[z] += sy / 6;
      const ids2 = pts.map(([x, y]) => vid(x, y));
      for (let i = 0; i < n; i++) { const u = ids2[i], v = ids2[(i + 1) % n]; if (u === v) continue; const rev = v * 4194304 + u; const r = edges[z].get(rev); if (r) { if (r === 1) edges[z].delete(rev); else edges[z].set(rev, r - 1); } else edges[z].set(u * 4194304 + v, (edges[z].get(u * 4194304 + v) ?? 0) + 1); }
    };
    const near = S.near;
    for (let q = triStart[id]; q < triStart[id + 1]; q++) {
      const t = triList[q]; let a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2];
      if (triArea(t) < 0) { const s = b; b = c; c = s; }
      const za = near(X(a), Y(a)), zb = near(X(b), Y(b)), zc = near(X(c), Y(c));
      const tri = [[X(a), Y(a)], [X(b), Y(b)], [X(c), Y(c)]];
      if (za === zb && zb === zc) { addPiece(za, tri); continue; }
      for (let z = 0; z < k; z++) {
        let poly = tri;
        for (let j = 0; j < k && poly.length; j++) {
          if (j === z) continue;
          // keep the side of the bisector nearer z: (p - mid) . (sj - sz) <= 0
          const nx = S[j][0] - S[z][0], ny = S[j][1] - S[z][1], c0 = (S[j][0] ** 2 + S[j][1] ** 2 - S[j][2] - S[z][0] ** 2 - S[z][1] ** 2 + S[z][2]) / 2;
          const out = [];
          for (let i = 0; i < poly.length; i++) {
            const P = poly[i], Q = poly[(i + 1) % poly.length];
            const lp = S.loc(P[0], P[1]), lq = S.loc(Q[0], Q[1]), dp = nx * lp[0] + ny * lp[1] - c0, dq = nx * lq[0] + ny * lq[1] - c0;
            if (dp <= 0) out.push(P);
            if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const s = dp / (dp - dq); out.push([P[0] + (Q[0] - P[0]) * s, P[1] + (Q[1] - P[1]) * s]); }
          }
          poly = out;
        }
        if (poly.length >= 3) addPiece(z, poly);
      }
    }
    for (let z = 0; z < k; z++) {
      if (areas[z] <= 0) continue;
      raw.push({ p, z, area: areas[z], rings: ringsOf(edges[z], vx, vy) });
    }
  }
  // Second pass: a vertex where borders meet must survive simplification on EVERY
  // side of it, so neighbours share their borders exactly (rivers run along them).
  const key = ([x, y]) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)}`;
  const nbrs = new Map();
  const touch = (a, b) => { const s = nbrs.get(a) ?? nbrs.set(a, []).get(a); if (s.length < 3 && !s.includes(b)) s.push(b); };
  for (const { rings } of raw) for (const r of rings) for (let i = 0; i < r.length; i++) { const a = key(r[i]), b = key(r[(i + 1) % r.length]); if (a !== b) { touch(a, b); touch(b, a); } }
  const junction = (pt) => (nbrs.get(key(pt))?.length ?? 0) > 2;
  log.info('borders matched');
  {
    for (const { p, z, area, rings } of raw) {
      const id = p.id;
      const zid = id * 16 + z;
      const km2 = area * KM * KM;
      // A zone's outer edge IS the province outline, the one the fill and borders
      // are drawn from: only points lying on a straight run are dropped (~10 m).
      const eps = 2e-6;
      const out = [];
      for (const r of rings) {
        const ar = ringArea(r); if (ar === 0) continue;
        const s = simplifyShared(r, eps, junction);
        if (s.length >= 3) out.push(s);
      }
      if (!out.length) continue;
      const [cx, cy, rad] = incircle(out);
      const cn = cnt[zid];
      const eMean = cn ? sum[zid] / cn : 0;
      const tags = [];
      if (coastC[zid] >= 2) tags.push('coast');
      if (lakeC[zid] >= 2) tags.push('lake');
      if (front[zid]) tags.push('frontier');
      const terr = zoneTerrain(p.data.terrain, eMean, cn ? mx[zid] - mn[zid] : 0, cn > 0);
      terrTally[terr] = (terrTally[terr] || 0) + 1;
      const po = polyLen;
      const prs = [];
      for (const r of out) { for (const [x, y] of r) polyOut.push(x, y); polyLen += 2 * r.length; prs.push(r.length); }
      if (urban.has(zid)) tags.push('urban');
      zones.push({ id: zid, p: id, k: z, n: urban.get(zid), c: [+cx.toFixed(5), +cy.toFixed(5)], r: +rad.toFixed(5), a: Math.round(km2), t: terr, g: tags, nb: (nbOf.get(zid) ?? []).sort((a, b) => a - b), e: Math.round(eMean), rv: rMax[zid], po, pr: prs });
    }
  }
  // A province too small to have triangles (a sliver island) still gets one zone: a square of its own area.
  const have = new Set(zones.map((z) => z.p));
  for (const p of land) {
    if (have.has(p.id)) continue;
    const a = Math.max(p.data.area || 0, 1e-8), h = Math.sqrt(a) / 2, [cx, cy] = p.centroid;
    const po = polyLen;
    for (const [x, y] of [[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]]) polyOut.push(x, y);
    polyLen += 8;
    terrTally[p.data.terrain] = (terrTally[p.data.terrain] || 0) + 1;
    zones.push({ id: p.id * 16, p: p.id, k: 0, c: [+cx.toFixed(5), +cy.toFixed(5)], r: +h.toFixed(5), a: Math.round(a * KM * KM), t: p.data.terrain, g: [], nb: [], e: 0, rv: 0, po, pr: [4] });
  }
  // Neighbours: who lies just across each edge, asked of the shapes themselves (the raster above is too coarse for small zones).
  { const cell = 0.004, grid = new Map(), ringOf = (z) => { let o = z.po; return z.pr.map((n) => { const r = []; for (let i = 0; i < n; i++, o += 2) r.push([polyOut[o], polyOut[o + 1]]); return r; }); }, G = (i, j) => i * 100003 + j, shapes = new Map();
    for (const z of zones) { const rings = ringOf(z), xs = rings[0].map((q) => q[0]), ys = rings[0].map((q) => q[1]), b = [Math.min(...rings.flatMap((r) => r.map((q) => q[0]))), Math.min(...rings.flatMap((r) => r.map((q) => q[1]))), Math.max(...rings.flatMap((r) => r.map((q) => q[0]))), Math.max(...rings.flatMap((r) => r.map((q) => q[1])))]; void xs; void ys; shapes.set(z.id, { z, rings, b }); for (let i = Math.floor(b[0] / cell); i <= Math.floor(b[2] / cell); i++) for (let j = Math.floor(b[1] / cell); j <= Math.floor(b[3] / cell); j++) { const l = grid.get(G(i, j)); l ? l.push(z.id) : grid.set(G(i, j), [z.id]); } }
    const inside = (s, x, y) => { if (x < s.b[0] || x > s.b[2] || y < s.b[1] || y > s.b[3]) return false; let h = false; for (const r of s.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) h = !h; return h; };
    const at = (x, y, but) => { for (const id of grid.get(G(Math.floor(x / cell), Math.floor(y / cell))) ?? []) if (id !== but && inside(shapes.get(id), x, y)) return id; return 0; };
    for (const s of shapes.values()) { const got = new Map(); let foreign = false; for (const r of s.rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-7) continue; const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, m = Math.max(3, Math.min(24, Math.ceil(L / 0.0006))); for (let k = 0; k < m; k++) { const u = (k + 0.5) / m, id = at(a[0] + (b[0] - a[0]) * u + nx * 2.5e-5, a[1] + (b[1] - a[1]) * u + ny * 2.5e-5, s.z.id); if (id) got.set(id, (got.get(id) ?? 0) + L / m); } }
      s.z.nb = [...got].filter(([, l]) => l > 6e-5).map(([id]) => id); for (const id of s.z.nb) if (nationOf[id >> 4] !== nationOf[s.z.p]) foreign = true; s.z.g = s.z.g.filter((x) => x !== 'frontier'); if (foreign) s.z.g.push('frontier'); } }
  // Neighbours: only zones that exist, and always both ways.
  const exist = new Map(zones.map((z) => [z.id, z]));
  for (const z of zones) z.nb = z.nb.filter((n) => exist.has(n));
  for (const z of zones) for (const n of z.nb) { const o = exist.get(n); if (!o.nb.includes(z.id)) o.nb.push(z.id); }
  for (const z of zones) { z.nb.sort((a, b) => a - b); if (z.r < 1e-4) z.r = 1e-4; }
  relayRivers(lines, zones, polyOut);
  fs.writeFileSync(path.join(PATHS.mapOut, 'zones_poly.bin'), Buffer.from(new Float32Array(polyOut).buffer));
  const meta = { version: 1, count: zones.length, provinces: land.length, idShift: 16, landMax: maxId, eps: 'outline kept exactly; collinear points dropped', terrainBy: T };
  fs.writeFileSync(path.join(PATHS.mapOut, 'zones.json'), JSON.stringify({ meta, zones }));
  // calibration: mean zone elevation by the province's own class
  const byBase = {};
  for (const z of zones) { const b = prov[z.p].data.terrain; (byBase[b] ||= []).push(z.e); }
  log.info('zone terrains: ' + JSON.stringify(terrTally));
  log.info('mean zone elevation by province class: ' + Object.entries(byBase).map(([k, v]) => `${k} ${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}`).join(', '));
  log.ok(`${zones.length} zones written in ${((Date.now() - t0) / 1000).toFixed(0)}s (${(polyOut.length * 4 / 1e6).toFixed(1)} MB of polygons)`);
}

/** Douglas-Peucker between junctions only, each stretch walked in one fixed direction. */
function simplifyShared(r, eps, junction) {
  const cuts = [];
  for (let i = 0; i < r.length; i++) if (junction(r[i])) cuts.push(i);
  if (cuts.length < 2) return simplify(r, eps);
  const out = [];
  for (let c = 0; c < cuts.length; c++) {
    const a = cuts[c], b = cuts[(c + 1) % cuts.length];
    const run = [r[a]];
    for (let i = (a + 1) % r.length; ; i = (i + 1) % r.length) { run.push(r[i]); if (i === b) break; }
    const flip = run[0][0] > run[run.length - 1][0] || (run[0][0] === run[run.length - 1][0] && run[0][1] > run[run.length - 1][1]);
    const s = openSimplify(flip ? run.reverse() : run, eps);
    if (flip) s.reverse();
    for (let i = 0; i < s.length - 1; i++) out.push(s[i]);
  }
  return out;
}
function openSimplify(p, eps) {
  if (p.length < 3) return p.slice();
  const [P, Q] = [p[0], p[p.length - 1]]; const dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy);
  let md = -1, mi = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = L ? Math.abs((p[i][0] - P[0]) * dy - (p[i][1] - P[1]) * dx) / L : Math.hypot(p[i][0] - P[0], p[i][1] - P[1]); if (d > md) { md = d; mi = i; } }
  if (md <= eps) return [P, Q];
  return [...openSimplify(p.slice(0, mi + 1), eps).slice(0, -1), ...openSimplify(p.slice(mi), eps)];
}

/** Re-lay every river along zone borders (shortest way that stays near its course)
 *  and tag the zones on both banks. Stretches with no border near (lakes, sea) keep their course. */
function relayRivers(lines, zones, polyOut) {
  const CELL = 0.01, FAR = 0.02, CORNER = 0.0006, EVERY = 0.012; // ~64 km, ~127 km; a corner counts as ~4 km more; a way-point every ~76 km
  const ids = new Map(), X = [], Y = [], adj = [], grid = new Map(), owners = new Map();
  const cellKey = (x, y) => (Math.floor(x / CELL) + 1000) * 4096 + Math.floor(y / CELL) + 1000;
  const node = (x, y) => {
    const k = `${Math.round(x * 2e4)},${Math.round(y * 2e4)}`; // ~300 m
    let n = ids.get(k);
    if (n === undefined) { n = X.length; ids.set(k, n); X.push(x); Y.push(y); adj.push([]); const c = cellKey(x, y); (grid.get(c) ?? grid.set(c, []).get(c)).push(n); }
    return n;
  };
  const ek = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const z of zones) {
    let o = z.po;
    for (const len of z.pr) {
      const ring = [];
      for (let i = 0; i < len; i++, o += 2) ring.push(node(polyOut[o], polyOut[o + 1]));
      for (let i = 0; i < len; i++) {
        const a = ring[i], b = ring[(i + 1) % len]; if (a === b) continue;
        const k = ek(a, b); let own = owners.get(k);
        if (!own) { owners.set(k, (own = [])); adj[a].push(b); adj[b].push(a); }
        own.push(z);
      }
    }
  }
  const near = (x, y) => {
    let best = -1, bd = FAR * FAR;
    for (let r = 1; r <= 2 && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      for (const n of grid.get(cellKey(x + i * CELL, y + j * CELL)) ?? []) { const d = (X[n] - x) ** 2 + (Y[n] - y) ** 2; if (d < bd) { bd = d; best = n; } }
    }
    return best;
  };
  const segDist = (x, y, P, Q) => { const dx = Q[0] - P[0], dy = Q[1] - P[1], L2 = dx * dx + dy * dy; const t = L2 ? Math.max(0, Math.min(1, ((x - P[0]) * dx + (y - P[1]) * dy) / L2)) : 0; return Math.hypot(x - P[0] - t * dx, y - P[1] - t * dy); };
  /** A* from a to b along borders, dearer the further a border strays from the chord. */
  const route = (a, b, P, Q) => {
    const h = (n) => Math.hypot(X[n] - X[b], Y[n] - Y[b]);
    const g = new Map([[a, 0]]), from = new Map(), heap = [[h(a), a]], done = new Set();
    const push = (it) => { heap.push(it); for (let i = heap.length - 1; i > 0;) { const u = (i - 1) >> 1; if (heap[u][0] <= heap[i][0]) break; [heap[u], heap[i]] = [heap[i], heap[u]]; i = u; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
    while (heap.length && done.size < 40000) {
      const n = pop()[1];
      if (n === b) { const path = [b]; for (let c = b; c !== a;) path.push((c = from.get(c))); return path.reverse(); }
      if (done.has(n)) continue; done.add(n);
      for (const m of adj[n]) {
        const len = Math.hypot(X[m] - X[n], Y[m] - Y[n]);
        const v = g.get(n) + len * (1 + 60 * segDist((X[m] + X[n]) / 2, (Y[m] + Y[n]) / 2, P, Q)) + CORNER; // long pieces before many short ones
        if (v < (g.get(m) ?? Infinity)) { g.set(m, v); from.set(m, n); push([v + h(m), m]); }
      }
    }
    return null;
  };
  const out = [];
  let laid = 0, kept = 0; const wet = [];
  for (const { imp, pts } of lines) {
    // one way-point every few km, so the route has a course to hold to
    const way = [pts[0]];
    for (let i = 1; i < pts.length; i++) { const l = way[way.length - 1]; if (i === pts.length - 1 || Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) >= EVERY) way.push(pts[i]); }
    let line = [], nodes = [];
    const flush = () => { if (line.length >= 2) { out.push(line.length, imp); for (const [x, y] of line) out.push(x, y); } line = []; nodes = []; };
    let pn = near(way[0][0], way[0][1]);
    for (let i = 1; i < way.length; i++) {
      const P = way[i - 1], Q = way[i], qn = near(Q[0], Q[1]);
      const path = pn >= 0 && qn >= 0 && Math.hypot(Q[0] - P[0], Q[1] - P[1]) < 0.1 ? route(pn, qn, P, Q) : null;
      if (path) {
        laid++;
        if (!line.length) { line.push([X[path[0]], Y[path[0]]]); nodes.push(path[0]); }
        for (let j = 1; j < path.length; j++) {
          const n = path[j];
          if (nodes[nodes.length - 2] === n) { line.pop(); nodes.pop(); continue; } // no there-and-back stubs
          line.push([X[n], Y[n]]); nodes.push(n);
        }
      } else {
        kept++;
        if (!line.length) line.push(P), nodes.push(-1);
        line.push(Q); nodes.push(-1);
      }
      pn = qn;
    }
    for (let j = 1; j < nodes.length; j++) {
      for (const z of owners.get(ek(nodes[j - 1], nodes[j])) ?? []) {
        if (!z.g.includes('river')) z.g.push('river');
        z.rv = Math.max(z.rv, Math.round(imp * 255));
      }
    }
    for (let j = 1; j < nodes.length; j++) if (nodes[j] >= 0 && nodes[j - 1] >= 0 && imp >= 0.2) wet.push([X[nodes[j - 1]], Y[nodes[j - 1]], X[nodes[j]], Y[nodes[j]], imp]);
    flush();
  }
  for (const z of zones) if (!z.g.includes('river')) z.rv = 0;
  // x: the neighbours that lie across a river of note (a crossing takes a turn without a bridge)
  { const byId = new Map(zones.map((z) => [z.id, z])), near = new Map(), C2 = 0.004; for (const s of wet) { const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / C2)); for (let i = 0; i <= n; i++) { const k = Math.floor((s[0] + ((s[2] - s[0]) * i) / n) / C2) * 100003 + Math.floor((s[1] + ((s[3] - s[1]) * i) / n) / C2), l = near.get(k); l ? l.at(-1) !== s && l.push(s) : near.set(k, [s]); } }
    let pairs = 0; for (const z of zones) for (const o of z.nb) { if (o < z.id) continue; const q = byId.get(o); if (!q) continue; // does the straight way from middle to middle cross water?
      const [ax, ay] = z.c, [bx, by] = q.c, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / C2)); let hit = false; const seen = new Set(); for (let i = 0; i <= n && !hit; i++) for (let u = -1; u <= 1 && !hit; u++) for (let v = -1; v <= 1 && !hit; v++) for (const s of near.get((Math.floor((ax + ((bx - ax) * i) / n) / C2) + u) * 100003 + Math.floor((ay + ((by - ay) * i) / n) / C2) + v) ?? []) { if (seen.has(s)) continue; seen.add(s); const d = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px); if (d(ax, ay, bx, by, s[0], s[1]) * d(ax, ay, bx, by, s[2], s[3]) <= 0 && d(s[0], s[1], s[2], s[3], ax, ay) * d(s[0], s[1], s[2], s[3], bx, by) < 0) { hit = true; break; } }
      if (hit) { (z.x ??= []).push(q.id); (q.x ??= []).push(z.id); pairs++; } }
    log.info(`${pairs} pairs of zones face each other across a river`); }
  fs.writeFileSync(path.join(PATHS.mapOut, 'rivers_zone.bin'), Buffer.from(new Float32Array(out).buffer));
  log.info(`rivers: ${laid} stretches laid on zone borders, ${kept} kept their course (${((100 * kept) / Math.max(1, laid + kept)).toFixed(1)}%: lakes, sea, no border near)`);
}

/** A zone's own ground: elevation first, on the province's dominant class. */
export function zoneTerrain(base, e, relief, measured) {
  if (!measured) return base;
  if (KEEP.has(base)) return base;
  if (e >= T.alpine) return 'ALPINE';
  if (e >= T.mountain) return 'MOUNTAINS';
  if (e >= T.highland) return 'HIGHLANDS';
  if (e >= T.hill && relief >= T.hillRelief) return HEIGHT.has(base) ? 'HILLS' : base;
  return HEIGHT.has(base) ? 'GRASSLAND' : base;
}

/** Directed edges (u*2^22+v -> count) -> closed rings of [x,y]. */
function ringsOf(edgeSet, vx, vy) {
  const next = new Map();
  for (const [e, c] of edgeSet) { const u = Math.floor(e / 4194304), v = e % 4194304; const l = next.get(u) ?? next.set(u, []).get(u); for (let i = 0; i < c; i++) l.push(v); }
  const rings = [];
  for (const [u0] of next) {
    while (next.get(u0)?.length) {
      const ring = []; let u = u0;
      for (let guard = 0; guard < 1e6; guard++) {
        ring.push([vx[u], vy[u]]);
        const l = next.get(u); if (!l || !l.length) break;
        u = l.pop(); if (u === u0) break;
      }
      if (ring.length >= 3) rings.push(ring);
    }
  }
  return rings;
}
const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length]; a += x0 * y1 - x1 * y0; } return a / 2; };

/** Douglas-Peucker on a closed ring (split at the two farthest points). */
function simplify(r, eps) {
  const n = r.length; if (n <= 4) return r;
  let i0 = 0, i1 = 0, best = -1;
  for (let i = 1; i < n; i++) { const d = (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2; if (d > best) { best = d; i1 = i; } }
  const keep = new Uint8Array(n); keep[i0] = 1; keep[i1] = 1;
  const run = (a, b) => { // indices a..b (b may wrap to n)
    const stack = [[a, b]];
    while (stack.length) {
      const [s, e] = stack.pop(); if (e - s < 2) continue;
      const P = r[s % n], Q = r[e % n]; const dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy) || 1e-12;
      let md = -1, mi = -1;
      for (let i = s + 1; i < e; i++) { const R = r[i % n]; const d = Math.abs((R[0] - P[0]) * dy - (R[1] - P[1]) * dx) / L; if (d > md) { md = d; mi = i; } }
      if (md > eps) { keep[mi % n] = 1; stack.push([s, mi], [mi, e]); }
    }
  };
  run(i0, i1); run(i1, n);
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(r[i]);
  return out;
}

/** Middle of the largest circle that fits (grid search, refined), even-odd over all rings. */
function incircle(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const dist = (px, py) => {
    let inside = false, d2 = Infinity;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], [bx, by] = r[j];
      if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const qx = ax + t * dx - px, qy = ay + t * dy - py; const d = qx * qx + qy * qy; if (d < d2) d2 = d;
    }
    return inside ? Math.sqrt(d2) : -Math.sqrt(d2);
  };
  let bx = (x0 + x1) / 2, by = (y0 + y1) / 2, bd = dist(bx, by), sx = (x1 - x0) / 2, sy = (y1 - y0) / 2;
  for (let round = 0; round < 4; round++) {
    const cx = bx, cy = by;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = cx + (i / 4) * sx, y = cy + (j / 4) * sy; const d = dist(x, y); if (d > bd) { bd = d; bx = x; by = y; } }
    sx /= 3; sy /= 3;
  }
  return [bx, by, Math.max(0, bd)];
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) buildZones();
