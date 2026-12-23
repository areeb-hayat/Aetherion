/**
 * The state or province (first-level admin division) each game province lies in, from the Natural Earth cache (public domain): the default regions a player starts
 * with (S12, war spec 24.6). A runtime lookup, src/config/regions.json; it does not touch world.json. Run: node scripts/etl/build-regions.mjs
 *   names  the divisions; of  one entry for each province id: an index into names, -1 for the sea.
 * Countries cut into very many divisions (Britain, Italy, Slovenia) use the source's own larger regions where it names them.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PATHS, SOURCES } from './config.mjs';
import { readJson, writeJson } from './lib/util.mjs';
import { invEqualEarth } from './lib/projection.mjs';

const MANY = 60;
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/config/regions.json');
const world = await readJson(path.join(PATHS.dataOut, 'world.json')), admin1 = await readJson(path.join(PATHS.cache, SOURCES.admin1.file));

const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const inside = (p, polys) => polys.some((rings) => inRing(p, rings[0]) && !rings.slice(1).some((h) => inRing(p, h)));
const per = {};
for (const f of admin1.features) (per[f.properties.adm0_a3] ??= []).push(f);
const feats = admin1.features.filter((f) => f.geometry).map((f) => {
  const p = f.properties, polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let a = 180, b = 90, c = -180, d = -90;
  for (const [ring] of polys) for (const [x, y] of ring) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  const many = per[p.adm0_a3].length > MANY && p.region;
  return { nation: p.adm0_a3, name: String((many ? p.region : p.name_en ?? p.name ?? p.gn_name) ?? p.admin).trim(), polys, box: [a, b, c, d], at: [p.longitude, p.latitude] };
});
const byNation = Map.groupBy(feats, (f) => f.nation), names = [], index = new Map(), of = [];
let near = 0;
for (const p of world.provinces) {
  while (of.length < p.id) of.push(-1);
  if (p.isSea || !p.nationId) { of[p.id] = -1; continue; }
  const pt = invEqualEarth(...p.centroid), mine = byNation.get(p.nationId) ?? [];
  const hit = (list) => list.find((f) => pt[0] >= f.box[0] && pt[0] <= f.box[2] && pt[1] >= f.box[1] && pt[1] <= f.box[3] && inside(pt, f.polys));
  let f = hit(mine);
  if (!f && mine.length) { near++; f = mine.reduce((m, x) => { const d = (x.at[0] - pt[0]) ** 2 + (x.at[1] - pt[1]) ** 2; return d < m.d ? { d, x } : m; }, { d: Infinity }).x; }
  f ??= hit(feats);
  const name = f?.name ?? world.nations.find((n) => n.id === p.nationId)?.name ?? p.name, k = `${p.nationId}|${name}`;
  if (!index.has(k)) { index.set(k, names.length); names.push(name); }
  of[p.id] = index.get(k);
}
await writeJson(out, { names, of });
console.log(`${names.length} divisions for ${of.filter((x) => x >= 0).length} provinces, ${near} placed by the nearest division`);
