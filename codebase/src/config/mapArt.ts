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
  /** [tile, weight]. Tall tiles (mountains, forest) overhang north and overlap their neighbours. */
  ground: Array<[string, number]>;
  /** Extra small objects dropped on a piece: [tile, chance per piece, size vs piece]. */
  extras?: Array<[string, number, number]>;
}

export const RECIPES: Record<string, TerrainRecipe> = {
  GRASSLAND: { ground: [['plains', 0.5], ['plainsFarm', 0.22], ['woodlands', 0.14], ['hills', 0.14]], extras: [['field', 0.35, 0.3]] },
  STEPPE: { ground: [['scrubland', 0.55], ['plains', 0.25], ['plainsFarm', 0.1], ['highlands', 0.1]], extras: [['field', 0.2, 0.3]] },
  SAVANNA: { ground: [['tropicalPlains', 0.5], ['scrubland', 0.3], ['woodlands', 0.1], ['plainsFarm', 0.1]], extras: [['field', 0.2, 0.3]] },
  DESERT: { ground: [['desertDunes', 0.3], ['desertYellowHills', 0.18], ['desertRedDirt', 0.14], ['desertYellowCactiForest', 0.14], ['desertRedForest', 0.09], ['desertRedMountains', 0.06], ['desertYellowMesaLarge', 0.06], ['desertOasis', 0.03]] },
  HILLS: { ground: [['hills', 0.62], ['highlands', 0.18], ['woodlands', 0.1], ['hillsMine', 0.06], ['plains', 0.04]] },
  HIGHLANDS: { ground: [['highlands', 0.58], ['hills', 0.24], ['mountain', 0.1], ['forestPine', 0.08]] },
  MOUNTAINS: { ground: [['mountain', 0.58], ['highlands', 0.18], ['hills', 0.1], ['mountainSnow', 0.1], ['forestPine', 0.04]] },
  ALPINE: { ground: [['mountainSnow', 0.55], ['mountain', 0.2], ['forestPineSnowCovered', 0.13], ['snowField', 0.12]] },
  FOREST: { ground: [['woodlands', 0.34], ['forestBroadleaf', 0.34], ['forestPine', 0.14], ['forestForester', 0.08], ['hills', 0.1]] },
  TAIGA: { ground: [['forestPine', 0.48], ['forestPineSnowCovered', 0.24], ['dirtCold', 0.1], ['plainsColdSnowTransition', 0.12], ['forestForester', 0.06]] },
  TUNDRA: { ground: [['plainsColdSnowTransition', 0.4], ['dirtCold', 0.25], ['snowField', 0.2], ['forestPineSnowCovered', 0.15]] },
  POLAR: { ground: [['snowField', 0.6], ['mountainSnow', 0.2], ['plainsColdSnowTransition', 0.2]] },
  RAINFOREST: { ground: [['jungle', 0.8], ['tropicalPlains', 0.1], ['swamp', 0.1]] },
  MANGROVE: { ground: [['swamp', 0.34], ['jungle', 0.24], ['sandPalms', 0.3], ['wetlands', 0.12]] },
  SWAMP: { ground: [['swamp', 0.45], ['bog', 0.35], ['marsh', 0.2]] },
  WETLAND: { ground: [['wetlands', 0.4], ['marsh', 0.35], ['bog', 0.15], ['plains', 0.1]] },
};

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
  /** Every tile is set down at this ONE size (projected units): small, never stretched to a province. */
  piece: 0.0021,
  /** Size jitter on each piece. */
  jitter: 0.1,
  /** Spacing between tile centres as a multiple of the piece size: below 1 they overlap, above 1 the land shows between. */
  gap: {
    FOREST: 1.25, RAINFOREST: 1.25, TAIGA: 1.3, MOUNTAINS: 1.2, ALPINE: 1.3, HIGHLANDS: 1.45, HILLS: 1.45,
    SWAMP: 1.5, MANGROVE: 1.6, WETLAND: 1.6, GRASSLAND: 1.85, STEPPE: 2.1, SAVANNA: 2.0, DESERT: 2.1, TUNDRA: 2.0, POLAR: 2.0,
  } as Record<string, number>,
  gapDefault: 1.7,
  /** Hard cap on pieces in one province. */
  maxPieces: 400,
  /** Chunk edge (projected units): pieces are grouped per chunk so the GPU can skip what it cannot see. */
  chunk: 0.4,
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
