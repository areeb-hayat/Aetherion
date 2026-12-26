/**
 * Names a person would use. The sources number the parts of a split region ("Tanta 2", "Central Nunavut 8"), cut long names off ("... / Terri*") and carry a
 * few broken letters. Here each such province gets, in this order: the name of the largest town in it; its own name with its state or region ("Washington,
 * Oregon"); the nearest town and the side of it ("Timbuktu North"); or, far from any town, the nearest lake or river. The sea keeps its names. Ids never change. Runs once on a freshly built world (world.json remembers it in meta.names).
 */
import fs from 'node:fs';
import { equalEarth, invEqualEarth } from './lib/projection.mjs';

const WORLD = 'public/data/world.json', w = JSON.parse(fs.readFileSync(WORLD, 'utf8')), cities = JSON.parse(fs.readFileSync('public/data/map/cities.json', 'utf8'));
if (w.meta.names) { console.log('names: already put right'); process.exit(0); }
w.meta.names = 1;
const REGIONS = JSON.parse(fs.readFileSync('scripts/etl/.cache/ne_10m_admin_1_states_provinces.geojson', 'utf8')).features;
const HAND = {
  'Distrito Especial, Industrial Y Portuario De Barr*': 'Barranquilla', 'South Coast--Burin Peninsula *': 'Burin Peninsula', "West Coast--Northern Peninsul*": 'Newfoundland', 'Notre Dame--Central Bonavista*': 'Central Newfoundland',
  'Athabasca--Grande Prairie--Pe*': 'Athabasca', 'Lower Mainland--Southwest / L*': 'Lower Mainland', 'Northwest Territories / Terri*': 'Northwest Territories', 'Gaspésie--Îles-de-la-Madelei': 'Gaspésie', 'Anatolikis Makedonias kai Thr*': 'Thrace', 'Mazaruni/L.B.E.Rive': 'Mazaruni', Got: 'Gotō',
};
const SIDE = /^(Northeast|Northwest|Southeast|Southwest|North|South|East|West|Central) /, NUMBER = / \d+$/, NOT_A_NAME = /^(null|zemam out|unnamed|n\/?a|not available|area outside territorial authority|\d+|district #?\d+)$/i;
const title = (s) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const letters = (s) => { if (!/[ÃÅÄ][\u0080-\u00bf]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s; const t = Buffer.from(s, 'latin1').toString('utf8'); return t.includes('\ufffd') ? s : t; };
/** Names written twice, in Latin letters and in the country's own: the Latin ones stay. Cyrillic alone is written over. */
const CYR = Object.fromEntries('а a б b в v г g д d е e ё yo ж zh з z и i й y к k л l м m н n о o п p р r с s т t у u ф f х kh ц ts ч ch ш sh щ shch ъ - ы y ь - э e ю yu я ya'.split(' ').reduce((o, x, i, a) => (i % 2 ? o : [...o, [x, a[i + 1] === '-' ? '' : a[i + 1]]]), []));
const FOREIGN = /[^\p{Script=Latin}\p{Script=Common}\p{M}]+/gu;
const latin = (s) => {
  if (!s.match(FOREIGN)) return s;
  if (/\p{Script=Cyrillic}/u.test(s)) return s.replace(/^(городской округ|муниципальный округ) /, '').replace(/ (городской|муниципальный) (округ?|район)$/, '').replace(/ район$/, ' District').replace(/^город /, '').split('').map((c) => { const l = CYR[c.toLowerCase()]; return l === undefined ? c : c === c.toLowerCase() ? l : l.slice(0, 1).toUpperCase() + l.slice(1); }).join('');
  return s.replace(FOREIGN, ' ').replace(/\s+/g, ' ').replace(/[ -]+$/, '').trim().replace(/^(Province|Préfecture) (de |d'|du )/, '') || 'null';
};
const clean = (s, nation) => {
  let t = latin(letters(s)).replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim().replace(/^[IVX]+-\d+ +/, '').replace(/[ -]Lea-\d$/i, '').replace(/ Local Board Area$/, '').replace(/\bProvincia (del?|de la) /, '').replace(/^District Autonome De /, '').replace(/ +- ?(?=\S)/g, '-').replace(/^(\p{L}+)\d$/u, '$1');
  const number = t.match(NUMBER)?.[0] ?? '', side = t.replace(NUMBER, '').match(SIDE)?.[0] ?? '', rest = t.replace(NUMBER, '').slice(side.length);
  let core = rest; if (nation === 'CAN') core = HAND[core] ?? core.replace(/ \/ .*$/, ''); if (nation === 'CHN') core = core.replace(/^(.{2,}?)((menggu|man|hui|yi|miao|tujia|yugu|yao|dong|zhuang|lisu|nu|dulong|hasake|kazak|xibo|dai|lahu|wa|naxi|hani|bai|li|she|tu|sala|dongxiang|baoan|chaoxian|jingpo|bulang|qiang|zang|gelao|shui|buyi|maonan|mulao|tajike|elunchun|ewenke|dawoer)zu|menggu|hasake|xibo|gezu|gaoshan)*(zizhixian|zizhizhou)$/, '$1').replace(/^(.{4,})(xian|shi)$/, '$1');
  if (core.length > 3 && core === core.toUpperCase() && core !== core.toLowerCase()) core = title(core);
  if (core !== rest && !HAND[rest]) return side + core.replace(/--/g, '-') + number;
  t = side + (HAND[rest] ?? HAND[side + rest] ?? rest).replace(/--/g, '-').replace(/\s*\*$/, '') + number;
  return t.replace(/^West Newfoundland/, 'Western Newfoundland').replace(/^Central Central /, 'Central ');
};
const land = w.provinces.filter((p) => !/ Waters$/.test(p.name)), was = new Map(land.map((p) => [p.id, p.name]));
for (const p of land) p.name = clean(p.name, p.nationId) || 'null';

const inRing = (x, y, r) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
const boxed = REGIONS.map((f) => { const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates; let a = 180, b = 90, c = -180, d = -90; for (const p of polys) for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { polys, box: [a, b, c, d], name: f.properties.name_en || f.properties.name }; });
const regionAt = ([px, py]) => { const [x, y] = invEqualEarth(px, py); return boxed.find((r) => x >= r.box[0] && x <= r.box[2] && y >= r.box[1] && y <= r.box[3] && r.polys.some((p) => inRing(x, y, p[0])))?.name ?? null; };
const read = (f) => JSON.parse(fs.readFileSync(`scripts/etl/.cache/${f}.geojson`, 'utf8')).features;
const places = read('ne_10m_populated_places').map((f) => { const [x, y] = equalEarth(...f.geometry.coordinates); return { name: f.properties.NAME, n: f.properties.ADM0_A3, x, y, pop: f.properties.POP_MAX ?? 0 }; });
const WATER_WORDS = /^(lake|lac|lago|laguna|lagoa|embalse|represa|reservoir|ozero)\b|\b(lake|river|reservoir)$/i;
const waters = [...read('ne_10m_lakes').map((f) => ({ f, lake: true })), ...read('ne_10m_rivers_lake_centerlines').map((f) => ({ f, lake: false }))].flatMap(({ f, lake }) => {
  const name = f.properties.name_en || f.properties.name; if (!name || name.length > 24) return [];
  const flat = f.geometry.coordinates.flat(Infinity), out = [], step = lake ? flat.length : 40; for (let i = 0; i + 1 < flat.length; i += step - (step % 2)) { const [x, y] = equalEarth(flat[i], flat[i + 1]); out.push({ name: lake || WATER_WORDS.test(name) ? name : `${name} Valley`, x, y }); }
  return out;
});
/** The game takes these for one country (store/worldStore). */
const TWIN = { ESH: 'SAH', SSD: 'SDS' }, ofNation = (p) => TWIN[p.nationId] ?? p.nationId;
const nationOf = new Map(land.map((p) => [p.id, ofNation(p)])), inside = new Map(), towns = new Map();
for (const c of cities) { const n = nationOf.get(c.province); if (!n) continue; (inside.get(c.province) ?? inside.set(c.province, []).get(c.province)).push(c); (towns.get(n) ?? towns.set(n, []).get(n)).push(c); }
const used = new Map(); // by country: the names it already uses
const key = (s) => s.toLowerCase(), usedIn = (n) => used.get(n) ?? used.set(n, new Set()).get(n);
const seen = new Map(); // a name twice in one country is as bad as a number
const wrong = [];
for (const p of land) { const k = `${ofNation(p)}|${key(p.name)}`; if (NUMBER.test(p.name) || NOT_A_NAME.test(p.name) || seen.has(k)) wrong.push(p); else { seen.set(k, p.id); usedIn(ofNation(p)).add(key(p.name)); } }
// a province that holds a capital or a great city goes by the city's name: nobody looks for Tokyo under "Chiyoda"
const bones = (s) => key(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/^(al|el|as|ash|ad|at|an|ar)[- ]/, '').replace(/[^\p{L}]/gu, ''), far = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, r[j] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n; } return r[b.length]; };
const how = { great: 0, town: 0, region: 0, side: 0, water: 0, left: [] }, SAY = { 'København': 'Copenhagen', 'Washington, D.C.': 'Washington, D.C.' };
for (const c of cities.filter((c) => c.cap || c.pop >= 5e5).sort((a, b) => b.cap - a.cap || b.pop - a.pop)) {
  const p = land.find((x) => x.id === c.province); if (!p || (inside.get(p.id) ?? []).some((x) => (x.cap && !c.cap) || (x.cap === c.cap && x.pop > c.pop))) continue;
  const said = c.name.replace(/\s+/g, ' '), name = SAY[said] ?? said, had = usedIn(ofNation(p)), a = bones(p.name), b = bones(name);
  if (had.has(key(name)) || a.startsWith(b) || (!c.cap && far(a, b) <= 2)) continue;
  had.delete(key(p.name)); p.name = name; had.add(key(name)); how.great++;
}
const DIRS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
const sideOf = (from, to) => DIRS[(Math.round(Math.atan2(to[1] - from.y, to[0] - from.x) / (Math.PI / 4)) + 8) % 8];
wrong.sort((a, b) => b.data.population - a.data.population || a.id - b.id);
for (const p of wrong) {
  if (!NUMBER.test(p.name) && !NOT_A_NAME.test(p.name) && land.filter((x) => ofNation(x) === ofNation(p) && key(x.name) === key(p.name)).length === 1) continue;
  const had = usedIn(ofNation(p)), take = (name, by) => { if (!name || had.has(key(name))) return false; p.name = name; had.add(key(name)); how[by]++; return true; };
  if ((inside.get(p.id) ?? []).sort((a, b) => b.pop - a.pop).some((c) => take(c.name, 'town'))) continue;
  const said = p.name.replace(NUMBER, ''), nameless = NOT_A_NAME.test(said), region = SIDE.test(said) ? null : regionAt(p.centroid), base = nameless ? region ?? w.nations.find((n) => n.id === p.nationId)?.name ?? said : said;
  if (nameless && take(base, 'region')) continue;
  if (region && key(region) !== key(base) && take(`${base}, ${region}`, 'region')) continue;
  const nearest = (list, most, n) => list.map((c) => [Math.hypot(c.x - p.centroid[0], c.y - p.centroid[1]), c]).filter(([d]) => d < most).sort((a, b) => a[0] - b[0]).slice(0, n);
  const near = nearest([...(towns.get(ofNation(p)) ?? []), ...places.filter((c) => c.n === p.nationId)], 0.05, 8); // (about 300 km)
  if (near.some(([, c]) => take(`${c.name} ${sideOf(c, p.centroid)}`, 'side'))) continue;
  if (nearest(waters, 0.06, 60).some(([, c]) => take(c.name, 'water') || take(`${c.name} ${sideOf(c, p.centroid)}`, 'water'))) continue;
  if (nearest([...(towns.get(ofNation(p)) ?? []), ...places.filter((c) => c.n === p.nationId)], 0.1, 8).some(([, c]) => take(`${c.name} ${sideOf(c, p.centroid)}`, 'side'))) continue;
  if (['North', 'South', 'East', 'West'].some((x) => nameless && take(`${x} ${base}`, 'region')) || ['Far', 'Inner', 'Outer', 'Upper', 'Lower', 'Deep'].some((x) => take(`${x} ${base}`, 'region'))) continue;
  how.left.push(p.name);
}
fs.writeFileSync(WORLD, JSON.stringify(w));
const changed = land.filter((p) => was.get(p.id) !== p.name);
console.log(`names: ${changed.length} put right (${how.great} after the great city in them, ${how.town} by a town in them, ${how.region} by their region, ${how.side} by the nearest town, ${how.water} by a lake or river); still numbered: ${how.left.length}`, how.left.slice(0, 20).join('; '));
if (process.argv.includes('--show')) for (const p of changed.filter((_, i) => i % 11 === 0)) console.log(`  ${p.nationId} ${was.get(p.id).trim()} -> ${p.name}`);
