/** Where a waterside thing stands: on the map's own river or coast, facing it.
 *  All points are Equal-Earth units, the map's own. */
import { mapControl } from '@/map/mapControl';
import { nearestSea } from '@/sim/geography';
import { neighbours } from '@/sim/graph';
import { ringsOfZone, type Zone } from '@/sim/zones';
import { useWorldStore } from '@/store/worldStore';
import type { Province } from '@/types';

/** `at` is on the water's edge; `toward` is a unit vector from the drawing's land side to its water side. */
export interface Seat { at: [number, number]; toward: [number, number] }

const unit = (x: number, y: number): [number, number] => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/** The rivers as the map draws them (along zone borders), as segments. */
let drawn: number[] | null = null;
void fetch('/data/map/rivers_zone.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => {
  if (!buf) return;
  const v = new Float32Array(buf), out: number[] = [];
  for (let o = 0; o + 1 < v.length;) {
    const n = v[o];
    if (!(n >= 2)) break;
    for (let k = 0; k + 1 < n; k++) out.push(v[o + 2 + 2 * k], v[o + 3 + 2 * k], v[o + 4 + 2 * k], v[o + 5 + 2 * k]);
    o += 2 + 2 * n;
  }
  drawn = out;
}).catch(() => {}); // no file, no drawn rivers

type XY = [number, number];

/** The drawn rivers as a graph: points joined by their segments. */
let net: { pts: XY[]; near: number[][] } | null = null;
function riverNet() {
  if (net || !drawn) return net;
  const ids = new Map<string, number>(), pts: XY[] = [], near: number[][] = [];
  const at = (x: number, y: number) => {
    const k = `${Math.round(x * 2e4)},${Math.round(y * 2e4)}`; // ~300 m, as the bake
    let n = ids.get(k);
    if (n === undefined) { ids.set(k, (n = pts.length)); pts.push([x, y]); near.push([]); }
    return n;
  };
  for (let i = 0; i < drawn.length; i += 4) {
    const a = at(drawn[i], drawn[i + 1]), b = at(drawn[i + 2], drawn[i + 3]);
    if (a !== b) { near[a].push(b); near[b].push(a); }
  }
  return (net = { pts, near });
}

const ways = new Map<string, XY[] | null>();
/** Along the drawn river from near `a` to near `b`, or null if no river joins them. */
export function riverWay(a: XY, b: XY): XY[] | null {
  const k = `${a}|${b}`;
  let out = ways.get(k);
  if (out !== undefined) return out;
  const g = riverNet();
  if (!g) return null;
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // only the water in reach of this march is searched
  const local = g.pts.map((_, i) => i).filter((i) => Math.hypot(g.pts[i][0] - a[0], g.pts[i][1] - a[1]) + Math.hypot(g.pts[i][0] - b[0], g.pts[i][1] - b[1]) < span * 2.2);
  const dist = new Map<number, number>(), prev = new Map<number, number>(), open = new Set<number>(local);
  // boarding anywhere along the bank costs the walk to it
  for (const i of local) dist.set(i, Math.hypot(g.pts[i][0] - a[0], g.pts[i][1] - a[1]) * 3);
  let end = -1, best = Infinity;
  while (open.size) {
    let n = -1;
    for (const i of open) if (n < 0 || dist.get(i)! < dist.get(n)!) n = i;
    open.delete(n);
    const d = dist.get(n)!;
    if (d >= best) break;
    const off = d + Math.hypot(g.pts[n][0] - b[0], g.pts[n][1] - b[1]) * 3;
    if (off < best) { best = off; end = n; }
    for (const m of g.near[n]) {
      const step = d + Math.hypot(g.pts[m][0] - g.pts[n][0], g.pts[m][1] - g.pts[n][1]);
      if (open.has(m) && step < dist.get(m)!) { dist.set(m, step); prev.set(m, n); }
    }
  }
  const run: XY[] = [];
  for (let c: number | undefined = end; c !== undefined && c >= 0; c = prev.get(c)) run.push(g.pts[c]);
  ways.set(k, (out = run.length > 1 ? run.reverse() : null));
  return out;
}

/** Outline segments of a province, or of one of its zones. */
const segments = (loops: XY[][]) => loops.flatMap((l) => l.map((a, i) => [a, l[(i + 1) % l.length]] as [XY, XY]));
const inside = (loops: XY[][], x: number, y: number) => {
  let odd = false;
  for (const [[ax, ay], [bx, by]] of segments(loops)) if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  return odd;
};
const loopsOf = (p: Province, zone: Zone | null): XY[][] =>
  zone ? ringsOfZone(zone).map((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]] as XY)) : mapControl.outline(p.id);
const distTo = (x: number, y: number, [[ax, ay], [bx, by]]: [XY, XY]) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

/** On the drawn river: the middle of the stretch nearest the zone (or province). */
export function riverSeat(p: Province, zone: Zone | null = null): Seat | null {
  if (!drawn) return null;
  const loops = loopsOf(p, zone), edges = segments(loops);
  if (!edges.length) return null;
  const [cx, cy] = zone ? zone.c : p.centroid;
  const span = Math.max(...edges.map(([a]) => Math.hypot(a[0] - cx, a[1] - cy)));
  let best: Seat | null = null, near = Infinity;
  for (let i = 0; i < drawn.length; i += 4) {
    const x = (drawn[i] + drawn[i + 2]) / 2, y = (drawn[i + 1] + drawn[i + 3]) / 2;
    const d = Math.hypot(x - cx, y - cy);
    if (d >= near || d > span * 1.05 || !edges.some((e) => distTo(x, y, e) < 3e-4)) continue;
    const [nx, ny] = unit(-(drawn[i + 3] - drawn[i + 1]), drawn[i + 2] - drawn[i]);
    // the water side faces away from the middle: the drawing stays on our land
    const sign = (x - cx) * nx + (y - cy) * ny >= 0 ? 1 : -1;
    best = { at: [x, y], toward: [nx * sign, ny * sign] };
    near = d;
  }
  return best;
}

/** On the sea edge: an outline edge that borders water, not another province. */
export function coastSeat(p: Province, zone: Zone | null = null): Seat | null {
  const sea = nearestSea(p);
  if (sea == null) return null;
  const others = Array.from(neighbours(p.id)).filter((n) => !useWorldStore.getState().provinces.get(n)?.isSea).flatMap((n) => segments(mapControl.outline(n)));
  const coast = segments(mapControl.outline(p.id)).filter(([a, b]) => !others.some((e) => distTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, e) < 2e-4));
  if (!coast.length) return null;
  const [cx, cy] = zone ? zone.c : p.centroid;
  // the stretch of shore that is this zone's own, if it has one
  const mine = zone ? segments(loopsOf(p, zone)).filter(([a, b]) => coast.some((c) => distTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, c) < 2e-4)) : [];
  const pool = mine.length ? mine : coast;
  const mid = ([a, b]: [XY, XY]): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const len = ([a, b]: [XY, XY]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const longest = Math.max(...pool.map(len));
  // nearest of the reasonably long stretches: a drawing needs room on the shore
  const [a, b] = pool.filter((e) => len(e) >= longest * 0.4).reduce((m, e) => (Math.hypot(mid(e)[0] - cx, mid(e)[1] - cy) < Math.hypot(mid(m)[0] - cx, mid(m)[1] - cy) ? e : m));
  const at = mid([a, b]);
  const [nx, ny] = unit(-(b[1] - a[1]), b[0] - a[0]);
  const sign = inside(mapControl.outline(p.id), at[0] + nx * 2e-4, at[1] + ny * 2e-4) ? -1 : 1;
  return { at, toward: [nx * sign, ny * sign] };
}

/** Drawings that belong on water, and which water. */
export const WATERSIDE: Record<string, (p: Province, zone?: Zone | null) => Seat | null> = {
  Port: (p, z) => coastSeat(p, z) ?? riverSeat(p, z),
  'Naval yard': coastSeat,
  'Fishing harbour': (p, z) => coastSeat(p, z) ?? riverSeat(p, z),
  'River port': riverSeat,
  Dam: riverSeat,
};

/** The turn, on screen, that points a drawing's water side (+y) along `toward`.
 *  Quantised so the map only ever draws a handful of turns of each thing. */
export function turnFor({ at, toward }: Seat): number {
  const a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
  if (!mapControl.project(at[0], at[1], a) || !mapControl.project(at[0] + toward[0] * 0.002, at[1] + toward[1] * 0.002, b)) return 0;
  const sx = b.x - a.x, sy = b.y - a.y;
  // undo the isometric projection to find that direction on the model's ground
  const heading = Math.atan2(sy - sx / 1.732, sx / 1.732 + sy);
  return Math.round((heading - Math.PI / 2) / (Math.PI / 8));
}
export const TURN = Math.PI / 8;
