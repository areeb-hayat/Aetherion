/**
 * ============================================================================
 *  AETHERION — ZONES  (P-042; the baked file, and the rules that read it)
 * ============================================================================
 *  public/data/map/zones.json + zones_poly.bin (scripts/etl/build-zones.mjs).
 *  A development stands on one zone. A zone has its own terrain and tags; the
 *  rules ask the ZONE ("can an airfield stand here?"). If the file is not
 *  loaded the rules fall back to the province (hasZones() false).
 */
import { ZONE_SHIFT, zoneProvince, type ZoneTag } from '@/config/zones';
import type { TerrainId } from '@/config/terrain';
import { isFlooded, watersRev } from '@/sim/dams';

export interface Zone {
  id: number;
  /** province id and the zone's number in it */
  p: number; k: number;
  /** centre of its largest circle (Equal-Earth XY) and that circle's radius */
  c: [number, number]; r: number;
  /** km2 */
  a: number;
  /** its own terrain */
  t: TerrainId;
  g: ZoneTag[];
  /** the city's name, on an 'urban' zone */
  n?: string;
  /** neighbouring zones, inside the province and across its border */
  nb: number[];
  /** of those, the ones across a river of note: crossing takes a turn without a bridge */
  x?: number[];
  /** mean elevation 0..255, strongest river 0..255 */
  e: number; rv: number;
  /** offset into the polygon buffer (floats), and points per ring */
  po: number; pr: number[];
}
export interface ZoneFile { meta: { version: number; count: number; idShift: number }; zones: Zone[] }

let byId = new Map<number, Zone>();
let byProv = new Map<number, Zone[]>();
let poly: Float32Array = new Float32Array(0);

export function setZones(file: ZoneFile | null, polygons?: ArrayBuffer | null) {
  byId = new Map(); byProv = new Map(); dryBy = new Map();
  poly = polygons ? new Float32Array(polygons) : new Float32Array(0);
  if (!file) return;
  for (const z of file.zones) {
    byId.set(z.id, z);
    const l = byProv.get(z.p);
    if (l) l.push(z); else byProv.set(z.p, [z]);
  }
  for (const l of byProv.values()) l.sort((a, b) => a.k - b.k);
}
/** The corners of all zones, x and y by turns (Equal-Earth); a zone's own begin at `po`. */
export const zoneCorners = (): Float32Array => poly;
export const hasZones = (): boolean => byId.size > 0;

/** City people by `province:name` (map/cities.json) — the urban zones carry the same names. */
let cityPops = new Map<string, number>();
export function setCities(list: readonly { name: string; pop: number; province: number }[]) {
  cityPops = new Map(list.map((c) => [`${c.province}:${c.name}`, c.pop]));
}
/** The people of the city an urban zone holds (0 for a town the city list does not know). */
export const cityPeople = (z: Zone): number => (z.n ? cityPops.get(`${z.p}:${z.n}`) ?? 0 : 0);
/** The towns of every zone (map/towns.json, etl/build-towns): the name of its largest, and the people in all of them. */
let townRows = new Map<number, { n: string; people: number }>();
export const setTowns = (rows: readonly (readonly [number, string, number])[]): void => { townRows = new Map(rows.map(([z, n, people]) => [z, { n, people }])); };
export const townPeople = (zone: number): number => townRows.get(zone)?.people ?? 0;
/** Names given in the game (store/ownNames), by zone. */
let given = new Map<number, string>();
export const setGivenNames = (names: ReadonlyMap<number, string>): void => { given = new Map(names); namesAt++; };
let namesAt = 0;
/** Changes when something is named anew. */
export const namesRev = (): number => namesAt;
/** What a zone is called: the name given to it, its city, or the largest town on it. */
export const zoneName = (z: Zone): string | undefined => given.get(z.id) ?? z.n ?? townRows.get(z.id)?.n;
export const zoneById = (id: number): Zone | undefined => byId.get(id);
export const zonesOf = (pid: number): readonly Zone[] => byProv.get(pid) ?? [];
/** A zone of open water: a lake, or the lake behind a dam. */
/** Zones that have become a town in the game (store/campState), beside those that were one from the start. */
let grownTowns: ReadonlySet<number> = new Set();
export const growTowns = (zones: readonly number[]): void => { grownTowns = new Set(zones); };
export const isTown = (z: Zone): boolean => z.g.includes('urban') || grownTowns.has(z.id);
export const isLake = (z: Zone): boolean => z.g.includes('water') || isFlooded(z.id);
let dryBy = new Map<number, readonly Zone[]>(), dryAt = 0;
/** The zones of a province a unit can stand on or a road can cross: all but its lakes. */
export function landZones(pid: number): readonly Zone[] {
  if (dryAt !== watersRev()) { dryAt = watersRev(); dryBy = new Map(); }
  let l = dryBy.get(pid);
  if (!l) { const all = zonesOf(pid); l = all.some(isLake) ? all.filter((z) => !isLake(z)) : all; dryBy.set(pid, l); }
  return l;
}
export const allZones = (): IterableIterator<Zone> => byId.values();
export { ZONE_SHIFT, zoneProvince };

/** The rings of a zone, each [x,y,...] (CCW outer, CW holes). */
export function ringsOfZone(z: Zone): Float32Array[] {
  const out: Float32Array[] = [];
  let o = z.po;
  for (const n of z.pr) { out.push(poly.subarray(o, o + 2 * n)); o += 2 * n; }
  return out;
}

/** Plain reason a kind cannot stand on this zone (terrain and water of the ZONE), or null. */
export type ZoneRule = (zone: Zone) => string | null;

/** The zone of `pid` where a thing joining it to `other` crosses: ONE fixed gate per pair of provinces
 *  (the nearest pair of neighbouring zones, centre to centre; ties by id). Null if the zones never touch. */
export function gate(a: number, b: number): { from: Zone; to: Zone } | null {
  let best: { from: Zone; to: Zone; d: number } | null = null;
  for (const za of landZones(a)) for (const n of za.nb) {
    const zb = byId.get(n);
    if (!zb || zb.p !== b || isLake(zb)) continue;
    const d = Math.hypot(za.c[0] - zb.c[0], za.c[1] - zb.c[1]);
    if (!best || d < best.d - 1e-12 || (Math.abs(d - best.d) <= 1e-12 && za.id < best.from.id)) best = { from: za, to: zb, d };
  }
  return best ? { from: best.from, to: best.to } : null;
}

/** The zone chain a road or rail between two neighbouring provinces runs along: from each province's
 *  main zone (the biggest) to the gate, zone border by zone border (breadth-first within the province). */
export function linkZones(a: number, b: number): number[] {
  const g = gate(a, b);
  if (!g) return [];
  const chain = (pid: number, to: Zone): number[] => {
    const zs = landZones(pid);
    const start = zs.reduce((m, z) => (z.a > m.a ? z : m), zs[0]);
    if (start.id === to.id) return [start.id];
    const prev = new Map<number, number>([[start.id, -1]]);
    const q = [start.id];
    for (let i = 0; i < q.length; i++) {
      const z = byId.get(q[i])!;
      for (const n of z.nb) if (!prev.has(n) && zoneProvince(n) === pid && !isLake(byId.get(n)!)) { prev.set(n, z.id); q.push(n); }
      if (prev.has(to.id)) break;
    }
    const out: number[] = [];
    for (let c = to.id; c !== -1 && prev.has(c); c = prev.get(c)!) out.push(c);
    return out.reverse();
  };
  return [...chain(a, g.from), ...chain(b, g.to).reverse()];
}

export function zonesSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`zones self-check failed: ${w}`); };
  for (const z of byId.values()) {
    ok(z.id === z.p * ZONE_SHIFT + z.k, `${z.id} is province*16 + k`);
    ok(z.r > 0 && Number.isFinite(z.c[0]) && Number.isFinite(z.c[1]), `${z.id} has a centre and a radius`);
    if (byId.size > 10) break;
  }
  return true;
}

/** Km of road to run INSIDE province `pid` from zone `from` to the nearest of `to` zones (0 when the zones are the same or touch):
 *  breadth-first over zone neighbours of the province, summing the hops between zone centres except the last (which is the shared border). */
export function connectorKm(pid: number, from: number, to: readonly number[]): number {
  if (!to.length || to.includes(from)) return 0;
  const goal = new Set(to);
  const prev = new Map<number, number>([[from, -1]]);
  const q = [from];
  let hit = -1;
  for (let i = 0; i < q.length && hit < 0; i++) {
    const z = byId.get(q[i]);
    if (!z) continue;
    for (const n of z.nb) {
      if (prev.has(n) || zoneProvince(n) !== pid || isLake(byId.get(n)!)) continue;
      prev.set(n, q[i]);
      if (goal.has(n)) { hit = n; break; }
      q.push(n);
    }
  }
  if (hit < 0) return 0; // the zones are cut apart inside the province (islands): no connector can be laid
  const chain: number[] = [];
  for (let c = hit; c !== -1; c = prev.get(c)!) chain.push(c);
  chain.reverse();
  let km = 0;
  for (let i = 0; i + 2 < chain.length; i++) {
    const a = byId.get(chain[i])!, b = byId.get(chain[i + 1])!;
    km += Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) * 6371;
  }
  return km;
}
