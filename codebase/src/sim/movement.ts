/**
 * ============================================================================
 *  AETHERION — MOVEMENT  (WAR_MODEL slice 2, GDD 18.1)
 * ============================================================================
 *  How long a brigade takes from one province to the next, and the fastest
 *  way across many. A leg is the distance between the two centroids at the
 *  unit's march rate, slowed or sped by the terrain it is entering (only what
 *  GDD 18.1 states) and by the roads at both ends (the infrastructure slot's
 *  own `movePerTier`). Paths are A* over the province graph.
 */
import {
  MARCH_KM_PER_DAY,
  TRACKED,
  KM_PER_UNIT,
  type UnitType,
} from '@/config/units';
import { DEV_SLOTS } from '@/config/infrastructure';
import { roundAt } from '@/map/data/sphere';
import { perDay } from '@/sim/bits';
import { hopCost, seasonOf } from '@/sim/zoneMove';
import { marchThrough } from '@/sim/hazards';
import { snowIn } from '@/sim/seasons';
import { SNOW } from '@/config/seasons';
import type { TerrainId } from '@/config/terrain';
import { mudUntil } from '@/sim/dams';
import { landZones } from '@/sim/zones';
import { specOf } from '@/config/unitSpecs';
import { groundOf } from '@/sim/terrain';
import { PACE } from '@/config/combatDictionary';

const TURN_HOURS = 7 * 24;
const ZONE_KM_BOUND = 60;

const DEV_SLOT_MAX = DEV_SLOTS.infrastructure.maxTier;
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { baseInfra } from '@/sim/infrastructure';
import { walled } from '@/sim/walls';
import { neighbours } from '@/sim/graph';
import { riverLift } from '@/sim/reaches';
import { effectOf, crossingSpeed } from '@/sim/terrain';
import { TERRAIN_EFFECTS } from '@/config/terrain';
import { ALWAYS } from '@/config/projects';
import { isOccupied } from '@/sim/controlChannel';
import { greatWorks } from '@/sim/greatWorks';
import { isKnockedOut } from '@/sim/damageChannel';
import { linkSpeed, canalLift } from '@/sim/roads';
import { LINKS } from '@/config/roads';
import { useWorldStore } from '@/store/worldStore';

/** Road tiers the player has built, by province (the economy's `built`
 *  map). Handed in, so this module needs no store of the player's. */
export type BuiltRoads = (pid: number) => number;

const roadCache = new Map<number, number>();

/** A province's infrastructure tier: what its development gives it, plus
 *  anything built. */
export function roadTier(pid: number, built?: BuiltRoads): number {
  // A line cut by a strike carries nobody until it is repaired (GDD 18.3).
  if (isKnockedOut(pid, 'RAIL')) return 0;
  let base = roadCache.get(pid);
  if (base === undefined) {
    const p = useWorldStore.getState().provinces.get(pid);
    base = p ? baseInfra(p, devIndex(perCapitaFor(p.nationId ?? ''))).infrastructure : 0;
    roadCache.set(pid, base);
  }
  return Math.min(DEV_SLOT_MAX, base + (built?.(pid) ?? 0));
}

const centroid = (pid: number) => useWorldStore.getState().provinces.get(pid)?.centroid;

/** Degrees of latitude of a province (the map is Equal Earth: its y runs to 1.3173 at the pole; ponytail: linear, a few degrees off in the mid latitudes, enough to tell a season). */
export const latitudeOf = (pid: number): number => ((centroid(pid)?.[1] ?? 0) / 1.3173) * 90;

/** The centres in two plain rows: a war asks for millions of distances. They never move; another map has another count. */
let centres: { map: number; x: Float64Array; y: Float64Array } = { map: -1, x: new Float64Array(0), y: new Float64Array(0) };
function centresOf(map: number): typeof centres {
  const { provinces } = useWorldStore.getState();
  let most = -1; for (const pid of provinces.keys()) if (pid > most) most = pid;
  const x = new Float64Array(most + 1).fill(NaN), y = new Float64Array(most + 1).fill(NaN);
  for (const [pid, p] of provinces) if (p.centroid) { x[pid] = p.centroid[0]; y[pid] = p.centroid[1]; }
  return (centres = { map, x, y });
}
export function distanceKm(a: number, b: number): number {
  const map = useWorldStore.getState().provinceCount, { x, y } = centres.map === map ? centres : centresOf(map);
  const ax = x[a], bx = x[b], ay = y[a], by = y[b];
  if (!(ax === ax && bx === bx) || ax === undefined || bx === undefined) return Infinity;
  // The map wraps east–west: Korea is nearer Seattle across the Pacific than
  // Maine the long way round.
  const dx = Math.abs(ax - bx), w = Math.min(dx, Math.abs(roundAt((ay + by) / 2) - dx)), h = ay - by;
  return Math.sqrt(w * w + h * h) * KM_PER_UNIT;
}

/** km/day for `type` entering `to` from `from`. */
export function speedInto(type: UnitType, from: number, to: number, built?: BuiltRoads): number {
  let base = MARCH_KM_PER_DAY[type] ?? 0;
  if (base <= 0) return 0;
  // Between two river ports on one river, an army goes by barge (sim/reaches).
  const lift = Math.max(riverLift(from, to), canalLift(from, to));
  if (lift > base) return lift * linkSpeed(from, to);
  // The ground it enters (what it is good for, config/terrain), and the border
  // it crosses to get there: a ford, a crest, a valley — until a road bridges it.
  let m = effectOf(to, 'walk');
  if (TRACKED.has(type)) m *= effectOf(to, 'drive');
  const tierFrom = roadTier(from, built);
  const tierTo = roadTier(to, built);
  m = Math.max(TERRAIN_EFFECTS.minSpeed, m) * crossingSpeed(from, to, tierFrom, tierTo);
  const roads = (tierFrom + tierTo) / 2;
  // A road or highway laid between these two districts (slice 12b) on top.
  return base * m * (1 + DEV_SLOTS.infrastructure.effect.movePerTier! * roads) * linkSpeed(from, to);
}

/** Supply stages between two neighbouring provinces' centres (supply and reach are counted in stages). */
export const zonesBetween = (a: number, b: number): number => distanceKm(a, b) / ((zoneWidth(a) + zoneWidth(b)) / 2);

/** Stages of supply across a province, by its size in km2. (Until 2026-12-25 this was the number of its building zones; those are fewer and larger now, and how far a lorry gets did not change with them.) */
const STAGES: readonly (readonly [number, number])[] = [[500, 3], [2000, 4], [10000, 6], [50000, 8]];
const stagesIn = (km2: number): number => STAGES.find(([most]) => km2 < most)?.[1] ?? Math.min(12, 10 + Math.floor((km2 - 50000) / 100000));
/** The length of one stage in a province, km (spec 16). */
const widths = new Map<number, number>();
let widthsFor: unknown = null;
const zoneWidth = (pid: number): number => {
  const map = useWorldStore.getState().provinceCount;
  if (map !== widthsFor) { widthsFor = map; widths.clear(); }
  let w = widths.get(pid);
  if (w === undefined) widths.set(pid, (w = widthOf(pid)));
  return w;
};
const widthOf = (pid: number): number => {
  const a = (useWorldStore.getState().provinces.get(pid)?.data.area ?? 0) * KM_PER_UNIT * KM_PER_UNIT;
  return a > 0 ? Math.sqrt(a / stagesIn(a)) : 40;
};

/** What the season does to a leg into `to` at `gameHours`: mud in spring and autumn, snow in winter, heat on the desert (config/combatDictionary SEASON_MOVE) over the same ground in summer. Applied where a leg starts, so a leg is the same hours however many times it is asked about. */
/** Snow on the way into `to`: how much longer the march takes. A cleared road takes most of it away, and who is at home in the mountains feels little of it. */
export const snowDrag = (to: number, gameHours: number, climbs = false, roads = roadTier(to)): number => {
  const t = groundOf(to).terrain, snow = t ? snowIn(to, gameHours, t) : 0; return snow <= 0 ? 0 : snow * (SNOW.march[t as TerrainId] ?? SNOW.plain) * (climbs ? SNOW.climbers : 1) * Math.max(0.2, 1 - SNOW.cleared * roads);
};
export const seasonLeg = (to: number, gameHours: number, climbs = false): number => {
  const t = groundOf(to).terrain, l = landZones(to), mud = l.length ? l.filter((z) => mudUntil(z.id) > gameHours).length / l.length : 0;
  return (t ? hopCost({ terrain: t }, seasonOf(latitudeOf(to), gameHours)) / hopCost({ terrain: t }) : 1) * (1 + mud) * (1 + snowDrag(to, gameHours, climbs)) * marchThrough(to);
};

/** Hours for one leg between neighbouring provinces: the zones between the two centres, each costing what its ground costs (config/combatDictionary HOP_COST), at the unit's zones a turn, lifted by roads, links and bridged borders. A barge on a river or canal keeps its km pace. */
export function legHours(type: UnitType, from: number, to: number, built?: BuiltRoads, model?: string): number {
  const speed = specOf({ type, model })?.speed ?? 0;
  if (speed <= 0) return Infinity;
  const leg = built ? legOf(from, to, built) : legToday(from, to);
  if (leg.lift > (MARCH_KM_PER_DAY[type] ?? 0)) return Math.min(leg.barge, leg.work / speed / PACE.stages);
  return leg.work / speed / PACE.stages;
}
/** High-speed rail runs here: both ends in a country that finished it, nobody else on them, and no line cut. */
export function fastRail(from: number, to: number): boolean {
  const all = useWorldStore.getState().provinces, n = all.get(to)?.nationId;
  return !!n && all.get(from)?.nationId === n && greatWorks.done(n, 'rail') && !isOccupied(from) && !isOccupied(to) && !isKnockedOut(from, 'RAIL') && !isKnockedOut(to, 'RAIL');
}
/** What a leg is, whoever makes it: how fast a barge carries it, and the hours it takes at one zone a turn. */
function legOf(from: number, to: number, built?: BuiltRoads): { lift: number; barge: number; work: number } {
  const lift = Math.max(riverLift(from, to), canalLift(from, to)), barge = lift > 0 ? (distanceKm(from, to) / (lift * linkSpeed(from, to))) * 24 : Infinity;
  const zones = distanceKm(from, to) / ((zoneWidth(from) + zoneWidth(to)) / 2);
  const t = groundOf(to).terrain;
  const here = roadTier(from, built), there = roadTier(to, built), roads = (here + there) / 2;
  const perTurn = (1 / (t ? hopCost({ terrain: t }) : 1)) * crossingSpeed(from, to, here, there) * (1 + DEV_SLOTS.infrastructure.effect.movePerTier! * roads) * linkSpeed(from, to) * (fastRail(from, to) ? ALWAYS.rail : 1);
  return { lift, barge, work: Number.isFinite(zones) ? (zones / perTurn) * TURN_HOURS : Infinity };
}
const legToday = perDay((from, to) => legOf(from, to));

/* -- A* --------------------------------------------------------------------------- */

/** A binary min-heap of (key, value), ties by value — shared by the land
 *  and sea routers. */
export class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    const k = this.k;
    const v = this.v;
    k.push(key);
    v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] < key || (k[p] === key && v[p] <= val)) break;
      k[i] = k[p];
      v[i] = v[p];
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  pop(): number {
    const k = this.k;
    const v = this.v;
    const top = v[0];
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        let mk = lk;
        let mv = lv;
        if (l < k.length && (k[l] < mk || (k[l] === mk && v[l] < mv))) { m = l; mk = k[l]; mv = v[l]; }
        if (r < k.length && (k[r] < mk || (k[r] === mk && v[r] < mv))) { m = r; mk = k[r]; mv = v[r]; }
        if (m === i) break;
        k[i] = k[m];
        v[i] = v[m];
        i = m;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return top;
  }
}

export interface Route {
  path: number[];
  hours: number;
}

/** The fastest route for `type` from `from` to `to`, through provinces
 *  `allowed` admits. null: no way by land. Ties broken by province id, so a
 *  replayed campaign marches the same way. */
export function findRoute(
  type: UnitType,
  from: number,
  to: number,
  allowed: (pid: number) => boolean,
  built?: BuiltRoads,
  maxExpanded = 80_000,
  /** On a search that ran dry, filled with everything `from` could reach: the
   *  whole region, which is also the proof that nothing outside it can be. */
  exhausted?: Set<number>,
  /** Filled with the nodes this search expanded, for a caller's work budget. */
  work?: { n: number },
  /** A player's order: widen the bound by the best link, so a road or highway is never missed (slower search, one at a time). */
  exact?: boolean,
  /** The model it is equipped with: its own zones a turn. */
  model?: string,
  /** Hours a leg is counted longer for the oil it takes, so that the way found is the quickest AND the cheapest (sim/marchFuel). */
  dear?: (from: number, to: number) => number,
): Route | null {
  if (from === to) return { path: [from], hours: 0 };
  if (!allowed(to)) return null;
  // Admissible: nothing moves faster than the fastest march on open ground
  // with the best roads.
  // km an hour at best: its zones a turn, over the cheapest ground, with the best roads, across the widest zones (ponytail: a mean-wide zone bound, not the widest, so the search stays narrow)
  const vmax = ((specOf({ type, model })?.speed ?? 0) * PACE.stages * ZONE_KM_BOUND * (1 + DEV_SLOTS.infrastructure.effect.movePerTier! * DEV_SLOT_MAX) * (exact ? 1 + Math.max(...Object.values(LINKS).map((l) => l.speed)) : 1) * 24) / TURN_HOURS;
  // ponytail: links (slice 12b) can beat this bound, so on a map with roads the
  // search is no longer provably optimal — it can miss a route that is a few
  // percent faster. Admissibility cost 20 s a game-day once the AI had laid
  // roads (sealift's repeated searches expanded ~2x the nodes). Restore the
  // widening (`1 + LINKS[2].speed`) if exact routes ever matter more than the frame.
  if (vmax <= 0) return null;
  // whether a province lets it by, and how far it is from the end, are asked once each, however many ways lead there
  const lets = new Map<number, boolean>(), far = new Map<number, number>();
  const enters = (pid: number): boolean => { let v = lets.get(pid); if (v === undefined) lets.set(pid, (v = allowed(pid))); return v; };
  const h = (pid: number): number => { let v = far.get(pid); if (v === undefined) far.set(pid, (v = (distanceKm(pid, to) / vmax) * 24)); return v; };
  const g = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const closed = new Set<number>();
  const open = new Heap();
  open.push(h(from), from);
  let expanded = 0;
  while (open.size) {
    const cur = open.pop();
    if (closed.has(cur)) continue;
    if (cur === to) break;
    closed.add(cur);
    if (work) work.n++;
    if (++expanded > maxExpanded) return null;
    const gc = g.get(cur)!;
    for (const nb of neighbours(cur)) {
      if (closed.has(nb) || !enters(nb) || walled(type, cur, nb)) continue;
      const t = gc + legHours(type, cur, nb, built, model) + (dear?.(cur, nb) ?? 0);
      if (t < (g.get(nb) ?? Infinity)) {
        g.set(nb, t);
        prev.set(nb, cur);
        open.push(t + h(nb), nb);
      }
    }
  }
  if (!g.has(to)) {
    if (exhausted) for (const p of closed) exhausted.add(p);
    return null;
  }
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0])!);
  let hours = g.get(to)!;
  if (dear) { hours = 0; for (let i = 1; i < path.length; i++) hours += legHours(type, path[i - 1], path[i], built, model); }
  return { path, hours };
}
