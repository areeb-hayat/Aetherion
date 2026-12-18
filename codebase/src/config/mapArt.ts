/**
 * Tile map art — every tunable in one place. NO imports, so the build script
 * (scripts/art/build-tile-art.mjs) loads this file directly.
 *
 * The art is a baked layout of painted tile pieces (the licensed pack in
 * public/assets/tiles, see SOURCE.md) clipped to each province polygon. The layout
 * is decided ONCE at build time with a seeded RNG; the runtime only draws it.
 * Tiles are named by file stem without the trailing "00" (see TILE_FILES).
 */

/** Terrain class → what its provinces are painted with. Weights need not sum to 1. */
/**
 * Terrain LADDERS: each is an ordered run of tiles from low and flat to high and rugged, chosen so that
 * neighbours on a ladder always sit well together (grass → scrub → hills → woodland → highlands → rock → snow).
 * A province walks its ladder: its own class is the middle (the dominant 55-70%), the rungs either side are
 * its secondary and tertiary terrains. Pieces never jump more than one rung from a neighbour, so there is
 * never grass beside snow.
 */
export const LADDERS: Record<string, string[]> = {
  temperate: ['plains', 'scrubland', 'hills', 'woodlands', 'highlands', 'mountain', 'mountainSnow'],
  wooded: ['plains', 'woodlands', 'forestBroadleaf', 'forestPine', 'highlands', 'mountain'],
  savanna: ['tropicalPlains', 'scrubland', 'woodlands', 'hills', 'highlands'],
  arid: ['desertDunes', 'desertRedDirt', 'desertYellowCactiForest', 'scrubland', 'desertYellowHills', 'hills', 'highlands', 'desertRedMountains'],
  tropical: ['tropicalPlains', 'jungle', 'woodlands', 'hills', 'highlands', 'mountain'],
  rain: ['swamp', 'jungle', 'woodlands', 'hills', 'highlands', 'mountain'],
  cold: ['dirtCold', 'plainsColdSnowTransition', 'forestPine', 'forestPineSnowCovered', 'mountain', 'mountainSnow'],
  polar: ['snowField', 'plainsColdSnowTransition', 'forestPineSnowCovered', 'mountainSnow'],
  wet: ['plains', 'wetlands', 'marsh', 'bog', 'swamp'],
  mangrove: ['sandPalms', 'wetlands', 'swamp', 'jungle'],
};

export interface TerrainRecipe {
  /** Which ladder the class walks, the rung (fractional) that is its own terrain, and how many rungs the mix spans. */
  ladder: string;
  at: number;
  width: number;
  /** 'ridge' lays the high rungs in ranges along a seeded direction (mountains); default is soft clumps. */
  mode?: 'noise' | 'ridge';
  /** Extra small objects dropped on a piece: [tile, chance per piece, size vs piece]. */
  extras?: Array<[string, number, number]>;
}

export const RECIPES: Record<string, TerrainRecipe> = {
  GRASSLAND: { ladder: 'temperate', at: 0.8, width: 3.4, extras: [['field', 0.4, 0.34]] },
  STEPPE: { ladder: 'temperate', at: 1, width: 3, extras: [['field', 0.25, 0.34]] },
  SAVANNA: { ladder: 'savanna', at: 0.8, width: 3, extras: [['field', 0.2, 0.34]] },
  DESERT: { ladder: 'arid', at: 1.2, width: 3.2 },
  HILLS: { ladder: 'temperate', at: 2, width: 3.2 },
  HIGHLANDS: { ladder: 'temperate', at: 3.6, width: 3, mode: 'ridge' },
  MOUNTAINS: { ladder: 'temperate', at: 4.6, width: 3.4, mode: 'ridge' },
  ALPINE: { ladder: 'temperate', at: 5.2, width: 3, mode: 'ridge' },
  FOREST: { ladder: 'wooded', at: 2, width: 3.2 },
  TAIGA: { ladder: 'cold', at: 2.2, width: 3 },
  TUNDRA: { ladder: 'cold', at: 0.8, width: 3 },
  POLAR: { ladder: 'polar', at: 1, width: 2.6 },
  RAINFOREST: { ladder: 'rain', at: 1, width: 3 },
  MANGROVE: { ladder: 'mangrove', at: 1.5, width: 2.6 },
  SWAMP: { ladder: 'wet', at: 3, width: 3 },
  WETLAND: { ladder: 'wet', at: 1.5, width: 3 },
};

/** Farm patchwork: plains pieces near a river (within this projected distance, rivers of at least this importance) are favoured as farmland. */
export const FARM = { riverNear: 0.01, riverMinImp: 0.15, chance: 0.55 };

/** Tall tiles: their painted relief reaches above the surface square. */
export const TALL_TILES = new Set([
  'mountain', 'mountainSnow', 'desertRedMountains', 'desertYellowMesaLarge', 'volcanoActive', 'forestPine',
  'forestPineSnowCovered', 'swamp', 'desertRedForest', 'desertYellowCactiForest', 'jungle', 'forestBroadleaf',
]);

/** What a piece becomes when its province is a wasteland (after a nuke / heavy fallout). */
export const WASTE = {
  ground: [['ashPlains', 0.45], ['forestBurnedDirt', 0.3], ['lavaField', 0.25]] as Array<[string, number]>,
  tall: [['lavaField', 0.4], ['forestBurnedDirt', 0.4], ['ashPlains', 0.2]] as Array<[string, number]>,
  forest: [['forestBurnedDirt', 0.7], ['ashPlains', 0.3]] as Array<[string, number]>,
  /** Dead trees dropped on wasteland pieces: [chance per piece, size vs piece]. */
  burnedTree: [0.9, 0.2] as [number, number],
};

/** Terrain tiles whose wasteland twin is the forest one. */
export const FOREST_TILES = new Set([
  'woodlands', 'forestBroadleaf', 'forestPine', 'forestPineSnowCovered', 'forestForester', 'jungle', 'swamp',
]);

/** Volcanoes: [lng, lat] degrees. The province holding each gets a volcano piece. */
export const VOLCANOES: Array<[number, number, string]> = [
  [138.73, 35.36, 'Fuji'], [14.99, 37.75, 'Etna'], [14.43, 40.82, 'Vesuvius'], [-155.29, 19.42, 'Kilauea'],
  [-19.62, 63.98, 'Hekla'], [-98.62, 19.02, 'Popocatepetl'], [105.42, -6.1, 'Krakatau'], [110.44, -7.54, 'Merapi'],
  [37.36, -3.07, 'Kilimanjaro'], [-78.44, -0.68, 'Cotopaxi'], [-71.94, -39.42, 'Villarrica'], [160.64, 56.06, 'Klyuchevskaya'],
  [120.35, 14.0, 'Taal'], [124.0, 12.67, 'Mayon'], [-122.18, 46.2, 'St Helens'], [-122.2, 46.85, 'Rainier'],
  [44.3, 39.7, 'Ararat'], [-16.64, 28.27, 'Teide'], [15.21, 38.79, 'Stromboli'], [-67.9, -18.1, 'Sajama'],
  [177.2, -39.16, 'Ruapehu'], [175.63, -39.28, 'Tongariro'], [29.25, -1.51, 'Nyiragongo'], [9.17, 4.2, 'Cameroon'],
  [130.66, 31.58, 'Sakurajima'], [-61.18, 13.33, 'Soufriere'], [-90.88, 14.47, 'Fuego'], [-86.7, 12.5, 'Momotombo'],
  [-155.6, 19.47, 'Mauna Loa'], [-153.43, 60.03, 'Redoubt'], [168.12, -17.45, 'Yasur'], [145.04, -5.2, 'Rabaul'],
];

/** Tunables of the baked layout. Changing any of these means re-running the build. */
export const LAYOUT = {
  /** Same bake twice gives the same bytes: the only randomness is this seed, mixed with each province's geometry. */
  seed: 0x7a11e5,
  /** Width of a standard piece (projected units). Small provinces use smaller pieces (see minScale). */
  piece: 0.0052,
  /** Piece-size variation (+-) and the smallest scale a small province may shrink its pieces to. */
  scaleJitter: 0.15,
  minScale: 0.55,
  /** Provinces below this many pieces' worth of area start shrinking their pieces. */
  fullSizeAt: 30,
  /** Poisson-disc spacing between piece centres, as a fraction of the piece width: below 1 pieces overlap and cover the land. */
  spacing: { flat: 0.8, tall: 0.75 },
  /** Half-width (map units) of the corridor around every river that props keep clear of. */
  riverClear: 0.004,
  /** Ground edge feathering, as a share of the piece width. Latitude beyond which temperate / wooded provinces turn to the cold ladder (degrees). */
  feather: 0.17,
  coldLat: 62,
  /** How far (share) a piece's colour is pulled toward the mean of its neighbours', and the radius it looks at (projected units). */
  toneLerp: 0.45,
  toneRadius: 0.013,
  /** Soft noise: wavelength of the clump field and of the mountain ridges (projected units). */
  clump: 0.014,
  ridge: 0.019,
  /** A piece may hang this far (fraction of its width) over the province edge. */
  rim: 0.22,
  /** Chunk edge (projected units): instances are grouped per chunk so the GPU can skip what it cannot see. */
  chunk: 0.15,
  /** A province whose whole outline is coast, smaller than this (projected area), is an isle. */
  isleMaxArea: 0.0009,
  /** Coast ribbons: width of the band, length of one painted tile along the coast, sample spacing, smallest lake ring. */
  shore: { width: 0.0011, tile: 0.0052, sample: 0.0009, minRing: 0.01 },
  /** Atlas cell scale (1 = the tiles at their full painted resolution). */
  atlasScale: 1,
};

/** Runtime. */
export const ART = {
  /** Art fades in below this camera altitude and is fully drawn by `full` (globe radii). */
  reveal: { start: 0.55, full: 0.3 },
  /** Far LOD: share of instances drawn at the start of the reveal, rising to all of them by `full`. */
  farKeep: 0.3,
  /** Per-province crossfade between the normal and wasteland pictures, in real seconds. */
  wasteFadeSec: 2.4,
  /** A province counts as a wasteland once its fallout unrest reaches this share of STRATEGIC. */
  wasteFromUnrest: 0.35,
  /** Tiers: share of pieces kept per chunk (light drops pieces), and whether it is drawn. */
  tiers: { full: { on: true }, light: { on: true }, off: { on: false } },
  /** Art sits this far above the fill (globe radii): under borders, rivers and lakes. */
  radius: 1.00065,
  shoreRadius: 1.00066,
};

/**
 * v4 — painted splat ground. Each material is the interior of one pack tile, made seamless and put
 * in a texture array; a baked weight map says how much of each lies under every point of the globe.
 */
export const GROUND_MATERIALS = [
  'plains', // 0  G grass
  'scrubland', // 1  S dry grass and scrub
  'dirtCold', // 2  D dirt
  'desertDunes', // 3  N sand
  'forestBroadleaf', // 4  F forest canopy
  'highlands', // 5  H green rock hills
  'mountain', // 6  M bare rock and snow streaks
  'snowField', // 7  W snow
  'marsh', // 8  B marsh
  'desertRedDirt', // 9  R red desert
  'jungle', // 10 J jungle
  'plainsColdSnowTransition', // 11 T tundra
  'ashPlains', // 12 A ash (wasteland)
] as const;
const [G, S, D, N, F, H, M, W, B, R, J, T] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const MAT = { G, S, D, N, F, H, M, W, B, R, J, T, A: 12 };

export interface GroundClass {
  /** Materials from low and flat to high and rugged; the class's own is ladder[round(at)]. */
  ladder: number[];
  at: number;
  /** How many rungs the mix may stray from its own (the rest of the province steps along the ladder). */
  reach: number;
  /** Share of the province under forest canopy (0 for classes that are not woodland). */
  forest: number;
}
export const GROUND_CLASSES: Record<string, GroundClass> = {
  GRASSLAND: { ladder: [G, S, H, M], at: 0, reach: 1.6, forest: 0.14 },
  STEPPE: { ladder: [G, S, D, H], at: 1, reach: 1.5, forest: 0.03 },
  SAVANNA: { ladder: [G, S, D, H], at: 1, reach: 1.5, forest: 0.08 },
  DESERT: { ladder: [S, N, D, H, M], at: 1, reach: 1.6, forest: 0 },
  HILLS: { ladder: [G, H, M, W], at: 1, reach: 1.5, forest: 0.18 },
  HIGHLANDS: { ladder: [G, H, M, W], at: 1, reach: 1.7, forest: 0.1 },
  MOUNTAINS: { ladder: [H, M, W], at: 1, reach: 1.6, forest: 0.04 },
  ALPINE: { ladder: [H, M, W], at: 2, reach: 1.6, forest: 0 },
  FOREST: { ladder: [G, F, H, M], at: 1, reach: 1.4, forest: 0 },
  TAIGA: { ladder: [T, F, H, M], at: 1, reach: 1.4, forest: 0 },
  TUNDRA: { ladder: [D, T, W], at: 1, reach: 1.4, forest: 0.02 },
  POLAR: { ladder: [T, W], at: 1, reach: 1, forest: 0 },
  RAINFOREST: { ladder: [B, J, H], at: 1, reach: 1.3, forest: 0 },
  MANGROVE: { ladder: [B, J], at: 0, reach: 1, forest: 0 },
  SWAMP: { ladder: [J, B], at: 1, reach: 1, forest: 0 },
  WETLAND: { ladder: [G, B], at: 1, reach: 1, forest: 0 },
};
/** The material that must dominate a province of each class (the check reads this too). */
export function groundHome(cls: string): number | undefined {
  const c = GROUND_CLASSES[cls];
  if (!c) return undefined;
  if (c.forest === 0 || cls === 'FOREST' || cls === 'TAIGA') return c.ladder[Math.round(c.at)];
  return c.ladder[Math.round(c.at)];
}
export const GROUND = {
  /** Repeat length of one seamless swatch in projected map units. */
  period: 0.065,
  /** Size of each baked seamless swatch (px). One swatch picture spans `period` map units. */
  swatch: 672,
  /** Weight-map size (equirectangular). */
  w: 4096,
  h: 2048,
  /** Blur radius of the weights (px) so classes melt into each other across province borders. */
  blur: 2.5,
  /** Latitude (deg) where grass and scrub give way to tundra and dirt, and where snow takes low ground. */
  coldStart: 56,
  coldFull: 70,
  /** Light from the north-west, hillshade strength and valley darkening. */
  shade: 0.42,
  ao: 0.35,
  /** Hero props (peaks, trees, farms): OFF. The ground is the whole art; props and crisp detail fight the gameplay layer. No instanced prop draws at all when off. */
  props: false,
  /** The ground is a calm backdrop: colour strength (1 = as painted). */
  chroma: 1,
  /** 'painted' = the pack's own painted ground (default); 'classes' = flat posterised terrain colours. */
  style: 'painted' as 'painted' | 'classes',
  /** The flat posterised look still shows when the Terrain map type is selected. */
  classesOnTerrainOverlay: true,
  /** How far the painting is blended toward the paper tone (a faded print, not a blur). */
  paper: 0.42,
  /** Night ground is lifted by this factor so terrain still reads (deep blue-slate, not mud). */
  nightLift: 1.55,
  /** Painted strokes kept, 0 = flat material colour, 1 = as painted. */
  calm: 0.9,
  /** Flat tones per material: each step lightens or darkens the flat colour by this share. */
  tones: 0.07,
  /** Faint hatch / dot / tick mark contrast. */
  mark: 0.045,
  /** Ground fades out (political colours take over) between these camera altitudes. */
  reveal: { start: 0.85, full: 0.5 },
};

/** River water painted like the pack's own river tiles: a lighter centre, a mid blue-teal body and a thin ink edge. */
export const RIVER_WATER = {
  day: { core: '#8cc0d2', mid: '#5b98ba', edge: '#2f607c' },
  night: { core: '#5a98b8', mid: '#3f7aa0', edge: '#1d4260' },
} as const;

/**
 * THE MAP'S LOOK — one switch. 'contour': flat pastel country colours; zoomed in, the terrain rises as
 * thin stacked cut layers where the ground rises; nothing else is drawn on the land (map/art/ContourLayer, shapes baked by scripts/art/build-contours.mjs).
 * 'painted': the earlier tile art and painted ground, kept so this can be reverted here.
 * (Dev server only: `?map=painted` / `?map=contour` overrides it.)
 */
export const MAP_STYLE: 'contour' | 'painted' = 'contour';

export const CONTOUR = {
  // -- bake (re-run `pnpm etl:contours` after changing) --------------------
  grid: { w: 8192, h: 4096 },
  /** Gaussian sigma (cells) on the height map and on the finished step field. */
  smooth: 1.6,
  round: 1.0,
  /** How many steps high each terrain stands. Terrain not listed stays flat, so what is drawn always matches
   *  the terrain the movement rules use. */
  steps: { HILLS: 2.8, HIGHLANDS: 4, MOUNTAINS: 6.6, ALPINE: 7 } as Record<string, number>,
  /** Cells over which a province's relief comes down beside flat land or lower terrain. */
  fade: 4,
  /** A zone stands as high as `zoneLevel` x the mean step field under it (rounded): one level per zone, so a step is a union of whole
   *  zone polygons and every step edge lies on a zone border. */
  zoneLevel: 1,
  /** Where each step sits comes from the real height map only: how a cell stands among its neighbours
   *  (within this window, cells) and within its own province (share `ownShare`), so every province shows its
   *  own ground. `minRange` stops level ground being stretched into false hills. */
  local: 9,
  ownShare: 0.45,
  minRange: 0.025,
  /** Outlines: patches smaller than this (cells²) or thinner than this (area / outline length) are dropped;
   *  then Ramer-Douglas-Peucker tolerance (cells). No curve smoothing: straight runs, sharp turns. */
  minArea: 6,
  minWidth: 0.9,
  simplify: 0.7,

  // -- drawing -------------------------------------------------------------
  /** Camera altitude (globe radii): flat above `start`, steps and marks fully in by `full`. */
  reveal: { start: 0.55, full: 0.28 },
  /** Side face of a step, CSS px right and down. */
  side: [2, 3] as [number, number],
  sideShade: 0.81,
  /** A small cast shadow beyond each step's side face (flat, hard-edged): width in CSS px and how much darker the ground is, by theme. */
  shadow: { px: 4, day: 0.16, night: 0.24 },
  /** How much lighter each step is than the one below. */
  lift: 0.06,
  ink: 0.24,
  /** Day theme: country colours (none close to the water blue) and calmer cut steps. */
  countries: ['#eda091', '#f2bd7c', '#eddc75', '#c3da7e', '#97d095', '#85d1bb', '#aab0ea', '#c6a5e4', '#e3a2d6', '#f0a3b8', '#d3b08c', '#bcbc84', '#f4cfae'],
  day: { ink: 0.24, lift: 0.07, sideShade: 0.86 },
  /** Country colour → pastel: share of cream mixed in (sovereignty view / data overlays). */
  pastel: { sovereignty: 0.08, overlay: 0.12 },
  night: { level: 0.6, chroma: 1.35 },
  /** Rivers as angular paper strips. Widths are screen px from a tributary to a great river (grade curve
   *  `curve`), scaled by scaleAt/(altitude+0.1) within `scale`. A river off the headwater starts at
   *  `headWidth` of its width and reaches it after `taperKm`. `simplify` is the straight-run tolerance in
   *  cells; showMinor/showMajor are the altitudes below which each size appears. */
  river: {
    minImportance: 0.4, widthPx: [1.6, 7.5], curve: 1.3, bankPx: 0.9, scaleAt: 0.26, scale: [0.55, 1.6],
    headWidth: 0.3, taperKm: 220, simplify: 1.3, showMinor: 0.55, showMajor: 1.6,
  },
  /** Land stands above the water: the cut edge showing under a coast (px). */
  coastPx: 3,
  /** Paper grain over the whole map (share of brightness). */
  grain: 0.045,
  /** Seas, lakes and rivers (and later canals) share one flat water colour, rivers with a darker bank. */
  water: { day: '#a8cad6', night: '#102c4c' },
  bank: { day: '#5f8a9c', night: '#4a7ba6' },
};

/**
 * Drawings on the ground (developments, units, zone borders) are shown by camera altitude (globe radii),
 * never by how many provinces happen to be on screen. Nothing above `far`, full strength at `full`;
 * zone borders from `zones`. Below `iconPx` (a zone's clear radius on screen) the ordinary developments
 * show as small icons, the drawing itself only when the zone is big enough to hold it.
 */
export const DRAWINGS = { far: 0.085, full: 0.055, zones: 0.065, iconPx: 70 };

/**
 * Zoom tiers (SPEC_INTERACTION 4.1), by camera altitude in globe radii. Far = the world: nation colours, capitals, war lines, no counters
 * unless asked for. Mid = a region: borders, city names, one counter per province, thin links. Near = a province: zones, buildings,
 * individual units, junctions. Counters and labels fade across `fade` of altitude between tiers, they never pop.
 */
export const LOD = { mid: 0.32, near: 0.085, fade: 0.05, mergePx: { far: 70, mid: 44, near: 30 } };
