/**
 * Bakes the map art atlases from the Kenney Map Pack tilesheet (CC0).
 *   public/assets/map-art/stamps.png  4x4 grid of 128px object sprites
 *   public/assets/map-art/ground.png  2x2 grid of 256px seamless grey detail maps
 * Run: node scripts/art/build-map-art.mjs
 * Stamp order here MUST match STAMPS in src/map/art/stampSpecs.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const root = path.resolve(import.meta.dirname, '../../public/assets');
const sheet = PNG.sync.read(fs.readFileSync(path.join(root, 'kenney/map-pack/mapPack_tilesheet_2X.png')));
const CELL = 128;

// [col,row] of each sprite in the 128px grid of the 2X tilesheet.
const STAMP_CELLS = [
  [3, 2], // 0 shrub (dry)
  [4, 2], // 1 cactus
  [8, 2], // 2 boulder
  [9, 2], // 3 pine
  [3, 3], // 4 crag (brown mountain)
  [4, 3], // 5 dune / tent
  [8, 3], // 6 bush
  [9, 3], // 7 round tree
  [3, 7], // 8 snow-capped tree
  [4, 7], // 9 snow pine
  [9, 7], // 10 broadleaf
  [14, 7], // 11 dead tree
  [4, 6], // 12 igloo
  [9, 6], // 13 fort
  [8, 6], // 14 tower
  [3, 6], // 15 snowman (unused)
];
const atlas = new PNG({ width: CELL * 4, height: CELL * 4 });
STAMP_CELLS.forEach(([c, r], i) => {
  PNG.bitblt(sheet, atlas, c * CELL, r * CELL, CELL, CELL, (i % 4) * CELL, Math.floor(i / 4) * CELL);
});
// The soft ground-shadow oval under each sprite is black at ~2% alpha; drop it
// so the shader can outline the object alone.
for (let o = 3; o < atlas.data.length; o += 4) if (atlas.data[o] < 40) atlas.data[o] = 0;
fs.writeFileSync(path.join(root, 'map-art/stamps.png'), PNG.sync.write(atlas));

// Ground detail: crop the interior of each big land tile (rounded edge removed),
// high-pass it so only the sprinkle pattern remains (mid-grey 128 = no change),
// then mirror 2x2 so it tiles with no seam.
const GROUND = [
  [5, 4], // 0 dirt (squares)
  [5, 0], // 1 grass
  [10, 0], // 2 stone
  [10, 4], // 3 orange (triangles)
]; // [col,row] of the big tiles (3x3 cells each); we take a 128px interior square
const gp = new PNG({ width: 512, height: 512 });
const lum = (x, y) => {
  const o = (y * sheet.width + x) * 4;
  return 0.299 * sheet.data[o] + 0.587 * sheet.data[o + 1] + 0.114 * sheet.data[o + 2];
};
GROUND.forEach(([c, r], i) => {
  const x0 = c * CELL + 128, y0 = r * CELL + 90; // interior square
  const S = 128;
  const px = new Float32Array(S * S);
  let mean = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = lum(x0 + x, y0 + y); px[y * S + x] = v; mean += v; }
  mean /= S * S;
  let sd = 0;
  for (const v of px) sd += (v - mean) ** 2;
  sd = Math.sqrt(sd / px.length) || 1;
  const gx = (i % 2) * 256, gy = Math.floor(i / 2) * 256;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const sx = x < S ? x : 2 * S - 1 - x, sy = y < S ? y : 2 * S - 1 - y; // mirror
    const g = Math.max(0, Math.min(255, 128 + ((px[sy * S + sx] - mean) / sd) * 30));
    const o = ((gy + y) * 512 + gx + x) * 4;
    gp.data[o] = gp.data[o + 1] = gp.data[o + 2] = g; gp.data[o + 3] = 255;
  }
});
fs.writeFileSync(path.join(root, 'map-art/ground.png'), PNG.sync.write(gp));
console.log('map art baked');
