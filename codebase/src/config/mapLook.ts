/**
 * How the map looks (docs/SPEC_SHIP.md section 7), every number in one place.
 * Far out the countries are flat rich colours on a dark sea. Closer, soft relief comes under the colour; closer still the real ground
 * takes over and the country's colour thins to a band along its borders. Distances are camera altitude in globe radii (one is
 * 6,371 km), widths are screen pixels at 100%, so a line is as thick at every zoom.
 */
export const LOOK = {
  sea: { deep: '#1b465d', mid: '#24566f', shelf: '#3a7a90' },
  space: '#0b141b',
  lake: '#2a6079',
  /** Rivers run in curves; widths are screen px from a tributary to a great river, seen below the two heights. */
  river: { water: '#2f7391', bank: '#17404f', least: 0.4, curve: 1.3, px: [1, 4.2], bankPx: 0.55, scaleAt: 0.24, scale: [0.6, 1.7], minor: 0.34, major: 1.1 },
  ink: '#10181d',
  /** Soft relief under the flat colours. */
  relief: { start: 1.2, full: 0.45, amount: 0.75 },
  /** Real ground: nothing above `start`, all of it at `full`. `tint` is how much of the country's colour stays on it everywhere. */
  ground: { start: 0.3, full: 0.12, tint: 0.14 },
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

/** Ground pictures (scripts/art/build-ground-tiles.mjs): one sheet of the whole world and three finer levels cut into tiles. */
export const TILES = {
  px: 512,
  /** Pixels of the neighbour round each tile, so the seams do not show. */
  rim: 4,
  sheet: '/data/ground/world.webp',
  floor: '/data/ground/sea.webp',
  /** Widths of the world at each level. */
  widths: [8192, 16384, 32768],
  url: (level: number, x: number, y: number) => `/data/ground/${level}/${x}_${y}.webp`,
  index: '/data/ground/index.json',
  /** The most tiles of one level a view may need. */
  most: 90,
  /** How many tiles are kept on the graphics card. */
  kept: { high: 256, low: 96 },
  /** Loads under way at once, and uploads in one frame. */
  loading: 8,
  uploads: 2,
  fadeMs: 260,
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
