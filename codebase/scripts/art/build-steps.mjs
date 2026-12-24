/**
 * The stepped land of the map: node --max-old-space-size=8192 scripts/art/build-steps.mjs   (after `pnpm etl:zones`)
 *   public/data/map/steps.json   how many triangles stand at each step or higher
 *   public/data/map/steps.bin    two bytes a zone, in the order of zones.json (its step, its kind of land), then triangles over the
 *                                corners of zones_poly.bin, the highest zones first, so "this step and all above" is the head of the list
 *
 * Every zone stands as high as the ground under it (our own height map, elevation.jpg, held to what its terrain allows), so a step is
 * a union of whole zones and every edge of every step lies on a zone border. Same input, same bytes. Settings: STEPS in config/mapLook.
 */
import fs from 'node:fs';
import jpeg from 'jpeg-js';
import earcut from 'earcut';
import { STEPS } from '../../src/config/mapLook.ts';
import { invEqualEarth } from '../../src/map/data/sphere.ts';

const DIR = 'public/data/map/', B = STEPS.bake, { w: W, h: H } = B.grid, N = W * H, t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
const zones = JSON.parse(fs.readFileSync(DIR + 'zones.json', 'utf8')).zones;
const buf = fs.readFileSync(DIR + 'zones_poly.bin'), poly = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const kinds = Object.keys(STEPS.kinds);

// ---- the zones on a grid of longitude and latitude ----------------------------------------------------------------------------
const cell = new Int32Array(N).fill(-1), prov = new Int32Array(N), own = new Float32Array(N), rings = [];
const gx = new Float32Array(poly.length / 2), gy = new Float32Array(poly.length / 2);
for (let i = 0; i < gx.length; i++) { const [lng, lat] = invEqualEarth(poly[i * 2], poly[i * 2 + 1]); gx[i] = (lng / Math.PI + 1) / 2 * W; gy[i] = (0.5 - lat / Math.PI) * H; }
zones.forEach((z, zi) => {
  const rs = []; let o = z.po / 2, wide = false, y0 = H, y1 = 0;
  for (const n of z.pr) { rs.push([o, n]); for (let k = 0; k < n; k++) { if (Math.abs(gx[o + k] - gx[o + (k + 1) % n]) > W / 2) wide = true; y0 = Math.min(y0, gy[o + k]); y1 = Math.max(y1, gy[o + k]); } o += n; }
  rings.push({ rs, wide }); if (wide) return; // it runs over the edge of the grid
  for (let y = Math.max(0, Math.ceil(y0 - 0.5)); y <= Math.min(H - 1, Math.floor(y1 - 0.5)); y++) {
    const yy = y + 0.5, xs = [];
    for (const [s, n] of rs) for (let a = 0, b = n - 1; a < n; b = a++) { const p = s + a, q = s + b; if (gy[p] > yy !== gy[q] > yy) xs.push(gx[p] + ((yy - gy[p]) / (gy[q] - gy[p])) * (gx[q] - gx[p])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.floor(xs[k + 1] - 0.5)); x++) { const i = y * W + x; cell[i] = zi; prov[i] = z.p; own[i] = B.steps[z.t] ?? 0; }
  }
});
log(zones.length, 'zones on the grid');

// ---- heights --------------------------------------------------------------------------------------------------------------------
function blur(src, sigma) {
  const r = Math.ceil(sigma * 2.5), ker = Array.from({ length: 2 * r + 1 }, (_, k) => Math.exp(-((k - r) ** 2) / (2 * sigma * sigma))), all = ker.reduce((a, b) => a + b), tmp = new Float32Array(N), out = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) a += src[y * W + ((x + k + W) % W)] * ker[k + r]; tmp[y * W + x] = a / all; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) a += tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x] * ker[k + r]; out[y * W + x] = a / all; }
  return out;
}
let dem = new Float32Array(N);
{
  const d = jpeg.decode(fs.readFileSync(DIR + 'elevation.jpg'), { useTArray: true, maxMemoryUsageInMB: 3000 }), sx = d.width / W, sy = d.height / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { s += d.data[((y * sy + j) * d.width + (x * sx + i)) * 4]; n++; } dem[y * W + x] = s / n / 255; }
  dem = blur(dem, B.smooth);
}
// how high each cell stands among its neighbours and within its own province
let low = Float32Array.from(dem), high = Float32Array.from(dem);
{
  const cells = new Map(); for (let i = 0; i < N; i++) if (own[i]) (cells.get(prov[i]) ?? cells.set(prov[i], []).get(prov[i])).push(dem[i]);
  const span = new Map(); for (const [id, a] of cells) { a.sort((x, y) => x - y); span.set(id, [a[(a.length * 0.05) | 0], a[(a.length * 0.95) | 0]]); }
  for (let i = 0; i < N; i++) if (own[i]) [low[i], high[i]] = span.get(prov[i]);
  low = blur(low, 3); high = blur(high, 3);
}
const mean = blur(dem, B.local), dev = new Float32Array(N); for (let i = 0; i < N; i++) dev[i] = (dem[i] - mean[i]) ** 2;
const spread = blur(dev, B.local), raw = new Float32Array(N);
for (let i = 0; i < N; i++) if (own[i]) {
  const near = Math.max(0, Math.min(1, 0.5 + (dem[i] - mean[i]) / (3 * Math.sqrt(spread[i]) + 0.008))), inside = Math.max(0, Math.min(1, (dem[i] - low[i]) / Math.max(B.minRange, high[i] - low[i])));
  raw[i] = own[i] * (near * (1 - B.ownShare) + inside * B.ownShare) * 1.15;
}
log('heights');

// ---- one step a zone ------------------------------------------------------------------------------------------------------------
const most = Math.ceil(Math.max(...Object.values(B.steps))), sum = new Float64Array(zones.length), n = new Int32Array(zones.length), head = new Uint8Array(zones.length * 2);
for (let i = 0; i < N; i++) if (cell[i] >= 0) { sum[cell[i]] += raw[i]; n[cell[i]]++; }
zones.forEach((z, i) => {
  head[i * 2 + 1] = kinds.indexOf(z.t) + 1; if (!head[i * 2 + 1]) throw new Error(`no colour for ${z.t}`);
  const cap = z.g.includes('water') ? 0 : B.steps[z.t] ?? 0; if (!cap || rings[i].wide) return;
  let v = n[i] ? sum[i] / n[i] : 0;
  if (!n[i]) { const [s, k] = rings[i].rs[0]; let x = 0, y = 0; for (let j = 0; j < k; j++) { x += gx[s + j]; y += gy[s + j]; } v = raw[Math.min(H - 1, Math.max(0, Math.floor(y / k))) * W + Math.min(W - 1, Math.max(0, Math.floor(x / k)))]; }
  head[i * 2] = Math.max(0, Math.min(most, Math.floor(v + 0.5)));
});

// ---- triangles ------------------------------------------------------------------------------------------------------------------
const area = (s, k) => { let a = 0; for (let i = 0, j = k - 1; i < k; j = i++) a += poly[(s + j) * 2] * poly[(s + i) * 2 + 1] - poly[(s + i) * 2] * poly[(s + j) * 2 + 1]; return a; };
const holds = (s, k, x, y) => { let c = false; for (let i = 0, j = k - 1; i < k; j = i++) { const ax = poly[(s + i) * 2], ay = poly[(s + i) * 2 + 1], bx = poly[(s + j) * 2], by = poly[(s + j) * 2 + 1]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } return c; };
const at = Array.from({ length: most + 1 }, () => []);
zones.forEach((_, i) => {
  if (rings[i].wide) return;
  const { rs } = rings[i], way = Math.sign(area(...rs[0])) || 1, outer = rs.filter((r) => Math.sign(area(...r)) === way).map((r) => ({ r, holes: [] })), into = at[head[i * 2]];
  for (const h of rs) if (Math.sign(area(...h)) !== way) (outer.find((o) => holds(...o.r, poly[h[0] * 2], poly[h[0] * 2 + 1])) ?? outer[0])?.holes.push(h);
  for (const o of outer) {
    const flat = [], ids = [], cuts = []; for (const [k, [s, c]] of [o.r, ...o.holes].entries()) { if (k) cuts.push(ids.length); for (let j = 0; j < c; j++) { ids.push(s + j); flat.push(poly[(s + j) * 2], poly[(s + j) * 2 + 1]); } }
    for (const t of earcut(flat, cuts)) into.push(ids[t]);
  }
});
const counts = []; let all = 0; for (let l = most; l >= 0; l--) { all += at[l].length; counts[l] = all; }
const list = new Uint32Array(all); let o = 0; for (let l = most; l >= 0; l--) for (const t of at[l]) list[o++] = t;
const pad = Buffer.alloc((4 - (head.length % 4)) % 4);
fs.writeFileSync(DIR + 'steps.bin', Buffer.concat([Buffer.from(head.buffer), pad, Buffer.from(list.buffer)]));
fs.writeFileSync(DIR + 'steps.json', JSON.stringify({ zones: zones.length, kinds, counts }));
log('zones at each step', at.map((_, l) => { let k = 0; for (let i = 0; i < zones.length; i++) if (head[i * 2] === l) k++; return k; }).join(' '), '| over the edge', rings.filter((r) => r.wide).length, '|', ((head.length + list.byteLength) / 1e6).toFixed(1), 'MB');
