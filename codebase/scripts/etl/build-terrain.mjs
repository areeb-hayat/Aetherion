/**
 * BUILD-TERRAIN — what the ground between and inside provinces is actually like.
 *
 * The 16 terrain TYPES on every province answer "what is it". They cannot answer
 * the questions a war or a trade route asks:
 *   - is this border a mountain wall, or a river, or a plain with a line on it?
 *   - how wide is the gap an army has to get through?
 *   - does a navigable river run through here?
 * Those live on the EDGES of the province graph, and in a province's relief, so
 * this step measures them.
 *
 * Method: rasterise the land province ids onto the elevation grid (8192×4096,
 * plate carrée), then read the DEM and the river lines on that same grid.
 *   per province: mean height, relief (max−min), roughness (std), river grade
 *   per border  : length, ridge (does the border crest higher ground than the
 *                 provinces either side of it?), river on the border, river share
 *
 * Output (public/data/map/):
 *   terrain_prov.bin  [u32 maxId][elev][relief][rough][riverMax][riverShare] — u8 planes
 *   terrain_edge.bin  [u32 count][len u16][ridge i8][riverMax u8][riverShare u8]
 *                     — planes ALIGNED to adjacency.bin's neighbour list, so the
 *                       measurement of edge i is read at index i.
 *
 * Needs: etl:build (fills, rivers), etl:adj (graph), etl:elev (DEM).
 * Usage: pnpm etl:ter     (~1 min)
 */
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PATHS } from './config.mjs';
import { invEqualEarth } from './lib/projection.mjs';
import { log } from './lib/util.mjs';

const W = 8192;
const H = 4096;
const readF32 = (n) => {
  const b = fs.readFileSync(path.join(PATHS.mapOut, n));
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const readU32 = (n) => {
  const b = fs.readFileSync(path.join(PATHS.mapOut, n));
  return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

export function buildTerrain() {
  const t0 = Date.now();
  log.step('BUILD TERRAIN — relief, rivers and the ground on every border');

  // -- the DEM ---------------------------------------------------------------
  const { data } = jpeg.decode(fs.readFileSync(path.join(PATHS.mapOut, 'elevation.jpg')), {
    useTArray: true,
    maxMemoryUsageInMB: 2048,
    maxResolutionInMP: 64,
  });
  const elev = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) elev[i] = data[i * 4];

  // -- vertices in pixel space ----------------------------------------------
  const fill = readF32('fill.bin');
  const ids = readF32('fill_id.bin');
  const idx = readU32('fill_idx.bin');
  const nv = ids.length;
  const px = new Float32Array(nv);
  const py = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const ll = invEqualEarth(fill[2 * i], fill[2 * i + 1]);
    if (!ll) {
      px[i] = NaN;
      continue;
    }
    px[i] = ((ll[0] + 180) / 360) * W;
    py[i] = ((90 - ll[1]) / 180) * H;
  }

  // -- rasterise the land ----------------------------------------------------
  const owner = new Int32Array(W * H); // 0 = none
  let maxId = 0;
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const id = ids[a];
    if (id > maxId) maxId = id;
    const ax = px[a], ay = py[a], bx = px[b], by = py[b], cx = px[c], cy = py[c];
    if (!(ax === ax && bx === bx && cx === cx)) continue;
    // A triangle that straddles the antimeridian wraps the whole map: skip it.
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
  let covered = 0;
  for (let i = 0; i < W * H; i++) if (owner[i]) covered++;
  log.info(`rasterised ${maxId} provinces; ${(covered / 1e6).toFixed(1)}M land cells (${((covered / (W * H)) * 100).toFixed(1)}%)`);

  // -- rivers onto the same grid --------------------------------------------
  const river = new Uint8Array(W * H); // importance 1..255, 0 = none
  const rb = fs.readFileSync(path.join(PATHS.mapOut, 'rivers2.bin'));
  const rv = new Float32Array(rb.buffer.slice(rb.byteOffset, rb.byteOffset + rb.byteLength));
  for (let o = 0; o + 1 < rv.length; ) {
    const n = rv[o];
    if (!(n >= 2)) break;
    const imp = Math.max(1, Math.round(rv[o + 1] * 255));
    let prev = null;
    for (let k = 0; k < n; k++) {
      const ll = invEqualEarth(rv[o + 2 + 2 * k], rv[o + 3 + 2 * k]);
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
    o += 2 + 2 * n;
  }

  // -- per province ----------------------------------------------------------
  const N = maxId + 1;
  const cnt = new Float64Array(N), sum = new Float64Array(N), sq = new Float64Array(N);
  const mn = new Uint8Array(N).fill(255), mx = new Uint8Array(N);
  const rMax = new Uint8Array(N), rCells = new Float64Array(N);
  for (let i = 0; i < W * H; i++) {
    const id = owner[i];
    if (!id) continue;
    const h = elev[i];
    cnt[id]++;
    sum[id] += h;
    sq[id] += h * h;
    if (h < mn[id]) mn[id] = h;
    if (h > mx[id]) mx[id] = h;
    if (river[i]) {
      rCells[id]++;
      if (river[i] > rMax[id]) rMax[id] = river[i];
    }
  }
  const pElev = new Uint8Array(N), pRelief = new Uint8Array(N), pRough = new Uint8Array(N);
  const pRiverMax = new Uint8Array(N), pRiverShare = new Uint8Array(N);
  const meanH = new Float64Array(N);
  let unmeasured = 0;
  for (let id = 1; id < N; id++) {
    if (!cnt[id]) {
      unmeasured++;
      continue; // a sliver smaller than a cell: the runtime treats it as unmeasured (255 relief marker stays 0)
    }
    const m = sum[id] / cnt[id];
    meanH[id] = m;
    pElev[id] = Math.round(m);
    pRelief[id] = mx[id] - mn[id];
    pRough[id] = Math.min(255, Math.round(Math.sqrt(Math.max(0, sq[id] / cnt[id] - m * m)) * 4));
    pRiverMax[id] = rMax[id];
    pRiverShare[id] = Math.min(255, Math.round((rCells[id] / cnt[id]) * 255 * 4));
  }
  log.info(`${unmeasured} provinces smaller than one cell (unmeasured: they read as their terrain type alone)`);

  // -- per border ------------------------------------------------------------
  const E = new Map(); // key a*2^20+b (a<b) → [cells, Σ border height, river max, river cells]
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
  const adj = readU32('adjacency.bin');
  const aMax = adj[0];
  const offsets = adj.subarray(1, aMax + 3);
  const list = adj.subarray(aMax + 3);
  const count = list.length;
  const eLen = new Uint16Array(count), eRidge = new Int8Array(count);
  const eRiver = new Uint8Array(count), eShare = new Uint8Array(count);
  let measured = 0;
  for (let p = 0; p <= aMax; p++) {
    for (let k = offsets[p]; k < offsets[p + 1]; k++) {
      const q = list[k];
      const e = E.get(p < q ? p * 1048576 + q : q * 1048576 + p);
      if (!e) continue;
      measured++;
      eLen[k] = Math.min(65535, e[0]);
      const borderH = e[1] / e[0];
      // The ridge: how far the border stands above the ground of both its
      // provinces. Positive = the border follows a crest; negative = a valley
      // (a river line or a pass).
      const around = ((meanH[p] || borderH) + (meanH[q] || borderH)) / 2;
      eRidge[k] = Math.max(-127, Math.min(127, Math.round(borderH - around)));
      eRiver[k] = e[2];
      eShare[k] = Math.min(255, Math.round((e[3] / e[0]) * 255));
    }
  }
  log.info(`${measured} of ${count} directed borders measured (${((measured / count) * 100).toFixed(1)}%)`);

  const prov = Buffer.alloc(4 + 5 * N);
  prov.writeUInt32LE(maxId, 0);
  [pElev, pRelief, pRough, pRiverMax, pRiverShare].forEach((pl, k) => Buffer.from(pl.buffer).copy(prov, 4 + k * N));
  fs.writeFileSync(path.join(PATHS.mapOut, 'terrain_prov.bin'), prov);

  const edge = Buffer.alloc(4 + 5 * count);
  edge.writeUInt32LE(count, 0);
  Buffer.from(eLen.buffer).copy(edge, 4);
  Buffer.from(eRidge.buffer).copy(edge, 4 + 2 * count);
  Buffer.from(eRiver.buffer).copy(edge, 4 + 3 * count);
  Buffer.from(eShare.buffer).copy(edge, 4 + 4 * count);
  fs.writeFileSync(path.join(PATHS.mapOut, 'terrain_edge.bin'), edge);
  log.ok(`terrain features written in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) buildTerrain();
