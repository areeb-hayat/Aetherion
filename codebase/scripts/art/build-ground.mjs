/**
 * Bakes the painted splat ground:  node --max-old-space-size=8192 scripts/art/build-ground.mjs
 *   public/assets/ground/swatches.png   13 seamless painted swatches (one pack tile's interior each), stacked
 *   public/assets/ground/weights-a.png  RGBA: grass, scrub, dirt, sand        (equirectangular)
 *   public/assets/ground/weights-b.png  RGBA: forest, highland, rock, snow
 *   public/assets/ground/weights-c.png  RGBA: marsh, red desert, jungle, tundra (half size)
 *   public/assets/ground/edges.png      RG: distance to another nation / to another province
 *   public/assets/ground/ground.json    per-province dominant material, for the checks
 *
 * Deterministic: everything comes from the province data, the elevation map and seeded noise.
 * Re-run after the province ids change. See GROUND in src/config/mapArt.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { GROUND_MATERIALS, GROUND_CLASSES, GROUND, MAT } from '../../src/config/mapArt.ts';
import { invEqualEarth } from '../../src/map/art/eqearth.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = path.join(ROOT, 'public/data');
const TILES = path.join(ROOT, 'public/assets/tiles');
const OUT = path.join(ROOT, 'public/assets/ground');
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const W = GROUND.w, H = GROUND.h, NPX = W * H;

// ---- 1. swatches: a big seamless picture per material, quilted from the tile's own interior -----------
// Random patches of the painted square are laid on a torus, each chosen to match what is already there along
// its overlap and feathered into it. The result repeats only every ~3 tile-widths and never mirrors.
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const SZ = GROUND.swatch, NM = GROUND_MATERIALS.length;
{
  const sheet = new PNG({ width: SZ, height: SZ * NM });
  GROUND_MATERIALS.forEach((name, li) => {
    const p = PNG.sync.read(fs.readFileSync(path.join(TILES, `${name}00.png`)));
    const x0 = 14, y0 = 128 + 14, n = 256 - 28; // the painted square without its dark outline
    const rng = mulberry(1234 + li * 77);
    const P = 112, V = 28, STEP = P - V, G = SZ / STEP; // G patches per side
    const acc = new Float32Array(SZ * SZ * 3), wsum = new Float32Array(SZ * SZ);
    const px = (sx, sy, c) => p.data[((y0 + sy) * 256 + x0 + sx) * 4 + c];
    const win = (i) => Math.min(1, (i + 1) / V, (P - i) / V); // feather ramp
    for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
      const ox = gx * STEP, oy = gy * STEP;
      let best = null, bestCost = Infinity;
      for (let k = 0; k < 48; k++) {
        const sx = Math.floor(rng() * (n - P)), sy = Math.floor(rng() * (n - P));
        let cost = 0, cnt = 0;
        for (let y = 0; y < P; y += 3) for (let x = 0; x < P; x += 3) {
          const X = (ox + x) % SZ, Y = (oy + y) % SZ, w = wsum[Y * SZ + X];
          if (w < 0.3) continue;
          for (let c = 0; c < 3; c++) { const d = px(sx + x, sy + y, c) - acc[(Y * SZ + X) * 3 + c] / w; cost += d * d; }
          cnt++;
        }
        cost = cnt ? cost / cnt : rng();
        if (cost < bestCost) { bestCost = cost; best = [sx, sy]; }
      }
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
        const w = win(x) * win(y), X = (ox + x) % SZ, Y = (oy + y) % SZ, o = Y * SZ + X;
        for (let c = 0; c < 3; c++) acc[o * 3 + c] += px(best[0] + x, best[1] + y, c) * w;
        wsum[o] += w;
      }
    }
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      const o = y * SZ + x, d = ((li * SZ + y) * SZ + x) * 4;
      for (let c = 0; c < 3; c++) sheet.data[d + c] = acc[o * 3 + c] / Math.max(wsum[o], 1e-6);
      sheet.data[d + 3] = 255;
    }
  });
  // high-pass: keep the strokes and the colour, lose the slow brightness drift that would repeat as stripes
  for (let li = 0; li < NM; li++) {
    const r = 70, sig = 34, ker = []; let ks = 0;
    for (let q = -r; q <= r; q++) { const v = Math.exp(-(q * q) / (2 * sig * sig)); ker.push(v); ks += v; }
    const base = li * SZ * SZ * 4, tmp = new Float32Array(SZ * SZ * 3), lo = new Float32Array(SZ * SZ * 3), mean = [0, 0, 0];
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) for (let c = 0; c < 3; c++) { let a = 0; for (let q = -r; q <= r; q++) a += sheet.data[base + (y * SZ + ((x + q + SZ) % SZ)) * 4 + c] * ker[q + r]; tmp[(y * SZ + x) * 3 + c] = a / ks; }
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) for (let c = 0; c < 3; c++) { let a = 0; for (let q = -r; q <= r; q++) a += tmp[(((y + q + SZ) % SZ) * SZ + x) * 3 + c] * ker[q + r]; lo[(y * SZ + x) * 3 + c] = a / ks; mean[c] += sheet.data[base + (y * SZ + x) * 4 + c] / (SZ * SZ); }
    for (let i = 0; i < SZ * SZ; i++) for (let c = 0; c < 3; c++) sheet.data[base + i * 4 + c] = Math.max(0, Math.min(255, mean[c] + (sheet.data[base + i * 4 + c] - lo[i * 3 + c]) * 1.15));
  }
  // no single mark may dominate: highlights far above the swatch's own light are pulled in, so snow and rock have no white ticks that line up into rows
  for (let li = 0; li < NM; li++) {
    const base = li * SZ * SZ * 4; let m = 0, m2 = 0;
    const L = (i) => 0.299 * sheet.data[base + i * 4] + 0.587 * sheet.data[base + i * 4 + 1] + 0.114 * sheet.data[base + i * 4 + 2];
    for (let i = 0; i < SZ * SZ; i++) { const l = L(i); m += l; m2 += l * l; }
    m /= SZ * SZ; const sd = Math.sqrt(Math.max(1e-6, m2 / (SZ * SZ) - m * m)), cap = m + 0.9 * sd;
    for (let i = 0; i < SZ * SZ; i++) { const l = L(i); if (l <= cap) continue; const f = (cap + (l - cap) * 0.3) / l; for (let c = 0; c < 3; c++) sheet.data[base + i * 4 + c] *= f; }
  }
  fs.writeFileSync(path.join(OUT, 'swatches.png'), PNG.sync.write(sheet, { colorType: 2, deflateLevel: 9 }));
  log('swatches', NM);
}

// ---- 2. province id raster (equirectangular) -------------------------------------------------------
const f32 = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const u32 = (f) => { const b = fs.readFileSync(f); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const world = JSON.parse(fs.readFileSync(path.join(DATA, 'world.json'), 'utf8'));
const classOf = new Map(world.provinces.map((p) => [p.id, p.data?.terrain ?? null]));
const nationOf = new Map(world.provinces.map((p) => [p.id, p.nationId ?? null]));
const ids = new Int32Array(NPX); // province id per pixel, 0 = none
{
  const fill = f32(path.join(DATA, 'map/fill.bin')), fid = f32(path.join(DATA, 'map/fill_id.bin')), fidx = u32(path.join(DATA, 'map/fill_idx.bin'));
  const nv = fill.length / 2, vx = new Float32Array(nv), vy = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const [lng, lat] = invEqualEarth(fill[i * 2], fill[i * 2 + 1]);
    vx[i] = ((lng / Math.PI + 1) / 2) * W; vy[i] = (0.5 - lat / Math.PI) * H;
  }
  for (let t = 0; t < fidx.length; t += 3) {
    const a = fidx[t], b = fidx[t + 1], c = fidx[t + 2];
    const minx = Math.min(vx[a], vx[b], vx[c]), maxx = Math.max(vx[a], vx[b], vx[c]);
    if (maxx - minx > W / 2) continue; // wrapped at the antimeridian
    const miny = Math.min(vy[a], vy[b], vy[c]), maxy = Math.max(vy[a], vy[b], vy[c]);
    const id = fid[a] | 0;
    const den = (vy[b] - vy[c]) * (vx[a] - vx[c]) + (vx[c] - vx[b]) * (vy[a] - vy[c]);
    if (Math.abs(den) < 1e-12) continue;
    for (let y = Math.max(0, Math.ceil(miny - 0.5)); y <= Math.min(H - 1, Math.floor(maxy - 0.5)); y++) {
      for (let x = Math.max(0, Math.ceil(minx - 0.5)); x <= Math.min(W - 1, Math.floor(maxx - 0.5)); x++) {
        const px = x + 0.5, py = y + 0.5;
        const l1 = ((vy[b] - vy[c]) * (px - vx[c]) + (vx[c] - vx[b]) * (py - vy[c])) / den;
        const l2 = ((vy[c] - vy[a]) * (px - vx[c]) + (vx[a] - vx[c]) * (py - vy[c])) / den;
        if (l1 >= 0 && l2 >= 0 && 1 - l1 - l2 >= 0) ids[y * W + x] = id;
      }
    }
  }
  log('raster', ids.reduce((n, v) => n + (v > 0 ? 1 : 0), 0), 'px covered');
}
// close pin-holes: a pixel no triangle centre hit takes its neighbours' id
for (let pass = 0; pass < 3; pass++) {
  const snap = ids.slice();
  for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (snap[i]) continue;
    const xl = (x + W - 1) % W, xr = (x + 1) % W;
    const a = snap[y * W + xl], b = snap[y * W + xr], c = snap[i - W], d = snap[i + W];
    if (a && (a === b || a === c || a === d)) ids[i] = a; else if (b && (b === c || b === d)) ids[i] = b; else if (c && c === d) ids[i] = c;
  }
}
const isLand = (id) => id > 0 && !!GROUND_CLASSES[classOf.get(id)];

// ---- 3. elevation ---------------------------------------------------------------------------------
const elev = new Float32Array(NPX);
{
  const d = jpeg.decode(fs.readFileSync(path.join(DATA, 'map/elevation.jpg')), { useTArray: true, maxMemoryUsageInMB: 3000 });
  const sx = d.width / W, sy = d.height / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { s += d.data[(((y * sy + j) | 0) * d.width + ((x * sx + i) | 0)) * 4]; n++; }
    elev[y * W + x] = s / n / 255;
  }
  log('elevation', d.width, 'x', d.height);
}

// smoothed height for lighting: the shipped jpeg shows its 8x8 blocks in a hillshade, so blur it and keep 16 bits (R = whole, G = fraction)
{
  const sm = new Float32Array(NPX), tmp = new Float32Array(NPX), r = 5, ker = []; let ks = 0;
  for (let k = -r; k <= r; k++) { const v = Math.exp(-(k * k) / (2 * 2.2 * 2.2)); ker.push(v); ks += v; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) a += elev[y * W + ((x + k + W) % W)] * ker[k + r]; tmp[y * W + x] = a / ks; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) a += tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x] * ker[k + r]; sm[y * W + x] = a / ks; }
  const png = new PNG({ width: W, height: H });
  for (let i = 0; i < NPX; i++) { const v = Math.max(0, Math.min(0.99999, sm[i])) * 255, whole = Math.floor(v); png.data[i * 4] = whole; png.data[i * 4 + 1] = Math.round((v - whole) * 255); png.data[i * 4 + 2] = 0; png.data[i * 4 + 3] = 255; }
  fs.writeFileSync(path.join(OUT, 'dem.png'), PNG.sync.write(png, { deflateLevel: 9 }));
  log('dem');
}

// ---- 4. per-province ladder position ---------------------------------------------------------------
// seeded 3D value noise on the sphere, so there is no seam and no pole squeeze
const hash3 = (x, y, z, s) => { let h = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise3(x, y, z, s) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash3(ix, iy, iz, s), hash3(ix + 1, iy, iz, s), u), L(hash3(ix, iy + 1, iz, s), hash3(ix + 1, iy + 1, iz, s), u), v),
    L(L(hash3(ix, iy, iz + 1, s), hash3(ix + 1, iy, iz + 1, s), u), L(hash3(ix, iy + 1, iz + 1, s), hash3(ix + 1, iy + 1, iz + 1, s), u), v), w);
}
const fbm = (x, y, z, s, f) => 0.55 * noise3(x * f, y * f, z * f, s) + 0.3 * noise3(x * f * 2.3 + 7, y * f * 2.3, z * f * 2.3, s + 1) + 0.15 * noise3(x * f * 5.1, y * f * 5.1 + 3, z * f * 5.1, s + 2);
const sph = new Float32Array(NPX * 3);
for (let y = 0; y < H; y++) {
  const lat = (0.5 - (y + 0.5) / H) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
  for (let x = 0; x < W; x++) { const lng = ((x + 0.5) / W - 0.5) * 2 * Math.PI, i = (y * W + x) * 3; sph[i] = cl * Math.sin(lng); sph[i + 1] = sl; sph[i + 2] = cl * Math.cos(lng); }
}
// group pixels by province
const maxId = Math.max(...world.provinces.map((p) => p.id));
const cnt = new Uint32Array(maxId + 2);
for (let i = 0; i < NPX; i++) if (ids[i] > 0 && ids[i] <= maxId) cnt[ids[i] + 1]++;
for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];
const pos = cnt.slice(), byProv = new Uint32Array(cnt[cnt.length - 1]);
for (let i = 0; i < NPX; i++) if (ids[i] > 0 && ids[i] <= maxId) byProv[pos[ids[i]]++] = i;
const wts = new Float32Array(NPX * NM); // material weights per pixel
const rankOf = (arr) => { const idx = Array.from(arr.keys()).sort((a, b) => arr[a] - arr[b]); const r = new Float32Array(arr.length); idx.forEach((k, j) => { r[k] = arr.length > 1 ? j / (arr.length - 1) : 0.5; }); return r; };
const dominant = new Map();
for (let pid = 1; pid <= maxId; pid++) {
  const a0 = cnt[pid], a1 = cnt[pid + 1], n = a1 - a0;
  const cls = GROUND_CLASSES[classOf.get(pid)];
  if (!cls || !n) continue;
  let es = 0; for (let k = a0; k < a1; k++) es += elev[byProv[k]];
  const em = es / n;
  const anom = new Float32Array(n), nf = new Float32Array(n), reg = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const i = byProv[a0 + k], x = sph[i * 3], y = sph[i * 3 + 1], z = sph[i * 3 + 2];
    const wx = x + 0.04 * (noise3(x * 9, y * 9, z * 9, 11) - 0.5), wy = y + 0.04 * (noise3(x * 9 + 5, y * 9, z * 9, 12) - 0.5), wz = z + 0.04 * (noise3(x * 9, y * 9 + 5, z * 9, 13) - 0.5); // domain warp
    const noise = fbm(wx, wy, wz, 21, 38);
    anom[k] = 0.5 * (elev[i] - em) * 6 + 0.2 * elev[i] * 2 + 0.5 * (noise - 0.5) * 2;
    nf[k] = fbm(wx, wy, wz, 31, 55);
    reg[k] = noise3(x * 6, y * 6, z * 6, 41);
  }
  const rk = rankOf(anom), rf = rankOf(nf);
  for (let k = 0; k < n; k++) {
    const i = byProv[a0 + k];
    // 55% of the province is exactly its own rung; the rest steps up or down the ladder
    const d = (rk[k] - 0.5) * 2, ramp = Math.sign(d) * Math.max(0, Math.abs(d) - 0.78) / 0.22;
    let u = cls.at + ramp * cls.reach;
    const lad = cls.ladder.slice();
    if (classOf.get(pid) === 'DESERT' && reg[k] > 0.55) for (let j = 0; j < lad.length; j++) if (lad[j] === MAT.N) lad[j] = MAT.R; // regional red desert
    u = Math.max(0, Math.min(lad.length - 1, u));
    const j = Math.min(lad.length - 2, Math.floor(u)), f = lad.length > 1 ? u - j : 0;
    const o = i * NM;
    if (lad.length === 1) wts[o + lad[0]] = 1; else { wts[o + lad[j]] += 1 - f; wts[o + lad[j + 1]] += f; }
    // woodland clumps on classes that carry some forest: the top slice of a noise field
    if (cls.forest > 0) {
      const fa = Math.max(0, Math.min(1, (rf[k] - (1 - cls.forest * 0.65)) / 0.04));
      if (fa > 0) { for (let m = 0; m < NM; m++) wts[o + m] *= 1 - fa; wts[o + MAT.F] += fa; }
    }
    // far north and south: grass gives way to tundra, scrub to dirt
    const lat = Math.abs(Math.asin(sph[i * 3 + 1])) * 57.29578, c = Math.max(0, Math.min(1, (lat - GROUND.coldStart) / (GROUND.coldFull - GROUND.coldStart)));
    if (c > 0) {
      const g = wts[o + MAT.G] * c, s = wts[o + MAT.S] * c, fo = wts[o + MAT.F] * c * 0.0;
      wts[o + MAT.G] -= g; wts[o + MAT.T] += g * 0.8; wts[o + MAT.W] += g * 0.2 * (lat > 66 ? 1 : 0.2); wts[o + MAT.G] += g * 0.2 * (lat > 66 ? 0 : 0.8);
      wts[o + MAT.S] -= s; wts[o + MAT.D] += s; void fo;
    }
  }
}
log('weights per province'); if (process.env.DBG) { for (const [n,lo,la] of [['alps',10,46.5],['kansas',-98,39],['sahara',10,25]]) { const i=Math.floor((90-la)/180*H)*W+Math.floor((lo+180)/360*W); console.log(n, ids[i], classOf.get(ids[i]), Array.from(wts.slice(i*NM,i*NM+NM)).map(v=>v.toFixed(2)).join(' ')); } }

// ---- 5. blur across province borders (normalised over land), then spread into the sea ---------------
const land = new Uint8Array(NPX);
for (let i = 0; i < NPX; i++) land[i] = isLand(ids[i]) ? 1 : 0;
function blurPass(src, dst, horizontal, sigma, ch) {
  const r = Math.ceil(sigma * 2.5), ker = [];
  for (let k = -r; k <= r; k++) ker.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  const acc = new Float32Array(ch);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!src.m[i]) { dst.m[i] = 0; continue; } // only land pixels are blurred; the sea borrows from the shore afterwards
    acc.fill(0); let wsum = 0;
    for (let k = -r; k <= r; k++) {
      const xx = horizontal ? (x + k + W) % W : x, yy = horizontal ? y : Math.min(H - 1, Math.max(0, y + k)), j = yy * W + xx;
      if (!src.m[j]) continue;
      const kv = ker[k + r]; wsum += kv;
      for (let c = 0; c < ch; c++) acc[c] += src.v[j * ch + c] * kv;
    }
    for (let c = 0; c < ch; c++) dst.v[i * ch + c] = acc[c] / wsum;
    dst.m[i] = 1;
  }
}
{
  const mk = () => ({ v: new Float32Array(NPX * NM), m: new Uint8Array(NPX) });
  const a = mk(), b = mk();
  blurPass({ v: wts, m: land }, a, true, GROUND.blur, NM);
  blurPass(a, b, false, GROUND.blur, NM);
  a.v = null;
  wts.set(b.v);
  // every other pixel takes the weights of its nearest land pixel (so a shore pixel just over the line is never empty)
  const src = new Int32Array(NPX).fill(-1);
  for (let i = 0; i < NPX; i++) if (land[i]) src[i] = i;
  const dist = (i, j) => { const dx = Math.abs((i % W) - (j % W)), dy = Math.abs(((i / W) | 0) - ((j / W) | 0)); return dx * dx + dy * dy; };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; for (const j of [x ? i - 1 : -1, y ? i - W : -1, x && y ? i - W - 1 : -1, x < W - 1 && y ? i - W + 1 : -1]) if (j >= 0 && src[j] >= 0 && (src[i] < 0 || dist(i, src[j]) < dist(i, src[i]))) src[i] = src[j]; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; for (const j of [x < W - 1 ? i + 1 : -1, y < H - 1 ? i + W : -1, x < W - 1 && y < H - 1 ? i + W + 1 : -1, x && y < H - 1 ? i + W - 1 : -1]) if (j >= 0 && src[j] >= 0 && (src[i] < 0 || dist(i, src[j]) < dist(i, src[i]))) src[i] = src[j]; }
  }
  for (let i = 0; i < NPX; i++) if (!land[i] && src[i] >= 0) for (let c = 0; c < NM; c++) wts[i * NM + c] = wts[src[i] * NM + c];
  log('blurred');
}
// the dominant ground of a province must be its data class: where blur from a neighbour won the vote, give the province's own material back
{
  let fixed = 0;
  for (let pid = 1; pid <= maxId; pid++) {
    const a0 = cnt[pid], a1 = cnt[pid + 1], n = a1 - a0, cls = classOf.get(pid), gc = GROUND_CLASSES[cls];
    if (!gc || n < 1) continue;
    let home = gc.ladder[Math.round(gc.at)];
    const mean = () => { const m = new Float32Array(NM); for (let k = a0; k < a1; k++) for (let c = 0; c < NM; c++) m[c] += wts[byProv[k] * NM + c]; return m; };
    for (let it = 0; it < 8; it++) {
      const m = mean();
      if (cls === 'DESERT') home = m[MAT.R] > m[MAT.N] ? MAT.R : MAT.N;
      let top = 0; for (let c = 1; c < NM; c++) if (m[c] > m[top]) top = c;
      if (top === home) break;
      if (it === 0) fixed++;
      for (let k = a0; k < a1; k++) {
        const o = byProv[k] * NM; let sum = 0;
        wts[o + home] = wts[o + home] * 1.3 + 0.12;
        for (let c = 0; c < NM; c++) sum += wts[o + c];
        for (let c = 0; c < NM; c++) wts[o + c] /= sum;
      }
    }
  }
  log('dominance restored in', fixed, 'provinces');
}
// dominant material per province, on the final weights
for (let pid = 1; pid <= maxId; pid++) {
  const a0 = cnt[pid], a1 = cnt[pid + 1], n = a1 - a0;
  if (!GROUND_CLASSES[classOf.get(pid)] || n < 12) continue;
  const s = new Float32Array(NM);
  for (let k = a0; k < a1; k++) for (let m = 0; m < NM; m++) s[m] += wts[byProv[k] * NM + m];
  let best = 0; for (let m = 1; m < NM; m++) if (s[m] > s[best]) best = m;
  dominant.set(pid, [best, +(s[best] / n).toFixed(2)]);
}

// ---- 6. edges: distance to another nation and to another province (px, capped) -----------------------
const edgeN = new Uint8Array(NPX).fill(255), edgeP = new Uint8Array(NPX).fill(255);
{
  const CAPN = 9, CAPP = 3;
  for (let i = 0; i < NPX; i++) {
    const id = ids[i]; if (!id) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const j = ((y + dy) % H) * W + ((x + dx) % W), o = ids[j]; if (!o || o === id) continue;
      edgeP[i] = 0; edgeP[j] = 0;
      const a = nationOf.get(id), b = nationOf.get(o);
      if (a && b && a !== b) { edgeN[i] = 0; edgeN[j] = 0; }
    }
  }
  const chamfer = (arr, cap) => { // two-pass distance transform
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = arr[i]; if (x) v = Math.min(v, arr[i - 1] + 1); if (y) v = Math.min(v, arr[i - W] + 1); arr[i] = Math.min(v, 255); }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = arr[i]; if (x < W - 1) v = Math.min(v, arr[i + 1] + 1); if (y < H - 1) v = Math.min(v, arr[i + W] + 1); arr[i] = Math.min(v, 255); }
    for (let i = 0; i < NPX; i++) arr[i] = Math.min(arr[i], cap);
  };
  chamfer(edgeN, CAPN); chamfer(edgeP, CAPP);
  // rivers: drawn into the ground as a carved channel (distance to the nearest river pixel, wider for bigger rivers)
  const edgeR = new Uint8Array(NPX).fill(255), CAPR = 4;
  {
    const rb = f32(path.join(DATA, 'map/rivers2.bin'));
    for (let o = 0; o < rb.length; ) {
      const n = rb[o], imp = rb[o + 1], rad = imp > 0.6 ? 1 : 0;
      let px0 = null;
      for (let k = 0; k < n; k++) {
        const [lng, lat] = invEqualEarth(rb[o + 2 + k * 2], rb[o + 3 + k * 2]);
        const X = ((lng / Math.PI + 1) / 2) * W, Y = (0.5 - lat / Math.PI) * H;
        if (px0 && Math.abs(X - px0[0]) < W / 2) {
          const steps = Math.ceil(Math.max(Math.abs(X - px0[0]), Math.abs(Y - px0[1]))) + 1;
          for (let t = 0; t <= steps; t++) { const x = Math.floor(px0[0] + ((X - px0[0]) * t) / steps), y = Math.floor(px0[1] + ((Y - px0[1]) * t) / steps); for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const xx = (x + dx + W) % W, yy = y + dy; if (yy >= 0 && yy < H) edgeR[yy * W + xx] = 0; } }
        }
        px0 = [X, Y];
      }
      o += 2 + n * 2;
    }
  }
  chamfer(edgeR, CAPR);
  const png = new PNG({ width: W, height: H });
  for (let i = 0; i < NPX; i++) { png.data[i * 4] = Math.round(255 * (1 - edgeN[i] / CAPN)); png.data[i * 4 + 1] = Math.round(255 * (1 - edgeP[i] / CAPP)); png.data[i * 4 + 2] = Math.round(255 * (1 - edgeR[i] / CAPR)); png.data[i * 4 + 3] = 255; }
  fs.writeFileSync(path.join(OUT, 'edges.png'), PNG.sync.write(png, { deflateLevel: 9 }));
  log('edges');
}

// ---- 7. write the weight maps ---------------------------------------------------------------------
function writeWeights(name, chans, half) {
  const w = half ? W / 2 : W, h = half ? H / 2 : H, png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    for (let c = 0; c < 4; c++) {
      let s = 0;
      if (half) { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) s += wts[((y * 2 + j) * W + x * 2 + i) * NM + chans + c]; s /= 4; } else s = wts[(y * W + x) * NM + chans + c];
      png.data[o + c] = Math.max(0, Math.min(255, Math.round(s * 255)));
    }
  }
  fs.writeFileSync(path.join(OUT, name), PNG.sync.write(png, { deflateLevel: 9 }));
}
// material layout: a = 0..3, b = 4..7, c = 8..11
writeWeights('weights-a.png', 0, false);
writeWeights('weights-b.png', 4, false);
writeWeights('weights-c.png', 8, true);
fs.writeFileSync(path.join(OUT, 'ground.json'), JSON.stringify({ version: 1, materials: GROUND_MATERIALS, size: [W, H], dominant: Object.fromEntries([...dominant].map(([k, v]) => [k, v])) }));
log('written', dominant.size, 'provinces judged');
