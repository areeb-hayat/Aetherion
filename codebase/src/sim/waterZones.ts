/**
 * RIVER ZONES — the navigable river divided between the provinces it runs
 * through (owner, 2026-12-17): each has a water zone of its own, on its side of
 * the line. Selectable, and small ships sail and fight there. Baked by
 * scripts/etl/build-river-zones.mjs. Reaches (sim/reaches) still carry the
 * crossing penalty, river ports and barges.
 */
import { REACH } from '@/config/reaches';
import type { Province } from '@/types';

export interface Strip { s: -1 | 0 | 1; pts: number[] }
export interface WaterZone { p: number; name: string; km: number; imp: number; links: number[]; strips: Strip[];
  /** What ships it takes: 2 a mouth, 1 a great river (absent: barges only); the great river it belongs to, and the zones the ships' way goes on to where the drawn line has a gap. */
  w?: 1 | 2; r?: number; q?: number[] }
/** A river ships go up: the sea at its mouth, its last port, the towns on it, and the provinces from the sea to the last port. */
export interface ShipRiver { name: string; mouth: number; port: string; ports: number[]; way: number[] }
export interface WaterFile { meta: { version: number; count: number }; zones: WaterZone[]; shores?: number[]; rivers?: ShipRiver[] }

/** Ids start after everything else on the map; kept small, map textures are indexed by id. */
let first = 0;
let list: WaterZone[] = [];
const idOfProv = new Map<number, number>();
const shores = new Map<number, number>();
let rivers: ShipRiver[] = [];
const riverOf = new Map<number, ShipRiver>();
let onward = new Map<number, number[]>();

export function setWaterZones(file: WaterFile | null, after: number) {
  list = file?.zones ?? [];
  first = after + 1;
  idOfProv.clear();
  list.forEach((z, k) => idOfProv.set(z.p, first + k));
  shores.clear(); riverOf.clear(); onward = new Map();
  for (let i = 0; i + 1 < (file?.shores?.length ?? 0); i += 2) shores.set(file!.shores![i], file!.shores![i + 1]);
  rivers = file?.rivers ?? [];
  for (const r of rivers) for (const p of r.way) if (!riverOf.has(p)) riverOf.set(p, r);
  const join = (a: number, b: number) => { const l = onward.get(a); if (!l) onward.set(a, [b]); else if (!l.includes(b)) l.push(b); };
  list.forEach((z, k) => { if (z.w) for (const p of [...z.links, ...(z.q ?? [])]) { const o = idOfProv.get(p); if (o !== undefined && list[o - first].w) { join(first + k, o); join(o, first + k); } } });
}
/* -- harbours (scripts/etl/build-harbours.mjs): the drawn coast decides who lies on the sea, and at which stretch of it -- */
export const hasShores = () => shores.size > 0;
export const shoreCell = (pid: number): number | undefined => shores.get(pid);
/** The great river a province lies on, below its last port. */
export const shipRiverAt = (pid: number): ShipRiver | undefined => riverOf.get(pid);
export const shipRivers = (): readonly ShipRiver[] => rivers;
/** 0 barges only, 1 great river, 2 mouth. */
export const waterClass = (id: number): 0 | 1 | 2 => waterZone(id)?.w ?? 0;
/** The next zones of the same water that ships go up. */
export const shipLinks = (id: number): readonly number[] => onward.get(id) ?? [];
/** The great river a stretch of water belongs to, above its last port or below it. */
export const riverOfZone = (id: number): ShipRiver | undefined => { const r = waterZone(id)?.r; return r === undefined ? undefined : rivers[r]; };
export const isWaterZone = (id: number) => id >= first && id < first + list.length;
export const waterZone = (id: number): WaterZone | undefined => (isWaterZone(id) ? list[id - first] : undefined);
export const waterZoneOf = (pid: number): number | undefined => idOfProv.get(pid);
export const waterZoneCount = () => list.length;
export const allWaterZones = (): readonly [number, WaterZone][] => list.map((z, k) => [first + k, z]);
/** The water zones this one opens into. */
export const waterLinks = (id: number): number[] => waterZone(id)?.links.map((p) => idOfProv.get(p)!) ?? [];

const named = (z: WaterZone, at: string) => (z.r !== undefined && rivers[z.r] ? `${rivers[z.r].name} at ${at}` : `${at || 'Unnamed'} river`);
/** What a river zone is called, by the name of the land it runs through. */
export const waterNameOf = (id: number, at: string): string => named(list[id - first], at);
/** Each river zone as a water province. `land` gives its province's name and ground. */
export function waterProvinces(land: (pid: number) => Province | undefined): Province[] {
  const [thin, wide] = REACH.widthKm;
  return list.map((z, k) => {
    const all = z.strips.reduce((a, b) => (b.pts.length > a.pts.length ? b : a));
    const mid = (all.pts.length >> 2) * 2;
    return {
      id: first + k, name: named(z, land(z.p)?.name ?? ''), nationId: '', color: REACH.waterColor,
      centroid: [all.pts[mid], all.pts[mid + 1]], isSea: true,
      data: { terrain: 'OCEAN', population: 0, economy: { gdp: 0, resourceOutput: 0 }, resources: {}, value: 0, area: Math.round(z.km * (thin + (wide - thin) * z.imp)) },
    } as Province;
  });
}
