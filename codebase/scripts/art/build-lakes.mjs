/**
 * The lakes of the map as zones: node --max-old-space-size=8192 scripts/art/build-lakes.mjs   (after `pnpm etl:zones`, before etl:steps)
 *   zones.json             a zone lying mostly under a lake gets the tag 'water'; 'lake' (on a shore) is kept for the zones that touch one
 *   lake_zones.bin/_idx    the triangles of those zones, in place of the lakes' own outlines: a lake is one or more whole zones, or it is not on the map
 *   lines.bin              made afresh (build-lines.mjs), then: a shore round every lake, and no coast line drawn on the water itself
 *   rivers_dry.bin         the rivers, without the stretches that would run over a lake
 *   adjacency.bin, terrain_edge.bin (what lies on each of those borders)
 *                          two provinces that meet only across a lake are no neighbours: units go round (never where that would cut a landmass in two)
 * Safe to run again: 'water' is worked out anew from lakes.bin each time; the neighbour file is only ever thinned.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import earcut from 'earcut';
import { LAKES } from '../../src/config/zones.ts';

const D = 'public/data/map/', read = (n) => { const b = fs.readFileSync(D + n); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const lk = new Float32Array(read('lakes.bin')), li = new Uint32Array(read('lakes_idx.bin')), poly = new Float32Array(read('zones_poly.bin')), file = JSON.parse(fs.readFileSync(D + 'zones.json', 'utf8')), zones = file.zones;

// how much of each zone is under a lake, on a grid
let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); y0 = Math.min(y0, poly[i + 1]); y1 = Math.max(y1, poly[i + 1]); }
const W = 10000, k = W / (x1 - x0), H = Math.ceil((y1 - y0) * k), wet = new Uint8Array(W * H), land = new Uint8Array(W * H);
const scan = (edges, f) => {
  let lo = Infinity, hi = -Infinity; for (const e of edges) { lo = Math.min(lo, e[1], e[3]); hi = Math.max(hi, e[1], e[3]); }
  for (let y = Math.max(0, Math.floor(lo)); y < Math.min(H, Math.ceil(hi)); y++) {
    const Y = y + 0.5, X = []; for (const [p, q, r, s] of edges) if ((q <= Y) !== (s <= Y)) X.push(p + ((Y - q) / (s - q)) * (r - p));
    X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.max(0, Math.ceil(X[i] - 0.5)); x <= Math.min(W - 1, X[i + 1] - 0.5); x++) f(y * W + x);
  }
};
const px = (a, i) => [(a[i * 2] - x0) * k, (a[i * 2 + 1] - y0) * k];
for (let i = 0; i < li.length; i += 3) { const [a, b, c] = [px(lk, li[i]), px(lk, li[i + 1]), px(lk, li[i + 2])]; scan([[...a, ...b], [...b, ...c], [...c, ...a]], (j) => { wet[j] = 1; }); }
const lake = new Set();
for (const z of zones) {
  z.g = z.g.filter((t) => t !== 'water');
  const edges = []; let o = z.po / 2, n = 0, w = 0; for (const c of z.pr) { for (let i = 0; i < c; i++) edges.push([...px(poly, o + i), ...px(poly, o + ((i + 1) % c))]); o += c; }
  scan(edges, (j) => { n++; w += wet[j]; land[j] = 1; });
  if (!z.g.includes('urban') && n && w / n >= LAKES.share) lake.add(z.id);
}
const byId = new Map(zones.map((z) => [z.id, z])), byProv = new Map(); for (const z of zones) (byProv.get(z.p) ?? byProv.set(z.p, []).get(z.p)).push(z);
// a province keeps some land to stand on
for (const [, l] of byProv) if (l.every((z) => lake.has(z.id))) lake.delete(l.reduce((a, b) => (b.a > a.a ? b : a)).id);
for (const z of zones) {
  if (lake.has(z.id)) z.g = [...z.g.filter((t) => t !== 'lake'), 'water'];
  else { z.g = z.g.filter((t) => t !== 'lake'); if (z.nb.some((n) => lake.has(n))) z.g.push('lake'); }
}
fs.writeFileSync(D + 'zones.json', JSON.stringify(file));

// their triangles
const xy = [], idx = [], area = (s, c) => { let a = 0; for (let i = 0, j = c - 1; i < c; j = i++) a += poly[(s + j) * 2] * poly[(s + i) * 2 + 1] - poly[(s + i) * 2] * poly[(s + j) * 2 + 1]; return a; };
for (const z of zones) if (lake.has(z.id)) {
  let o = z.po / 2; const rings = z.pr.map((c) => { const r = [o, c]; o += c; return r; }), way = Math.sign(area(...rings[0])) || 1, holes = rings.filter((r) => Math.sign(area(...r)) !== way), outer = rings.filter((r) => Math.sign(area(...r)) === way);
  outer.forEach((r, i) => {
    const flat = [], cuts = []; for (const [q, [s, c]] of [r, ...(i ? [] : holes)].entries()) { if (q) cuts.push(flat.length / 2); for (let j = 0; j < c; j++) flat.push(poly[(s + j) * 2], poly[(s + j) * 2 + 1]); }
    const at = xy.length / 2; for (const t of earcut(flat, cuts)) idx.push(at + t); for (const v of flat) xy.push(v);
  });
}
fs.writeFileSync(D + 'lake_zones.bin', Buffer.from(new Float32Array(xy).buffer)); fs.writeFileSync(D + 'lake_zones_idx.bin', Buffer.from(new Uint32Array(idx).buffer));

// what lies at a point: a lake's zone, or any zone among those named
const boxes = [...lake].map((id) => { const z = byId.get(id); let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, o = z.po / 2; for (let i = 0; i < z.pr[0]; i++) { const x = poly[(o + i) * 2], y = poly[(o + i) * 2 + 1]; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return { z, a, b, c, d }; });
const inZone = (z, x, y) => { let c = false, o = z.po / 2; for (const n of z.pr) { for (let i = 0, j = n - 1; i < n; j = i++) { const ax = poly[(o + i) * 2], ay = poly[(o + i) * 2 + 1], bx = poly[(o + j) * 2], by = poly[(o + j) * 2 + 1]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } o += n; } return c; };
const inLake = (x, y) => boxes.some((b) => x >= b.a && x <= b.b && y >= b.c && y <= b.d && inZone(b.z, x, y));
/** A lake too wide for any province: water between them. */
const openLake = (x, y) => { const j = Math.floor((y - y0) * k) * W + Math.floor((x - x0) * k); return wet[j] === 1 && !land[j]; };
const EPS = 2e-4, beside = (x0, y0, x1, y1, way) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1; return [(x0 + x1) / 2 - ((y1 - y0) / l) * EPS * way, (y0 + y1) / 2 + ((x1 - x0) / l) * EPS * way]; };

// the lines: a shore where a lake meets land; none between a lake and the open water next to it
execFileSync('node', ['scripts/art/build-lines.mjs'], { stdio: 'inherit' });
{
  const b = read('lines.bin'), F = new Float32Array(b), U = new Uint32Array(b), keep = []; let wetCoast = 0, wetLine = 0, shore = 0;
  for (let i = 0; i < F.length; i += 6) { const [x, y, p, q] = F.subarray(i, i + 4), l = U[i + 4], r = U[i + 5]; if (!l !== !r && [1, -1].some((w) => inLake(...beside(x, y, p, q, w)))) { wetCoast++; continue; }
    if (l && r && l !== r && [1, -1].every((w) => inLake(...beside(x, y, p, q, w)))) { wetLine++; continue; } keep.push([x, y, p, q, l, r]); }
  for (const { z } of boxes) {
    let o = z.po / 2; const near = z.nb.map((n) => byId.get(n)).filter(Boolean);
    for (const n of z.pr) { for (let i = 0; i < n; i++) { const p = o + i, q = o + ((i + 1) % n), e = [poly[p * 2], poly[p * 2 + 1], poly[q * 2], poly[q * 2 + 1]], way = inZone(z, ...beside(...e, 1)) ? -1 : 1, at = beside(...e, way), other = near.find((m) => inZone(m, ...at)); if (other && !lake.has(other.id)) { keep.push([...e, way > 0 ? other.p : 0, way > 0 ? 0 : other.p]); shore++; } } o += n; }
  }
  const out = new ArrayBuffer(keep.length * 24), f = new Float32Array(out), u = new Uint32Array(out); keep.forEach((e, i) => { for (let j = 0; j < 4; j++) f[i * 6 + j] = e[j]; u[i * 6 + 4] = e[4]; u[i * 6 + 5] = e[5]; });
  fs.writeFileSync(D + 'lines.bin', Buffer.from(out)); console.log(`${shore} pieces of shore, ${wetCoast} coast lines and ${wetLine} borders on the water dropped`);
}
// the rivers stop at the shore
{
  const r = new Float32Array(read('rivers_zone.bin')), out = []; let off = 0;
  for (let i = 0; i < r.length; ) {
    const n = r[i], imp = r[i + 1], at = (j) => [r[i + 2 + j * 2], r[i + 3 + j * 2]]; let line = [at(0)];
    const flush = () => { if (line.length > 1) { out.push(line.length, imp); for (const p of line) out.push(...p); } };
    for (let j = 1; j < n; j++) { const a = at(j - 1), b = at(j), over = openLake((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) || inLake((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) || [1, -1].some((w) => inLake(...beside(...a, ...b, w))); if (over) { flush(); line = [b]; off++; } else line.push(b); }
    flush(); i += 2 + n * 2;
  }
  fs.writeFileSync(D + 'rivers_dry.bin', Buffer.from(new Float32Array(out).buffer)); console.log(`${off} stretches of river over lakes dropped`);
}

// neighbours across a lake
const adj = new Uint32Array(read('adjacency.bin')), max = adj[0], list = Array.from({ length: max + 1 }, (_, p) => new Set(adj.subarray(max + 3).subarray(adj[1 + p], adj[2 + p])));
const wetPairs = [];
for (const [p, l] of byProv) for (const q of list[p] ?? []) if (p < q) { let touch = 0, dry = 0; for (const z of l) for (const n of z.nb) if (byId.get(n)?.p === q) { touch++; if (!lake.has(z.id) && !lake.has(n)) dry++; } if (touch && !dry) wetPairs.push([p, q]); }
const joined = (a, b) => { const seen = new Set([a]), q = [a]; for (let i = 0; i < q.length; i++) for (const n of list[q[i]]) { if (n === b) return true; if (!seen.has(n)) { seen.add(n); q.push(n); } } return false; };
let cut = 0; for (const [a, b] of wetPairs) { list[a].delete(b); list[b].delete(a); if (joined(a, b)) cut++; else { list[a].add(b); list[b].add(a); } }
// what lies between two provinces (terrain_edge.bin: length, ridge, river, its share) stands in the order of this list, so both lose the same places
const edge = Buffer.from(read('terrain_edge.bin')), m = edge.readUInt32LE(0), keep = [], offs = [0], all = [];
if (m !== adj.length - max - 3) throw new Error('terrain_edge.bin does not go with adjacency.bin: take both from git, or run etl:adj and etl:ter');
for (let p = 0; p <= max; p++) { for (let i = adj[1 + p]; i < adj[2 + p]; i++) if (list[p].has(adj[max + 3 + i])) { keep.push(i); all.push(adj[max + 3 + i]); } offs.push(all.length); }
const plane = (at, size) => Buffer.concat(keep.map((i) => edge.subarray(at + i * size, at + (i + 1) * size))), head = Buffer.alloc(4); head.writeUInt32LE(keep.length, 0);
fs.writeFileSync(D + 'terrain_edge.bin', Buffer.concat([head, plane(4, 2), plane(4 + 2 * m, 1), plane(4 + 3 * m, 1), plane(4 + 4 * m, 1)]));
fs.writeFileSync(D + 'adjacency.bin', Buffer.from(Uint32Array.from([max, ...offs, ...all]).buffer));
console.log(`${lake.size} lake zones in ${new Set([...lake].map((z) => byId.get(z).p)).size} provinces, ${idx.length / 3} triangles, ${zones.filter((z) => z.g.includes('lake')).length} zones on a shore, ${cut} of ${wetPairs.length} borders across water shut`);
