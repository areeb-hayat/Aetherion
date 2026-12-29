/**
 * Where a dam can stand, and what is under water because of one (docs/SPEC_DOMINATION.md 8.5). A leaf: the rules of the ground, the map and the grid all read it; store/dams is the only one who writes.
 * The places are worked out once from the real rivers and heights (scripts/etl/build-dams.mjs) and are the same in every campaign.
 */
export interface DamPlace {
  id: number; name: string; river: string; /** The zone the wall stands on. */ wall: number; /** The zones that go under, the one at the wall first. */ basin: number[];
  /** The zones the flood runs through if the wall goes, nearest first. */ down: number[]; gw: number; /** Where on the flat map the wall crosses the river, and which way the river runs there. */ at: [number, number]; to: number; /** One of the great dams of the real world: it stands on the first day. */ real?: 1;
}
let places: readonly DamPlace[] = [], byWall = new Map<number, DamPlace>(), byBasin = new Map<number, DamPlace>(), byId = new Map<number, DamPlace>();
export function setDamPlaces(list: readonly DamPlace[]): void { places = list; byWall = new Map(list.map((d) => [d.wall, d])); byBasin = new Map(list.flatMap((d) => d.basin.map((z) => [z, d]))); byId = new Map(list.map((d) => [d.id, d])); }
export const damPlaces = (): readonly DamPlace[] => places;
export const damPlace = (id: number): DamPlace | undefined => byId.get(id);
export const damAtWall = (zone: number): DamPlace | undefined => byWall.get(zone);
export const damOfBasin = (zone: number): DamPlace | undefined => byBasin.get(zone);

/** What stands as it stands now. `mud`: ground a lake has left, and the hour it can be worked again. `homes`: new villages for those who had to move. `full`: how much of its lake a wall holds, 0 to 1. */
export interface Waters { flooded: ReadonlySet<number>; mud: ReadonlyMap<number, number>; homes: ReadonlyMap<number, number>; full: ReadonlyMap<number, number>; anger: ReadonlyMap<number, number> }
const DRY: Waters = { flooded: new Set(), mud: new Map(), homes: new Map(), full: new Map(), anger: new Map() };
let now = DRY, rev = 1;
export function publishWaters(w: Waters | null): void { now = w ?? DRY; rev++; }
/** Goes up whenever water rises or falls anywhere: whoever keeps something that depends on it keeps this with it. */
export const watersRev = (): number => rev;
export const isFlooded = (zone: number): boolean => now.flooded.has(zone);
export const floodedZones = (): ReadonlySet<number> => now.flooded;
export const mudUntil = (zone: number): number => now.mud.get(zone) ?? 0;
export const homesOn = (zone: number): number => now.homes.get(zone) ?? 0;
export const homeZones = (): ReadonlyMap<number, number> => now.homes;
export const lakeShare = (wall: number): number => now.full.get(wall) ?? 0;
/** What is still held against us by those who were moved into poor homes. */
export const movedAnger = (pid: number): number => now.anger.get(pid) ?? 0;

/** What the buildings ask of the dams, and tell them (store/dams fills it in). `striker`: who is dealing the blow at this moment. */
export const damWork = {
  whyNot: (_zone: number): string | null => null,
  /** Places of a country where a dam could stand and none does. */ free: (_nation: string): DamPlace[] => [],
  begun: (_site: string, _zone: number, _nation: string): void => {},
  /** The wall is gone. */ fell: (_zone: number, _hour: number): void => {},
  /** The first day of a campaign: the great real ones. */ first: (): void => {},
  striker: null as string | null,
};
/** Whatever is broken inside is laid at this country's door. */
export function struckBy<T>(nation: string | null, run: () => T): T { const was = damWork.striker; damWork.striker = nation; try { return run(); } finally { damWork.striker = was; } }
