/**
 * Atlas for the tile map art: reads the licensed pack PNGs from public/assets/tiles,
 * crops the coast bands, softens the ground edges, scales everything and packs it into one atlas.
 *   → returns { png, cells: [{name, x, y, w, h, pw, ph}], size: [W, H] }
 */
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { LAYOUT } from '../../src/config/mapArt.ts';

const DIR = path.resolve(import.meta.dirname, '../../public/assets/tiles');

/** Tiles the layout can use, by stem. Unused ones are listed in SOURCE.md. */
export const USED = [
  'plains', 'plainsFarm', 'field', 'woodlands', 'hills', 'highlands', 'hillsMine', 'mountain', 'mountainSnow',
  'scrubland', 'tropicalPlains', 'forestBroadleaf', 'forestPine', 'forestPineSnowCovered', 'forestForester',
  'dirtCold', 'plainsColdSnowTransition', 'snowField',
  'desertDunes', 'desertYellowHills', 'desertRedDirt', 'desertYellowCactiForest', 'desertRedForest',
  'desertRedMountains', 'desertYellowMesaLarge', 'desertOasis',
  'jungle', 'swamp', 'bog', 'marsh', 'wetlands', 'sandPalms',
  'ashPlains', 'forestBurnedDirt', 'lavaField', 'burnedTree', 'volcanoActive', 'lavaCone',
  
  'coast1000-00', 'coast1000-river1000-00',
];

const read = (stem) => PNG.sync.read(fs.readFileSync(path.join(DIR, stem.endsWith('03') || stem.includes('-') ? `${stem}.png` : `${stem}00.png`)));

/** Bilinear scale on premultiplied alpha (area-ish for the 0.75 we use). */
function scale(src, f) {
  const w = Math.max(1, Math.round(src.width * f)), h = Math.max(1, Math.round(src.height * f));
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = (x + 0.5) / f - 0.5, sy = (y + 0.5) / f - 0.5;
    let r = 0, g = 0, b = 0, a = 0, ws = 0;
    // 2x2 box around the sample, which for 0.75 averages the right amount of source
    for (let dy = -0.5; dy <= 0.5; dy += 1) for (let dx = -0.5; dx <= 0.5; dx += 1) {
      const px = Math.max(0, Math.min(src.width - 1, Math.round(sx + dx))), py = Math.max(0, Math.min(src.height - 1, Math.round(sy + dy)));
      const j = (py * src.width + px) * 4, al = src.data[j + 3] / 255;
      r += src.data[j] * al; g += src.data[j + 1] * al; b += src.data[j + 2] * al; a += al; ws++;
    }
    const o = (y * w + x) * 4;
    if (a > 0) { out.data[o] = r / a; out.data[o + 1] = g / a; out.data[o + 2] = b / a; }
    out.data[o + 3] = Math.round((a / ws) * 255);
  }
  return out;
}

/** Soften the sides and front of a full tile's ground square so neighbouring pieces melt into one another
 *  (the painted relief above it is left alone). */
function feather(src, F = Math.round(LAYOUT.feather * 256)) {
  if (src.width !== 256 || src.height !== 384) return src;
  for (let y = 128; y < 384; y++) for (let x = 0; x < 256; x++) {
    const d = Math.min(x, 255 - x, (383 - y) * 1.3);
    if (d >= F) continue;
    const t = Math.max(0, d / F), k = t * t * (3 - 2 * t);
    const i = (y * 256 + x) * 4 + 3;
    src.data[i] = Math.round(src.data[i] * k);
  }
  return src;
}

/** Alpha-weighted mean colour (0..1) of a tile's ground (its bottom square), or of the whole sprite if it is small. */
function average(p) {
  const y0 = p.width === 256 && p.height === 384 ? 128 : 0;
  let r = 0, g = 0, b = 0, w = 0;
  for (let y = y0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const i = (y * p.width + x) * 4, a = p.data[i + 3] / 255;
    r += p.data[i] * a; g += p.data[i + 1] * a; b += p.data[i + 2] * a; w += a;
  }
  return w ? [r / w / 255, g / w / 255, b / w / 255] : [0.5, 0.5, 0.5];
}

function crop(src, x0, y0, w, h) {
  const out = new PNG({ width: w, height: h });
  PNG.bitblt(src, out, x0, y0, w, h, 0, 0);
  return out;
}

export function buildAtlas() {
  const f = LAYOUT.atlasScale;
  const items = []; // {name, png, pw, ph} png at final scale, pw/ph = original tile px
  for (const stem of USED) {
    let p = read(stem);
    if (stem.startsWith('coast')) p = crop(p, 0, 117, 256, 54); // the shore band only
    else p = feather(p);
    items.push({ name: stem, png: scale(p, f), pw: p.width, ph: p.height, avg: average(p) });
  }
  // Shelf pack, 2px gutter with edge extrusion so mip/bilinear never bleeds a neighbour.
  const G = 2, W = 4096;
  items.sort((a, b) => b.png.height - a.png.height);
  let x = 0, y = 0, rowH = 0;
  const placed = [];
  for (const it of items) {
    const w = it.png.width + G * 2, h = it.png.height + G * 2;
    if (x + w > W) { x = 0; y += rowH; rowH = 0; }
    placed.push({ ...it, x: x + G, y: y + G });
    x += w; rowH = Math.max(rowH, h);
  }
  const H = 1 << Math.ceil(Math.log2(y + rowH));
  const atlas = new PNG({ width: W, height: H });
  for (const it of placed) {
    const { png } = it;
    for (let yy = -G; yy < png.height + G; yy++) for (let xx = -G; xx < png.width + G; xx++) {
      const sx = Math.max(0, Math.min(png.width - 1, xx)), sy = Math.max(0, Math.min(png.height - 1, yy));
      const s = (sy * png.width + sx) * 4, d = ((it.y + yy) * W + it.x + xx) * 4;
      atlas.data[d] = png.data[s]; atlas.data[d + 1] = png.data[s + 1]; atlas.data[d + 2] = png.data[s + 2];
      // gutter keeps the edge pixel's colour but fades alpha only inside the tile's own transparency
      atlas.data[d + 3] = png.data[s + 3];
    }
  }
  placed.sort((a, b) => a.name.localeCompare(b.name));
  return {
    png: PNG.sync.write(atlas),
    cells: placed.map((p) => ({ name: p.name, x: p.x, y: p.y, w: p.png.width, h: p.png.height, pw: p.pw, ph: p.ph, avg: p.avg.map((v) => +v.toFixed(3)) })),
    size: [W, H],
  };
}
