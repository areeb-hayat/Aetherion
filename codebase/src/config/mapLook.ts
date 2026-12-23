/**
 * How the map looks (docs/SPEC_SHIP.md section 7), every number in one place.
 * Far out the countries are flat rich colours on a dark sea. Closer, the land rises in flat cut steps along the zones; closer
 * still each zone shows its kind of land in our own flat colours, and the country's colour thins to a glow along its borders. Distances are camera altitude in globe radii (one is
 * 6,371 km), widths are screen pixels at 100%, so a line is as thick at every zoom.
 */
export const LOOK = {
  sea: { deep: '#1b465d', mid: '#24566f', shelf: '#3a7a90' },
  space: '#0b141b',
  /** The depth of the sea, light over the shelves (NASA; see CREDITS.md). */
  floor: '/data/map/sea_floor.webp',
  lake: '#2a6079',
  /** Rivers run in curves; widths are screen px from a tributary to a great river, seen below the two heights. */
  river: { water: '#2f7391', bank: '#17404f', least: 0.4, curve: 1.3, px: [1, 4.2], bankPx: 0.55, scaleAt: 0.24, scale: [0.6, 1.7], minor: 0.34, major: 1.1 },
  ink: '#10181d',
  /** The kind of land (STEPS.kinds): nothing above `start`, all of it at `full`. `tint` is how much of the country's colour stays on it everywhere. */
  ground: { start: 0.3, full: 0.12, tint: 0.3 },
  /** The country's colour along its land borders and its coast, once the ground shows. */
  band: { land: 34, coast: 12, strength: 0.86 },
  line: {
    province: { width: 1.1, alpha: 0.42, start: 0.8, full: 0.42 },
    coast: { width: 1.3, alpha: 0.75 },
    country: { width: 2.2, alpha: 0.95 },
    /** The front: one thick line in the colours of the two sides, dark round the outside. */
    front: { width: 8, edge: 1.6 },
  },
  hover: 0.16,
  picked: 0.24,
  /** How dark the map goes while a stock or another question is shown on it. */
  dim: 0.45,
  /** Names of countries, letter height on the screen in px: not shown under `least`, never larger than `most`; the camera has gone inside
   *  the country when the letters would be `leave` to `gone` high, and the name fades out. */
  names: { least: 11, full: 15, most: 54, leave: 190, gone: 290 },
  rebels: '#3b2a26',
} as const;

/**
 * The land as cut steps: every zone is one flat piece, as high as its ground (scripts/art/build-steps.mjs), with a darker side face, an
 * inked edge and a small hard shadow on what lies lower. The kinds of land are flat colours of our own, one a zone.
 */
export const STEPS = {
  /** Camera altitude: no steps above `start`, whole below `full`. */
  start: 0.55, full: 0.3,
  /** Side face, screen px right and down, and how dark it is. */
  side: [2, 3], sideShade: 0.7,
  /** The hard shadow just past the side face: screen px and how much darker. */
  shadow: { px: 4, dark: 0.2 },
  /** How much lighter each step is than the one below, towards `light`. */
  lift: 0.045, light: '#f3e9d2',
  ink: 0.3,
  kinds: {
    GRASSLAND: '#a5ba72', STEPPE: '#c6b87c', SAVANNA: '#bdb163', DESERT: '#e0c68c', FOREST: '#6b9560', RAINFOREST: '#4c8456', TAIGA: '#668d7d', TUNDRA: '#aab199', POLAR: '#e2e8e6',
    WETLAND: '#86ab93', SWAMP: '#77956f', MANGROVE: '#649577', HILLS: '#ab9d6a', HIGHLANDS: '#9d8763', MOUNTAINS: '#93877b', ALPINE: '#cdd2d3',
  },
  /** Only read when the steps are baked: how many steps high each terrain may stand (any other is flat, so what is drawn matches what the rules use), and how the height map is read. */
  bake: { grid: { w: 8192, h: 4096 }, smooth: 1.6, local: 9, ownShare: 0.45, minRange: 0.025, steps: { HILLS: 2.8, HIGHLANDS: 4, MOUNTAINS: 6.6, ALPINE: 7 } },
} as const;

/** Words and marks written straight on the map: light with a dark edge, readable on every country's colour and on the ground. */
export const ON_MAP = {
  text: '#fffaf0',
  edge: '#10181d',
  capital: '#ffd466',
  picked: '#e9b949',
  halo: '0 0 2px #10181d, 0 0 2px #10181d, 0 1px 3px #10181dcc, 0 0 5px #10181d99',
} as const;

/** The markers of the war and of what needs us. */
export const WAR = {
  ink: '#10171c', ground: '#141d24', edge: '#4a5a64', light: '#f1ead9', nobody: '#8c8a82', trouble: '#c8402f',
  /** The colour of the odds; poor and hopeless ones also have a broken edge. */
  odds: { strong: '#7fd08a', fair: '#e9b949', thin: '#f08a4b', hopeless: '#e0503f' },
  way: { march: '#f1ead9', attack: '#e9b949', sail: '#9fd0ea', fire: '#ffb08a' },
} as const;
