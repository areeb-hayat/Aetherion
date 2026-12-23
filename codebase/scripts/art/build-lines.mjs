/**
 * Every line on the land map, once: public/data/map/lines.bin.
 *   node scripts/art/build-lines.mjs   (after `pnpm etl:build` / `etl:coast`)
 * The fill mesh knows its own edges: an edge used by one province is coast, one used by two is the line between them. Each is
 * written as x0,y0,x1,y1 (float) and the province left and right of it (uint, 0 = water), so the map can tell at any moment
 * whether a line parts two provinces, two countries or two armies, and nothing has to be rebuilt when land changes hands.
 */
import fs from 'node:fs';
const read = (f, T) => { const b = fs.readFileSync('public/data/map/' + f); return new T(b.buffer, b.byteOffset, b.byteLength / 4); };
const xy = read('fill.bin', Float32Array), id = read('fill_id.bin', Float32Array), idx = read('fill_idx.bin', Uint32Array);

const seen = new Map(), vid = new Int32Array(id.length), rep = [];
for (let i = 0; i < id.length; i++) {
  const k = Math.round((xy[i * 2] + 4) * 1e5) * 1e6 + Math.round((xy[i * 2 + 1] + 3) * 1e5);
  let v = seen.get(k); if (v === undefined) { seen.set(k, (v = seen.size)); rep.push(i); } vid[i] = v;
}
const n = seen.size, edges = new Map();
for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
  const a = vid[idx[i + k]], b = vid[idx[i + ((k + 1) % 3)]], c = idx[i + ((k + 2) % 3)]; if (a === b) continue;
  const key = a < b ? a * n + b : b * n + a, list = edges.get(key) ?? [];
  if (!list.length) edges.set(key, list);
  // which side of low -> high this triangle lies on
  const p = rep[Math.min(a, b)], q = rep[Math.max(a, b)];
  const left = (xy[q * 2] - xy[p * 2]) * (xy[c * 2 + 1] - xy[p * 2 + 1]) - (xy[q * 2 + 1] - xy[p * 2 + 1]) * (xy[c * 2] - xy[p * 2]) > 0;
  list.push([id[idx[i]], left, p, q]);
}
const out = [];
for (const list of edges.values()) {
  const count = new Map(); for (const [pid] of list) count.set(pid, (count.get(pid) ?? 0) + 1);
  const of = list.filter(([pid]) => count.get(pid) % 2); if (!of.length) continue;
  // (a sliver can lie three deep on one edge: the same place on both sides is no line)
  const a = of[0], b = of.find(([pid]) => pid !== a[0]), [, , p, q] = a;
  out.push([xy[p * 2], xy[p * 2 + 1], xy[q * 2], xy[q * 2 + 1], a[1] ? a[0] : b?.[0] ?? 0, a[1] ? b?.[0] ?? 0 : a[0]]);
}
const buf = new ArrayBuffer(out.length * 24), f = new Float32Array(buf), u = new Uint32Array(buf);
out.forEach((e, i) => { for (let k = 0; k < 4; k++) f[i * 6 + k] = e[k]; u[i * 6 + 4] = e[4]; u[i * 6 + 5] = e[5]; });
fs.writeFileSync('public/data/map/lines.bin', Buffer.from(buf));
console.log(`${out.length} lines, ${out.filter((e) => !e[4] || !e[5]).length} of them coast, ${(buf.byteLength / 1e6).toFixed(1)} MB`);
