/**
 * Closes holes in the land: places where the source has no district at all (one, in the north of Mauritania, 85,000 km2), which would
 * show as a piece of sea in the desert. The hole is filled and given to the neighbour with the longest edge on it.
 *   node scripts/art/close-holes.mjs   (after `pnpm etl:build` / `etl:coast`, before build-lines; safe to run again)
 */
import fs from 'node:fs';
import * as THREE from 'three';
const dir = 'public/data/map/', read = (f, T) => { const b = fs.readFileSync(dir + f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const xy = read('fill.bin', Float32Array), id = read('fill_id.bin', Float32Array), idx = read('fill_idx.bin', Uint32Array);
const key = (i) => Math.round((xy[i * 2] + 4) * 1e5) * 1e6 + Math.round((xy[i * 2 + 1] + 3) * 1e5);
const area2 = (a, b, c) => (xy[b * 2] - xy[a * 2]) * (xy[c * 2 + 1] - xy[a * 2 + 1]) - (xy[b * 2 + 1] - xy[a * 2 + 1]) * (xy[c * 2] - xy[a * 2]);
// edges used by one triangle only, each run with the land on its left
const open = new Map();
for (let i = 0; i < idx.length; i += 3) {
  let t = [idx[i], idx[i + 1], idx[i + 2]]; if (area2(...t) < 0) t = [t[0], t[2], t[1]];
  for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], ka = key(a), kb = key(b); if (ka === kb) continue; const back = `${kb}|${ka}`; if (open.has(back)) open.delete(back); else open.set(`${ka}|${kb}`, [a, b]); }
}
const from = new Map(); for (const e of open.values()) { const k = key(e[0]); (from.get(k) ?? from.set(k, []).get(k)).push(e); }
const inside = (fill, tris) => (x, y) => { const p = read(fill, Float32Array), t = read(tris, Uint32Array); for (let i = 0; i < t.length; i += 3) { const s = (a, b) => (p[b * 2] - p[a * 2]) * (y - p[a * 2 + 1]) - (p[b * 2 + 1] - p[a * 2 + 1]) * (x - p[a * 2]); const u = s(t[i], t[i + 1]), v = s(t[i + 1], t[i + 2]), w = s(t[i + 2], t[i]); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) return true; } return false; };
const sea = inside('sea_show_fill.bin', 'sea_show_idx.bin'), lake = inside('lakes.bin', 'lakes_idx.bin');
const add = { xy: [], id: [], idx: [] };
while (from.size) {
  const [k0, list] = from.entries().next().value, loop = []; let e = list.pop(); if (!list.length) from.delete(k0);
  for (let k = key(e[1]); e; k = key(e[1])) { loop.push(e); const l = from.get(k); if (!l) break; e = l.pop(); if (!l.length) from.delete(k); }
  if (key(loop.at(-1)[1]) !== k0 || loop.length < 3) continue;
  let a = 0; for (const [p, q] of loop) a += xy[p * 2] * xy[q * 2 + 1] - xy[q * 2] * xy[p * 2 + 1];
  const km2 = (-a / 2) * 6371 ** 2; if (km2 < 400) continue; // the land runs round a hole clockwise
  const pts = loop.map(([p]) => new THREE.Vector2(xy[p * 2], xy[p * 2 + 1])), tris = THREE.ShapeUtils.triangulateShape(pts, []);
  const mid = tris.map((t) => [(pts[t[0]].x + pts[t[1]].x + pts[t[2]].x) / 3, (pts[t[0]].y + pts[t[1]].y + pts[t[2]].y) / 3]);
  if (mid.filter(([x, y]) => sea(x, y) || lake(x, y)).length * 3 > mid.length) continue; // an inland sea or a lake
  const edge = new Map(); for (const [p, q] of loop) edge.set(id[p], (edge.get(id[p]) ?? 0) + Math.hypot(xy[q * 2] - xy[p * 2], xy[q * 2 + 1] - xy[p * 2 + 1]));
  const [to] = [...edge].sort((p, q) => q[1] - p[1])[0], base = id.length + add.id.length;
  for (const p of pts) { add.xy.push(p.x, p.y); add.id.push(to); } for (const t of tris) add.idx.push(...t.map((v) => base + v));
  console.log(`closed ${Math.round(km2)} km2, now part of province ${to}`);
}
if (!add.id.length) { console.log('no holes'); process.exit(0); }
const write = (f, old, more) => { const o = new old.constructor(old.length + more.length); o.set(old); o.set(more, old.length); fs.writeFileSync(dir + f, Buffer.from(o.buffer)); };
write('fill.bin', xy, add.xy); write('fill_id.bin', id, add.id); write('fill_idx.bin', idx, add.idx);
