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
export interface WaterZone { p: number; name: string; km: number; imp: number; links: number[]; strips: Strip[] }
export interface WaterFile { meta: { version: number; count: number }; zones: WaterZone[] }

/** Ids start after everything else on the map; kept small, map textures are indexed by id. */
let first = 0;
let list: WaterZone[] = [];
const idOfProv = new Map<number, number>();

export function setWaterZones(file: WaterFile | null, after: number) {
  list = file?.zones ?? [];
  first = after + 1;
  idOfProv.clear();
  list.forEach((z, k) => idOfProv.set(z.p, first + k));
}
export const isWaterZone = (id: number) => id >= first && id < first + list.length;
export const waterZone = (id: number): WaterZone | undefined => (isWaterZone(id) ? list[id - first] : undefined);
export const waterZoneOf = (pid: number): number | undefined => idOfProv.get(pid);
export const waterZoneCount = () => list.length;
export const allWaterZones = (): readonly [number, WaterZone][] => list.map((z, k) => [first + k, z]);
/** The water zones this one opens into. */
export const waterLinks = (id: number): number[] => waterZone(id)?.links.map((p) => idOfProv.get(p)!) ?? [];

/** Each river zone as a water province. `land` gives its province's name and ground. */
export function waterProvinces(land: (pid: number) => Province | undefined): Province[] {
  const [thin, wide] = REACH.widthKm;
  return list.map((z, k) => {
    const all = z.strips.reduce((a, b) => (b.pts.length > a.pts.length ? b : a));
    const mid = (all.pts.length >> 2) * 2;
    return {
      id: first + k, name: `${land(z.p)?.name ?? 'Unnamed'} river`, nationId: '', color: REACH.waterColor,
      centroid: [all.pts[mid], all.pts[mid + 1]], isSea: true,
      data: { terrain: 'OCEAN', population: 0, economy: { gdp: 0, resourceOutput: 0 }, resources: {}, value: 0, area: Math.round(z.km * (thin + (wide - thin) * z.imp)) },
    } as Province;
  });
}
