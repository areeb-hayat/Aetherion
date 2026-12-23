/**
 * The ground of the map: public/data/ground (one sheet of the world, and tiles in three finer levels, config/mapLook TILES).
 *   node --max-old-space-size=4096 scripts/art/build-ground-tiles.mjs [all | sheet]
 * Sources, both free of rights and listed in CREDITS.md; they are fetched once into scripts/etl/.cache/bmng:
 *   Blue Marble Next Generation, July, with topography (NASA Earth Observatory): the land from above, 500 m to a pixel
 *   the same with bathymetry: the floor of the sea
 *   Shaded relief (Natural Earth): light and shadow of the hills alone
 * Colours are lifted a little so they sit beside the strong country colours; the sea's blue is taken off the coast, because our own
 * coastline is drawn finer. RGB = the land; alpha = relief. The depth of the sea is a small picture of its own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
sharp.cache(false); sharp.concurrency(6);
const IN = 'scripts/etl/.cache/bmng', OUT = 'public/data/ground', WORK = path.join(IN, 'work');
const BM = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng', big = { limitInputPixels: false };
const QUADS = ['A1', 'B1', 'C1', 'D1', 'A2', 'B2', 'C2', 'D2'];
fs.mkdirSync(WORK, { recursive: true });
async function get(url, file) { const to = path.join(IN, file); if (fs.existsSync(to)) return to; console.log('fetching', url); const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); fs.writeFileSync(to, Buffer.from(await r.arrayBuffer())); return to; }
for (const q of QUADS) await get(`${BM}/bmng-topography/july/world.topo.200407.3x21600x21600.${q}.jpg`, `topo.${q}.jpg`);
const bathy = await get(`${BM}/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x10800.jpg`, 'bathy.jpg');
const zip = await get('https://naciscdn.org/naturalearth/10m/raster/SR_HR.zip', 'SR_HR.zip');
if (!fs.existsSync(path.join(IN, 'SR_HR.tif'))) execFileSync('C:/Windows/System32/tar.exe', ['-xf', path.resolve(zip)], { cwd: IN });
const relief = path.join(IN, 'SR_HR.tif');

const PX = 512, RIM = 4, FLAT = 0.7 * 255;
/** Lift the shadows, a little more colour, a little warmer: the land in daylight, not from orbit. */
const curve = Uint8Array.from({ length: 256 }, (_, i) => Math.round(255 * Math.min(1, (i / 255) ** 0.72 * 1.02)));
function grade(d, i) {
  const r = curve[d[i]], g = curve[d[i + 1]], b = curve[d[i + 2]], l = 0.3 * r + 0.59 * g + 0.11 * b, k = 1.22;
  d[i] = Math.max(0, Math.min(255, l + (r - l) * k + 3)); d[i + 1] = Math.max(0, Math.min(255, l + (g - l) * k + 2)); d[i + 2] = Math.max(0, Math.min(255, l + (b - l) * k - 4));
}
const meta = await sharp(relief, big).metadata();
const plain = (await sharp(relief, big).extract({ left: 12600, top: 3900, width: 200, height: 200 }).greyscale().raw().toBuffer()); // the west Siberian plain or near: the grey of flat ground
let flat = 0; { const h = new Array(256).fill(0); for (const v of await sharp(relief, big).resize(1024, 512).greyscale().raw().toBuffer()) h[v]++; flat = h.indexOf(Math.max(...h)); } void plain;
console.log('relief', meta.width, meta.height, 'flat ground is grey', flat);

/** One quarter of a half of the world at `size` px: colours with the sea taken out, relief in alpha. */
async function quad(qi, size) {
  const q = QUADS[qi], n = size * size;
  const rgb = await sharp(path.join(IN, `topo.${q}.jpg`), big).resize(size, size, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer();
  const w = meta.width / 4, h = meta.height / 2, sr = await sharp(relief, big).extract({ left: Math.round((qi % 4) * w), top: Math.round((qi >> 2) * h), width: Math.floor(w), height: Math.floor(h) }).resize(size, size, { kernel: 'cubic' }).greyscale().raw().toBuffer();
  // sea in the source is one flat dark blue
  const land = Buffer.alloc(n); let any = 0;
  for (let i = 0; i < n; i++) { const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2]; const sea = b > r + 9 && b > g + 6 && r < 26 && g < 32; if (!sea) { land[i] = 255; any++; } }
  for (let i = 0; i < n; i++) grade(rgb, i * 3);
  const out = Buffer.alloc(n * 4);
  // the land's colours are drawn out over the water, near first, then wide
  const pre = Buffer.alloc(n * 4); for (let i = 0; i < n; i++) if (land[i]) { pre[i * 4] = rgb[i * 3]; pre[i * 4 + 1] = rgb[i * 3 + 1]; pre[i * 4 + 2] = rgb[i * 3 + 2]; pre[i * 4 + 3] = 255; }
  const s = size / 8192, wide = [];
  for (const sigma of [3 * s + 0.4, 14 * s + 0.4]) wide.push(await sharp(pre, { raw: { width: size, height: size, channels: 4 }, ...big }).blur(sigma).raw().toBuffer());
  for (let i = 0; i < n; i++) {
    const o = i * 4; let c = null;
    if (land[i]) c = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]]; else for (const b of wide) if (b[o + 3] > 6) { c = [b[o], b[o + 1], b[o + 2]]; break; }
    out[o] = c ? c[0] : 128; out[o + 1] = c ? c[1] : 132; out[o + 2] = c ? c[2] : 104;
    const d = sr[i] - flat; out[o + 3] = Math.max(40, Math.min(255, FLAT + d * (d > 0 ? (255 - FLAT) / (255 - flat) : FLAT / flat)));
  }
  return { out, any };
}

const what = process.argv[2] ?? 'all', index = [[], [], []], WIDTHS = [8192, 16384, 32768];
const t0 = Date.now(), say = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s  ${s}`);
if (what === 'all') for (let level = 0; level < 3; level++) {
  const W = WIDTHS[level], H = W / 2, size = W / 4, file = path.join(WORK, `l${level}.raw`), row = W * 4;
  if (!fs.existsSync(file) || fs.statSync(file).size !== row * H) {
    const fd = fs.openSync(file, 'w'); fs.ftruncateSync(fd, row * H);
    for (let qi = 0; qi < 8; qi++) { const { out } = await quad(qi, size); for (let y = 0; y < size; y++) fs.writeSync(fd, out, y * size * 4, size * 4, ((qi >> 2) * size + y) * row + (qi % 4) * size * 4); say(`level ${level} ${QUADS[qi]}`); }
    fs.closeSync(fd);
  }
  // which tiles hold any land of ours: from the province mesh, so a coast drawn finer than the picture still has ground under it
  const has = landTiles(W / PX, H / PX);
  fs.mkdirSync(path.join(OUT, String(level)), { recursive: true });
  const fd = fs.openSync(file, 'r'), side = PX + RIM * 2; let bytes = 0;
  for (let ty = 0; ty < H / PX; ty++) {
    const band = Buffer.alloc(side * row);
    for (let y = 0; y < side; y++) fs.readSync(fd, band, y * row, row, Math.max(0, Math.min(H - 1, ty * PX - RIM + y)) * row);
    const jobs = [];
    for (let tx = 0; tx < W / PX; tx++) {
      if (!has.has(ty * 1000 + tx)) continue;
      const px = Buffer.alloc(side * side * 4);
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const sx = (tx * PX - RIM + x + W) % W; band.copy(px, (y * side + x) * 4, y * row + sx * 4, y * row + sx * 4 + 4); }
      index[level].push([tx, ty]);
      jobs.push(sharp(px, { raw: { width: side, height: side, channels: 4 } }).webp({ quality: level === 2 ? 74 : 80, alphaQuality: 55, effort: 4, exact: true }).toFile(path.join(OUT, String(level), `${tx}_${ty}.webp`)).then((r) => { bytes += r.size; }));
    }
    await Promise.all(jobs);
  }
  fs.closeSync(fd);
  say(`level ${level}: ${index[level].length} tiles, ${(bytes / 1e6).toFixed(1)} MB`);
}
if (what === 'all') fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));

// the sheet: 4,096 px, land from the first level, the sea's floor in alpha where there is no land
{
  const W = 4096, H = 2048, land = await sharp(fs.readFileSync(path.join(WORK, 'l0.raw')), { raw: { width: 8192, height: 4096, channels: 4 }, ...big }).resize(W, H).raw().toBuffer();
  const sea = await sharp(bathy, big).resize(W, H).removeAlpha().raw().toBuffer();
  const floor = Buffer.alloc(W * H); let seaPx = 0;
  for (let i = 0; i < W * H; i++) {
    const r = sea[i * 3], g = sea[i * 3 + 1], b = sea[i * 3 + 2];
    if (b > r + 14 && b > g) { floor[i] = Math.round(Math.max(0, Math.min(1, (0.3 * r + 0.59 * g + 0.11 * b - 12) / 70)) * 255); seaPx++; } else floor[i] = 215;
  }
  fs.mkdirSync(OUT, { recursive: true });
  const r = await sharp(land, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 84, alphaQuality: 80, effort: 5, exact: true }).toFile(path.join(OUT, 'world.webp'));
  await sharp(floor, { raw: { width: W, height: H, channels: 1 } }).blur(1.2).resize(W / 2, H / 2).webp({ quality: 80 }).toFile(path.join(OUT, 'sea.webp'));
  say(`the sheet: ${(r.size / 1e6).toFixed(1)} MB, ${Math.round((seaPx / W / H) * 100)}% sea`);
}

function landTiles(nx, ny) {
  const read = (f, T) => { const b = fs.readFileSync('public/data/map/' + f); return new T(b.buffer, b.byteOffset, b.byteLength / 4); };
  const xy = read('fill.bin', Float32Array), idx = read('fill_idx.bin', Uint32Array), got = new Set();
  const A = [1.340264, -0.081106, 0.000893, 0.003796], M = Math.sqrt(3) / 2;
  const n = xy.length / 2, u = new Float32Array(n), v = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = xy[i * 2], y = xy[i * 2 + 1]; let l = y;
    for (let k = 0; k < 8; k++) { const l2 = l * l, l6 = l2 ** 3; l -= (l * (A[0] + A[1] * l2 + l6 * (A[2] + A[3] * l2)) - y) / (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2)); }
    const l2 = l * l, l6 = l2 ** 3; u[i] = (M * x * (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2))) / Math.cos(l) / (Math.PI * 2) + 0.5; v[i] = 0.5 - Math.asin(Math.max(-1, Math.min(1, Math.sin(l) / M))) / Math.PI;
  }
  const e = 0.02;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2], cx = (f, lo) => Math.floor((lo ? Math.min(f[a], f[b], f[c]) : Math.max(f[a], f[b], f[c])) * (f === u ? nx : ny) + (lo ? -e : e));
    if (cx(u, false) - cx(u, true) > nx / 2) continue;
    for (let y = Math.max(0, cx(v, true)); y <= Math.min(ny - 1, cx(v, false)); y++) for (let x = cx(u, true); x <= cx(u, false); x++) got.add(y * 1000 + ((x + nx) % nx));
  }
  return got;
}
