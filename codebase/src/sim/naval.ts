/**
 * ============================================================================
 *  AETHERION — SEA ROUTES AND A DAY OF NAVAL BATTLE  (WAR_MODEL slice 7c; pure)
 * ============================================================================
 */
import { paceOf } from '@/config/models';
import { oilPace } from '@/sim/stockChannel';
import { RIVER_SHIPS } from '@/config/reaches';
import { allWaterZones, isWaterZone, waterLinks, waterZoneCount } from '@/sim/waterZones';
import { NAVAL, NAVAL_ROLE, ASW } from '@/config/naval';
import type { UnitType } from '@/config/units';
import { seaNeighbours } from '@/sim/graph';
import { distanceKm, Heap } from '@/sim/movement';
import { nearestSea } from '@/sim/geography';
import { badWeather } from '@/sim/weather';
import { WEATHER } from '@/config/combatDictionary';
import { useWorldStore } from '@/store/worldStore';
import type { Unit } from '@/sim/units';
import { SAIL_KM_PER_DAY } from '@/config/naval';

/** The sea graph is fixed for a campaign, so a route between two cells never
 *  changes: remembered (the navies re-plotted the same crossings every day —
 *  seaRoute was the hottest function in a two-year profile). Bounded: it is
 *  emptied past `ROUTE_MEMO` entries rather than growing with the campaign. */
const ROUTE_MEMO = 6000;
const routeMemo = new Map<number, { path: number[]; km: number } | null>();
const memoKey = (a: number, b: number) => a * 1_000_003 + b;
export function seaRoute(from: number, to: number, river = false): { path: number[]; km: number } | null {
  if (from === to) return { path: [from], km: 0 };
  const k = memoKey(from, to) * 2 + (river ? 1 : 0);
  const hit = routeMemo.get(k);
  if (hit !== undefined) return hit;
  const r = searchSea(from, to, river);
  if (routeMemo.size >= ROUTE_MEMO) routeMemo.clear();
  routeMemo.set(k, r);
  return r;
}

/* -- rivers: stretches join each other, and the sea at their mouths ------------- */
let water: { key: string; links: Map<number, number[]> } | null = null;
export function riverLinks(): Map<number, number[]> {
  const world = useWorldStore.getState();
  const key = `${waterZoneCount()}:${world.provinceCount}`;
  if (water?.key === key) return water.links;
  const links = new Map<number, number[]>();
  const join = (a: number, b: number) => { const l = links.get(a); if (!l) links.set(a, [b]); else if (!l.includes(b)) l.push(b); };
  for (const [id, z] of allWaterZones()) {
    for (const n of waterLinks(id)) join(id, n);
    // A loose end in a province on the coast is a mouth.
    if (z.links.length >= 2) continue;
    const cell = portCell(z.p);
    if (cell !== null && !isWaterZone(cell)) { join(id, cell); join(cell, id); }
  }
  water = { key, links };
  return links;
}

function searchSea(from: number, to: number, river: boolean): { path: number[]; km: number } | null {
  const g = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const closed = new Set<number>();
  const open = new Heap();
  open.push(distanceKm(from, to), from);
  while (open.size) {
    const cur = open.pop();
    if (closed.has(cur)) continue;
    if (cur === to) break;
    closed.add(cur);
    const gc = g.get(cur)!;
    const extra = river ? riverLinks().get(cur) : undefined;
    for (const nb of extra ? [...seaNeighbours(cur), ...extra] : seaNeighbours(cur)) {
      if (closed.has(nb)) continue;
      const t = gc + distanceKm(cur, nb);
      if (t < (g.get(nb) ?? Infinity)) {
        g.set(nb, t);
        prev.set(nb, cur);
        open.push(t + distanceKm(nb, to), nb);
      }
    }
  }
  if (!g.has(to)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0])!);
  return { path, km: g.get(to)! };
}

const seaCellOf = new Map<number, number | null>();

export const isSea = (pid: number) => useWorldStore.getState().provinces.get(pid)?.isSea ?? false;

/** The sea cell a coastal province opens onto (cached; the coast is fixed). */
export function portCell(pid: number): number | null {
  if (!seaCellOf.has(pid)) {
    const p = useWorldStore.getState().provinces.get(pid);
    seaCellOf.set(pid, p ? nearestSea(p) : null);
  }
  return seaCellOf.get(pid)!;
}

/** The route for a ship from where it is to `dest` (a sea cell, or one of
 *  its side's ports), as provinces in order, and its legs' hours. */
export function plotCourse(u: Unit, dest: number): { path: number[]; hours: number } | null {
  const speed = SAIL_KM_PER_DAY[u.type];
  if (!speed) return null;
  const river = RIVER_SHIPS.includes(u.type);
  if (!river && (isWaterZone(u.location) || isWaterZone(dest))) return null;
  const startCell = isSea(u.location) ? u.location : portCell(u.location);
  const endCell = isSea(dest) ? dest : portCell(dest);
  if (startCell === null || endCell === null) return null;
  const r = seaRoute(startCell, endCell, river);
  if (!r) return null;
  const path = [...(isSea(u.location) ? [] : [u.location]), ...r.path, ...(isSea(dest) ? [] : [dest])];
  let km = 0;
  for (let i = 1; i < path.length; i++) km += distanceKm(path[i - 1], path[i]);
  return { path, hours: (km / speed) * 24 };
}

/** Hours for one leg at sea. With `at`, the hour it starts: a storm on the way slows it. Without, what a calm sea would take. */
export const legHoursAtSea = (u: Unit, a: number, b: number, at?: number) => (distanceKm(a, b) / ((SAIL_KM_PER_DAY[u.type] ?? 1) * paceOf(u) * oilPace(u.nation))) * 24 / (at !== undefined && badWeather(b, at) ? WEATHER.shipSpeed : 1);

export interface Ship {
  id: string;
  type: UnitType;
  power: number;
}

const role = (s: Ship) => NAVAL_ROLE[s.type] ?? { antiShip: 0, antiSub: 0, antiAir: 0 };
const isSub = (s: Ship) => s.type === 'SUBMARINE';

/** One day of battle in one sea cell. A side's submarines are seen only if
 *  the other side has an anti-submarine escort there; unseen, they fire and
 *  take nothing back. Returns each ship's share of strength lost. */
export function navalDay(a: readonly Ship[], b: readonly Ship[]): Map<string, number> {
  const out = new Map<string, number>();
  const L = NAVAL.dailyLoss;
  const side = (us: readonly Ship[], them: readonly Ship[]) => {
    const theyHuntSubs = them.some((s) => ASW.has(s.type));
    const surface = us.filter((s) => !isSub(s));
    const subs = us.filter(isSub);
    const pSurf = surface.reduce((n, s) => n + s.power, 0);
    const pSubs = subs.reduce((n, s) => n + s.power, 0);
    const fireShip = them.reduce((n, s) => n + s.power * role(s).antiShip, 0);
    const fireSub = them.reduce((n, s) => n + s.power * role(s).antiSub, 0);
    // Fire against our surface ships, and — if we can be found — our subs.
    const lossSurf = pSurf > 0 ? Math.min(1, (L * fireShip) / pSurf) : 0;
    const lossSub = theyHuntSubs && pSubs > 0 ? Math.min(1, (L * fireSub) / pSubs) : 0;
    for (const s of surface) out.set(s.id, lossSurf);
    for (const s of subs) out.set(s.id, lossSub);
  };
  side(a, b);
  side(b, a);
  return out;
}

export function navalSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`naval self-check failed: ${w}`);
  };
  const s = (id: string, type: UnitType, power = 1): Ship => ({ id, type, power });
  const hidden = navalDay([s('sub', 'SUBMARINE')], [s('cv', 'CARRIER')]);
  ok(hidden.get('sub') === 0 && hidden.get('cv')! > 0, 'a submarine nobody can find sinks a carrier and takes nothing back');
  const hunted = navalDay([s('sub', 'SUBMARINE')], [s('cv', 'CARRIER'), s('ff', 'FRIGATE')]);
  ok(hunted.get('sub')! > 0, 'with a frigate in the group it is found');
  const even = navalDay([s('a', 'DESTROYER')], [s('b', 'DESTROYER')]);
  ok(even.get('a') === even.get('b') && even.get('a')! > 0, 'two destroyers trade evenly');
  return true;
}
