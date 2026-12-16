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
export interface TerrainRecipe {
  /** [tile, weight], ordered LOW to HIGH (flat to rugged): a smooth noise field walks along this order, so like tiles clump. */
  ground: Array<[string, number]>;
  /** 'ridge' lays the high tiles in ranges along a seeded direction (mountains); default is soft clumps. */
  mode?: 'noise' | 'ridge';
  /** Extra small objects dropped on a piece: [tile, chance per piece, size vs piece]. */
  extras?: Array<[string, number, number]>;
}

export const RECIPES: Record<string, TerrainRecipe> = {
  GRASSLAND: { ground: [['plains', 0.5], ['plainsFarm', 0.2], ['woodlands', 0.16], ['hills', 0.14]], extras: [['field', 0.4, 0.34]] },
  STEPPE: { ground: [['scrubland', 0.6], ['plains', 0.25], ['plainsFarm', 0.07], ['highlands', 0.08]], extras: [['field', 0.25, 0.34]] },
  SAVANNA: { ground: [['tropicalPlains', 0.55], ['scrubland', 0.3], ['woodlands', 0.1], ['plainsFarm', 0.05]], extras: [['field', 0.2, 0.34]] },
  DESERT: { ground: [['desertDunes', 0.34], ['desertRedDirt', 0.2], ['desertYellowHills', 0.2], ['desertYellowCactiForest', 0.14], ['desertRedMountains', 0.07], ['desertYellowMesaLarge', 0.05]] },
  HILLS: { ground: [['plains', 0.08], ['hills', 0.62], ['woodlands', 0.12], ['highlands', 0.18]] },
  HIGHLANDS: { ground: [['hills', 0.24], ['highlands', 0.52], ['forestPine', 0.1], ['mountain', 0.14]], mode: 'ridge' },
  MOUNTAINS: { ground: [['hills', 0.1], ['highlands', 0.22], ['mountain', 0.5], ['mountainSnow', 0.18]], mode: 'ridge' },
  ALPINE: { ground: [['forestPineSnowCovered', 0.14], ['mountain', 0.2], ['mountainSnow', 0.56], ['snowField', 0.1]], mode: 'ridge' },
  FOREST: { ground: [['hills', 0.1], ['woodlands', 0.34], ['forestBroadleaf', 0.38], ['forestPine', 0.18]] },
  TAIGA: { ground: [['plainsColdSnowTransition', 0.12], ['forestPine', 0.5], ['forestPineSnowCovered', 0.3], ['dirtCold', 0.08]] },
  TUNDRA: { ground: [['dirtCold', 0.28], ['plainsColdSnowTransition', 0.4], ['snowField', 0.2], ['forestPineSnowCovered', 0.12]] },
  POLAR: { ground: [['plainsColdSnowTransition', 0.2], ['snowField', 0.62], ['mountainSnow', 0.18]] },
  RAINFOREST: { ground: [['tropicalPlains', 0.1], ['swamp', 0.1], ['jungle', 0.8]] },
  MANGROVE: { ground: [['sandPalms', 0.3], ['wetlands', 0.12], ['swamp', 0.34], ['jungle', 0.24]] },
  SWAMP: { ground: [['marsh', 0.2], ['bog', 0.35], ['swamp', 0.45]] },
  WETLAND: { ground: [['plains', 0.1], ['bog', 0.15], ['marsh', 0.35], ['wetlands', 0.4]] },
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
  spacing: { flat: 0.5, tall: 0.55 },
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
