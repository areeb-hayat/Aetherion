/**
 * WHERE PEOPLE LIVE, AND WHAT PLACES ARE CALLED (docs/SPEC_DOMINATION.md 14B). Every town of 500 people or more in the world, from GeoNames (cities500.zip in .cache/geonames, CC BY 4.0,
 * named in the game's credits), is laid on the zones. Out come:
 *   public/data/map/towns.json   [[zone, name of its largest town, people in towns there], ...]
 *   world.json                   a province bears the name of the largest town in it. Without a town it keeps the name it had. No two of a country are called the same. Ids never change.
 * Runs after build-names and build-zones, any number of times: the names it found are kept in meta.townNames.
 */
import fs from 'node:fs';
import { equalEarth } from './lib/projection.mjs';

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), WORLD = 'public/data/world.json', w = read(WORLD), cities = read('public/data/map/cities.json'), zones = read('public/data/map/zones.json').zones;
const raw = fs.readFileSync('public/data/map/zones_poly.bin'), poly = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const CELL = 0.008, grid = new Map(), at = (x, y) => Math.floor(x / CELL) * 100003 + Math.floor(y / CELL);
for (const z of zones) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = z.po, e = z.po + 2 * z.pr[0]; i < e; i += 2) { a = Math.min(a, poly[i]); c = Math.max(c, poly[i]); b = Math.min(b, poly[i + 1]); d = Math.max(d, poly[i + 1]); }
  for (let x = Math.floor(a / CELL); x <= Math.floor(c / CELL); x++) for (let y = Math.floor(b / CELL); y <= Math.floor(d / CELL); y++) { const k = x * 100003 + y; (grid.get(k) ?? grid.set(k, []).get(k)).push(z); }
}
const inside = (z, x, y) => { let on = false, s = z.po; for (const n of z.pr) { for (let i = 0, j = n - 1; i < n; j = i++) { const xi = poly[s + 2 * i], yi = poly[s + 2 * i + 1], xj = poly[s + 2 * j], yj = poly[s + 2 * j + 1]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on; } s += 2 * n; } return on; };
const zoneAt = (x, y) => (grid.get(at(x, y)) ?? []).find((z) => inside(z, x, y));

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), bones = (s) => plain(s).replace(/^(al|el|as|ash|ad|at|an|ar)[- ]/, '').replace(/[^\p{L}]/gu, '');
const clean = (s) => s.replace(/ʼ|ʻ|‘|’|`/g, "'").replace(/^(City|Municipality|Town|Borough) of /i, '').replace(/\s*\(.*\)$/, '').replace(/\s+/g, ' ').trim();
const GONE = new Set(['PPLX', 'PPLQ', 'PPLH', 'PPLW', 'PPLCH']), byZone = new Map(), byProv = new Map(); let seen = 0, lost = 0;
for (const line of fs.readFileSync('scripts/etl/.cache/geonames/x/cities500.txt', 'utf8').split('\n')) {
  const f = line.split('\t'); if (f.length < 15 || GONE.has(f[7])) continue; const pop = Number(f[14]) || 0, name = clean(f[1]); if (!name || /[^\p{Script=Latin}\p{M}\s\-'.,]/u.test(name)) continue;
  const [x, y] = equalEarth(Number(f[5]), Number(f[4])), z = zoneAt(x, y); seen++; if (!z) { lost++; continue; }
  const c = { name, pop, cap: 0 }; (byZone.get(z.id) ?? byZone.set(z.id, []).get(z.id)).push(c); (byProv.get(z.p) ?? byProv.set(z.p, []).get(z.p)).push(c);
}
const rows = []; for (const z of zones) { const l = byZone.get(z.id); if (!l) continue; l.sort((a, b) => b.pop - a.pop); rows.push([z.id, l[0].name, l.reduce((n, c) => n + c.pop, 0)]); }
fs.writeFileSync('public/data/map/towns.json', JSON.stringify(rows));

// names: the largest towns choose first; a second of the same name takes its second town, if that is not much smaller, or its old name behind it
const was = (w.meta.townNames ??= {}), land = w.provinces.filter((p) => !/ Waters$/.test(p.name)), TWIN = { ESH: 'SAH', SSD: 'SDS' }, nationOf = (p) => TWIN[p.nationId] ?? p.nationId, used = new Set(), key = (p, n) => `${nationOf(p)}|${plain(n)}`;
for (const p of land) p.name = was[p.id] ?? p.name;
for (const c of cities) (byProv.get(c.province) ?? byProv.set(c.province, []).get(c.province)).push({ ...c, name: c.name.replace(/\s+/g, ' '), map: true });
const SIDES = /^(Northeast|Northwest|Southeast|Southwest|North|South|East|West|Central) | (North|South|East|West|Northeast|Northwest|Southeast|Southwest)$/;
const best = new Map(land.map((p) => [p.id, (byProv.get(p.id) ?? []).sort((a, b) => (b.cap ?? 0) - (a.cap ?? 0) || b.pop - a.pop || Number(!!b.map) - Number(!!a.map))]));
let changed = 0, none = 0; const order = [...land].sort((a, b) => (best.get(b.id)[0]?.cap ?? 0) - (best.get(a.id)[0]?.cap ?? 0) || (best.get(b.id)[0]?.pop ?? -1) - (best.get(a.id)[0]?.pop ?? -1) || a.id - b.id);
for (const p of order.filter((p) => !best.get(p.id).length)) { used.add(key(p, p.name)); none++; }
for (const p of order) {
  const l = best.get(p.id); if (!l.length) continue; const old = p.name, core = old.split(', ')[0].replace(SIDES, '').trim(), take = (n) => { if (!n || n.length > 28 || used.has(key(p, n))) return false; used.add(key(p, n)); p.name = n; return true; };
  // its old name already is that of its great town, only spelt better or worse
  const same = l.find((c) => (c.pop >= l[0].pop * 0.5 && bones(c.name) === bones(old)) || (c.pop >= l[0].pop * 0.12 && c !== l[0] && bones(c.name) === bones(core)));
  if (!((same && (bones(old) === bones(core) ? take(old) : take(same.name))) || l.filter((c) => c === l[0] || c.pop >= l[0].pop * 0.3).some((c) => take(c.name)) || take(`${l[0].name}, ${core}`) || l.some((c) => take(c.name)) || take(old) || take(`${l[0].name}, ${old}`) || ['North', 'South', 'East', 'West'].some((s) => take(`${l[0].name} ${s}`)))) throw new Error(`no name for ${old} (${p.id})`);
  if (p.name !== old) { was[p.id] = old; changed++; } else delete was[p.id];
}

// people: a country's number is the real one; its provinces share it by the people of their towns, and for the rest by how much good ground and how many villages they have
const GROUND = { DESERT: 0.012, STEPPE: 0.35, SAVANNA: 0.8, HILLS: 0.8, HIGHLANDS: 0.5, MOUNTAINS: 0.2, ALPINE: 0.03, FOREST: 0.6, TAIGA: 0.08, TUNDRA: 0.02, POLAR: 0.004, JUNGLE: 0.25, WETLAND: 0.4 };
const area = new Map(), good = new Map(); for (const z of zones) { area.set(z.p, (area.get(z.p) ?? 0) + z.a); good.set(z.p, (good.get(z.p) ?? 0) + z.a * (GROUND[z.t] ?? 1)); }
const byNation = new Map(); for (const p of w.provinces) if (p.nationId && !/ Waters$/.test(p.name)) (byNation.get(p.nationId) ?? byNation.set(p.nationId, []).get(p.nationId)).push(p);
for (const n of w.nations) {
  const l = byNation.get(n.id), all = n.data.population; if (!l?.length || !(all > 0)) continue;
  // (the great cities of the map's list count their suburbs, which lie in other provinces too: only a part more than the town itself is taken from it)
  const town = new Map(l.map((p) => { const own = (best.get(p.id) ?? []).filter((c) => !c.map).reduce((t, c) => t + c.pop, 0), big = (best.get(p.id) ?? []).filter((c) => c.map).reduce((t, c) => t + c.pop, 0); return [p.id, Math.max(own, Math.min(big, own * 1.5 || big))]; }));
  const inTowns = [...town.values()].reduce((a, b) => a + b, 0), rest = Math.max(all * 0.22, all - inTowns), k = inTowns > 0 ? (all - rest) / inTowns : 0;
  const g = l.reduce((t, p) => t + (good.get(p.id) ?? 1), 0) || 1, places = (p) => Math.sqrt((best.get(p.id) ?? []).length * (good.get(p.id) ?? 1)), v = l.reduce((t, p) => t + places(p), 0), u = l.reduce((t, p) => t + town.get(p.id) ** 0.6, 0);
  const share = l.map((p) => town.get(p.id) * k + rest * (0.25 * ((good.get(p.id) ?? 1) / g) + 0.35 * (v > 0 ? places(p) / v : (good.get(p.id) ?? 1) / g) + 0.4 * (u > 0 ? town.get(p.id) ** 0.6 / u : (good.get(p.id) ?? 1) / g))), sum = share.reduce((a, b) => a + b, 0);
  l.forEach((p, i) => { p.data.population = Math.max(Math.min(20, Math.floor(all / l.length)), Math.round(sum > 0 ? (all * share[i]) / sum : all / l.length)); });
  l.reduce((a, b) => (b.data.population > a.data.population ? b : a)).data.population += all - l.reduce((t, p) => t + p.data.population, 0);
  for (const p of l) p.data.economy.gdp = p.data.population * 4000 + (p.data.economy.resourceOutput || 0);
}
fs.writeFileSync(WORLD, JSON.stringify(w));
console.log(`towns: ${seen} laid on the zones (${lost} fell in the sea), ${rows.length} of ${zones.length} zones have one; ${changed} provinces renamed, ${none} have no town`);
if (process.argv.includes('--show')) for (const n of ['PAK', 'IND', 'USA', 'FRA', 'NGA', 'CHN', 'RUS']) { const l = land.filter((p) => p.nationId === n); console.log(n, l.filter((_, i) => i % Math.ceil(l.length / 14) === 3).map((p) => `${was[p.id] ?? '='}→${p.name}`).join(' | ')); }
