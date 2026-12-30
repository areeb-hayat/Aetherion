/**
 * ============================================================================
 *  AETHERION — SEA ROUTES AND A DAY OF NAVAL BATTLE  (WAR_MODEL slice 7c; pure)
 * ============================================================================
 */
import { ICE } from '@/config/seasons';
import { iceOn } from '@/sim/seasons';
import { seaRoleOf } from '@/config/unitJobs';
import { paceOf } from '@/config/models';
import { oilPace } from '@/sim/stockChannel';
import { hasShores, isWaterZone, riverOfZone, shipRiverAt, shipRivers, shoreCell, waterClass, waterZoneCount, waterZoneOf } from '@/sim/waterZones';
import { courseFor, courseKey, fits, FREE, hullOf, iceKind, mayEnter, waysOn, type Course, type SeaLaw, type Vessel } from '@/sim/seaways';
import { NAVAL, ASW } from '@/config/naval';
import type { UnitType } from '@/config/units';
import { seaCells, seaNeighbours } from '@/sim/graph';
import { distanceKm, Heap } from '@/sim/movement';
import { nearestSea } from '@/sim/geography';
import { badWeather } from '@/sim/weather';
import { WEATHER } from '@/config/combatDictionary';
import { useWorldStore } from '@/store/worldStore';
import type { Unit } from '@/sim/units';
import { SAIL_KM_PER_DAY } from '@/config/naval';

/** The sea does not move, but what is open on it does (ice, straits, canals, whose river it is: sim/seaways), so a route is remembered with the size of the ship
 *  and the law it sails under. The navies plot the same crossings every day. Bounded: emptied past `ROUTE_MEMO` rather than growing with the campaign. */
const ROUTE_MEMO = 12000;
type SeaWay = { path: number[]; km: number } | null;
const routeMemo = new Map<string, Map<number, SeaWay>>();
let remembered = 0;
/** Waters a fruitless search ran through to the end, by course: whoever is in one gets to nothing outside it, so nobody searches the whole ocean twice for a port on a closed sea. */
const pockets = new Map<string, Set<number>[]>();
const memoKey = (a: number, b: number) => a * 1_000_003 + b;
/** The way by water between two stretches of it. Without a course: any merchant ship, nothing shut but the ice. */
export function seaRoute(from: number, to: number, c: Course = { hull: 'mouth', big: false, law: FREE }): SeaWay {
  if (from === to) return { path: [from], km: 0 };
  const key = courseKey(c);
  let memo = routeMemo.get(key);
  if (!memo) routeMemo.set(key, (memo = new Map()));
  const k = memoKey(from, to), hit = memo.get(k);
  if (hit !== undefined) return hit;
  const r = pockets.get(key)?.some((p) => p.has(from) && !p.has(to)) ? null : searchSea(from, to, c, key);
  if (remembered >= ROUTE_MEMO) { routeMemo.clear(); pockets.clear(); routeMemo.set(key, (memo = new Map())); remembered = 0; }
  memo.set(k, r); remembered++;
  return r;
}

/* -- rivers: each great one opens into its own sea, and only there ------------- */
let water: { key: string; links: Map<number, number[]> } | null = null;
export function riverMouths(): Map<number, number[]> {
  const key = `${waterZoneCount()}:${useWorldStore.getState().provinceCount}`;
  if (water?.key === key) return water.links;
  const links = new Map<number, number[]>();
  const join = (a: number, b: number) => { const l = links.get(a); if (!l) links.set(a, [b]); else if (!l.includes(b)) l.push(b); };
  for (const r of shipRivers()) {
    const first = r.way.map(waterZoneOf).find((z) => z !== undefined && waterClass(z) > 0);
    if (first !== undefined) { join(first, r.mouth); join(r.mouth, first); }
  }
  water = { key, links };
  return links;
}

function searchSea(from: number, to: number, c: Course, key: string): SeaWay {
  const mouths = riverMouths(), ends = new Set(c.law.gates.flatMap((g) => g.gate.ends));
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
    const go = (nb: number) => {
      if (closed.has(nb)) return;
      const t = gc + distanceKm(cur, nb);
      if (t < (g.get(nb) ?? Infinity)) {
        g.set(nb, t);
        prev.set(nb, cur);
        open.push(t + distanceKm(nb, to), nb);
      }
    };
    for (const nb of seaNeighbours(cur)) if (mayEnter(cur, nb, c)) go(nb);
    if (isWaterZone(cur) || mouths.has(cur) || ends.has(cur)) for (const nb of waysOn(cur, c, mouths)) go(nb);
  }
  if (!g.has(to)) { const l = pockets.get(key); if (l) l.push(closed); else pockets.set(key, [closed]); return null; }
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

/** The water a ship puts out from, or makes fast in, at a province: the sea off it, or the great river it lies on. Null: it does not fit. `out`: it is there already and only wants to leave. */
export function berthOf(pid: number, u: Vessel, out = false): number | null {
  if (!hasShores() || shoreCell(pid) !== undefined) return portCell(pid);
  const r = shipRiverAt(pid), hull = hullOf(u);
  if (!r) return null;
  // its own stretch of the river, or where none is drawn the last one below it
  let z: number | undefined;
  for (const p of r.way) { const q = waterZoneOf(p); if (q !== undefined && waterClass(q) > 0) z = q; if (p === pid) break; }
  if (z !== undefined && hull === 'river') return z;
  return out || (hull !== 'sea' && (z === undefined || waterClass(z) === 2)) ? r.mouth : null;
}

let ponds: { of: number; closed: Set<number> } | null = null;
/** Does a coast lie on a sea with no way out, as the Caspian? */
export function closedSea(pid: number): boolean {
  const n = seaCells(), cell = shoreCell(pid) ?? shipRiverAt(pid)?.mouth;
  if (cell === undefined) return false;
  if (ponds?.of !== n) {
    const closed = new Set<number>(), seen = new Set<number>();
    for (const p of useWorldStore.getState().provinces.values()) {
      if (!p.isSea || isWaterZone(p.id) || seen.has(p.id)) continue;
      const all = [p.id]; seen.add(p.id);
      for (let i = 0; i < all.length; i++) for (const q of seaNeighbours(all[i])) if (!seen.has(q)) { seen.add(q); all.push(q); }
      if (all.length < 500) all.forEach((c) => closed.add(c));
    }
    ponds = { of: n, closed };
  }
  return ponds!.closed.has(cell);
}

/** The route for a ship from where it is to `dest` (a sea cell, or one of
 *  its side's ports), as provinces in order, and its legs' hours. */
export function plotCourse(u: Unit, dest: number, under: Course = courseFor(u.nation, u)): { path: number[]; hours: number } | null {
  const speed = SAIL_KM_PER_DAY[u.type];
  if (!speed) return null;
  if (isWaterZone(dest) && (!fits(under.hull, waterClass(dest)) || under.law.river(dest))) return null;
  const startCell = isSea(u.location) ? u.location : berthOf(u.location, u, true);
  const endCell = isSea(dest) ? dest : berthOf(dest, u);
  if (startCell === null || endCell === null) return null;
  const r = seaRoute(startCell, endCell, under);
  if (!r) return null;
  const path = [...(isSea(u.location) ? [] : [u.location]), ...r.path, ...(isSea(dest) ? [] : [dest])];
  let km = 0;
  for (let i = 1; i < path.length; i++) km += distanceKm(path[i - 1], path[i]);
  return { path, hours: (km / speed) * 24 };
}

/** Why a ship cannot get there, in words. */
export function whyNoCourse(u: Unit, dest: number): string {
  const c = courseFor(u.nation, u), river = isWaterZone(dest) ? undefined : shoreCell(dest) === undefined ? shipRiverAt(dest) : undefined;
  if (isWaterZone(dest)) {
    const w = waterClass(dest), r = riverOfZone(dest);
    if (w === 0) return r ? `The ${r.name} is too shallow above ${r.port}` : 'No warship fits there: this river takes barges only';
    if (!fits(c.hull, w)) return c.hull === 'sea' ? 'Too deep for a river: it stays at sea' : `Too big to go up the ${r?.name ?? 'river'}: only frigates, support ships and landing ships do`;
    const shut = c.law.river(dest);
    if (shut) return shut;
  } else if (river && berthOf(dest, u) === null) return c.hull === 'sea' ? `Too deep for the ${river.name}: it stays at sea` : `Too big to go up the ${river.name}`;
  const open: SeaLaw = { ...c.law, key: `${c.law.key}~`, shut: new Map() };
  if (c.law.shut.size) { const way = plotCourse(u, dest, { ...c, law: open }); if (way) return way.path.map((p) => c.law.shut.get(p)).find(Boolean) ?? 'No way there by sea'; }
  if (plotCourse(u, dest, { ...c, law: { ...FREE, key: 'thaw', gates: c.law.gates, month: 7, shut: new Map() } })) return 'Ice shuts the way until July';
  const at = isSea(dest) ? dest : portCell(dest);
  return at !== null && iceKind(at) === 1 ? 'Ice shuts those waters the whole year' : 'No way there by sea';
}

/** Hours for one leg at sea. With `at`, the hour it starts: a storm on the way slows it. Without, what a calm sea would take. */
export const legHoursAtSea = (u: Unit, a: number, b: number, at?: number) => (distanceKm(a, b) / ((SAIL_KM_PER_DAY[u.type] ?? 1) * paceOf(u) * oilPace(u.nation))) * 24 / (at === undefined ? 1 : iceOn(b, at) ? ICE.speed : badWeather(b, at) ? WEATHER.shipSpeed : 1);

export interface Ship {
  id: string;
  type: UnitType;
  power: number;
}

const role = (s: Ship) => seaRoleOf(s) ?? { antiShip: 0, antiSub: 0, antiAir: 0 };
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
