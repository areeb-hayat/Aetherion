/**
 * Map art, per theme — the "Calm Brutal" look for the world map (docs/DESIGN.md
 * §4, FLAGS_AND_FX_SPEC §2-3). Flat, muted fills; sea one quiet tone; stamps
 * outlined in ink. Same shapes in both themes, only the tints change.
 * Water, borders, backdrop and political fills are `mapTheme` in config/tokens.ts;
 * this file is the ART: terrain ground colours, stamps, ground detail, hillshade.
 * Every colour the map art uses lives here; nothing in `src/map/art` hard-codes one.
 */
import type { ThemeName } from '@/config/tokens';

/** Ground colour per terrain, day. Night is derived (`nightOf`) so the two stay in step. */
const DAY_TERRAIN: Record<string, string> = {
  GRASSLAND: '#a9b383', PLAINS: '#b4b585', STEPPE: '#c4b887', SAVANNA: '#bbb27b',
  DESERT: '#dccaa0', DESERT_YELLOW: '#dccaa0', DESERT_RED: '#cfa07a', FOREST: '#82936a', RAINFOREST: '#708b64', TAIGA: '#80907e',
  TUNDRA: '#bcc0b0', POLAR: '#e8eae4', SWAMP: '#84906f', WETLAND: '#93a389',
  MANGROVE: '#82987f', MOUNTAINS: '#aaa293', HIGHLANDS: '#b2a888', HILLS: '#a7aa80',
  ALPINE: '#d4d4cc', OCEAN: '#a9c0c4',
};

/** Night ground: same hue, much lower value, a touch greyer. */
function nightOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const l = 0.299 * ch[0] + 0.587 * ch[1] + 0.114 * ch[2];
  const out = ch.map((c) => Math.round((l + (c - l) * 0.8) * 0.34));
  return '#' + out.map((c) => c.toString(16).padStart(2, '0')).join('');
}

export interface MapTheme {
  terrain: Record<string, string>;
  /** Stamp outline (the 2px token outline of the design language). */
  ink: string;
  /** Multiplier on stamp colour (night stamps sit lower so they never outshine tokens). */
  stampLevel: number;
  /** How much of each stamp's own colour survives (rest goes to its grey). */
  stampChroma: number;
  /** Ground detail texture strength. */
  groundDetail: number;
  /** Hillshade: higher ambient = a flatter, calmer relief. */
  reliefAmbient: number;
  /** Painted tile art (map/art/TileArtLayer). */
  tile: TileTheme;
}

/** How the painted tiles are pulled toward the Calm Brutal palette. */
export interface TileTheme {
  /** Multiplier on tile brightness (night sits low so it never outshines tokens). */
  level: number;
  /** Share of the painted colour kept (the rest goes to the tile's own grey). */
  chroma: number;
  /** Wasteland: brightness, colour kept, and the scorch tint multiplied over it. */
  wasteLevel: number;
  wasteChroma: number;
  wasteTint: string;
  /** Shore strips: sand and shallow-water tones, and how strongly they show. */
  shoreSand: string;
  shoreWater: string;
  shoreAlpha: number;
  /** Share of the art kept over a hovered or selected province, so the wash shows through. */
  washThrough: number;
}

const nightTerrain = Object.fromEntries(Object.entries(DAY_TERRAIN).map(([k, v]) => [k, nightOf(v)]));

export const MAP_THEMES: Record<ThemeName, MapTheme> = {
  day: {
    terrain: DAY_TERRAIN,
    ink: '#2b2622',
    stampLevel: 0.97,
    stampChroma: 0.42,
    groundDetail: 0.1,
    reliefAmbient: 0.78,
    tile: { level: 1.0, chroma: 0.8, wasteLevel: 0.82, wasteChroma: 0.3, wasteTint: '#9a8c82', shoreSand: '#e3d8bc', shoreWater: '#b9ced2', shoreAlpha: 0.7, washThrough: 0.5 },
  },
  night: {
    terrain: nightTerrain,
    ink: '#050505',
    stampLevel: 0.5,
    stampChroma: 0.4,
    groundDetail: 0.13,
    reliefAmbient: 0.7,
    tile: { level: 0.55, chroma: 0.7, wasteLevel: 0.4, wasteChroma: 0.25, wasteTint: '#8a7a70', shoreSand: '#6b6555', shoreWater: '#1e3340', shoreAlpha: 0.85, washThrough: 0.5 },
  },
};

/** Map art knobs. Counts are for the 'full' tier; 'light' scales them down. */
export const MAP_ART = {
  /** Stamps appear once the camera is below this altitude and are full size by `full`. */
  reveal: { start: 0.5, full: 0.26 },
  /** Ground detail texture follows the same ladder, slightly earlier. */
  groundReveal: { start: 0.55, full: 0.3 },
  /** World size of a stamp = clamp(k · √province-area, min, max), in globe units. */
  size: { k: 0.14, min: 0.0017, max: 0.004 },
  /** Fraction of a province that stamps may cover (≈ coverage × area / stamp²). */
  coverage: 0.2,
  /** Hard cap on stamps in one province. */
  perProvinceMax: 60,
  /** Keep-out disc around the province centroid, as a fraction of √area (tokens + labels live there). */
  centreClear: 0.2,
  /** Gap kept between a stamp and any border or other stamp, as a fraction of stamp width. */
  margin: 0.55,
  /** Tiers: share of stamps kept, and whether the ground texture is drawn. */
  tiers: {
    full: { share: 1, ground: true, maxStamps: 420_000 },
    light: { share: 0.35, ground: false, maxStamps: 150_000 },
    off: { share: 0, ground: false, maxStamps: 0 },
  },
  /** Milliseconds per slice spent planting stamps while the field is built in the background. */
  buildMsPerFrame: 8,
  /** Ground texture repeats across the world's width. */
  groundRepeat: 380,
} as const;
export type MapArtTier = keyof typeof MAP_ART.tiers;
