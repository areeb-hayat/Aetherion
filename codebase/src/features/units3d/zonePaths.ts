/** Where a road, rail or canal runs: along zone and province borders, never
 *  across a zone. Every province has ONE point where its links meet (a corner
 *  shared by the most zones), so two links through it make a real junction, and
 *  links that share a stretch of border merge into one. Map units. */
import { ringsOfZone, zonesOf } from '@/sim/zones';
import { neighbours } from '@/sim/graph';

type XY = [number, number];
interface Graph { pts: XY[]; near: Set<number>[]; owners: Set<number>[]; province: number[] }

const key = (x: number, y: number) => `${Math.round(x * 2e4)},${Math.round(y * 2e4)}`; // ~300 m, as the bake

function graph(pids: number[]): Graph {
  const ids = new Map<string, number>();
  const g: Graph = { pts: [], near: [], owners: [], province: [] };
  for (const pid of pids) for (const z of zonesOf(pid)) for (const ring of ringsOfZone(z)) {
    const at: number[] = [];
    for (let i = 0; i < ring.length; i += 2) {
      const k = key(ring[i], ring[i + 1]);
      let n = ids.get(k);
      if (n === undefined) { ids.set(k, (n = g.pts.length)); g.pts.push([ring[i], ring[i + 1]]); g.near.push(new Set()); g.owners.push(new Set()); g.province.push(pid); }
      g.owners[n].add(z.id);
      at.push(n);
    }
    at.forEach((a, i) => { const b = at[(i + 1) % at.length]; if (a !== b) { g.near[a].add(b); g.near[b].add(a); } });
  }
  return g;
}

const hubs = new Map<number, XY | null>();

/** The town point of a province: on a border, where most zones touch, nearest the middle. */
export function hub(pid: number): XY | null {
  let out = hubs.get(pid);
  if (out !== undefined) return out;
  const zs = zonesOf(pid);
  if (!zs.length) return null;
  const g = graph([pid]);
  const area = zs.reduce((t, z) => t + z.a, 0) || 1;
  const mx = zs.reduce((t, z) => t + z.c[0] * z.a, 0) / area, my = zs.reduce((t, z) => t + z.c[1] * z.a, 0) / area;
  const score = (i: number) => Math.hypot(g.pts[i][0] - mx, g.pts[i][1] - my) / Math.min(3, g.owners[i].size) ** 2;
  let best = 0;
  for (let i = 1; i < g.pts.length; i++) if (score(i) < score(best)) best = i;
  hubs.set(pid, (out = g.pts[best] ?? null));
  return out;
}

/** Shortest way along borders between two points of the graph. */
function walk(g: Graph, from: XY, to: XY): XY[] | null {
  const find = (p: XY) => g.pts.findIndex((q) => key(q[0], q[1]) === key(p[0], p[1]));
  const a = find(from), b = find(to);
  if (a < 0 || b < 0) return null;
  const dist = new Array<number>(g.pts.length).fill(Infinity), prev = new Array<number>(g.pts.length).fill(-1), done = new Set<number>();
  dist[a] = 0;
  for (;;) {
    let n = -1;
    for (let i = 0; i < dist.length; i++) if (!done.has(i) && dist[i] < Infinity && (n < 0 || dist[i] < dist[n])) n = i;
    if (n < 0) return null;
    if (n === b) break;
    done.add(n);
    for (const m of g.near[n]) {
      const d = dist[n] + Math.hypot(g.pts[m][0] - g.pts[n][0], g.pts[m][1] - g.pts[n][1]);
      if (d < dist[m]) { dist[m] = d; prev[m] = n; }
    }
  }
  const out: XY[] = [];
  for (let c = b; c !== -1; c = prev[c]) out.push(g.pts[c]);
  return out.reverse();
}

const paths = new Map<string, XY[] | null>();

/** From `a` to `b`, or null when the zones are not loaded or never touch. */
export function zonePath(a: number, b: number): XY[] | null {
  const k = a < b ? `${a}|${b}` : `${b}|${a}`;
  let out = paths.get(k);
  if (out === undefined) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const from = hub(lo), to = hub(hi);
    if (!from || !to) return null; // zones may still be loading: only remember a real answer
    // the two provinces first; a neighbour's border only if they do not touch
    out = walk(graph([lo, hi]), from, to) ?? walk(graph([...new Set([lo, hi, ...neighbours(lo), ...neighbours(hi)])]), from, to);
    paths.set(k, out);
  }
  return out && a > b ? [...out].reverse() : out;
}
