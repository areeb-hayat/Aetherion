/**
 * Every country's colour on the map, chosen once and written to src/config/countryColours.json.
 *   node scripts/art/build-colours.mjs
 * About 40 powers aim at a colour people know them by and may move a little; everyone else takes one of 60 shades spread
 * evenly through the colours that look good on the map. Distances are CIE Lab: countries that share a border must be far apart in
 * colour AND in lightness; neighbours of neighbours and countries across a narrow sea nearly so. The second set is judged the way
 * people with red-green colour blindness see it. Same input, same output: the only luck is a seeded one.
 */
import fs from 'node:fs';
import { lab, cbLab, dist } from '../../src/map/art/colourMaths.mjs';

const SEA = '#24566f';
/** Known by these. Kept within `STRAY` of the target. */
const POWERS = {
  IND: '#f0953a', PAK: '#1c8a52', CHN: '#d8423c', RUS: '#3a57b4', USA: '#2b4a86', CAN: '#d9604e', MEX: '#3d9a5c', BRA: '#46b04c',
  ARG: '#7fbbe6', COL: '#e8c53e', VEN: '#b5583c', CHL: '#a83c54', PER: '#c9584a', FRA: '#3f79d2', DEU: '#66727e', GBR: '#b33a58', ITA: '#3f9e5e',
  ESP: '#e2b13c', POL: '#dd6d8c', UKR: '#e8d050', SWE: '#4c93cf', NOR: '#a8434f', TUR: '#c8443a', IRN: '#3a9f92', SAU: '#5d9e3a', EGY: '#dcb64e',
  ISR: '#7ba9e2', IRQ: '#94663e', JPN: '#e88fa6', KOR: '#5578c8', PRK: '#8b2f3d', IDN: '#c2503c', AUS: '#d99a34', NZL: '#3b7f6c', ZAF: '#2f8a6c', NGA: '#4d9b45',
  ETH: '#d8c244', DZA: '#6cae78', KAZ: '#56b2c8', VNM: '#a63a70', THA: '#6350b4', AFG: '#8a69c2', GRC: '#6ea4dc', NLD: '#ee7f30',
};
const STRAY = 15, SHADES = 60;
const NEAR_KM = 450;

let s = 20261223;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// -- who is near whom ---------------------------------------------------------------------------------------------------------
const world = JSON.parse(fs.readFileSync('public/data/world.json', 'utf8'));
const buf = fs.readFileSync('public/data/map/adjacency.bin'), adj = new Uint32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const maxId = adj[0], off = adj.subarray(1, maxId + 3), list = adj.subarray(maxId + 3);
const own = []; for (const p of world.provinces) if (!p.isSea && p.nationId) own[p.id] = p.nationId;
const ids = [...new Set(own.filter(Boolean))].sort(), at = new Map(ids.map((id, i) => [id, i])), n = ids.length;
/** 3 = shares a border, 2 = across a narrow sea, 1 = a neighbour's neighbour. */
const rel = new Uint8Array(n * n), set = (a, b, v) => { if (a !== b && rel[a * n + b] < v) rel[a * n + b] = rel[b * n + a] = v; };
for (const p of world.provinces) if (own[p.id]) for (const q of list.subarray(off[p.id], off[p.id + 1])) if (own[q] && own[q] !== own[p.id]) set(at.get(own[p.id]), at.get(own[q]), 3);
// Equal Earth back to the sphere, as map/data/sphere.ts does it
const A = [1.340264, -0.081106, 0.000893, 0.003796], M = Math.sqrt(3) / 2;
const dir = ([x, y]) => { let l = y; for (let i = 0; i < 12; i++) { const l2 = l * l, l6 = l2 ** 3; l -= (l * (A[0] + A[1] * l2 + l6 * (A[2] + A[3] * l2)) - y) / (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2)); } const l2 = l * l, l6 = l2 ** 3, lat = Math.asin(Math.sin(l) / M), lng = (M * x * (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2))) / Math.cos(l); return [Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng)]; };
const cells = new Map(), pts = world.provinces.filter((p) => own[p.id]).map((p) => ({ v: dir(p.centroid), c: at.get(own[p.id]) })), G = 12, close = Math.cos(NEAR_KM / 6371);
const key = (v) => v.map((t) => Math.floor(t * G)).join();
for (const p of pts) { const k = key(p.v); cells.has(k) ? cells.get(k).push(p) : cells.set(k, [p]); }
for (const p of pts) { const [a, b, c] = p.v.map((t) => Math.floor(t * G)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of cells.get([a + i, b + j, c + k].join()) ?? []) if (q.c > p.c && rel[p.c * n + q.c] < 2 && p.v[0] * q.v[0] + p.v[1] * q.v[1] + p.v[2] * q.v[2] > close) set(p.c, q.c, 2); }
const border = ids.map((_, i) => ids.map((_, j) => j).filter((j) => rel[i * n + j] === 3));
border.forEach((l) => l.forEach((a) => l.forEach((b) => set(a, b, 1))));
const near = ids.map((_, i) => ids.map((_, j) => [j, rel[i * n + j]]).filter(([, v]) => v));

// -- the colours that look good on the map ------------------------------------------------------------------------------------
function pool(judge, keep) {
  const out = [], sea = judge(SEA);
  for (let r = 24; r < 256; r += 12) for (let g = 24; g < 256; g += 12) for (let b = 24; b < 256; b += 12) {
    const h = hex(r, g, b), L = lab(h), C = Math.hypot(L[1], L[2]);
    if (keep(L, C) && dist(judge(h), sea) >= 24) out.push({ h, j: judge(h).map((v) => +v.toFixed(2)) });
  }
  return out;
}
const spread = (from, count) => { const got = [from[Math.floor(from.length / 3)]], d = from.map((c) => dist(c.j, got[0].j)); while (got.length < count) { let b = 0; for (let i = 1; i < d.length; i++) if (d[i] > d[b]) b = i; got.push(from[b]); from.forEach((c, i) => { d[i] = Math.min(d[i], dist(c.j, from[b].j)); }); } return got; };

const WANT = { 3: 42, 2: 30, 1: 26 }, LIGHT = 7;
function solve(choices, pull, sets, far2) {
  const now = choices.map((c) => c[Math.floor(rnd() * c.length)]);
  const jd = (a, b) => { let m = 1e9; for (let k = 0; k < a.j.length; k += 3) m = Math.min(m, Math.hypot(a.j[k] - b.j[k], a.j[k + 1] - b.j[k + 1], a.j[k + 2] - b.j[k + 2])); return m; };
  const pair = (a, b, v) => { const w = WANT[v], d = jd(a, b); let c = d < w ? ((w - d) / w) ** 2 * (v === 3 ? 60 : 12) : 0; if (v === 3) { if (d < 31) c += (31 - d) * 3; const l = Math.abs(a.j[0] - b.j[0]); if (l < LIGHT) c += (LIGHT - l) * 0.5; } else if (d < far2) c += (far2 - d) * 1.2; return c; };
  const cost = (i, c) => { let t = pull(i, c); for (const [j, v] of near[i]) t += pair(c, now[j], v); return t; };
  const steps = 700000;
  for (let k = 0; k < steps; k++) { const i = Math.floor(rnd() * n), T = 6 * (1 - k / steps) ** 2 + 0.01, c = choices[i][Math.floor(rnd() * choices[i].length)]; const d = cost(i, c) - cost(i, now[i]); if (d < 0 || rnd() < Math.exp(-d / T)) now[i] = c; }
  for (let again = true, k = 0; again && k < 30; k++) { again = false; for (let i = 0; i < n; i++) { let b = now[i], bc = cost(i, b); for (const c of choices[i]) { const q = cost(i, c); if (q < bc - 1e-9) { b = c; bc = q; again = true; } } now[i] = b; } }
  const low = { 3: [1e9], 2: [1e9], 1: [1e9] }; let light = [1e9]; const score = () => Math.min(low[3][0] / 38, low[2][0] / 24, low[1][0] / 23, sets === 'normal' ? light[0] / 6 : 9);
  for (let i = 0; i < n; i++) for (const [j, v] of near[i]) if (j > i) { const d = jd(now[i], now[j]); if (d < low[v][0]) low[v] = [+d.toFixed(1), ids[i], ids[j]]; if (v === 3) { const l = Math.abs(now[i].j[0] - now[j].j[0]); if (l < light[0]) light = [+l.toFixed(1), ids[i], ids[j]]; } }
  console.log(sets, 'shades', new Set(now.map((c) => c.h)).size, 'closest: border', low[3], 'narrow sea', low[2], 'second', low[1], 'lightness', light);
  return { of: Object.fromEntries(ids.map((id, i) => [id, now[i].h])), score: score() };
}
/** Several tries from different seeds; the one whose closest pairs are furthest apart is kept. */
const best = (seeds, ...a) => seeds.map((x) => { s = x; return solve(...a); }).sort((a, b) => b.score - a.score)[0].of;
/** Paint, not neon: how strong a colour may be at each hue (degrees round the Lab circle: 0 pink, 90 yellow, 150 green, 210 cyan, 290 blue, 330 violet). */
const MOST = [[0, 58], [30, 68], [60, 74], [90, 70], [120, 58], [150, 52], [180, 42], [230, 42], [270, 56], [300, 58], [330, 48], [360, 58]];
const most = (L) => { const h = ((Math.atan2(L[2], L[1]) * 180) / Math.PI + 360) % 360, i = MOST.findIndex(([x]) => x > h), [a, u] = MOST[i - 1], [b, v] = MOST[i]; return (u + ((v - u) * (h - a)) / (b - a)) * (L[0] > 72 ? 0.85 : 1); };
const rich = pool(lab, (L, C) => L[0] > 32 && L[0] < 85 && C > 22 && C < most(L) && !(L[0] < 48 && C < 26));
const shades = spread(rich, SHADES), all = pool(lab, (L, C) => L[0] > 28 && L[0] < 86 && C < most(L) * 1.15);
const fixed = ids.map((id) => { const t = POWERS[id]; if (!t) return null; const l = lab(t); return [{ h: t, j: l }, ...all.filter((c) => dist(c.j, l) < STRAY)]; });
const targets = ids.map((id) => (POWERS[id] ? lab(POWERS[id]) : null));
console.log(n, 'countries', rich.length, 'good colours');
const main = best([17, 12, 21, 22], ids.map((_, i) => fixed[i] ?? shades), (i, c) => (targets[i] ? dist(c.j, targets[i]) * 0.12 : 0), 'normal', 24);
const cbPool = pool(cbLab, (L, C) => L[0] > 26 && L[0] < 90 && C > 14 && C < 90), cb = spread(cbPool, SHADES);
const blind = best([1, 2, 3, 4, 5, 6, 7, 8], ids.map(() => cb), () => 0, 'colour-blind', 14);
fs.writeFileSync('src/config/countryColours.json', '{\n' + ids.map((id) => `  "${id}": ["${main[id]}", "${blind[id]}"]`).join(',\n') + '\n}\n');
fs.writeFileSync('../.scratch/colours.html', `<body style="margin:0;background:${SEA};display:flex;flex-wrap:wrap;font:12px sans-serif">` + ids.map((id) => `<div style="width:70px;height:44px;background:${main[id]}">${id}</div>`).join(''));
