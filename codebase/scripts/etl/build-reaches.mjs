/**
 * BUILD-REACHES — navigable river reaches (pin P-013 part 2, P-014 id scheme).
 *
 * A reach is one navigable stretch of river (<= ~250 km) taken from rivers2.bin
 * where the line is a real river (importance >= RIVER.navigableFrom) running
 * through low, gentle ground (the same test the sim uses for 'navigable').
 * Reaches are NOT carved out of the land provinces: they are a THIRD id range
 * appended after the sea, so land (1..16710) and sea (16711..23858) ids and
 * every bake that keys on them stay valid.
 *
 *   id            idStart + k   (idStart = last province id + 1, k in file order)
 *   pts           polyline in Equal-Earth XY, ready to draw a ribbon
 *   banks         the land provinces the line runs between (left / right of the flow)
 *   links         the reaches it meets at either end (confluences, continuation)
 *   nations       the nations on its banks; border = the banks are in different nations
 *
 * Output: public/data/map/reaches.json
 * Needs: etl:build (fills, rivers), etl:ter (terrain_prov.bin). Run it after etl:adj.
 * Usage: node scripts/etl/build-reaches.mjs   (~1 min)
 */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.mjs';
import { invEqualEarth } from './lib/projection.mjs';
import { log } from './lib/util.mjs';

const W = 8192, H = 4096;
const KM = 6371;
const NAV = { from: 0.6, maxRough: 40, maxElev: 120, provinceShareMin: 12 };
const MAX_KM = 250, MIN_KM = 60, LINK_PX = 1.6, BANK_PX = 3;

const readF32 = (n) => { const b = fs.readFileSync(path.join(PATHS.mapOut, n)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const readU32 = (n) => { const b = fs.readFileSync(path.join(PATHS.mapOut, n)); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

export function buildReaches() {
  log.step('BUILD REACHES — navigable river stretches');
  const world = JSON.parse(fs.readFileSync(path.resolve(PATHS.mapOut, '../world.json'), 'utf8'));
  const prov = new Map(world.provinces.map((p) => [p.id, p]));
  const lastId = Math.max(...world.provinces.map((p) => p.id));
  const landMax = Math.max(...world.provinces.filter((p) => !p.isSea).map((p) => p.id));

  // rasterise land ids
  const fill = readF32('fill.bin'), ids = readF32('fill_id.bin'), idx = readU32('fill_idx.bin');
  const px = new Float32Array(ids.length), py = new Float32Array(ids.length);
  for (let i = 0; i < ids.length; i++) {
    const ll = invEqualEarth(fill[2 * i], fill[2 * i + 1]);
    if (!ll) { px[i] = NaN; continue; }
    px[i] = ((ll[0] + 180) / 360) * W; py[i] = ((90 - ll[1]) / 180) * H;
  }
  const owner = new Int32Array(W * H);
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const id = ids[a];
    const ax = px[a], ay = py[a], bx = px[b], by = py[b], cx = px[c], cy = py[c];
    if (!(ax === ax && bx === bx && cx === cx)) continue;
    if (Math.max(ax, bx, cx) - Math.min(ax, bx, cx) > W / 2) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + 0.5));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + 0.5));
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const sx = x + 0.5, sy = y + 0.5;
      const l1 = ((by - cy) * (sx - cx) + (cx - bx) * (sy - cy)) / den, l2 = ((cy - ay) * (sx - cx) + (ax - cx) * (sy - cy)) / den;
      if (l1 < -1e-3 || l2 < -1e-3 || 1 - l1 - l2 < -1e-3) continue;
      owner[y * W + x] = id;
    }
  }
  const at = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y); return xi < 0 || yi < 0 || xi >= W || yi >= H ? 0 : owner[yi * W + xi]; };

  // terrain planes
  const tb = fs.readFileSync(path.join(PATHS.mapOut, 'terrain_prov.bin'));
  const maxId = tb.readUInt32LE(0), n = maxId + 1;
  const plane = (k) => new Uint8Array(tb.buffer, tb.byteOffset + 4 + k * n, n);
  const elev = plane(0), rough = plane(2), riverShare = plane(4);
  const navigable = (pid) => pid > 0 && pid <= maxId && riverShare[pid] >= NAV.provinceShareMin && rough[pid] <= NAV.maxRough && elev[pid] <= NAV.maxElev;

  // lines
  const rb = fs.readFileSync(path.join(PATHS.mapOut, 'rivers2.bin'));
  const rv = new Float32Array(rb.buffer.slice(rb.byteOffset, rb.byteOffset + rb.byteLength));
  const runs = [];
  for (let o = 0; o + 1 < rv.length; ) {
    const cnt = rv[o];
    if (!(cnt >= 2)) break;
    const imp = rv[o + 1];
    if (imp >= NAV.from) {
      const xy = [];
      for (let k = 0; k < cnt; k++) xy.push([rv[o + 2 + 2 * k], rv[o + 3 + 2 * k]]);
      const pix = xy.map(([x, y]) => { const ll = invEqualEarth(x, y); return ll ? [((ll[0] + 180) / 360) * W, ((90 - ll[1]) / 180) * H] : null; });
      let cur = [];
      const flush = () => { if (cur.length >= 3) runs.push({ imp, xy: cur.map((i) => xy[i]), pix: cur.map((i) => pix[i]) }); cur = []; };
      for (let k = 0; k < cnt; k++) {
        const p = pix[k];
        if (p && (k === 0 || !pix[k - 1] || Math.abs(p[0] - pix[k - 1][0]) < W / 2) && navigable(at(p[0], p[1]))) cur.push(k);
        else flush();
      }
      flush();
    }
    o += 2 + 2 * cnt;
  }
  const kmOf = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * KM;

  // split to <= MAX_KM
  const raw = [];
  for (const r of runs) {
    let len = 0;
    for (let i = 1; i < r.xy.length; i++) len += kmOf(r.xy[i - 1], r.xy[i]);
    if (len < MIN_KM) continue;
    const parts = Math.ceil(len / MAX_KM);
    const target = len / parts;
    let start = 0, acc = 0;
    for (let i = 1; i < r.xy.length; i++) {
      acc += kmOf(r.xy[i - 1], r.xy[i]);
      if ((acc >= target && raw.filter(Boolean).length >= 0) || i === r.xy.length - 1) {
        if (acc >= MIN_KM) raw.push({ imp: r.imp, xy: r.xy.slice(start, i + 1), pix: r.pix.slice(start, i + 1), km: acc });
        start = i; acc = 0;
      }
    }
  }
  raw.sort((a, b) => a.xy[0][0] - b.xy[0][0] || a.xy[0][1] - b.xy[0][1]);

  // banks, nations, names
  const reaches = raw.map((r, k) => {
    const left = new Set(), right = new Set(), all = new Map();
    for (let i = 0; i < r.pix.length; i++) {
      const p = r.pix[i], a = r.pix[Math.max(0, i - 1)], b = r.pix[Math.min(r.pix.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const l = at(p[0] + nx * BANK_PX, p[1] + ny * BANK_PX), rr = at(p[0] - nx * BANK_PX, p[1] - ny * BANK_PX), m = at(p[0], p[1]);
      if (l > 0 && l <= landMax) left.add(l);
      if (rr > 0 && rr <= landMax) right.add(rr);
      for (const id of [l, rr, m]) if (id > 0 && id <= landMax) all.set(id, (all.get(id) ?? 0) + 1);
    }
    const banks = [...all.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const nations = [...new Set(banks.map(([id]) => prov.get(id)?.nationId).filter(Boolean))].sort();
    const lead = prov.get(banks[0]?.[0]);
    const lN = new Set([...left].map((id) => prov.get(id)?.nationId)), rN = new Set([...right].map((id) => prov.get(id)?.nationId));
    const border = [...lN].some((x) => x && !rN.has(x)) && [...rN].some((x) => x && !lN.has(x));
    const step = Math.max(1, Math.ceil(r.xy.length / 48));
    const pts = [];
    for (let i = 0; i < r.xy.length; i += step) pts.push(+r.xy[i][0].toFixed(4), +r.xy[i][1].toFixed(4));
    const lastp = r.xy[r.xy.length - 1];
    if ((r.xy.length - 1) % step) pts.push(+lastp[0].toFixed(4), +lastp[1].toFixed(4));
    return { k, r, name: lead ? `${lead.name} reach` : 'River reach', imp: +r.imp.toFixed(2), km: Math.round(r.km), pts, banks: banks.map(([id]) => id).slice(0, 12), left: [...left].sort((a, b) => a - b), right: [...right].sort((a, b) => a - b), nations, border };
  });

  // links between reaches (end meets end or end meets any vertex)
  const grid = new Map();
  const gk = (x, y) => `${Math.floor(x / 4)},${Math.floor(y / 4)}`;
  reaches.forEach((re) => re.r.pix.forEach((p) => { const key = gk(p[0], p[1]); const l = grid.get(key); if (l) l.push(re.k); else grid.set(key, [re.k]); }));
  const out = reaches.map((re) => {
    const near = new Set();
    for (const p of [re.r.pix[0], re.r.pix[re.r.pix.length - 1]]) {
      const cx = Math.floor(p[0] / 4), cy = Math.floor(p[1] / 4);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
        if (j === re.k) continue;
        if (reaches[j].r.pix.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= LINK_PX)) near.add(j);
      }
    }
    return { id: lastId + 1 + re.k, name: re.name, importance: re.imp, km: re.km, pts: re.pts, banks: re.banks, left: re.left, right: re.right, nations: re.nations, border: re.border, links: [...near].sort((a, b) => a - b).map((j) => lastId + 1 + j) };
  });

  const file = path.join(PATHS.mapOut, 'reaches.json');
  fs.writeFileSync(file, JSON.stringify({ meta: { idStart: lastId + 1, count: out.length, landMax, version: 1 }, reaches: out }));
  const km = out.reduce((t, r) => t + r.km, 0);
  log.ok(`reaches: ${out.length} (${km} km of navigable river), ${out.filter((r) => r.border).length} on borders, ${(fs.statSync(file).size / 1e3).toFixed(0)} KB`);
  return out;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('build-reaches.mjs')) buildReaches();
