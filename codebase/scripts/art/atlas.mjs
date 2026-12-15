/**
 * Atlas for the tile map art: reads the licensed pack PNGs from public/assets/tiles,
 * builds the modern-city and ruined-city repaints by PALETTE REMAP (no hand painting),
 * scales everything and packs it into one atlas.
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
  'dirtVillage', 'dirtCastle', 'house', 'bridgeEW', 'islandSandy', 'lakeSmall03',
  'coast1000-00', 'coast1000-river1000-00',
];

const read = (stem) => PNG.sync.read(fs.readFileSync(path.join(DIR, stem.endsWith('03') || stem.includes('-') ? `${stem}.png` : `${stem}00.png`)));

function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx];
}
const hash = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

/** Palette remap: terracotta roofs → slate, ochre walls/dirt → concrete, wood → dark steel,
 *  greens kept but muted. Returns {png, roof} where roof marks pixels that were roofs. */
function modernise(src, ground) {
  const out = new PNG({ width: src.width, height: src.height });
  const roof = new Uint8Array(src.width * src.height);
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) {
    const i = (y * src.width + x) * 4;
    const a = src.data[i + 3];
    if (!a) continue;
    const r = src.data[i] / 255, g = src.data[i + 1] / 255, b = src.data[i + 2] / 255;
    const [h, s, v] = hsv(r, g, b);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    let R, G, B;
    if (ground) {
      // concrete: cool grey, flattened
      const l = 0.5 + (lum - 0.5) * 0.7;
      R = l * 0.94; G = l * 0.97; B = l * 1.02;
    } else if ((h < 30 || h > 335) && s > 0.32 && v > 0.25) {
      // terracotta / red roof → slate roof
      const l = 0.30 + lum * 0.55;
      R = l * 0.86; G = l * 0.95; B = l * 1.08; roof[y * src.width + x] = 1;
    } else if (h >= 28 && h < 75 && s > 0.1) {
      // ochre wall, dirt, thatch → concrete
      const l = 0.42 + lum * 0.62;
      R = l * 0.97; G = l * 0.98; B = l * 1.0;
    } else if (h >= 75 && h < 175) {
      // greens: kept, muted, darker (street trees)
      R = r * 0.55 + lum * 0.3; G = g * 0.7 + lum * 0.2; B = b * 0.5 + lum * 0.3;
    } else {
      const l = lum;
      R = l * 0.9 + r * 0.1; G = l * 0.95 + g * 0.05; B = l * 1.02;
    }
    const k = 1.08; // contrast
    out.data[i] = Math.max(0, Math.min(255, ((R - 0.5) * k + 0.5) * 255));
    out.data[i + 1] = Math.max(0, Math.min(255, ((G - 0.5) * k + 0.5) * 255));
    out.data[i + 2] = Math.max(0, Math.min(255, ((B - 0.5) * k + 0.5) * 255));
    out.data[i + 3] = a;
  }
  return { png: out, roof };
}

/** Ruin: scorched, desaturated, roofs burnt out to dark rubble. */
function ruin(mod) {
  const { png, roof } = mod;
  const out = new PNG({ width: png.width, height: png.height });
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
    const i = (y * png.width + x) * 4;
    const a = png.data[i + 3];
    if (!a) continue;
    const lum = (0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2]) / 255;
    const n = hash(x >> 1, y >> 1);
    let R, G, B;
    if (roof[y * png.width + x]) {
      // roofless: charred interior with the odd glowing ember and rubble
      const l = 0.07 + n * 0.1;
      R = l * 1.1; G = l * 0.95; B = l * 0.85;
      if (n > 0.96) { R = 0.45; G = 0.2; B = 0.08; }
    } else {
      const l = (0.1 + lum * 0.55) * (0.65 + n * 0.5);
      R = l * 1.04; G = l * 0.98; B = l * 0.92;
    }
    out.data[i] = Math.min(255, R * 255); out.data[i + 1] = Math.min(255, G * 255); out.data[i + 2] = Math.min(255, B * 255);
    out.data[i + 3] = a;
  }
  return out;
}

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
    items.push({ name: stem, png: scale(p, f), pw: p.width, ph: p.height });
  }
  // The interior of the island tile: sand and palms without its own sea ring.
  const isl = read('islandSandy');
  items.push({ name: 'islandCore', png: scale(crop(isl, 46, 40, 120, 120), f), pw: 120, ph: 120 });
  // Modern city repaints, built from the medieval locations by palette remap.
  const village = modernise(read('dirtVillage'), false);
  const castle = modernise(read('dirtCastle'), false);
  const house = modernise(read('house'), false);
  const ground = modernise(read('dirtCold'), true);
  const add = (name, png, pw, ph) => items.push({ name, png: scale(png, f), pw, ph });
  add('cityVillage', village.png, 256, 384);
  add('cityCompound', castle.png, 256, 384);
  add('cityHouse', house.png, house.png.width, house.png.height);
  add('cityGround', ground.png, 256, 384);
  add('cityVillageRuin', ruin(village), 256, 384);
  add('cityCompoundRuin', ruin(castle), 256, 384);
  add('cityHouseRuin', ruin(house), house.png.width, house.png.height);
  add('cityGroundRuin', ruin(ground), 256, 384);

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
    cells: placed.map((p) => ({ name: p.name, x: p.x, y: p.y, w: p.png.width, h: p.png.height, pw: p.pw, ph: p.ph })),
    size: [W, H],
  };
}
