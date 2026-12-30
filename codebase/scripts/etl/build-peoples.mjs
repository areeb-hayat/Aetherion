/**
 * WHO LIVES WHERE (docs/SPEC_DOMINATION.md 14A.1). peoples.txt says for every country, region (Natural Earth's states and provinces) and some towns which people and which denomination is the greater part.
 * Every province of the map takes that of the region its middle lies in. Out comes public/data/map/peoples.json: { families: [[name, [culture, ...]], ...], groups: ['culture|faith', ...], flat: [province, restless, how many, group, thousandths, group, thousandths, ..., next province, ...] }.
 * Runs after build-towns (towns are found by the names it gave), any number of times.
 */
import fs from 'node:fs';
import { equalEarth, invEqualEarth } from './lib/projection.mjs';

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), w = read('public/data/world.json'), adm = read('scripts/etl/.cache/ne_10m_admin_1_states_provinces.geojson'), towns = read('public/data/map/towns.json'), zoneProv = new Map(read('public/data/map/zones.json').zones.map((z) => [z.id, z.p]));
const key = (s) => s.normalize('NFD').replace(/[^\p{L}]/gu, '').toLowerCase();
const land = w.provinces.filter((p) => p.nationId && !/ Waters$/.test(p.name)), byId = new Map(land.map((p) => [p.id, p]));

const shapes = adm.features.map((q) => {
  const rings = (q.geometry?.type === 'Polygon' ? [q.geometry.coordinates] : (q.geometry?.coordinates ?? [])).map((r) => r[0].map(([x, y]) => equalEarth(x, y))); let a = 9, b = 9, c = -9, d = -9;
  for (const r of rings) for (const [x, y] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); }
  return { name: q.properties.name || q.properties.name_en || '', rings, box: [a, b, c, d] };
});
const inside = (r, x, y) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on; } return on; };
function regionOf([x, y]) {
  const hit = shapes.find((s) => x >= s.box[0] && x <= s.box[2] && y >= s.box[1] && y <= s.box[3] && s.rings.some((r) => inside(r, x, y))); if (hit) return hit.name;
  let best = 1e9, name = ''; for (const s of shapes) if (x > s.box[0] - 0.05 && x < s.box[2] + 0.05 && y > s.box[1] - 0.05 && y < s.box[3] + 0.05) for (const r of s.rings) for (const [a, b] of r) { const d = (a - x) ** 2 + (b - y) ** 2; if (d < best) { best = d; name = s.name; } }
  return name;
}
const place = new Map(land.map((p) => { const [lon, lat] = invEqualEarth(p.centroid[0], p.centroid[1]); return [p.id, { region: key(regionOf(p.centroid)), lon, lat }]; }));

const families = [], known = new Set(), countries = new Map(), few = new Map(), wrong = [];
for (const line of fs.readFileSync('scripts/etl/peoples.txt', 'utf8').split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  if (line.startsWith('= ')) { const [n, l] = line.slice(2).split(': '), list = l.trim().split(/\s+/); families.push([n.trim(), list]); for (const c of list) { if (known.has(c)) wrong.push(`twice: ${c}`); known.add(c); } continue; }
  if (line.startsWith('+ ')) { // minorities
    const nation = line.slice(2, 5), list = (t) => t.split(',').map((x) => { const [culture, faith, n] = x.trim().split(/\s+/); if (culture !== '~' && !known.has(culture)) wrong.push(`${nation}: no family for ${culture}`); return { culture, faith, n: Number(n) }; }), [all, ...rest] = line.slice(6).split(' | ');
    few.set(nation, { all: list(all), rules: rest.map((r) => { const at = r.lastIndexOf(': '); return { where: r.slice(0, at).trim(), list: list(r.slice(at + 2)) }; }) }); continue;
  }
  const nation = line.slice(0, 3), [first, ...rest] = line.slice(4).split(' | '), who = (s) => { const [culture, faith, r] = s.trim().split(/\s+/); if (!known.has(culture)) wrong.push(`${nation}: no family for ${culture}`); return { culture, faith, restless: r ? Number(r.slice(1)) : 0 }; };
  countries.set(nation, { all: who(first), rules: rest.map((r) => { const at = r.lastIndexOf(': '); return { where: r.slice(0, at).trim(), who: who(r.slice(at + 2)) }; }) });
}
const byNation = new Map(); for (const p of land) (byNation.get(p.nationId) ?? byNation.set(p.nationId, []).get(p.nationId)).push(p);
const townAt = new Map(); for (const [zone, name, n] of towns) { const p = byId.get(zoneProv.get(zone)); if (!p) continue; const k = `${p.nationId}|${key(name)}`, had = townAt.get(k); if (!had || had.n < n) townAt.set(k, { n, pid: p.id }); }
/** The provinces of a country a rule speaks of: towns after an @, or regions with their cuts. */
function meant(nation, list, where) {
  const out = [];
  if (where.startsWith('@')) { for (const t of where.slice(1).split(',')) { const p = list.find((q) => key(q.name) === key(t)) ?? byId.get(townAt.get(`${nation}|${key(t)}`)?.pid); if (p) out.push(p.id); else wrong.push(`${nation}: no town ${t}`); } return out; }
  for (const part of where.split(',')) {
    const [name, ...cuts] = part.split('>'), k = key(name), ok = cuts.map((s) => [s[0], Number(s.slice(1))]), had = out.length;
    for (const p of list) { const q = place.get(p.id); if (q.region === k && ok.every(([side, v]) => (side === 'N' ? q.lat >= v : side === 'S' ? q.lat <= v : side === 'E' ? q.lon >= v : q.lon <= v))) out.push(p.id); }
    if (out.length === had) wrong.push(`${nation}: nothing in ${part}`);
  }
  return out;
}
const of = new Map(), less = new Map(); let bare = 0;
for (const [nation, list] of byNation) {
  const c = countries.get(nation), f = few.get(nation); if (!c) { if (list.some((p) => p.data.population > 0)) wrong.push(`${nation}: nobody named (${w.nations.find((n) => n.id === nation)?.name}, ${list.length})`); bare += list.length; continue; }
  for (const p of list) { of.set(p.id, c.all); less.set(p.id, f?.all ?? []); }
  for (const r of c.rules) for (const pid of meant(nation, list, r.where)) of.set(pid, r.who);
  for (const r of f?.rules ?? []) for (const pid of meant(nation, list, r.where)) less.set(pid, r.list);
}

// the mix: the greater part, its minorities, something of its neighbours, and in a great city something of the whole country
const groups = [], indexOf = new Map(), group = (c, f) => { const k = `${c}|${f}`; let i = indexOf.get(k); if (i === undefined) { indexOf.set(k, (i = groups.length)); groups.push(k); } return i; };
const add = (m, from, by) => { for (const [g, n] of from) m.set(g, (m.get(g) ?? 0) + n * by); return m; };
const pure = new Map(); for (const [pid, x] of of) { const m = new Map(); let left = 100; for (const y of less.get(pid)) { const c = y.culture === '~' ? x.culture : y.culture; if (c === x.culture && y.faith === x.faith) continue; add(m, [[group(c, y.faith), y.n]], 1); left -= y.n; } add(m, [[group(x.culture, x.faith), left]], 1); pure.set(pid, m); }
const mixed = new Map(), changed = [];
for (const [nation, list] of byNation) {
  const all = new Map(); let people = 0; for (const p of list) if (pure.has(p.id)) { add(all, pure.get(p.id), p.data.population); people += p.data.population; }
  for (const p of list) {
    const own = pure.get(p.id); if (!own) continue; const m = new Map(), near = list.filter((q) => q !== p && pure.has(q.id)).map((q) => [q, (q.centroid[0] - p.centroid[0]) ** 2 + (q.centroid[1] - p.centroid[1]) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 5), big = p.data.population > 1.5e6 && people > 0 ? 0.12 : 0;
    add(m, own, 1 - (near.length ? 0.08 : 0) - big); for (const [q] of near) add(m, pure.get(q.id), 0.08 / near.length); if (big) add(m, all, big / people);
    let l = [...m].filter(([, n]) => n >= 0.6).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 8); const sum = l.reduce((t, [, n]) => t + n, 0); l = l.map(([g, n]) => [g, Math.round((1000 * n) / sum)]); l[0][1] += 1000 - l.reduce((t, [, n]) => t + n, 0); mixed.set(p.id, l);
    const top = new Map(); for (const [g, n] of l) { const c = groups[g].split('|')[0]; top.set(c, (top.get(c) ?? 0) + n); } const who = [...top].sort((a, b) => b[1] - a[1])[0][0]; if (who !== of.get(p.id).culture) changed.push(`${nation} ${p.name}: ${of.get(p.id).culture} said, ${who} most`);
  }
}
const flat = []; for (const [pid, l] of [...mixed].sort((a, b) => a[0] - b[0])) flat.push(pid, of.get(pid).restless, l.length, ...l.flat());
fs.writeFileSync('public/data/map/peoples.json', JSON.stringify({ families, groups, flat }));
console.log(`peoples: ${mixed.size} provinces, ${known.size} peoples in ${families.length} families, ${groups.length} groups, ${bare} provinces without anybody named`); if (changed.length) wrong.push(`another greater part than the table says in ${changed.length}: ${changed.slice(0, 12).join('; ')}`);
const used = new Set(groups.map((g) => g.split('|')[0])); for (const c of known) if (!used.has(c)) wrong.push(`nobody is ${c}`);
if (wrong.length) console.log(wrong.join('\n'));
