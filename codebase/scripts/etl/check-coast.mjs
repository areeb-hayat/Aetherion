/** Fails on gaps, overlaps or crossings in the land geometry, worldwide.
 *  Usage: node --max-old-space-size=8192 scripts/etl/check-coast.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.mjs';
import { loadMesh, boundary, grid, onSegment } from './lib/mesh.mjs';

const { xy, ids, tris } = loadMesh();
const X = (v) => xy[2 * v], Y = (v) => xy[2 * v + 1];
const edges = boundary(xy, ids, tris.filter((t) => ids[t[0]] > 0));
const lines = new Map();
for (const e of edges) (lines.get(e.key) ?? lines.set(e.key, []).get(e.key)).push(e);

// overlaps: more than two provinces on one edge, or two on the same side of it
let overlaps = 0;
for (const l of lines.values()) if (l.length > 2 || (l.length === 2 && `${X(l[0].a)},${Y(l[0].a)}` === `${X(l[1].a)},${Y(l[1].a)}`)) overlaps++;

const single = [...lines.values()].filter((l) => l.length === 1).map((l) => l[0]);
const g = grid(0.002);
for (const e of edges) { const seen = new Set(); const n = Math.ceil(Math.hypot(X(e.b) - X(e.a), Y(e.b) - Y(e.a)) / 0.002) + 1;
  for (let s = 0; s <= n; s++) { const x = X(e.a) + ((X(e.b) - X(e.a)) * s) / n, y = Y(e.a) + ((Y(e.b) - Y(e.a)) * s) / n, k = `${Math.floor(x / 0.002)},${Math.floor(y / 0.002)}`; if (!seen.has(k)) { seen.add(k); g.add(x, y, e); } } }
const near = (e) => { const out = new Set(); for (const o of g.along(X(e.a), Y(e.a), X(e.b), Y(e.b))) if (o.p !== e.p) out.add(o); return out; };

// gaps: an unshared edge lying ON another province's edge without sharing its points
// (within 20 m, the rounding of the baked coordinates; narrower than a pixel at full zoom)
let gaps = 0, crossings = 0;
const side = (ax, ay, bx, by, x, y) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
for (const e of single) {
  const mx = (X(e.a) + X(e.b)) / 2, my = (Y(e.a) + Y(e.b)) / 2;
  let gap = false;
  for (const o of near(e)) {
    if (onSegment(mx, my, X(o.a), Y(o.a), X(o.b), Y(o.b), 3e-6)) gap = true;
    const p = [X(e.a), Y(e.a), X(e.b), Y(e.b)], q = [X(o.a), Y(o.a), X(o.b), Y(o.b)];
    const d1 = side(...p, q[0], q[1]), d2 = side(...p, q[2], q[3]), d3 = side(...q, p[0], p[1]), d4 = side(...q, p[2], p[3]);
    // a proper crossing: each segment has the other's ends strictly on both sides, by more than rounding
    if (d1 * d2 < 0 && d3 * d4 < 0 && ![[q[0], q[1]], [q[2], q[3]]].some(([x, y]) => onSegment(x, y, ...p, 3e-5)) && ![[p[0], p[1]], [p[2], p[3]]].some(([x, y]) => onSegment(x, y, ...q, 3e-5))) crossings++;
  }
  if (gap && Math.hypot(X(e.b) - X(e.a), Y(e.b) - Y(e.a)) > 1e-5) gaps++; // edges under 64 m are rounding, not gaps
}
// no province may lose its land in the cleanup
const world = JSON.parse(fs.readFileSync(path.resolve(PATHS.mapOut, '../world.json'), 'utf8'));
const land = new Set(ids);
const lost = world.provinces.filter((p) => !p.isSea && !land.has(p.id));
if (lost.length) console.log(`provinces without land: ${lost.length}, e.g. ${lost.slice(0, 5).map((p) => p.name).join(', ')}`);

const total = lines.size;
const pct = (n) => `${((100 * n) / total).toFixed(3)}%`;
console.log(`land edges ${total}: overlaps ${overlaps} (${pct(overlaps)}), gaps ${gaps} (${pct(gaps)}), crossings ${crossings} (${pct(crossings)})`);
if (overlaps || gaps || crossings || lost.length) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
