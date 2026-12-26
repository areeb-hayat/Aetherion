/**
 * BUILD-RIVER-ZONES — the navigable river, divided between the provinces it runs
 * through (owner, 2026-12-17). Reads the drawn rivers (rivers_zone.bin, laid on
 * zone borders), the building zones and reaches.json; changes none of them.
 *
 * A province's river zone is the water on its side: `side` 1 = left of the line,
 * -1 = right, 0 = both banks are this province.
 *
 * Output: public/data/map/river_zones.json
 *   { meta, zones: [{ p, name, km, imp, links: [p], strips: [{ s, pts }] }] }
 * Run after build-zones.mjs and build-reaches.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.mjs';
import { log } from './lib/util.mjs';

const KM = 6371 / 1; // Equal-Earth units are earth radii
const NEAR = 0.012, CELL = 0.02; // a drawn line this close to a navigable stretch is navigable

export function buildRiverZones() {
  log.step('BUILD RIVER ZONES — a river zone per province');
  const read = (n) => fs.readFileSync(path.join(PATHS.mapOut, n));
  const floats = (n) => { const b = read(n); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const reaches = JSON.parse(read('reaches.json')).reaches;
  const zones = JSON.parse(read('zones.json')).zones;
  const poly = floats('zones_poly.bin');
  const rivers = floats('rivers_zone.bin');

  const cell = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  const push = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  const near = new Map();
  for (const r of reaches) for (let i = 0; i + 1 < r.pts.length; i += 2) push(near, cell(r.pts[i], r.pts[i + 1]), [r.pts[i], r.pts[i + 1], r.name]);
  const navigable = (x, y) => {
    let best = NEAR, name = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const [px, py, n] of near.get(cell(x + i * CELL, y + j * CELL)) ?? []) {
        const d = Math.hypot(px - x, py - y);
        if (d < best) { best = d; name = n; }
      }
    }
    return name;
  };

  // directed zone edges: a CCW outer ring has its zone on the left
  const pt = (x, y) => `${x.toFixed(5)},${y.toFixed(5)}`;
  const left = new Map(), boxes = new Map();
  for (const z of zones) {
    let o = z.po;
    for (const n of z.pr) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        left.set(`${pt(poly[o + 2 * i], poly[o + 2 * i + 1])}>${pt(poly[o + 2 * j], poly[o + 2 * j + 1])}`, z.p);
      }
      o += 2 * n;
    }
    push(boxes, cell(z.c[0], z.c[1]), z);
  }
  const inside = (z, x, y) => {
    let o = z.po, hit = false;
    for (const n of z.pr) {
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = poly[o + 2 * i], yi = poly[o + 2 * i + 1], xj = poly[o + 2 * j], yj = poly[o + 2 * j + 1];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
      }
      o += 2 * n;
    }
    return hit;
  };
  const provinceAt = (x, y) => {
    for (let r = 1; r <= 4; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (r > 1 && Math.max(Math.abs(i), Math.abs(j)) < r) continue;
      for (const z of boxes.get(cell(x + i * CELL, y + j * CELL)) ?? []) if (inside(z, x, y)) return z.p;
    }
    return 0;
  };

  const water = new Map(), ends = new Map();
  let onBorder = 0, loose = 0;
  for (let i = 0; i + 2 <= rivers.length;) {
    const n = rivers[i], imp = rivers[i + 1];
    if (!(n >= 2)) break;
    i += 2;
    let open = new Map(); // province+side -> the strip being extended
    for (let k = 1; k < n; k++) {
      const ax = rivers[i + 2 * k - 2], ay = rivers[i + 2 * k - 1], bx = rivers[i + 2 * k], by = rivers[i + 2 * k + 1];
      const name = navigable((ax + bx) / 2, (ay + by) / 2);
      if (!name) { open = new Map(); continue; }
      let l = left.get(`${pt(ax, ay)}>${pt(bx, by)}`) ?? 0;
      let r = left.get(`${pt(bx, by)}>${pt(ax, ay)}`) ?? 0;
      if (l && r) onBorder++; else loose++;
      // a side the edge lookup misses (a run the zone outline joined up) is read just off the line
      const len = Math.hypot(bx - ax, by - ay) || 1, ox = (-(by - ay) / len) * 6e-5, oy = ((bx - ax) / len) * 6e-5;
      if (!l) l = provinceAt((ax + bx) / 2 + ox, (ay + by) / 2 + oy);
      if (!r) r = provinceAt((ax + bx) / 2 - ox, (ay + by) / 2 - oy);
      const sides = l === r ? [[l, 0]] : [[l, 1], [r, -1]];
      const next = new Map();
      for (const [p, s] of sides) {
        if (!p) continue;
        let z = water.get(p);
        if (!z) water.set(p, (z = { p, name, km: 0, imp, links: new Set(), strips: [] }));
        const key = `${p}:${s}`;
        let strip = open.get(key);
        if (!strip) z.strips.push((strip = { s, pts: [+ax.toFixed(5), +ay.toFixed(5)] }));
        strip.pts.push(+bx.toFixed(5), +by.toFixed(5));
        next.set(key, strip);
        z.km += Math.hypot(bx - ax, by - ay) * KM * (s ? 0.5 : 1);
        z.imp = Math.max(z.imp, imp);
        for (const e of [pt(ax, ay), pt(bx, by)]) { const at = ends.get(e); if (at) at.add(p); else ends.set(e, new Set([p])); }
      }
      open = next;
    }
    i += n * 2;
  }
  for (const at of ends.values()) if (at.size > 1) for (const a of at) for (const b of at) if (a !== b) water.get(a).links.add(b);

  const out = [...water.values()].sort((a, b) => a.p - b.p).map((z) => ({ ...z, km: Math.max(1, Math.round(z.km)), imp: +z.imp.toFixed(2), links: [...z.links].sort((a, b) => a - b) }));
  fs.writeFileSync(path.join(PATHS.mapOut, 'river_zones.json'), JSON.stringify({ meta: { version: 1, count: out.length }, zones: out }));
  log.info(`river zones: ${out.length} provinces; ${onBorder} segments on zone borders, ${loose} read off the line`);
}

if (process.argv[1]?.endsWith('build-river-zones.mjs')) { buildRiverZones(); (await import('./build-harbours.mjs')).buildHarbours(); }
