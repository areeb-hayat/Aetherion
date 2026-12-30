/** The seasons (docs/SPEC_DOMINATION.md 14C.1): how cold it is where and when, what lies under snow, what the fields give and what keeps us warm. One table for the rules and for the map's shader. */
import type { TerrainId } from '@/config/terrain';

/** The warmth of the air at sea level, in degrees: by how far from the equator, and by the day of the year. */
export const WARMTH = {
  equator: 28, perLat2: 0.0085, swing: 0.3,
  /** The coldest day of the northern year. */
  coldest: 20,
  /** The west of Europe lies by a warm sea: degrees more, and how much milder its summer and winter are. */
  gulf: { west: -26, east: 19, south: 42, north: 68, more: 6, calm: 0.55 },
} as const;
/** How much colder each kind of land is than the plain beside it, for its height. */
export const COLDER: Partial<Record<TerrainId, number>> = { HILLS: 3, HIGHLANDS: 8, MOUNTAINS: 14, ALPINE: 32, TUNDRA: 5, TAIGA: 3, POLAR: 30 };
export const SNOW = {
  /** Snow begins to lie at this warmth, and covers everything at that. */
  from: 1, full: -5,
  /** Dry land has little of it. */
  dry: { DESERT: 0.35, STEPPE: 0.75 } as Partial<Record<TerrainId, number>>,
  /** A march into land wholly under snow takes so much longer: by the ground. A road or railway that is cleared takes most of it away again; mountain troops feel little of it. */
  march: { HIGHLANDS: 1, MOUNTAINS: 1.4, ALPINE: 1.6, HILLS: 0.6 } as Partial<Record<TerrainId, number>>, plain: 0.35, cleared: 0.25, climbers: 0.3,
  /** Attackers over snow lose so much of their fire: in the heights, and on the plain. */
  fire: { high: 0.35, plain: 0.1 },
  /** What an army abroad takes more of in full snow. */
  supply: 0.6,
  /** From how much snow on a unit without supplies freezes. */
  bleeds: 0.3,
} as const;
/** What the farms give: at the best time so much more than in the middle, half a year later so much less. The year's sum stays the same. Nothing of it near the equator, all of it from `full` degrees on. */
export const HARVEST = { swing: 0.34, best: 250, from: 12, full: 38, /** A campaign opens in winter: the barns of the north still hold what is missing until summer. */ barns: 0.85 } as const;
/** Fuel for warmth, and Power for cool air: the same, over the year. */
export const COMFORT = { warm: { from: 24, full: 58, swing: 0.28 }, cool: { from: 45, full: 15, swing: 0.05, best: 200 } } as const;
/** Harbours and seas freeze where it is colder than `from`, north or south of `lat`: ships crawl behind the ice-breaker. */
export const ICE = { from: -12, lat: 50, speed: 0.35 };
