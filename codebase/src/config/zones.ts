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

/** Province area (km2, upper bound) -> zones. Above the last: 10 + 1 per 100,000 km2, at most 12. */
export const ZONE_COUNTS: readonly (readonly [number, number])[] = [[500, 3], [2000, 4], [10000, 6], [50000, 8]];
export const ZONE_MAX = 12;
export const zoneCountFor = (km2: number): number => {
  for (const [lim, n] of ZONE_COUNTS) if (km2 < lim) return n;
  return Math.min(ZONE_MAX, 10 + Math.floor((km2 - 50000) / 100000));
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
