/**
 * ============================================================================
 *  AETHERION — RIVER REACHES  (P-013 part 2; queue F b)
 * ============================================================================
 *  The navigable stretches of the world's great rivers (public/data/map/
 *  reaches.json, ids from 23859: a third range after land and sea). Pure data
 *  and queries; the river ports a nation has built live in store/riverPorts and
 *  are published here. What a reach does:
 *    - it is a MOAT: a land force entering a bank province from the other bank
 *      without a bridge is slower and its defender stronger (crossing*),
 *      and a bank province is harder to take (hold resistance);
 *    - it is a ROAD: between two bank provinces with river ports on the same
 *      river system, armies and goods move at barge pace (riverLift);
 *    - it is a TRADE ROUTE: nations whose ports sit on linked reaches trade by
 *      water (riverRoutes), and a port lifts the nation's hinterland.
 */
import { REACH } from '@/config/reaches';
import type { Province } from '@/types';

export interface Reach {
  id: number;
  name: string;
  importance: number;
  km: number;
  /** Equal-Earth XY pairs in flow order. */
  pts: number[];
  banks: number[];
  left: number[];
  right: number[];
  nations: string[];
  border: boolean;
  links: number[];
}
export interface ReachFile { meta: { idStart: number; count: number; landMax: number; version: number }; reaches: Reach[] }

let byId = new Map<number, Reach>();
const bankIndex = new Map<number, number[]>();
let loaded = false;
let idStart = 0;

/** Load reaches.json (null clears). Called by the map loader and by the checks. */
export function setReaches(file: ReachFile | null) {
  byId = new Map();
  bankIndex.clear();
  loaded = false;
  invalidateRiver();
  if (!file) return;
  idStart = file.meta.idStart;
  for (const r of file.reaches) {
    byId.set(r.id, r);
    for (const p of r.banks) { const l = bankIndex.get(p); if (l) l.push(r.id); else bankIndex.set(p, [r.id]); }
  }
  loaded = true;
}
export const hasReaches = () => loaded;

/** Each navigable stretch as a water province with area: selectable, and a place
 *  a ship can be. Appended to the world's provinces by whoever loads the map. */
export function riverProvinces(): Province[] {
  return [...byId.values()].map((r) => {
    const mid = (r.pts.length >> 2) * 2;
    const [thin, wide] = REACH.widthKm;
    return {
      id: r.id, name: r.name, nationId: '', color: REACH.waterColor, centroid: [r.pts[mid], r.pts[mid + 1]], isSea: true,
      data: { terrain: 'OCEAN', population: 0, economy: { gdp: 0, resourceOutput: 0 }, resources: {}, value: 0, area: Math.round(r.km * (thin + (wide - thin) * r.importance)) },
    } as Province;
  });
}
export const reachCount = () => byId.size;
export const isReachId = (id: number) => loaded && id >= idStart && byId.has(id);
export const reachById = (id: number): Reach | undefined => byId.get(id);
export const allReaches = (): Reach[] => [...byId.values()];
/** The reaches a land province lies on (empty for most). */
export const reachesAt = (pid: number): readonly number[] => bankIndex.get(pid) ?? [];

/* -- the opposite bank ------------------------------------------------------------------------- */

/** The reach that lies between a and b, if they stand on opposite banks of it. */
export function reachBetween(a: number, b: number): Reach | undefined {
  for (const id of reachesAt(a)) {
    const r = byId.get(id)!;
    if ((r.left.includes(a) && r.right.includes(b)) || (r.right.includes(a) && r.left.includes(b))) return r;
  }
  return undefined;
}

/** Speed and defence of crossing a->b over a reach (1 = no reach between), softened by bridges (road tier at both ends). */
export function reachCrossing(a: number, b: number, tierA = 0, tierB = 0): { speed: number; defence: number } {
  const r = reachBetween(a, b);
  if (!r) return { speed: 1, defence: 1 };
  if (Math.min(tierA, tierB) >= REACH.bridgedTier) return { speed: 1, defence: 1 };
  const w = 0.6 + 0.4 * r.importance; // a great river bites harder
  return { speed: 1 - (1 - REACH.crossSpeed) * w, defence: 1 + (REACH.crossDefence - 1) * w };
}

/* -- river ports (a provider fed by store/riverPorts: natural ports and built ones) ------------------ */

let tierOf: (pid: number) => number = () => 0;
let allPorts: () => number[] = () => [];
let portCache = new Map<number, number>();
export function setPortProvider(tier: (pid: number) => number, list: () => number[]) {
  tierOf = tier;
  allPorts = list;
  invalidateRiver();
}
/** Forget what is remembered about ports and routes (a port was built, a province changed hands). */
export function invalidateRiver() {
  portCache = new Map();
  routeMemo.clear();
  sysMemo.clear();
  portList = null;
}
let portList: number[] | null = null;
const ports = (): number[] => (portList ??= allPorts());
/** Tier 0..3 of the river port at a bank province. */
export function riverPortTier(pid: number): number {
  if (!bankIndex.has(pid)) return 0;
  let t = portCache.get(pid);
  if (t === undefined) { t = tierOf(pid); portCache.set(pid, t); }
  return t;
}
export const hasRiverPort = (pid: number): boolean => riverPortTier(pid) > 0;

/** Reaches a river-port province can be reached from by water: its own, then the linked system. */
function systemOf(start: number[], limit = REACH.maxHops): Set<number> {
  const seen = new Set<number>(start);
  let frontier = [...start];
  for (let h = 0; h < limit && frontier.length; h++) {
    const next: number[] = [];
    for (const id of frontier) for (const l of byId.get(id)?.links ?? []) if (!seen.has(l)) { seen.add(l); next.push(l); }
    frontier = next;
  }
  return seen;
}
const sysMemo = new Map<number, Set<number>>();
/** Do two provinces with ports lie on the same connected river system? (Memoised per reach.) */
export function sameRiver(a: number, b: number): boolean {
  const ra = reachesAt(a), rb = reachesAt(b);
  if (!ra.length || !rb.length) return false;
  const k = ra[0];
  let sys = sysMemo.get(k);
  if (!sys) { sys = systemOf([k]); sysMemo.set(k, sys); }
  return rb.some((x) => sys!.has(x));
}

/** Barge pace between two neighbouring bank provinces that both have a river port on one river: km/day, or 0 when there is no lift. */
export function riverLift(from: number, to: number): number {
  if (!bankIndex.has(from) || !bankIndex.has(to) || !hasRiverPort(from) || !hasRiverPort(to)) return 0;
  return sameRiver(from, to) ? REACH.bargeKmPerDay : 0;
}

/* -- trade by water --------------------------------------------------------------------------------- */

export interface RiverRoute { partner: string; km: number; hops: number; via: string[] }
const routeMemo = new Map<string, RiverRoute[]>();

/** Nations a nation can trade with by river: the others whose ports sit on its river system, with the length of the nearest journey. */
export function riverRoutes(nation: string, portNation: (pid: number) => string | null): RiverRoute[] {
  const hit = routeMemo.get(nation);
  if (hit) return hit;
  const starts: number[] = [];
  for (const pid of ports()) if (portNation(pid) === nation) for (const r of reachesAt(pid)) if (!starts.includes(r)) starts.push(r);
  const out = new Map<string, RiverRoute>();
  // BFS with distance
  const dist = new Map<number, { km: number; hops: number; path: string[] }>();
  let frontier = starts.map((s) => { dist.set(s, { km: 0, hops: 0, path: [byId.get(s)!.name] }); return s; });
  for (let h = 0; h < REACH.maxHops && frontier.length; h++) {
    const next: number[] = [];
    for (const id of frontier) {
      const d = dist.get(id)!;
      for (const l of byId.get(id)?.links ?? []) {
        if (dist.has(l)) continue;
        const rr = byId.get(l)!;
        dist.set(l, { km: d.km + rr.km, hops: d.hops + 1, path: d.path.length < 4 ? [...d.path, rr.name] : d.path });
        next.push(l);
      }
    }
    frontier = next;
  }
  for (const pid of ports()) {
    const n = portNation(pid);
    if (!n || n === nation) continue;
    for (const r of reachesAt(pid)) {
      const d = dist.get(r);
      if (!d) continue;
      const prev = out.get(n);
      if (!prev || d.km < prev.km) out.set(n, { partner: n, km: Math.round(d.km), hops: d.hops, via: d.path });
    }
  }
  const list = [...out.values()].sort((a, b) => a.km - b.km || (a.partner < b.partner ? -1 : 1));
  routeMemo.set(nation, list);
  return list;
}
