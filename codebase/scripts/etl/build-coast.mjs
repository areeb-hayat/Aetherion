/**
 * BUILD-COAST — one geometry for the land: fill, coast, borders, zones, clicks.
 *
 * Takes the province fill from etl:build and
 *   1. rebuilds each province's outline from its triangles,
 *   2. lets mapshaper make ONE topology of them: points snapped, slivers filled,
 *      overlaps removed, long straight runs shared by both neighbours,
 *   3. drops specks and triangulates again,
 *   4. writes every border and coast line FROM that mesh: borders_intl.bin =
 *      coasts + national borders, borders_internal.bin = province borders.
 *      The old backstop fill is emptied: with no gaps it only doubled the coast.
 *
 * Then check-coast.mjs verifies it worldwide. Order: etl:build -> this -> the rest.
 * Usage: node --max-old-space-size=8192 scripts/etl/build-coast.mjs
 */
import fs from 'node:fs';
import earcut from 'earcut';
import mapshaper from 'mapshaper';
import path from 'node:path';
import { PATHS } from './config.mjs';
import { log } from './lib/util.mjs';
import { loadMesh, boundary, onSegment } from './lib/mesh.mjs';
import { emitSubdividedTris } from './lib/subdivide.mjs';

const MAX_TRI_EDGE = 0.025; // as build-map: long triangles sag below the globe

const M = 6371000; // metres per map unit: mapshaper then reads the data as flat and projected

/** Each province's outline rings, rebuilt from its triangles, as polygons with holes. */
function polygons(xy, ids, list) {
  const out = new Map();
  for (const e of boundary(xy, ids, list)) {
    if (e.p <= 0) continue;
    const from = out.get(e.p) ?? out.set(e.p, new Map()).get(e.p);
    const k = `${xy[2 * e.a]},${xy[2 * e.a + 1]}`;
    (from.get(k) ?? from.set(k, []).get(k)).push([xy[2 * e.b], xy[2 * e.b + 1]]);
  }
  const features = [];
  for (const [p, from] of out) {
    const rings = [];
    for (const start of from.keys()) {
      while (from.get(start)?.length) {
        const ring = [];
        let k = start;
        while (from.get(k)?.length) {
          const next = from.get(k).pop();
          ring.push([next[0] * M, next[1] * M]);
          k = `${next[0]},${next[1]}`;
          if (k === start) break;
        }
        if (ring.length >= 3) rings.push([...ring, ring[0]]);
      }
    }
    const area = (r) => r.reduce((t, [x, y], i) => t + (i ? r[i - 1][0] * y - x * r[i - 1][1] : 0), 0) / 2;
    const inside = ([x, y], r) => r.reduce((hit, [ax, ay], i) => { const [bx, by] = r[(i + r.length - 1) % r.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);
    const outer = rings.filter((r) => area(r) > 0).map((r) => ({ a: area(r), rings: [r] })).sort((a, b) => a.a - b.a);
    for (const hole of rings.filter((r) => area(r) < 0)) outer.find((o) => -area(hole) < o.a && inside(hole[0], o.rings[0]))?.rings.push(hole);
    if (outer.length) features.push({ type: 'Feature', properties: { p }, geometry: { type: 'MultiPolygon', coordinates: outer.map((o) => o.rings) } });
  }
  return { type: 'FeatureCollection', features };
}

export async function buildCoast() {
  log.step('BUILD COAST — one topology-clean geometry, lines derived from it');
  const mesh = loadMesh();
  const wind = ([a, b, c]) => (mesh.xy[2 * b] - mesh.xy[2 * a]) * (mesh.xy[2 * c + 1] - mesh.xy[2 * a + 1]) - (mesh.xy[2 * c] - mesh.xy[2 * a]) * (mesh.xy[2 * b + 1] - mesh.xy[2 * a + 1]);
  const source = polygons(mesh.xy, mesh.ids, mesh.tris.filter((t) => Math.abs(wind(t)) > 1e-14).map((t) => (wind(t) > 0 ? t : [t[0], t[2], t[1]])));
  log.info(`${source.features.length} province outlines`);

  // shared topology: snap, fill slivers, one set of long straight runs, specks out
  const cmd = '-i in.json snap-interval=900 -clean gap-fill-area=3e8 overlap-rule=min-area -simplify interval=4500 keep-shapes -clean gap-fill-area=3e8 overlap-rule=min-area -snap interval=300 -clean gap-fill-area=3e8 overlap-rule=min-area -o out.json format=geojson';
  const result = await mapshaper.applyCommands(cmd, { 'in.json': source });
  const clean = JSON.parse(Buffer.from(result['out.json']).toString('utf8'));

  // an islet too small for the cleanup keeps its own outline: a province never loses its land
  const kept = new Set(clean.features.filter((f) => f.geometry).map((f) => f.properties.p));
  const islets = source.features.filter((f) => !kept.has(f.properties.p));
  log.info(`${islets.length} islets kept as they were`);
  // one more topology pass so an islet cuts its shape out of whatever now covers it
  const merged = await mapshaper.applyCommands('-i in.json -clean snap-interval=1 gap-fill-area=0 overlap-rule=min-area -o out.json format=geojson', { 'in.json': { type: 'FeatureCollection', features: [...clean.features.filter((f) => f.geometry), ...islets] } });
  const whole = JSON.parse(Buffer.from(merged['out.json']).toString('utf8'));

  const xy = [], ids = [], tris = [];
  let specks = 0;
  for (const f of whole.features) {
    const p = f.properties.p, g = f.geometry;
    if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const size = (r) => Math.abs(r.reduce((t, [x, y], i) => t + (i ? r[i - 1][0] * y - x * r[i - 1][1] : 0), 0) / 2);
    const main = Math.max(...polys.map((r) => size(r[0])));
    for (const rings of polys) {
      if (size(rings[0]) < 12e6 && size(rings[0]) < main) { specks++; continue; }
      const flat = [], holes = [];
      rings.forEach((r, i) => {
        if (i) holes.push(flat.length / 2);
        for (const [x, y] of r.slice(0, -1)) flat.push(Math.fround(x / M), Math.fround(y / M));
      });
      const base = ids.length;
      const out = earcut(flat, holes, 2);
      for (let v = 0; v < flat.length; v += 2) { xy.push(flat[v], flat[v + 1]); ids.push(p); }
      emitSubdividedTris(flat, out, MAX_TRI_EDGE, (x, y) => { xy.push(Math.fround(x), Math.fround(y)); ids.push(p); }, (a, b, c) => tris.push([base + a, base + b, base + c]));
    }
  }
  log.info(`${specks} specks dropped`);

  // where a neighbour's coast runs along ours from a shared corner but stops short of our
  // next one, our edge takes its point, so the stretch is one shared edge
  const P = (v) => `${xy[2 * v]},${xy[2 * v + 1]}`;
  const lone = new Map();
  for (const e of boundary(xy, ids, tris)) (lone.get(e.key) ?? lone.set(e.key, []).get(e.key)).push(e);
  const single = [...lone.values()].filter((l) => l.length === 1).map((l) => l[0]);
  const at = new Map(); // point -> unshared edges ending there
  for (const e of single) for (const v of [e.a, e.b]) (at.get(P(v)) ?? at.set(P(v), []).get(P(v))).push(e);
  const cuts = new Map();
  for (const e of single) for (const end of [e.a, e.b]) for (const o of at.get(P(end))) {
    const v = P(o.a) === P(end) ? o.b : o.a;
    if (o.p !== e.p && onSegment(xy[2 * v], xy[2 * v + 1], xy[2 * e.a], xy[2 * e.a + 1], xy[2 * e.b], xy[2 * e.b + 1], 3e-6)) cuts.set(e.t, [e, v]);
  }
  const list = tris.flatMap((tri, t) => {
    if (!cuts.has(t)) return [tri];
    const [e, v] = cuts.get(t);
    const c = tri[(tri.indexOf(e.a) + 2) % 3], m = ids.length;
    ids.push(ids[e.a]);
    xy.push(xy[2 * v], xy[2 * v + 1]);
    return [[e.a, m, c], [m, e.b, c]];
  });
  log.info(`${cuts.size} coast stretches joined`);

  const X = (v) => xy[2 * v], Y = (v) => xy[2 * v + 1];

  // 4. the lines, from the mesh
  const world = JSON.parse(fs.readFileSync(path.resolve(PATHS.mapOut, '../world.json'), 'utf8'));
  const nation = new Map(world.provinces.map((p) => [p.id, p.nationId]));
  const lines = new Map();
  for (const e of boundary(xy, ids, list)) (lines.get(e.key) ?? lines.set(e.key, []).get(e.key)).push(e);
  const intl = [], internal = [];
  let coast = 0;
  for (const owners of lines.values()) {
    const [e] = owners;
    const inner = owners.length > 1 && owners.every((o) => nation.get(o.p) === nation.get(e.p));
    if (owners.length === 1) coast++;
    (inner ? internal : intl).push(X(e.a), Y(e.a), X(e.b), Y(e.b));
  }
  const write = (name, data) => fs.writeFileSync(path.join(PATHS.mapOut, name), Buffer.from(data.buffer));
  write('fill.bin', new Float32Array(xy));
  write('fill_id.bin', new Float32Array(ids));
  write('fill_idx.bin', new Uint32Array(list.flat()));
  write('borders_intl.bin', new Float32Array(intl));
  write('borders_internal.bin', new Float32Array(internal));
  write('borders_internal_col.bin', new Float32Array(0));
  for (const n of ['fill_bk.bin', 'fill_bk_id.bin', 'fill_bk_idx.bin']) write(n, new Uint32Array(0));
  log.ok(`${list.length} triangles; ${coast} coast edges, ${intl.length / 4 - coast} national, ${internal.length / 4} province`);
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) await buildCoast();
