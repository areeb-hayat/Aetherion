/** The way a unit would take to the place under the cursor, before the word is given: every zone it crosses, a number where each turn ends, and what slows it. Drawn by features/war/OrderWays. */
import { jobOf } from '@/config/unitJobs';
import { snowDrag } from '@/sim/movement';
import { create } from 'zustand';
import type { Unit } from '@/sim/units';
import { domainOfType, drives } from '@/sim/units';
import { zoneById } from '@/sim/zones';
import { plotCourse, legHoursAtSea } from '@/sim/naval';
import { iceOn } from '@/sim/seasons';
import { latitudeOf, seasonLeg } from '@/sim/movement';
import { seasonOf } from '@/sim/zoneMove';
import { wayBetween } from '@/sim/marchFuel';
import { crossingSpeed } from '@/sim/terrain';
import { controllerOf, hoursTo, mapEnemies, fordAhead, marchHours, marchLeft, stageHours, turnsAway, useUnitStore } from '@/store/unitStore';
import { oilPace } from '@/sim/stockChannel';
import { homeZone, zoneRoute } from '@/features/units3d/zoneRoute';
import { standsAt, wayOf, type Spot } from '@/store/marchWays';

export interface WayAhead {
  pts: Spot[]; cut: number;
  /** Where it stands when a turn ends; `n`: how many times the turn is ended first (0: today). */
  stops: { at: Spot; n: number }[];
  /** How many times the turn is ended before it is there. */
  turns: number; slow: string[]; attack: boolean;
}
const WEEK = 168;
const SEASON_WORD = { winter: 'winter', spring: 'spring mud', summer: 'summer heat', autumn: 'autumn mud' } as const;
/** The point of the way at an hour, and between which two points it lies. */
function spotAt(w: { pts: readonly Spot[]; at: readonly number[] }, h: number): { at: Spot; i: number } {
  let i = 1; while (i < w.at.length - 1 && w.at[i] < h) i++;
  const a = w.pts[i - 1], b = w.pts[i], span = w.at[i] - w.at[i - 1], t = span > 0 ? Math.max(0, Math.min(1, (h - w.at[i - 1]) / span)) : 1;
  return { at: Math.abs(a[0] - b[0]) > 3 ? a : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], i };
}
/** What makes the way longer than it need be, the worst first. */
function slowed(u: Unit, path: readonly number[]): string[] {
  const out: string[] = [], legs = path.slice(1).map((b, i) => [path[i], b] as const), at = standsAt(u);
  if (oilPace(u.nation) < 1) out.push('too little oil');
  if ((u.cutDays ?? 0) > 0) out.push('it is starving');
  if (path.slice(1).some((b, i) => fordAhead(u, path[i], b))) out.push('a river with no bridge');
  if (u.strength < 0.5) out.push('it is badly worn');
  const climbs = !!jobOf(u)?.climbs, snowy = legs.some(([, b]) => snowDrag(b, at, climbs) > 0.1); if (snowy) out.push('snow');
  if (!snowy && legs.some(([, b]) => seasonLeg(b, at) > 1.05)) out.push(SEASON_WORD[seasonOf(latitudeOf(u.location), at)]);
  if (legs.some(([a, b]) => crossingSpeed(a, b) < 0.95 && wayBetween(a, b) !== 'rail')) out.push('rivers and passes');
  if (legs.some(([, b]) => mapEnemies(controllerOf(b), u.nation))) out.push('enemy land');
  return out.slice(0, 3);
}
export function wayAhead(u: Unit, pid: number, zone?: number | null): WayAhead | null {
  const own = u.zone === undefined ? undefined : zoneById(u.zone), to = zone == null ? undefined : zoneById(zone), dom = domainOfType(u.type);
  if (pid === u.location) {
    const a = own ?? homeZone(pid), pts = drives(u.type) && a && to && a.id !== to.id ? zoneRoute(a, to) : null;
    return pts && { pts, cut: pts.length - 1, stops: [], turns: 0, slow: [], attack: false };
  }
  const h = standsAt(u), sea = dom === 'naval', path = sea ? plotCourse(u, pid)?.path : drives(u.type) ? useUnitStore.getState().routeTo(u.id, pid).route?.path : undefined;
  if (!path || path.length < 2) return null;
  const first = sea ? legHoursAtSea(u, path[0], path[1]) : stageHours(u, path[0], path[1], h), all = sea ? path.slice(1).reduce((n, b, i) => n + legHoursAtSea(u, path[i], b, h), 0) : marchHours(u, path);
  // the way of the order as it would stand the moment it is given
  const w = wayOf({ ...u, order: { kind: sea ? 'SAIL' : 'MOVE', path, legEnd: h + first, arrive: h + all, ...(zone == null ? {} : { zone }) } as Unit['order'] }); if (!w || w.pts.length < 2) return null;
  const left = marchLeft(u), turns = turnsAway(u, sea ? all : hoursTo(u, path)), stops: WayAhead['stops'] = []; let cut = w.pts.length - 1;
  for (let n = 0; n < turns && n < 60; n++) { const s = spotAt(w, h + left + n * WEEK); stops.push({ at: s.at, n }); if (!n) cut = s.i; }
  return { pts: w.pts, cut, stops, turns, slow: sea ? (path.slice(1).some((b) => iceOn(b, h)) ? ['ice'] : []) : slowed(u, path), attack: !sea && mapEnemies(controllerOf(pid), u.nation) };
}
/** The way under the cursor now, or null. */
export const useWayAhead = create<{ way: WayAhead | null }>(() => ({ way: null }));
