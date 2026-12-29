/**
 * BUILD-DAMS — the only places where a dam can stand (docs/SPEC_DOMINATION.md 8.5), worked out once from the real rivers and heights.
 * A river is walked from its spring to its mouth. Where high ground stands on both sides and lower ground lies above, the zone at the narrows takes the wall and the zones up the river that lie
 * under the wall's top are the basin: 1 to 6 of them, never one with a town in it, never across a border. `down` are the zones the flood runs through when the wall goes.
 * The great real dams stand where they really are; for them the basin is the nearest there is.
 *   node scripts/etl/build-dams.mjs    (after the zones; ~20 s)  ->  public/data/map/dams.json
 */
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PATHS } from './config.mjs';
import { equalEarth, invEqualEarth } from './lib/projection.mjs';
const D = PATHS.mapOut, read = (f) => JSON.parse(fs.readFileSync(path.join(D, f))), W = 8192, H = 4096;
/** name, longitude, latitude, gigawatts, the year is left out: they stand on the first day. */
const REAL = [['Three Gorges', 111.0, 30.82, 22.5], ['Baihetan', 102.9, 27.22, 16], ['Xiluodu', 103.65, 28.26, 13.9], ['Wudongde', 102.63, 26.33, 10.2], ['Xiangjiaba', 104.39, 28.64, 6.4], ['Longtan', 107.05, 25.03, 6.4], ['Nuozhadu', 100.43, 22.64, 5.9], ['Jinping', 101.63, 28.18, 8.4], ['Laxiwa', 101.19, 36.07, 4.2], ['Xiaowan', 100.09, 24.7, 4.2],
  ['Itaipu', -54.42, -24.9, 14], ['Belo Monte', -51.78, -3.13, 11.2], ['Tucuruí', -49.65, -3.83, 8.4], ['Jirau', -64.65, -9.26, 3.75], ['Santo Antônio', -63.95, -8.8, 3.6], ['Ilha Solteira', -51.38, -20.38, 3.4], ['Xingó', -37.79, -9.62, 3.2], ['Paulo Afonso', -38.2, -9.4, 4.3], ['Itumbiara', -49.1, -18.41, 2.1],
  ['Guri', -63.0, 7.76, 10.2], ['Yacyretá', -56.73, -27.48, 3.1], ['El Chocón', -68.76, -39.26, 1.3], ['Chicoasén', -93.1, 16.94, 2.4], ['Ituango', -75.66, 7.13, 2.4], ['Mantaro', -74.9, -12.3, 1],
  ['Grand Coulee', -118.98, 47.96, 6.8], ['Chief Joseph', -119.63, 47.99, 2.6], ['Hoover', -114.74, 36.02, 2.1], ['Glen Canyon', -111.48, 36.94, 1.3], ['Robert-Bourassa', -77.45, 53.78, 7.7], ['Churchill Falls', -63.95, 53.53, 5.4], ['W. A. C. Bennett', -122.2, 56.02, 2.9], ['Mica', -118.57, 52.08, 2.8], ['Manicouagan', -68.73, 50.64, 2.6],
  ['Sayano-Shushenskaya', 91.37, 52.83, 6.4], ['Krasnoyarsk', 92.29, 55.93, 6], ['Bratsk', 101.78, 56.29, 4.5], ['Ust-Ilimsk', 102.7, 57.97, 3.8], ['Boguchany', 99.0, 58.69, 3], ['Bureya', 130.33, 50.27, 2], ['Zhiguli', 49.48, 53.43, 2.5], ['Volga', 44.68, 48.82, 2.7],
  ['Tarbela', 72.7, 34.09, 4.9], ['Mangla', 73.64, 33.15, 1.1], ['Tehri', 78.48, 30.38, 2.4], ['Bhakra', 76.43, 31.41, 1.4], ['Nurek', 69.35, 38.37, 3], ['Toktogul', 72.65, 41.68, 1.2], ['Karun-3', 50.09, 31.81, 2.3], ['Atatürk', 38.32, 37.48, 2.4], ['Keban', 38.76, 38.81, 1.3], ['Mosul', 42.82, 36.63, 1.05],
  ['Aswan High Dam', 32.88, 23.97, 2.1], ['Grand Renaissance', 35.09, 11.21, 5.2], ['Merowe', 32.05, 18.67, 1.25], ['Cahora Bassa', 32.7, -15.59, 2.1], ['Kariba', 28.76, -16.52, 2.1], ['Akosombo', 0.06, 6.3, 1], ['Kainji', 4.61, 9.86, 0.8], ['Inga', 13.6, -5.52, 1.8], ['Laúca', 15.13, -9.74, 2.1],
  ['Son La', 104.0, 21.5, 2.4], ['Hoa Binh', 105.32, 20.81, 1.9], ['Bakun', 114.06, 2.76, 2.4], ['Iron Gates', 22.53, 44.67, 2.2], ['Tumut', 148.35, -35.6, 1.8]];
const { zones } = read('zones.json'), pb = fs.readFileSync(path.join(D, 'zones_poly.bin')), poly = new Float32Array(pb.buffer.slice(pb.byteOffset, pb.byteOffset + pb.byteLength)), byId = new Map(zones.map((z) => [z.id, z]));
const world = JSON.parse(fs.readFileSync(path.join(D, '../world.json'))), nation = new Map(world.provinces.map((p) => [p.id, p.nationId ?? p.nation]));
const img = jpeg.decode(fs.readFileSync(path.join(D, 'elevation.jpg')), { useTArray: true, maxMemoryUsageInMB: 2048, maxResolutionInMP: 64 }).data;
const high = (lng, lat) => { const x = Math.max(0, Math.min(W - 1, Math.floor(((lng + 180) / 360) * W))), y = Math.max(0, Math.min(H - 1, Math.floor(((90 - lat) / 180) * H))); return img[(y * W + x) * 4]; };
// which zone lies here
const CELL = 0.01, grid = new Map();
for (const z of zones) { let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < z.pr[0]; i++) { const x = poly[z.po + 2 * i], y = poly[z.po + 2 * i + 1]; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } for (let i = Math.floor(a / CELL); i <= Math.floor(c / CELL); i++) for (let j = Math.floor(b / CELL); j <= Math.floor(d / CELL); j++) { const k = i * 4096 + j; (grid.get(k) ?? grid.set(k, []).get(k)).push(z); } }
const inside = (z, x, y) => { let h = false, o = z.po; for (const n of z.pr) { for (let i = 0, j = n - 1; i < n; j = i++) { const ax = poly[o + 2 * i], ay = poly[o + 2 * i + 1], bx = poly[o + 2 * j], by = poly[o + 2 * j + 1]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) h = !h; } o += 2 * n; } return h; };
const zoneAt = (lng, lat) => { const [x, y] = equalEarth(lng, lat); return (grid.get(Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)) ?? []).find((z) => inside(z, x, y)); };
const town = (z) => z.g.includes('urban'), dry = (z) => z && !z.g.includes('water'), country = (z) => nation.get(z.p);

// the rivers, from spring to mouth, a point every 4 km with the zones on both banks
const lines = JSON.parse(fs.readFileSync('scripts/etl/.cache/ne_10m_rivers_lake_centerlines.geojson')).features.flatMap((f) => { const g = f.geometry; return !g ? [] : (g.type === 'LineString' ? [g.coordinates] : g.coordinates).map((c) => ({ name: f.properties.name_en ?? f.properties.name ?? '', rank: f.properties.scalerank ?? 9, c })); });
const STEP = 4, rivers = [];
for (const l of lines) {
  const pts = []; let left = 0;
  for (let i = 0; i + 1 < l.c.length; i++) { const [a, b] = l.c[i], [c, d] = l.c[i + 1], k = Math.cos((b * Math.PI) / 180), km = Math.hypot((c - a) * k, d - b) * 111.2; for (let s = left; s < km; s += STEP) { const t = s / km; pts.push([a + (c - a) * t, b + (d - b) * t, ((c - a) * k) / (km / 111.2 || 1), (d - b) / (km / 111.2 || 1)]); } left = (left - km) % STEP; if (left < 0) left += STEP; }
  if (pts.length < 6) continue; const end = (p) => p.reduce((n, q) => n + high(q[0], q[1]), 0) / p.length; if (end(pts.slice(-4)) > end(pts.slice(0, 4)) + 2) { pts.reverse(); for (const p of pts) { p[2] *= -1; p[3] *= -1; } }
  rivers.push({ ...l, at: pts.map(([x, y, dx, dy]) => { const k = 1 / Math.max(0.2, Math.cos((y * Math.PI) / 180)), side = (s, km) => [x + ((-dy * s * km) / 111.2) * k, y + ((dx * s * km) / 111.2)], banks = [...new Set([side(1, 2.5), side(-1, 2.5)].map(([a, b]) => zoneAt(a, b)).filter(dry))]; const wall = (s) => Math.max(...[6, 10, 15].map((km) => high(...side(s, km)))); return { x, y, h: high(x, y), banks, l: wall(1), r: wall(-1) }; }) });
}
/** Nobody drowns a natural wonder. */
const WONDER = new Set([...fs.readFileSync(new URL('../../src/config/landmarks.ts', import.meta.url), 'utf8').split('export const WONDERS')[1].split('\n];')[0].matchAll(/\b(\d{4,6}),/g)].map((m) => Number(m[1])).filter((id) => byId.has(id)));
const taken = new Set(), sites = [], free = (z) => dry(z) && !town(z) && !taken.has(z.id) && !WONDER.has(z.id);
/** The lake above point i: zones on the banks, going up, while the ground by the water stays under the wall's top. */
function basinOf(r, i, wall, top, most) { const out = [], own = country(wall); for (let j = i - 1; j >= 0 && i - j < 45 && out.length < most; j--) { const q = r.at[j]; if (q.h > top) break; let stop = false; for (const z of q.banks) { if (z === wall || out.includes(z)) continue; if (country(z) !== own || town(z)) { stop = true; break; } if (free(z) && out.length < most) out.push(z); } if (stop) break; } return out; }
const downOf = (r, i, not) => { const out = []; for (let j = i + 1; j < r.at.length && out.length < 7; j++) for (const z of r.at[j].banks) if (!not.has(z.id) && !out.includes(z.id)) out.push(z.id); return out.slice(0, 7); };
const flow = (rank) => Math.max(0.35, 1.7 - 0.15 * rank);
/** Where the river's own banks are not known (it runs into a lake, or under a town's ground), the zones that lie beyond the wall the way the river runs. */
function below(wall, not, down, to) { const next = down.length ? down : wall.nb.map((id) => byId.get(id)).filter((z) => z && !not.has(z.id) && !z.g.includes('water')).map((z) => ({ id: z.id, ahead: Math.cos(Math.atan2(z.c[1] - wall.c[1], z.c[0] - wall.c[0]) - to) })).sort((a, b) => b.ahead - a.ahead).slice(0, 2).map((z) => z.id); return next.length ? next : [wall.id]; }
function put(r, i, wall, basin, gw, name, real) { const not = new Set([wall.id, ...basin.map((z) => z.id)]), [x, y] = equalEarth(r.at[i].x, r.at[i].y), k = Math.min(r.at.length - 1, i + 2), [x2, y2] = equalEarth(r.at[k].x, r.at[k].y); for (const id of not) taken.add(id); sites.push({ id: sites.length + 1, name, river: r.name, wall: wall.id, basin: basin.map((z) => z.id), down: below(wall, not, downOf(r, i, not), Math.atan2(y2 - y, x2 - x)), gw: +gw.toFixed(2), at: [+x.toFixed(5), +y.toFixed(5)], to: +Math.atan2(y2 - y, x2 - x).toFixed(3), ...(real ? { real: 1 } : {}) }); }
const off = (z, lng, lat) => { const [x, y] = equalEarth(lng, lat); return Math.hypot(z.c[0] - x, z.c[1] - y); };
const missed = [];
for (const [name, lng, lat, gw] of REAL) {
  let best = null; for (const r of rivers) r.at.forEach((q, i) => { const d = Math.hypot((q.x - lng) * Math.cos((lat * Math.PI) / 180), q.y - lat) * 111.2; if (d < 60 && (!best || d < best.d)) best = { r, i, d }; });
  let done = false; if (best) for (const s of [0, 1, -1, 2, -2, 3, -3, 5, -5, 7, -7, -9, -12, -15, 10]) { const q = best.r.at[best.i + s]; if (done || !q) continue; for (const wall of q.banks.filter(free).sort((a, b) => off(a, lng, lat) - off(b, lng, lat))) { const basin = basinOf(best.r, best.i + s, wall, 999, Math.min(6, 1 + Math.round(gw / 3))); if (basin.length) { put(best.r, best.i + s, wall, basin, gw, name, true); done = true; break; } } }
  // no river line there: the zone it lies in, and the highest free neighbour
  if (!done) { const wall = [zoneAt(lng, lat), ...(zoneAt(lng, lat)?.nb ?? []).map((id) => byId.get(id))].find((z) => z && free(z)), up = wall?.nb.map((id) => byId.get(id)).filter((z) => z && free(z) && country(z) === country(wall)).sort((a, b) => b.e - a.e)[0]; if (up) { const c = invEqualEarth(...wall.c), u = invEqualEarth(...up.c); put({ name: '', at: [{ x: u[0], y: u[1], banks: [up] }, { x: c[0], y: c[1], banks: [wall] }, { x: 2 * c[0] - u[0], y: 2 * c[1] - u[1], banks: wall.nb.filter((id) => id !== up.id && byId.has(id)).slice(0, 3).map((id) => byId.get(id)) }] }, 1, wall, [up], gw, name, true); done = true; } }
  if (!done) missed.push(name);
}
const great = sites.length, spots = [];
for (const r of rivers) r.at.forEach((q, i) => { if (i < 5 || !q.banks.length) return; const shore = Math.min(q.l, q.r) - q.h; if (shore < 3) return; const fall = Math.min(shore, 14); spots.push({ r, i, fall, score: fall * flow(r.rank) }); });
spots.sort((a, b) => b.score - a.score || a.r.at[a.i].x - b.r.at[b.i].x);
for (const s of spots) { const q = s.r.at[s.i], wall = q.banks.find(free); if (!wall) continue; const most = s.fall > 8 ? 6 : s.fall > 5 ? 4 : 3, basin = basinOf(s.r, s.i, wall, q.h + s.fall * 0.7, most); if (!basin.length) continue; put(s.r, s.i, wall, basin, Math.max(0.3, Math.min(6, s.score * 0.16 * Math.sqrt(basin.length))), s.r.name ? `${s.r.name} dam` : 'Mountain dam', false); }
fs.writeFileSync(path.join(D, 'dams.json'), JSON.stringify({ meta: { version: 1, count: sites.length }, sites }));
const by = new Map(); for (const s of sites) by.set(country(byId.get(s.wall)), (by.get(country(byId.get(s.wall))) ?? 0) + 1);
if (sites.some((s) => s.basin.some((id) => town(byId.get(id)) || country(byId.get(id)) !== country(byId.get(s.wall))))) throw new Error('a basin drowns a town or crosses a border');
console.log(`${sites.length} dam places in ${by.size} countries, ${great} of them the great real ones (missed: ${missed.join(', ') || 'none'}); basins ${[1, 2, 3, 4, 5, 6].map((n) => sites.filter((s) => s.basin.length === n).length).join('/')}; power ${sites.map((s) => s.gw).sort((a, b) => a - b).filter((_, i, l) => [0.1, 0.5, 0.9].some((t) => i === Math.floor(t * l.length))).join('/')} GW; PAK ${by.get('PAK')}, IND ${by.get('IND')}, CHN ${by.get('CHN')}, DEU ${by.get('DEU')}`);
