import type { LightName } from './tokens';

/**
 * How the map looks, every number in one place: a sheet of cut paper, by day and by night.
 * Far out the countries are flat colours on a flat sea. Closer, the land rises in flat cut steps along the zones, and each zone is one
 * solid colour, by its kind of land; the country's colour stays as a glow along its borders. No photographs and no painted nature (the
 * owner, 2026-12-24). Distances are camera altitude in globe radii (one is 6,371 km), widths are screen pixels at 100%, so a line is as
 * thick at every zoom.
 */
export const LOOK = {
  /** Rivers run in curves; widths are screen px from a tributary to a great river, seen below the two heights. */
  river: { least: 0.4, curve: 1.3, px: [1, 4.2], bankPx: 0.55, scaleAt: 0.24, scale: [0.6, 1.7], minor: 0.34, major: 1.1 },
  /** The kind of land (STEPS.kinds): nothing above `start`, all of it at `full`. `tint` is how much of the country's colour stays on it everywhere: none, a zone is one solid colour. */
  ground: { start: 9, full: 8, tint: 0 },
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
  /** Steps of flat water along the coast: how near the shore each begins (0 to 1). */
  shelf: [0.5, 0.86],
  /** The grain of the paper on the map: its strength, and how many screen px one sheet covers. */
  grain: { strength: 0.055, sheet: 256 },
  /** Names of countries, letter height on the screen in px: not shown under `least`, never larger than `most`; the camera has gone inside
   *  the country when the letters would be `leave` to `gone` high, and the name fades out. */
  names: { least: 11, full: 12, most: 54, leave: 190, gone: 290 },
  rebels: '#3b2a26',
} as const;

/** The colours of the map in each light. `fill` is how a country's flag colour becomes paint: how much of it stays, the tone it is mixed towards, and the least light it may have (so a name in ink reads on it). */
interface MapColours {
  space: string; sea: string; shelf: readonly [string, string]; lake: string; river: string; bank: string; ink: string;
  name: string; nameEdge: string; picked: string;
  fill: { keep: number; tone: string; mix: number; least: number }; /** Zones: how bright they stand. */ level: number;
  /** A question is shown on the map: places that make it, places that could, and all the rest. */
  asked: { made: string; could: string; rest: string; far: string; /** A place an order can go to. */ lit: string };
  /** What is drawn over the map (as --map-* variables). */
  marks: Record<'text' | 'edge' | 'halo' | 'capital' | 'onCapital' | 'picked' | 'plate', string>;
}
export const MAP_LIGHT: Record<LightName, MapColours> = {
  day: {
    space: '#ece4d2', sea: '#7ba6a8', shelf: ['#8fb7b6', '#a9cbc6'], lake: '#7ba6a8', river: '#5f97a3', bank: '#2b2622', ink: '#2b2622',
    name: '#2b2622', nameEdge: '#f6f0e1', picked: '#d9a23b',
    fill: { keep: 0.62, tone: '#dccfaa', mix: 0.28, least: 0.56 }, level: 1,
    asked: { made: '#d9a23b', could: '#e8cf93', rest: '#b9b3a6', far: '#cbc6ba', lit: '#e6bf62' },
    marks: { text: '#2b2622', edge: '#f6f0e1', halo: '0 0 2px #f6f0e1, 0 0 2px #f6f0e1, 0 0 3px #f6f0e1, 0 0 4px #f6f0e1', capital: '#d9a23b', onCapital: '#2b2622', picked: '#d9a23b', plate: '#f6f0e1' },
  },
  night: {
    space: '#14171c', sea: '#1a2b3a', shelf: ['#203549', '#284156'], lake: '#1a2b3a', river: '#3f7391', bank: '#0c0e11', ink: '#0c0e11',
    name: '#f1efe8', nameEdge: '#0c0e11', picked: '#f0b93a',
    fill: { keep: 0.66, tone: '#2b2f37', mix: 0.34, least: 0 }, level: 0.56,
    asked: { made: '#f0b93a', could: '#8a7340', rest: '#3d424b', far: '#2f333b', lit: '#a5812f' },
    marks: { text: '#f1efe8', edge: '#0c0e11', halo: '0 0 2px #0c0e11, 0 0 2px #0c0e11, 0 1px 3px #0c0e11, 0 0 5px #0c0e11', capital: '#f0b93a', onCapital: '#16181d', picked: '#f0b93a', plate: '#2b2f37' },
  },
};

/**
 * The land as cut steps: every zone is one flat piece, as high as its ground (scripts/art/build-steps.mjs), with a darker side face, an
 * inked edge and a small hard shadow on what lies lower. The kinds of land are flat colours of our own, one a zone.
 */
export const STEPS = {
  /** Camera altitude: no steps above `start`, whole below `full`. */
  start: 2.6, full: 1.5,
  /** Side face, screen px right and down, and how dark it is. */
  side: [2, 3], sideShade: 0.7,
  /** The shadow past the side face: how far one step of it reaches (screen px, three to a reach), how much of it falls, and what it leaves of the light (cool, as the sun is warm). */
  shadow: { px: 5, dark: 0.85, colour: '#9c969a' },
  /** How much lighter each step is than the one below, towards `light`. */
  lift: 0.045, light: '#f3e9d2',
  ink: 0.3,
  /** How bright the edge turned to the sun is. */
  edge: 0.5,
  kinds: {
    GRASSLAND: '#a3b47b', STEPPE: '#c5b786', SAVANNA: '#bbae6e', DESERT: '#e0c68c', FOREST: '#6b9560', RAINFOREST: '#4c8456', TAIGA: '#668d7d', TUNDRA: '#aab199', POLAR: '#e2e8e6',
    WETLAND: '#86ab93', SWAMP: '#77956f', MANGROVE: '#649577', HILLS: '#ab9d6a', HIGHLANDS: '#9d8763', MOUNTAINS: '#93877b', ALPINE: '#cdd2d3',
  },
  /** Only read when the steps are baked: how many steps high each terrain may stand (any other is flat, so what is drawn matches what the rules use), and how the height map is read. */
  bake: { grid: { w: 8192, h: 4096 }, smooth: 1.6, local: 9, ownShare: 0.45, minRange: 0.025, steps: { HILLS: 2.8, HIGHLANDS: 4, MOUNTAINS: 6.6, ALPINE: 7 } },
} as const;

/** Words and marks written straight on the map, in the light of the day (config/cssVars writes the variables). */
export const ON_MAP = {
  text: 'var(--map-text)', edge: 'var(--map-edge)', halo: 'var(--map-halo)', capital: 'var(--map-capital)', onCapital: 'var(--map-on-capital)', picked: 'var(--map-picked)', plate: 'var(--map-plate)',
} as const;

/** The markers of the war and of what needs us. */
export const WAR = {
  /** Outlines and light figures on a country's colour are the same by day and by night; plates are paper. */
  ink: '#1d1915', light: '#fbf6ea', lightLow: '#e9dcbd', wood: '#8a6a3d', nobody: '#8c8a82', trouble: '#b5402f', ground: 'var(--th-panel)', on: 'var(--th-ink)', edge: 'var(--th-ink)', calm: 'var(--th-action)', onCalm: 'var(--th-on-action)',
  /** The colour of the odds; poor and hopeless ones also have a broken edge. */
  odds: { strong: '#4f9a5b', fair: '#d9a23b', thin: '#d5743a', hopeless: '#b5402f' },
  /** Amber for a march, red for an attack, whoever goes: on foot, by sea or by air. An enemy's way is dark with a red edge. */
  way: { march: '#efb137', attack: '#d2432c', sail: '#efb137', fly: '#efb137', fire: '#d2432c', ally: '#a7c79a', foe: '#2a211b' }, foeEdge: '#d2432c',
} as const;
