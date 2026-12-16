/**
 * A country whose source districts are too coarse for its size (Italy ships 20
 * regions) gets them cut into straight-edged pieces before anything else, so
 * the merge pass can reach the target count (docs/PROVINCES_AND_ZONES.md).
 *
 * Each district is divided among evenly spread seeds (its cities first) and
 * clipped to the Voronoi cell of each. Cells are shared exactly, so pieces fit.
 */
import { Delaunay } from 'd3-delaunay';
import polygonClipping from 'polygon-clipping';

/** Split only a nation with fewer districts than this share of its target. */
const SHORT = 0.65;

const polygons = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inside = (p, polys) => polys.some((rings) => inRing(p, rings[0]) && !rings.slice(1).some((h) => inRing(p, h)));

/** k points spread evenly over the district, in squashed (x = lng·cos) space. */
function seedsFor(pts, k, fixed) {
  const seeds = fixed.slice(0, k).map((p) => [...p]);
  const locked = seeds.length;
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  while (seeds.length < k) {
    let best = pts[0], far = -1;
    for (const p of pts) {
      const near = seeds.length ? Math.min(...seeds.map((s) => d2(p, s))) : d2(p, pts[0]);
      if (near > far) { far = near; best = p; }
    }
    seeds.push([...best]);
  }
  for (let it = 0; it < 12; it++) {
    const sum = seeds.map(() => [0, 0, 0]);
    for (const p of pts) {
      let b = 0;
      for (let i = 1; i < seeds.length; i++) if (d2(p, seeds[i]) < d2(p, seeds[b])) b = i;
      sum[b][0] += p[0]; sum[b][1] += p[1]; sum[b][2]++;
    }
    for (let i = locked; i < seeds.length; i++) if (sum[i][2]) seeds[i] = [sum[i][0] / sum[i][2], sum[i][1] / sum[i][2]];
  }
  return seeds;
}

function cut(district, k, cities) {
  const polys = polygons(district.geometry);
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const rings of polys) for (const [x, y] of rings[0]) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  if (e - w > 180) return [district]; // straddles the date line
  const cos = Math.max(0.2, Math.cos((((s + n) / 2) * Math.PI) / 180));
  const pts = [];
  const step = Math.sqrt(((e - w) * (n - s)) / Math.max(1500, k * 40));
  for (let y = s + step / 2; y < n; y += step) for (let x = w + step / 2; x < e; x += step) if (inside([x, y], polys)) pts.push([x * cos, y]);
  if (pts.length < k * 3) return [district];
  const here = cities.filter((c) => inside([c.lng, c.lat], polys));
  const seeds = seedsFor(pts, k, here.map((c) => [c.lng * cos, c.lat]));
  const voronoi = Delaunay.from(seeds).voronoi([(w - 1) * cos, s - 1, (e + 1) * cos, n + 1]);
  const midX = (w + e) / 2, midY = (s + n) / 2;
  const out = [];
  seeds.forEach((seed, i) => {
    const cell = voronoi.cellPolygon(i);
    if (!cell) return;
    const piece = polygonClipping.intersection(polys, [cell.map(([x, y]) => [x / cos, y])]);
    if (!piece.length) return;
    const city = here.find((c) => inside([c.lng, c.lat], piece));
    const dy = seed[1] - midY, dx = seed[0] / cos - midX;
    const compass = `${Math.abs(dy) > (n - s) / 8 ? (dy > 0 ? 'North' : 'South') : ''}${Math.abs(dx) > (e - w) / 8 ? (dx > 0 ? 'East' : 'West') : ''}`;
    const side = compass ? compass[0] + compass.slice(1).toLowerCase() : 'Central';
    out.push({ ...district, name: city?.name || `${side} ${district.name}`, geometry: { type: 'MultiPolygon', coordinates: piece } });
  });
  return out.length ? out : [district];
}

/**
 * @param districts [{ nationCode, name, geometry }]
 * @param area      same order, any consistent unit
 * @param targetOf  (nationCode, totalArea) → wanted province count
 */
export function splitCoarse(districts, area, targetOf, cities) {
  const byNation = new Map();
  districts.forEach((d, i) => (byNation.get(d.nationCode) ?? byNation.set(d.nationCode, []).get(d.nationCode)).push(i));
  const pieces = new Map(), split = [];
  for (const [code, list] of byNation) {
    const total = list.reduce((s, i) => s + area[i], 0);
    const target = targetOf(code, total);
    if (list.length >= target * SHORT) continue;
    for (const i of list) {
      const k = Math.round((area[i] / total) * target);
      if (k > 1) pieces.set(i, cut(districts[i], k, cities));
    }
    split.push(`${code} ${list.length}→${list.reduce((s, i) => s + (pieces.get(i)?.length ?? 1), 0)}`);
  }
  const used = new Set();
  const out = districts.flatMap((d, i) => pieces.get(i) ?? [d]);
  for (const d of out) {
    let name = d.name;
    for (let n = 2; used.has(`${d.nationCode}|${name}`); n++) name = `${d.name} ${n}`;
    used.add(`${d.nationCode}|${name}`);
    d.name = name;
  }
  return { districts: out, split };
}
