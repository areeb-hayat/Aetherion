/**
 * ============================================================================
 *  AETHERION — BUILDING ZONES  (P-042, docs/PROVINCES_AND_ZONES.md)
 * ============================================================================
 *  Every land province is cut into zones by scripts/etl/build-zones.mjs (the
 *  zone count table below is the same one, a check asserts they agree). One
 *  development stands on one zone; a zone has its own terrain and tags
 *  (coast / river / lake / frontier); the terrain and water rules of
 *  config/buildings are checked against the ZONE, not the province.
 */
import type { BuildingDef } from '@/config/buildings';

/** How many zones a province has (the owner's choice of 2026-12-24, about 55,000 in the world): two (three where `crowd` people live), one more past each of these sizes (km2) and each of these
 *  numbers of people, never fewer than one for each kind of deposit and one to spare. The baker (scripts/etl/build-zones.mjs) reads this very table. */
export const ZONE_COUNTS = { least: 2, crowd: 100_000, area: [1500, 6000, 20000, 60000, 200000], people: [1_000_000, 5_000_000], most: 9 } as const;
export const zoneCountFor = (km2: number, people = 0, deposits = 0): number => {
  const n = ZONE_COUNTS.least + ZONE_COUNTS.area.filter((a) => km2 >= a).length + ZONE_COUNTS.people.filter((p) => people >= p).length;
  return Math.min(ZONE_COUNTS.most, Math.max(n, people >= ZONE_COUNTS.crowd ? ZONE_COUNTS.least + 1 : 0, deposits + 1));
};
/** Of so many zones, how many may be towns: one always, two from five zones, three from nine. */
export const townsFor = (zones: number, deposits = 0): number => Math.max(1, Math.min(Math.ceil(zones / 4), zones - deposits));

/** A town's zone holds what belongs in a town, several together: the station, the hospital, the schools. None of them costs the province a zone. */
export const TOWN = {
  /** Places in a town by the people it has: four in a small one, two more each time it doubles from there, up to fourteen (docs/SPEC_DOMINATION.md 9.1). */
  room: (people: number): number => Math.min(14, Math.max(4, 4 + 2 * Math.floor(Math.log2(Math.max(1, people) / 250_000)))),
  kinds: ['Rail hub', 'City district', 'City skyline', 'Hospital', 'Police station', 'Central bank', 'Cyber command',
    'School', 'Market', 'Fire and rescue station', 'Civil shelters', 'Courthouse', 'Waterworks', 'Metro', 'Housing blocks', 'Broadcast centre', 'Foreign institute', 'City garrison', 'Command bunker', 'Technical college',
    'Stock exchange', 'Customs house', 'Medicine laboratory', 'Sports park', 'Intelligence office', 'Recruiting office', 'Arms design bureau', 'Memorial', 'Monument'] as readonly string[],
  /** What a town by the sea takes too, when no other shore is free: a shipyard belongs to a harbour, on whatever ground the harbour stands (owner's playtest, 2026-12-27: 60 of 87 navies had nowhere to build a ship). */
  shore: ['Naval shipyard'] as readonly string[],
};

/** zone id = province id * ZONE_SHIFT + k */
export const ZONE_SHIFT = 16;
export const zoneProvince = (zid: number): number => Math.floor(zid / ZONE_SHIFT);

export type ZoneTag = 'coast' | 'river' | 'lake' | 'water' | 'frontier' | 'urban';

/** A lake is made of whole zones (tag 'water', scripts/art/build-lakes.mjs): one at least `share` under water. No land unit stands on it or crosses it;
 *  only `builds` can be raised there, and `looks` says what they are drawn as on water. */
export const LAKES = {
  share: 0.5,
  builds: ['Oil field', 'Gas works', 'Fishing harbour', 'Wind farm'] as readonly string[],
  looks: { 'Oil field': 'Offshore rig', 'Gas works': 'Offshore rig', 'Wind farm': 'Offshore wind farm' } as Record<string, string>,
};

/** Plain kinds that need water on their own zone, beyond what BUILDINGS say (legacy and slot kinds). */
export const ZONE_WATER: Record<string, 'coast' | 'river' | 'water'> = {
  Port: 'coast', 'Naval base': 'coast', 'Fishing harbour': 'coast', 'River port': 'river',
};

/** What a kind needs of its zone's water tags, or undefined. */
export const waterNeed = (kind: string, def?: BuildingDef): 'coast' | 'river' | 'water' | undefined => def?.water ?? ZONE_WATER[kind];

/** Drawing size follows the zone's fitting circle, clamped (Equal-Earth units; ~1 unit = 6,371 km). */
export const ZONE_DRAW = { minRadius: 0.0012, maxRadius: 0.006, fill: 0.8 };

/** Settlement stages by people on the zone. */
export const SETTLEMENT = [
  { id: 'empty', from: 0 },
  { id: 'village', from: 500 },
  { id: 'town', from: 20_000 },
  { id: 'city', from: 200_000 },
] as const;
/** Developed zones draw people this many times as strongly as empty ones ("people settle developed zones first"). */
export const SETTLE_PULL = 1.5;

/** Economic zones: developed zones that touch, across provinces (and the two ends of a road or rail link). */
export const ECONOMIC = {
  /** Smallest cluster that counts. */
  minZones: 3,
  /** The growth boost (log points a year, years) a new cluster earns its nation. */
  beltBoost: 0.01, beltYears: 3, /** The full lift comes when its provinces hold this part of the people, turned over (8: an eighth). */ beltWeight: 8,
  /** Per zone beyond the second: output/trade/research share added, and the cap. */
  perZone: 0.02,
  cap: 0.2,
  /** Pollution points per zone beyond the second (a big cluster is a dirty one). */
  pollutionPerZone: 0.8,
  /** How much more a cluster is worth as a war target, per zone beyond the second. */
  targetPerZone: 0.1,
};
