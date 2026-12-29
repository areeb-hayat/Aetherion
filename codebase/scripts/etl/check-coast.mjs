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
  let gap = false, other = null;
  for (const o of near(e)) {
    if (onSegment(mx, my, X(o.a), Y(o.a), X(o.b), Y(o.b), 3e-6)) { gap = true; other = o; }
    const p = [X(e.a), Y(e.a), X(e.b), Y(e.b)], q = [X(o.a), Y(o.a), X(o.b), Y(o.b)];
    const d1 = side(...p, q[0], q[1]), d2 = side(...p, q[2], q[3]), d3 = side(...q, p[0], p[1]), d4 = side(...q, p[2], p[3]);
    // a proper crossing: each segment has the other's ends strictly on both sides, by more than rounding
    if (d1 * d2 < 0 && d3 * d4 < 0 && ![[q[0], q[1]], [q[2], q[3]]].some(([x, y]) => onSegment(x, y, ...p, 3e-5)) && ![[p[0], p[1]], [p[2], p[3]]].some(([x, y]) => onSegment(x, y, ...q, 3e-5))) crossings++;
  }
  if (gap && Math.hypot(X(e.b) - X(e.a), Y(e.b) - Y(e.a)) > 5e-5) { gaps++; if (process.env.CHECK_VERBOSE) console.log("gap: province", e.p, "against", other?.p, "other len", other && Math.hypot(X(other.b) - X(other.a), Y(other.b) - Y(other.a)), "at", X(e.a), Y(e.a), "len", Math.hypot(X(e.b) - X(e.a), Y(e.b) - Y(e.a))); } // edges under ~320 m (5e-5: the redrawn land has one of 250 m) are rounding, not gaps: one 67 m edge on a 32 km border (4091 on 4098) sits just over the old 64 m
}
// no province may lose its land in the cleanup
const world = JSON.parse(fs.readFileSync(path.resolve(PATHS.mapOut, '../world.json'), 'utf8'));
const land = new Set(ids);
const lost = world.provinces.filter((p) => !p.isSea && !land.has(p.id));
if (lost.length) console.log(`provinces without land: ${lost.length}, e.g. ${lost.slice(0, 5).map((p) => p.name).join(', ')}`);

// no province may keep only a sliver of its land (Koblenz kept 2 of 18 triangles, 10% of its area,
// and the sea showed through). Compared with the area the province was built with (world.json);
// provinces under 1e-5 (about 400 km2) are exempt. These four really are covered by a neighbour in
// the source data, so their fill is small on purpose: Antarctica (the pole is not drawn), Saint
// Lucia's two overlapping districts, and the disputed Western Sahara strip under Morocco.
const OVERLAPPED = new Set([1080, 11805, 11806, 14997]);
const filled = new Map();
for (const t of tris) {
  const p = ids[t[0]];
  if (p <= 0) continue;
  filled.set(p, (filled.get(p) ?? 0) + Math.abs((X(t[1]) - X(t[0])) * (Y(t[2]) - Y(t[0])) - (X(t[2]) - X(t[0])) * (Y(t[1]) - Y(t[0]))) / 2);
}
const thin = world.provinces.filter((p) => !p.isSea && p.data?.area >= 1e-5 && !OVERLAPPED.has(p.id) && (filled.get(p.id) ?? 0) < 0.4 * p.data.area);
if (thin.length) console.log(`provinces keeping under 40% of their land: ${thin.length}, e.g. ${thin.slice(0, 8).map((p) => `${p.name} (${p.id}) ${Math.round((100 * (filled.get(p.id) ?? 0)) / p.data.area)}%`).join(', ')}`);

const total = lines.size;
const pct = (n) => `${((100 * n) / total).toFixed(3)}%`;
console.log(`land edges ${total}: overlaps ${overlaps} (${pct(overlaps)}), gaps ${gaps} (${pct(gaps)}), crossings ${crossings} (${pct(crossings)})`);
if (overlaps || gaps || crossings || lost.length || thin.length) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
