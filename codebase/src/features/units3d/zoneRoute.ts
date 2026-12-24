/** The way across the land zone by zone: from one zone to another through the
 *  zones between them, as the points a marching unit passes. */
import { isLake, landZones, zoneById, type Zone } from '@/sim/zones';
import { neighbours } from '@/sim/graph';
import { centreOf } from '@/sim/centre';
import { useWorldStore } from '@/store/worldStore';
import { spotOf } from './zoneSpot';

type XY = [number, number];

/** The zone a unit stands in when none is named: the province's centre, else its biggest. */
export function homeZone(pid: number): Zone | undefined {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  const named = c && centreOf(pid, c);
  return (named && zoneById(named.id)) || [...landZones(pid)].sort((a, b) => b.a - a.a)[0];
}

const cache = new Map<string, XY[] | null>();

export function zoneRoute(from: Zone, to: Zone): XY[] | null {
  const key = `${from.id}>${to.id}`;
  let out = cache.get(key);
  if (out !== undefined) return out;
  const search = (ok: Set<number>): XY[] | null => {
    const dist = new Map([[from.id, 0]]), prev = new Map<number, number>(), done = new Set<number>();
    for (;;) {
      let n: number | undefined;
      for (const [id, d] of dist) if (!done.has(id) && (n === undefined || d < dist.get(n)!)) n = id;
      if (n === undefined) return null;
      if (n === to.id) break;
      done.add(n);
      const a = zoneById(n)!;
      for (const m of a.nb) {
        const b = zoneById(m);
        if (!b || !ok.has(b.p) || isLake(b)) continue;
        const d = dist.get(n)! + Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]);
        if (d < (dist.get(m) ?? Infinity)) { dist.set(m, d); prev.set(m, n); }
      }
    }
    const path: XY[] = [];
    for (let id: number | undefined = to.id; id !== undefined; id = prev.get(id)) path.push(spotOf(zoneById(id)!).at);
    return path.reverse();
  };
  // the two provinces first; their neighbours only if the two never touch
  out = search(new Set([from.p, to.p])) ?? search(new Set([from.p, to.p, ...neighbours(from.p), ...neighbours(to.p)]));
  cache.set(key, out);
  return out;
}
