/**
 * BUILD-HARBOURS — where ships can go (spec 1, 2.8): which provinces truly touch the sea and at which stretch of it, ponds joined to the sea beside them,
 * and the great rivers from their mouths to their last ports (great-rivers.json). Moves no zone and no province.
 *
 * Adds to public/data/map/river_zones.json:
 *   shores: [province, sea cell, ...]       flat; the stretch of open sea it touches longest
 *   rivers: [{ name, mouth: sea cell, port: 'last port', ports: [province], way: [province] }]
 *   zones[k].w = 2 mouth, 1 great river (absent: barges only), zones[k].r = the river's number, zones[k].q = the next water zones on the ship's way, where the drawn line has a gap
 * and joins ponds in sea_adjacency.bin. Run after build-river-zones.mjs (which calls it).
 */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.mjs';
import { equalEarth } from './lib/projection.mjs';
import { log } from './lib/util.mjs';

const KM = 6371, TOUCH = 3.2 / KM, STEP = 1.2 / KM, MIN_CONTACT = 0.6, POND = 20, MOUTH_KM = 70;

export function buildHarbours() {
  log.step('BUILD HARBOURS — shores, ponds and the rivers ships use');
  const at = (n) => path.join(PATHS.mapOut, n), read = (n) => { const b = fs.readFileSync(at(n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const f32 = (n) => new Float32Array(read(n)), u32 = (n) => new Uint32Array(read(n));
  const world = JSON.parse(fs.readFileSync(path.resolve(PATHS.mapOut, '../world.json'), 'utf8')), P = new Map(world.provinces.map((p) => [p.id, p]));
  const file = JSON.parse(fs.readFileSync(at('river_zones.json'), 'utf8'));

  // -- the outline of every mesh: the edges only one of its triangles has
  const outline = (xy, id, idx) => {
    const key = (i) => `${xy[2 * i].toFixed(6)},${xy[2 * i + 1].toFixed(6)}`, seen = new Map();
    for (let t = 0; t + 2 < idx.length; t += 3) for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) {
      const ka = key(a), kb = key(b), k = `${id[a]}|${ka < kb ? ka + '|' + kb : kb + '|' + ka}`, hit = seen.get(k);
      if (hit) hit.n++; else seen.set(k, { n: 1, id: id[a], s: [xy[2 * a], xy[2 * a + 1], xy[2 * b], xy[2 * b + 1]] });
    }
    return [...seen.values()].filter((e) => e.n === 1);
  };
  const sea = outline(f32('sea_fill.bin'), f32('sea_id.bin'), u32('sea_idx.bin')), land = outline(f32('fill.bin'), f32('fill_id.bin'), u32('fill_idx.bin'));
  const C = 0.004, grid = new Map(), cellOf = (x, y) => Math.floor(x / C) * 100003 + Math.floor(y / C);
  for (const e of sea) {
    const [x0, y0, x1, y1] = e.s, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / C)), ks = new Set();
    for (let i = 0; i <= n; i++) ks.add(cellOf(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n));
    for (const k of ks) { const l = grid.get(k); if (l) l.push(e); else grid.set(k, [e]); }
  }
  const off = ([x0, y0, x1, y1], x, y) => { const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l)) : 0; return Math.hypot(x0 + dx * t - x, y0 + dy * t - y); };
  const contact = new Map(); // province -> cell -> km
  for (const e of land) {
    const [x0, y0, x1, y1] = e.s, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / STEP));
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / n, y = y0 + ((y1 - y0) * (i + 0.5)) / n, cx = Math.floor(x / C), cy = Math.floor(y / C); let best = TOUCH, id = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of grid.get((cx + a) * 100003 + cy + b) ?? []) { const d = off(s.s, x, y); if (d < best) { best = d; id = s.id; } }
      if (!id) continue;
      let m = contact.get(e.id); if (!m) contact.set(e.id, (m = new Map())); m.set(id, (m.get(id) ?? 0) + (len / n) * KM);
    }
  }

  // -- ponds: a piece of sea of a few cells joins the nearest great piece
  const csr = u32('sea_adjacency.bin'), max = csr[0], next = new Map();
  for (let p = 0; p <= max; p++) { const l = [...csr.subarray(max + 3 + csr[1 + p], max + 3 + csr[2 + p])]; if (l.length || P.get(p)?.isSea) next.set(p, new Set(l)); }
  const pieces = () => { const of = new Map(), list = []; for (const s of next.keys()) { if (of.has(s) || !P.get(s)?.isSea) continue; const st = [s], l = []; of.set(s, list.length); while (st.length) { const c = st.pop(); l.push(c); for (const b of next.get(c) ?? []) if (!of.has(b)) { of.set(b, list.length); st.push(b); } } list.push(l); } return { of, list }; };
  let { of, list } = pieces(); const big = (c) => list[of.get(c)].length > POND, d2 = (a, b) => Math.hypot(P.get(a).centroid[0] - P.get(b).centroid[0], P.get(a).centroid[1] - P.get(b).centroid[1]); let joined = 0;
  for (const l of list) { if (l.length > POND) continue; let best = null, d = Infinity; for (const c of l) for (const s of next.keys()) if (big(s)) { const e = d2(c, s); if (e < d) { d = e; best = [c, s]; } } if (best && d * KM < 900) { next.get(best[0]).add(best[1]); next.get(best[1]).add(best[0]); joined++; } }
  if (joined) {
    const offs = new Uint32Array(max + 2), out = []; for (let p = 0; p <= max; p++) { offs[p] = out.length; out.push(...[...(next.get(p) ?? [])].sort((a, b) => a - b)); } offs[max + 1] = out.length;
    const buf = new Uint32Array(1 + offs.length + out.length); buf[0] = max; buf.set(offs, 1); buf.set(out, 1 + offs.length); fs.writeFileSync(at('sea_adjacency.bin'), Buffer.from(buf.buffer));
    ({ of, list } = pieces());
  }
  const shore = new Map(), adj = u32('adjacency.bin'), aMax = adj[0];
  for (const [p, m] of contact) { let km = 0; for (const v of m.values()) km += v; if (km < MIN_CONTACT) continue; shore.set(p, [...m].sort((a, b) => Number(big(b[0])) - Number(big(a[0])) || b[1] - a[1] || a[0] - b[0])[0][0]); }

  // an islet too small to draw a shore for lies on the sea all the same
  for (const p of world.provinces) { if (p.isSea || shore.has(p.id) || adj.subarray(aMax + 3 + adj[1 + p.id], aMax + 3 + adj[2 + p.id]).length) continue; let best = null, d = 400 / KM; for (const s of next.keys()) if (big(s)) { const e = d2(p.id, s); if (e < d) { d = e; best = s; } } if (best !== null) shore.set(p.id, best); }

  // -- the rivers ships use
  const landIds = world.provinces.filter((p) => !p.isSea), zoneAt = new Map(file.zones.map((z, k) => [z.p, k])), around = (p) => adj.subarray(aMax + 3 + adj[1 + p], aMax + 3 + adj[2 + p]);
  const nearest = (lo, la, ok = () => true) => { const [x, y] = equalEarth(lo, la); let b = null, d = Infinity; for (const p of landIds) { if (!ok(p)) continue; const e = Math.hypot(p.centroid[0] - x, p.centroid[1] - y); if (e < d) { d = e; b = p; } } return b.id; };
  // the province a town stands in: the mesh triangle over it, else the nearest middle
  const F = f32('fill.bin'), FI = f32('fill_id.bin'), FX = u32('fill_idx.bin');
  const over = (lo, la) => { const [x, y] = equalEarth(lo, la); for (let t = 0; t + 2 < FX.length; t += 3) { const a = FX[t], b = FX[t + 1], c = FX[t + 2], s = (i, j) => (F[2 * j] - F[2 * i]) * (y - F[2 * i + 1]) - (F[2 * j + 1] - F[2 * i + 1]) * (x - F[2 * i]), u = s(a, b), v = s(b, c), w = s(c, a); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) return FI[a]; } return nearest(lo, la); };
  for (const z of file.zones) { delete z.w; delete z.r; delete z.q; }
  const rivers = [], upper = [], km = (a, b) => Math.hypot(P.get(a).centroid[0] - P.get(b).centroid[0], P.get(a).centroid[1] - P.get(b).centroid[1]) * KM;
  for (const r of JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'great-rivers.json'), 'utf8'))) {
    const stops = r.way.map(([, lo, la]) => over(lo, la)), way = [stops[0]];
    const along = (from, goal) => { // the way along the water: a province with a river zone costs a tenth of one without
      const g = new Map([[from, 0]]), prev = new Map(), open = [from], done = new Set();
      while (open.length) { open.sort((a, b) => g.get(b) - g.get(a)); const c = open.pop(); if (c === goal) break; if (done.has(c)) continue; done.add(c); for (const n of around(c)) { if (done.has(n)) continue; const cost = g.get(c) + km(c, n) * (zoneAt.has(c) && file.zones[zoneAt.get(c)].links.includes(n) ? 0.1 : zoneAt.has(n) ? 0.5 : shore.has(n) ? 1 : 3); if (cost < (g.get(n) ?? Infinity)) { g.set(n, cost); prev.set(n, c); open.push(n); } } }
      const leg = []; for (let c = goal; c !== undefined && c !== from; c = prev.get(c)) leg.unshift(c); return prev.has(goal) || goal === from ? leg : null;
    };
    for (let i = 1; i < stops.length; i++) { const leg = along(way.at(-1), stops[i]); if (!leg) log.warn?.(`${r.name}: no way to ${r.way[i][0]}`); else way.push(...leg); }
    upper.push(along(way.at(-1), over(r.never[1], r.never[2])) ?? []);
    const [mx, my] = equalEarth(r.way[0][1], r.way[0][2]); let mouth = shore.get(way[0]);
    if (mouth === undefined) { let d = Infinity; for (const s of next.keys()) if (big(s)) { const e = Math.hypot(P.get(s).centroid[0] - mx, P.get(s).centroid[1] - my); if (e < d) { d = e; mouth = s; } } }
    const k = rivers.length; let run = 0, last = null;
    way.forEach((p, i) => { if (i) run += km(way[i - 1], p); const z = zoneAt.get(p); if (z === undefined) return; const w = last === null || run <= MOUTH_KM ? 2 : 1; const Z = file.zones[z]; if (Z.r === undefined || w > Z.w) { Z.w = w; Z.r = k; } if (last !== null && !file.zones[last].links.includes(p)) { (file.zones[last].q ??= []).push(p); } last = z; });
    rivers.push({ name: r.name, mouth, port: r.way.at(-1)[0], ports: [...new Set(stops)], way: [...new Set(way)] });
  }
  // the water above each last port, as far as the place no ship reaches: whose river it is, for the words of a refusal
  upper.forEach((way, k) => { for (const p of way) { const z = zoneAt.get(p); if (z !== undefined && file.zones[z].r === undefined) file.zones[z].r = k; } });
  file.shores = [...shore].sort((a, b) => a[0] - b[0]).flat(); file.rivers = rivers; file.meta.version = 2;
  fs.writeFileSync(at('river_zones.json'), JSON.stringify(file));
  log.info(`${shore.size} provinces on the sea; ${joined} ponds joined; ${rivers.length} rivers, ${file.zones.filter((z) => z.w === 2).length} mouth zones and ${file.zones.filter((z) => z.w === 1).length} great-river zones`);
  return { shore, rivers, P, of, list };
}
if (process.argv[1]?.endsWith('build-harbours.mjs')) buildHarbours();
