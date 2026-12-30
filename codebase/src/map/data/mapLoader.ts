/** Loads the vector-map binaries + metadata the ETL produced. */
import { setPeoples, type PeoplesFile } from '@/sim/peoples';
import { setAdjacency, setSeaAdjacency } from '@/sim/graph';
import { setWaterZones, waterProvinces, type WaterFile } from '@/sim/waterZones';
import { setReaches, allReaches, type ReachFile } from '@/sim/reaches';
import { setDamPlaces, type DamPlace } from '@/sim/dams';
import { setZones, setCities, setTowns, type ZoneFile } from '@/sim/zones';
import { setTerrainFeatures } from '@/sim/terrain';
import type { WorldData } from '@/types';
import { DATA } from '@/config/gameConfig';
import { SAVES } from '@/config/ui';

export interface City {
  name: string;
  x: number;
  y: number;
  pop: number;
  cap: number; // 1 = national capital
  rank: number; // scalerank (lower = larger)
  province: number; // owning province id (0 = unassigned)
}

export interface MapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface FlatMapData {
  world: WorldData;
  fill: Float32Array; // [x,y, ...] polygon vertices (indexed)
  fillId: Float32Array; // province id per fill vertex
  fillIdx: Uint32Array; // triangle indices into fill
  fillBk: Float32Array; // backstop fill (dissolved nation, plugs district gaps)
  fillBkId: Float32Array; // representative province id per backstop vertex
  fillBkIdx: Uint32Array; // backstop triangle indices
  bordersInternal: Float32Array; // district↔district (drawn muted)
  bordersInternalCol: Float32Array; // darkened nation colour per internal vertex
  bordersIntl: Float32Array; // national outlines (drawn prominent)
  /** River polylines with importance grade: [nPts, imp, x0,y0, ...] repeated. */
  rivers: Float32Array;
  lakes: Float32Array;
  lakesIdx: Uint32Array;
  seaFill: Float32Array; // sea-province vertices (x,y)
  seaId: Float32Array; // province id per sea vertex
  seaIdx: Uint32Array; // sea triangle indices
  seaBorders: Float32Array; // maritime border segments
  cities: City[];
  bounds: MapBounds;
}

async function bin(url: string): Promise<Float32Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}. Run \`pnpm etl\`.`);
  return new Float32Array(await res.arrayBuffer());
}
async function binU32(url: string): Promise<Uint32Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}. Run \`pnpm etl\`.`);
  return new Uint32Array(await res.arrayBuffer());
}
async function binOpt(url: string): Promise<Float32Array> {
  const res = await fetch(url);
  if (!res.ok) return new Float32Array(0);
  return new Float32Array(await res.arrayBuffer());
}
async function binU32Opt(url: string): Promise<Uint32Array> {
  const res = await fetch(url);
  if (!res.ok) return new Uint32Array(0);
  return new Uint32Array(await res.arrayBuffer());
}
async function bufOpt(url: string): Promise<ArrayBuffer | null> {
  const res = await fetch(url);
  return res.ok ? res.arrayBuffer() : null;
}
async function json<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}. Run \`pnpm etl\`.`);
  return res.json() as Promise<T>;
}

let inflight: Promise<FlatMapData> | null = null;

/** One load at a time: React StrictMode (dev) mounts the map twice, which would fetch the
 *  whole data set twice in parallel. Cleared once settled, because the scene mutates the
 *  buffers (see sphere.ts), so a later mount must load its own copy. */
export function loadFlatMap(): Promise<FlatMapData> {
  return (inflight ??= loadOnce().finally(() => {
    inflight = null;
  }));
}

async function loadOnce(): Promise<FlatMapData> {
  const [world, map, cities, fill, fillId, fillIdx, fillBk, fillBkId, fillBkIdx, bordersInternal, bordersInternalCol, bordersIntl, rivers, lakes, lakesIdx, seaFill, seaId, seaIdx, seaBorders, adjacency, seaAdjacency, terrainProv, terrainEdge] =
    await Promise.all([
      json<WorldData>(DATA.world),
      json<{ bounds: MapBounds }>(DATA.map.meta),
      json<City[]>(DATA.map.cities),
      bin(DATA.map.fill),
      bin(DATA.map.fillId),
      binU32(DATA.map.fillIdx),
      // Backstop is optional (built by the updated etl:build) — tolerate absence.
      binOpt(DATA.map.fillBk),
      binOpt(DATA.map.fillBkId),
      binU32Opt(DATA.map.fillBkIdx),
      bin(DATA.map.bordersInternal),
      binOpt(DATA.map.bordersInternalCol),
      bin(DATA.map.bordersIntl),
      // laid along the zone borders (etl:zones)
      bin(DATA.map.rivers),
      bin(DATA.map.lakes),
      binU32(DATA.map.lakesIdx),
      // Sea provinces are optional (built by `pnpm etl:sea`) — tolerate absence.
      binOpt(DATA.map.seaFill),
      binOpt(DATA.map.seaId),
      binU32Opt(DATA.map.seaIdx),
      binOpt(DATA.map.seaBorders),
      // The province graph (WAR_MODEL.md) — optional, built by `pnpm etl:adj`.
      binU32Opt(DATA.map.adjacency),
      binU32Opt(DATA.map.seaAdjacency),
      bufOpt(DATA.map.terrainProv),
      bufOpt(DATA.map.terrainEdge),
    ]);
  // The province ids saves refer to are positions in THIS build of the map: data from
  // another ETL generation (the 49k-district map, say) must not silently pair with a
  // campaign made against a different one.
  if (world.meta.dataVersion !== SAVES.dataVersion)
    throw new Error(`World data is version ${world.meta.dataVersion ?? 'unversioned'}, the game expects ${SAVES.dataVersion}. Run pnpm etl.`);
  setAdjacency(adjacency);
  setSeaAdjacency(seaAdjacency);
  setTerrainFeatures(terrainProv, terrainEdge);
  // Navigable rivers (optional, like the other sim layers).
  setReaches(await json<ReachFile>('/data/map/reaches.json').catch(() => null));
  const water = await json<WaterFile>('/data/map/river_zones.json').catch(() => null);
  setWaterZones(water, Math.max(...world.provinces.map((p) => p.id), ...allReaches().map((r) => r.id)));
  const byProvince = new Map(world.provinces.map((p) => [p.id, p]));
  world.provinces.push(...waterProvinces((id) => byProvince.get(id)));
  // Building zones: without them the rules fall back to whole provinces.
  const zones = await Promise.all([json<ZoneFile>('/data/map/zones.json'), bufOpt('/data/map/zones_poly.bin')]).catch(() => null);
  setZones(zones?.[0] ?? null, zones?.[1] as ArrayBuffer | undefined);
  setCities(cities);
  setTowns(await json<[number, string, number][]>('/data/map/towns.json').catch(() => []));
  setPeoples(await json<PeoplesFile>('/data/map/peoples.json').catch(() => null), Math.max(...world.provinces.map((p) => p.id)));
  setDamPlaces(((await json<{ sites: DamPlace[] }>('/data/map/dams.json').catch(() => null)) ?? { sites: [] }).sites);

  return {
    world,
    fill,
    fillId,
    fillIdx,
    fillBk,
    fillBkId,
    fillBkIdx,
    bordersInternal,
    bordersInternalCol,
    bordersIntl,
    rivers,
    lakes,
    lakesIdx,
    seaFill,
    seaId,
    seaIdx,
    seaBorders,
    cities,
    bounds: map.bounds,
  };
}
