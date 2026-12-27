/**
 * The way of a unit on the move, zone by zone: the points it still has to pass and the hour it passes each. By land through the zones
 * between (by barge down the river where that is faster), at sea from water to water. The map draws the line and stands the marker on it
 * (store/warMap), so both always agree with the hours the march really takes.
 */
import { stood } from '@/features/living/shown';
import { homeZone, zoneRoute } from '@/features/units3d/zoneRoute';
import { riverWay } from '@/features/units3d/water';
import { legHoursAtSea } from '@/sim/naval';
import { riverLift } from '@/sim/reaches';
import type { Unit } from '@/sim/units';
import { zoneById, type Zone } from '@/sim/zones';
import { useSimStore } from '@/store/simStore';
import { builtRoads, stageHours } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';

export type Spot = readonly [number, number];
/** `pts[0]` is where the unit is now; `at[i]` is the hour of the campaign it reaches `pts[i]`. */
export interface Way { pts: Spot[]; at: number[] }

const homes = new Map<number, Zone>();
/** Where units stand in a province when no zone is named. Zones may still be loading: only a real answer is kept. */
function home(pid: number): Zone | undefined {
  let z = homes.get(pid);
  if (!z) { z = homeZone(pid); if (z) homes.set(pid, z); }
  return z;
}
const centre = (pid: number) => useWorldStore.getState().provinces.get(pid)?.centroid as Spot | undefined;
const far = (a: Spot, b: Spot) => Math.abs(a[0] - b[0]) > 3; // over the edge of the flat map
const len = (a: Spot, b: Spot) => (far(a, b) ? 0.01 : Math.hypot(a[0] - b[0], a[1] - b[1]));

/** The points of one stage, from province to province. */
export function stage(sail: boolean, a: number, b: number, from?: Zone, to?: Zone): Spot[] | null {
  const ca = centre(a), cb = centre(b);
  if (!ca || !cb) return null;
  if (sail) return [ca, cb];
  const za = from ?? home(a), zb = to ?? home(b);
  if (riverLift(a, b) > 1) return [za?.c ?? ca, ...(riverWay(ca as [number, number], cb as [number, number]) ?? []), zb?.c ?? cb];
  const run = za && zb ? zoneRoute(za, zb) : null;
  return run && run.length > 1 ? run : [za?.c ?? ca, zb?.c ?? cb];
}

/** The hour a unit's place is read at. Ours march on our own turn and stand while the week is played; everybody else moves with the clock. */
export function standsAt(u: Unit): number {
  const h = useSimStore.getState().gameHours;
  return u.nation === playerActor() ? Math.floor(h / 168 + 1e-6) * 168 : h;
}
const known = new WeakMap<object, { h: number; way: Way | null }>();
/** The way still ahead of a unit, or null when it is going nowhere. */
export function wayOf(u: Unit): Way | null {
  const o = u.order;
  if ((o?.kind !== 'MOVE' && o?.kind !== 'SAIL') || o.path.length < 2) return null;
  const h = standsAt(u), had = known.get(o);
  if (had && had.h === h) return had.way;
  const way = reckon(u, o, h);
  if (homes.size || o.kind === 'SAIL') known.set(o, { h, way });
  return way;
}

function reckon(u: Unit, o: { kind: 'MOVE' | 'SAIL'; path: number[]; legEnd: number; arrive: number; zone?: number }, h: number): Way | null {
  const sail = o.kind === 'SAIL', roads = sail ? undefined : builtRoads(u.nation);
  const takes = (a: number, b: number) => (sail ? legHoursAtSea(u, a, b) : stageHours(u, a, b, h, roads));
  const last = u.zone ?? stood.get(u.id), own = last === undefined ? undefined : zoneById(last), end = o.zone === undefined ? undefined : zoneById(o.zone), n = o.path.length;
  const first = stage(sail, o.path[0], o.path[1], own?.p === o.path[0] ? own : undefined, n === 2 && end?.p === o.path[1] ? end : undefined);
  if (!first) return null;
  // the stage it is on: what is behind it falls away
  const done = Math.max(0, Math.min(1, 1 - (o.legEnd - h) / Math.max(1, takes(o.path[0], o.path[1]))));
  const all = first.slice(1).reduce((t, p, i) => t + len(first[i], p), 0), gone = all * done, pts: Spot[] = [], at: number[] = [];
  let run = 0;
  for (let i = 1; i < first.length; i++) {
    const a = first[i - 1], b = first[i], l = len(a, b);
    if (run + l < gone && i < first.length - 1) { run += l; continue; }
    if (!pts.length) { const t = l > 0 && !far(a, b) ? Math.max(0, Math.min(1, (gone - run) / l)) : 0; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); at.push(h); }
    run += l;
    pts.push(b); at.push(h + Math.max(0, o.legEnd - h) * (all > gone ? Math.min(1, (run - gone) / (all - gone)) : 1));
  }
  if (!pts.length) return null;
  // the stages after it, each with its share of the hours up to the day of arrival
  const later = o.path.slice(2).map((b, i) => takes(o.path[i + 1], b)), sum = later.reduce((t, x) => t + (Number.isFinite(x) ? x : 0), 0), scale = sum > 0 ? Math.max(0, o.arrive - o.legEnd) / sum : 0;
  let hour = Math.max(h, o.legEnd);
  for (let i = 2; i < n; i++) {
    const s = stage(sail, o.path[i - 1], o.path[i], undefined, i === n - 1 && end?.p === o.path[i] ? end : undefined); if (!s) break;
    const whole = s.slice(1).reduce((t, p, k) => t + len(s[k], p), 0) || 1, took = (Number.isFinite(later[i - 2]) ? later[i - 2] : 0) * scale; let r = 0;
    for (let k = 1; k < s.length; k++) { r += len(s[k - 1], s[k]); pts.push(s[k]); at.push(hour + took * (r / whole)); }
    hour += took;
  }
  return straightened({ pts, at });
}

/** It marches past a town, not into it and out again the same way: where a way comes back to a zone it has passed, the detour between falls away. */
function straightened(way: Way): Way {
  const pts: Spot[] = [], at: number[] = [], seen = new Map<string, number>();
  way.pts.forEach((p, i) => {
    const k = `${p[0]}|${p[1]}`, was = seen.get(k);
    if (was !== undefined) { while (pts.length > was) { const q = pts.pop()!; at.pop(); seen.delete(`${q[0]}|${q[1]}`); } }
    seen.set(k, pts.length); pts.push(p); at.push(way.at[i]);
  });
  if (pts.length > 1) return { pts, at };
  return { pts: [way.pts[0], way.pts[way.pts.length - 1]], at: [way.at[0], way.at[way.at.length - 1]] };
}

/** A way cut at an hour: what is passed before it, and what after. */
export function cutAt(way: Way, hour: number): [Spot[], Spot[]] {
  const i = way.at.findIndex((x) => x > hour + 1e-6);
  if (i < 0) return [way.pts, []];
  if (i === 0) return [[], way.pts];
  const a = way.pts[i - 1], b = way.pts[i], t = (hour - way.at[i - 1]) / Math.max(1e-6, way.at[i] - way.at[i - 1]), mid: Spot = far(a, b) ? a : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [[...way.pts.slice(0, i), mid], [mid, ...way.pts.slice(i)]];
}
