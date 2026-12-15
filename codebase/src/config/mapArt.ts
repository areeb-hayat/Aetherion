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
  // Terrain only (owner, 2026-12-15: no cities, no farms, no mines, no foresters) — the ground itself.
  GRASSLAND: { ground: [['plains', 0.56], ['hills', 0.2], ['woodlands', 0.14], ['forestBroadleaf', 0.1]] },
  STEPPE: { ground: [['scrubland', 0.56], ['plains', 0.28], ['highlands', 0.16]] },
  SAVANNA: { ground: [['tropicalPlains', 0.56], ['scrubland', 0.3], ['woodlands', 0.14]] },
  DESERT: { ground: [['desertDunes', 0.4], ['desertYellowHills', 0.2], ['desertRedDirt', 0.14], ['desertYellowCactiForest', 0.1], ['desertYellowMesaLarge', 0.08], ['desertRedMountains', 0.08]] },
  DESERT_YELLOW: { ground: [['desertDunes', 0.5], ['desertYellowHills', 0.26], ['desertYellowCactiForest', 0.14], ['desertYellowMesaLarge', 0.1]] },
  DESERT_RED: { ground: [['desertRedDirt', 0.5], ['desertRedForest', 0.2], ['desertRedMountains', 0.15], ['desertYellowMesaLarge', 0.15]] },
  HILLS: { ground: [['hills', 0.66], ['highlands', 0.2], ['woodlands', 0.14]] },
  HIGHLANDS: { ground: [['highlands', 0.62], ['hills', 0.28], ['mountain', 0.1]] },
  MOUNTAINS: { ground: [['highlands', 0.34], ['hills', 0.24], ['mountain', 0.3], ['mountainSnow', 0.12]] },
  ALPINE: { ground: [['mountainSnow', 0.32], ['snowField', 0.26], ['mountain', 0.16], ['plainsColdSnowTransition', 0.18], ['forestPineSnowCovered', 0.08]] },
  FOREST: { ground: [['woodlands', 0.46], ['forestBroadleaf', 0.28], ['hills', 0.16], ['plains', 0.1]] },
  TAIGA: { ground: [['forestPine', 0.32], ['forestPineSnowCovered', 0.2], ['dirtCold', 0.24], ['plainsColdSnowTransition', 0.24]] },
  TUNDRA: { ground: [['plainsColdSnowTransition', 0.4], ['dirtCold', 0.25], ['snowField', 0.2], ['forestPineSnowCovered', 0.15]] },
  POLAR: { ground: [['snowField', 0.6], ['mountainSnow', 0.2], ['plainsColdSnowTransition', 0.2]] },
  RAINFOREST: { ground: [['jungle', 0.82], ['tropicalPlains', 0.1], ['swamp', 0.08]] },
  MANGROVE: { ground: [['swamp', 0.36], ['jungle', 0.26], ['sandPalms', 0.28], ['wetlands', 0.1]] },
  SWAMP: { ground: [['swamp', 0.45], ['bog', 0.35], ['marsh', 0.2]] },
  WETLAND: { ground: [['wetlands', 0.42], ['marsh', 0.35], ['bog', 0.15], ['plains', 0.08]] },
};

/** The designed world: where the map is re-cast so it reads as DRAWN rather than as a data dump. First match wins.
 *  box = [lngW, latS, lngE, latN] degrees; `when` = the data's terrain classes it applies to. */
export const DESIGN: Array<{ name: string; box: [number, number, number, number]; when: string[]; use: string }> = [
  { name: 'Sahara', box: [-17, 14, 36, 32], when: ['DESERT', 'STEPPE', 'SAVANNA'], use: 'DESERT_YELLOW' },
  { name: 'Arabia', box: [34, 12, 60, 31], when: ['DESERT', 'STEPPE'], use: 'DESERT_YELLOW' },
  { name: 'Iran and Central Asian deserts', box: [50, 28, 70, 44], when: ['DESERT', 'STEPPE'], use: 'DESERT_YELLOW' },
  { name: 'Gobi', box: [95, 38, 118, 48], when: ['DESERT', 'STEPPE'], use: 'DESERT_YELLOW' },
  { name: 'Australian outback', box: [113, -34, 148, -17], when: ['DESERT', 'STEPPE', 'SAVANNA'], use: 'DESERT_RED' },
  { name: 'Kalahari and Namib', box: [11, -29, 27, -16], when: ['DESERT', 'STEPPE', 'SAVANNA'], use: 'DESERT_RED' },
  { name: 'American South-west', box: [-119, 30, -103, 38], when: ['DESERT', 'STEPPE'], use: 'DESERT_RED' },
  { name: 'Atacama', box: [-72, -30, -68, -18], when: ['DESERT', 'STEPPE'], use: 'DESERT_YELLOW' },
  { name: 'Tibetan plateau', box: [78, 28, 98, 37], when: ['HIGHLANDS', 'MOUNTAINS', 'STEPPE'], use: 'ALPINE' },
  { name: 'Himalaya', box: [72, 27, 96, 35], when: ['MOUNTAINS', 'HIGHLANDS'], use: 'ALPINE' },
  { name: 'Alps', box: [5, 44, 16, 48], when: ['MOUNTAINS', 'HIGHLANDS'], use: 'ALPINE' },
  { name: 'Caucasus', box: [38, 41, 49, 44], when: ['MOUNTAINS'], use: 'ALPINE' },
  { name: 'Andes', box: [-76, -45, -66, 6], when: ['MOUNTAINS'], use: 'ALPINE' },
];

/** Single natural features placed by hand: [lng, lat, tile, size relative to the board tile]. */
export const FEATURES: Array<[number, number, string, number]> = [
  [25.5, 29.2, 'desertOasis', 1], [23.3, 24.2, 'desertOasis', 1], [9.1, 31.9, 'desertOasis', 1], [-5.7, 31.3, 'desertOasis', 1],
  [30.5, 25.4, 'desertOasis', 1], [38.0, 25.5, 'desertOasis', 1], [49.6, 25.4, 'desertOasis', 1],
];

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

/** Cities repainted to read as modern. Palette remap lives in the build script. */
export const CITY = {
  /** Ground pieces under the buildings (modern concrete, from dirtCold). */
  ground: 'cityGround',
  /** Piece size (projected units) as a multiple of √province-area, clamped. */
  size: { k: 0.55, min: 0.0016, max: 0.0045 },
  /** Poisson spacing as a fraction of piece size: closer = denser. */
  spacing: { major: 0.4, town: 0.58 },
  /** Chance a piece is built (village/castle cluster) rather than bare ground. */
  built: { major: 1, town: 0.55 },
  /** Of built pieces, share that are walled compounds (castle repainted as towers). */
  compound: { major: 0.16, town: 0.04 },
  /** Small modern blocks scattered over each built piece: [count per piece, size vs piece]. */
  houses: { major: [3, 0.26] as [number, number], town: [1, 0.24] as [number, number] },
};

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
  /** Same bake twice gives the same bytes: the only randomness is this seed, mixed with the province geometry. */
  seed: 0x7a11e5,
  /** ONE fixed tile size (projected units) and a square lattice over the whole map: nothing is scaled to its province. */
  tile: 0.0046,
  /** Lattice step as a share of the tile (just under 1: a hair of overlap, no gaps). */
  step: 0.9,
  /** Cells per side of a patch that shares one ground pick, the share of cells that take a neighbour's pick, and the lattice wobble. */
  patch: 3,
  mix: 0.22,
  wobble: 0.03,
  size: { k: 0.85, min: 0.0018, max: 0.0075 },
  /** Poisson spacing as a fraction of piece size (below 1 so pieces overlap). */
  spacing: 0.6,
  /** Hard cap on pieces in one province. */
  maxPieces: 420,
  /** Size jitter on each piece. */
  jitter: 0.18,
  /** Ring simplification tolerance, as a fraction of piece size. */
  simplify: 0.02,
  /** Chunk edge (projected units): pieces are grouped per chunk so the GPU can skip what it cannot see. */
  chunk: 0.4,
  /** A province whose whole outline is coast, smaller than this (projected area), is an isle. */
  isleMaxArea: 0.0009,
  /** Shore strips. */
  shore: { width: 0.0015, step: 0.0028, minRing: 0.01 },
  /** Atlas cell scale (0.75 = 192×288 from a 256×384 tile). */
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
