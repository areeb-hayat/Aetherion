/**
 * Border-crossing check for the terrain steps:  node scripts/etl/check-contours.mjs [--json]
 * Independent of the bake: it reads the baked steps (contours.bin) and the zone polygons (zones_poly.bin) and fails when
 *   1. a step triangle is not wholly inside ONE zone (all three corners must be corners of the same zone polygon: a step is a union
 *      of whole zones, so it follows zone borders and so never crosses a province border or the coast either);
 *   2. an edge of a step triangle runs more than TOLERANCE cells into a neighbouring zone (touching along a shared border is how a step
 *      ends). The zone polygons themselves overlap a little where neighbours meet (rivers, simplified coast); the check reports how many
 *      step edges sit in such an overlap and how deep the deepest goes, and fails only past the tolerance.
 * Exit code 1 and the worst offenders when it fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CONTOUR } from '../../src/config/mapArt.ts';
import { invEqualEarth } from '../../src/map/art/eqearth.ts';

const DATA = path.resolve(import.meta.dirname, '../../public/data/map');
const { w: W, h: H } = CONTOUR.grid;
const TOLERANCE = 1.5; // cells (about 7 km): measured on the 2026-12-18 bake, the deepest overlap in the zone data is 1.35 cells
const Q = (x, size) => Math.round((x / size) * 65535);
const BUCKET = 8;
const f32 = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

const meta = JSON.parse(fs.readFileSync(path.join(DATA, 'contours.json'), 'utf8'));
const bin = fs.readFileSync(path.join(DATA, 'contours.bin'));
const raw = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
const verts = new Uint16Array(raw, 0, meta.vertices * 2);
const idx = new Uint32Array(raw, meta.vertices * 4, meta.indices);
const vx = (i) => (verts[i * 2] / 65535) * W, vy = (i) => (verts[i * 2 + 1] / 65535) * H;

// zone border edges, in grid cells, bucketed
const zones = JSON.parse(fs.readFileSync(path.join(DATA, 'zones.json'), 'utf8')).zones;
const zp = f32(path.join(DATA, 'zones_poly.bin'));
const buckets = new Map();
const owner = new Map(); // quantised corner -> zone ids
let edges = 0;
const put = (k, e) => { let a = buckets.get(k); if (!a) buckets.set(k, (a = [])); a.push(e); };
for (const z of zones) {
  let o = z.po;
  for (const n of z.pr) {
    const ring = [];
    for (let k = 0; k < n; k++) {
      const [lng, lat] = invEqualEarth(zp[o + k * 2], zp[o + k * 2 + 1]);
      const qx = Q(((lng / Math.PI + 1) / 2) * W, W), qy = Q((0.5 - lat / Math.PI) * H, H);
      ring.push([(qx / 65535) * W, (qy / 65535) * H]);
      const key = qx * 65536 + qy; let set = owner.get(key); if (!set) owner.set(key, (set = new Set())); set.add(z.id);
    }
    o += n * 2;
    for (let k = 0; k < n; k++) {
      const a = ring[k], b = ring[(k + 1) % n];
      if (Math.abs(a[0] - b[0]) > W / 2) continue; // across the antimeridian
      const e = [a[0], a[1], b[0], b[1], z.id, z.t, z.rv];
      edges++;
      const x0 = Math.floor((Math.min(a[0], b[0]) - 1) / BUCKET), x1 = Math.floor((Math.max(a[0], b[0]) + 1) / BUCKET);
      const y0 = Math.floor((Math.min(a[1], b[1]) - 1) / BUCKET), y1 = Math.floor((Math.max(a[1], b[1]) + 1) / BUCKET);
      for (let by = y0; by <= y1; by++) for (let bx = x0; bx <= x1; bx++) put(by * 100000 + bx, e);
    }
  }
}

const cross = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
/** Do segments p-q and r-s cross or touch (colinear overlap counts)? */
function hit(p, q, r, s) {
  const d1 = cross(r[0], r[1], s[0], s[1], p[0], p[1]), d2 = cross(r[0], r[1], s[0], s[1], q[0], q[1]);
  const d3 = cross(p[0], p[1], q[0], q[1], r[0], r[1]), d4 = cross(p[0], p[1], q[0], q[1], s[0], s[1]);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function distToSeg(px, py, e) {
  const dx = e[2] - e[0], dy = e[3] - e[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - e[0]) * dx + (py - e[1]) * dy) / l2)) : 0;
  return Math.hypot(px - (e[0] + t * dx), py - (e[1] + t * dy));
}
const near = (x, y, r) => {
  const out = new Set();
  for (let by = Math.floor((y - r) / BUCKET); by <= Math.floor((y + r) / BUCKET); by++) for (let bx = Math.floor((x - r) / BUCKET); bx <= Math.floor((x + r) / BUCKET); bx++) for (const e of buckets.get(by * 100000 + bx) ?? []) out.add(e);
  return out;
};

let crossings = 0, overlaps = 0, split = 0, deepest = 0;
const worst = [];
const seen = new Set();
for (let t = 0; t < idx.length; t += 3) {
  // 1. the three corners belong to one zone
  const own3 = [0, 1, 2].map((k) => owner.get(verts[idx[t + k] * 2] * 65536 + verts[idx[t + k] * 2 + 1]));
  let common = own3[0] ? [...own3[0]] : [];
  for (const o of own3.slice(1)) common = common.filter((z) => o?.has(z));
  if (!common.length) { split++; if (worst.length < 8) worst.push(`triangle not inside one zone near cell (${vx(idx[t]).toFixed(0)}, ${vy(idx[t]).toFixed(0)})`); }
  // 2. no edge crosses a zone border
  for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + ((k + 1) % 3)];
    const key = a < b ? a * 1e6 + b : b * 1e6 + a;
    if (seen.has(key)) continue;
    seen.add(key);
    const p = [vx(a), vy(a)], q = [vx(b), vy(b)];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, r = Math.hypot(p[0] - q[0], p[1] - q[1]) / 2 + 1;
    for (const e of near(mx, my, r)) if (hit(p, q, [e[0], e[1]], [e[2], e[3]])) {
      overlaps++;
      const d = Math.min(distToSeg(p[0], p[1], e), distToSeg(q[0], q[1], e), distToSeg(e[0], e[1], [p[0], p[1], q[0], q[1]]), distToSeg(e[2], e[3], [p[0], p[1], q[0], q[1]]));
      deepest = Math.max(deepest, d);
      if (d > TOLERANCE) { crossings++; if (worst.length < 8) worst.push(`runs ${d.toFixed(2)} cells into zone ${e[4]} (${e[5]}) near cell (${mx.toFixed(0)}, ${my.toFixed(0)})`); }
      break;
    }
  }
}
const result = { triangles: idx.length / 3, vertices: meta.vertices, zoneEdges: edges, overlappingEdges: overlaps, deepestCells: +deepest.toFixed(2), crossings, notInOneZone: split, ok: crossings === 0 && split === 0 };
if (process.argv.includes('--json')) console.log(JSON.stringify(result));
else console.log(`terrain steps: ${result.triangles} triangles against ${edges} zone border edges: ${split} triangles not inside one zone; ${overlaps} step edges sit in a zone-data overlap (deepest ${deepest.toFixed(2)} cells), ${crossings} past the ${TOLERANCE}-cell tolerance -> ${result.ok ? 'OK' : 'FAIL'}`);
if (!result.ok) { for (const w of worst) console.log('  ' + w); process.exit(1); }
