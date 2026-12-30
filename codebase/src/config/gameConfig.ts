/**
 * ============================================================================
 *  AETHERION — GAME CONFIG  (all tunable simulation/runtime constants)
 * ============================================================================
 *  Non-visual knobs live here (visuals are in tokens.ts). Camera feel, tick
 *  cadence, the campaign start date, data paths — change them in ONE place.
 */

/** Where the ETL writes its artifacts (served from /public). */
export const DATA = {
  world: '/data/world.json',
  map: {
    meta: '/data/map/map.json',
    cities: '/data/map/cities.json',
    fill: '/data/map/fill.bin',
    fillId: '/data/map/fill_id.bin',
    fillIdx: '/data/map/fill_idx.bin',
    fillBk: '/data/map/fill_bk.bin',
    fillBkId: '/data/map/fill_bk_id.bin',
    fillBkIdx: '/data/map/fill_bk_idx.bin',
    bordersInternal: '/data/map/borders_internal.bin',
    bordersInternalCol: '/data/map/borders_internal_col.bin',
    bordersIntl: '/data/map/borders_intl.bin',
    rivers: '/data/map/rivers_dry.bin',
    /** The ground of the living map (scripts/art/bake-ground.mjs). */
    ground: '/data/map/ground.json', groundBin: '/data/map/ground.bin',
    lakes: '/data/map/lake_zones.bin',
    lakesIdx: '/data/map/lake_zones_idx.bin',
    seaFill: '/data/map/sea_show_fill.bin',
    seaId: '/data/map/sea_show_id.bin',
    seaIdx: '/data/map/sea_show_idx.bin',
    seaBorders: '/data/map/sea_borders.bin',
    /** Province graph for the war model (etl:adj). */
    adjacency: '/data/map/adjacency.bin',
    seaAdjacency: '/data/map/sea_adjacency.bin',
    // What the ground is like inside and between provinces (pnpm etl:ter).
    terrainProv: '/data/map/terrain_prov.bin',
    terrainEdge: '/data/map/terrain_edge.bin',
    shore: '/data/map/shore.jpg',
    flags: '/data/flags',
  },
} as const;

/** The nation the player embodies in Phase 1 (drives the summary panel). */
export const PLAYER_NATION = 'PAK';

/** Campaign clock: it moves only while a turn is played, a day at a time (engine/week). */
export const SIM = {
  epoch: { year: 2026, month: 1, day: 1 },
  /** How long a week takes to watch (ms), as long as the world's own work fits in it. */
  weekMs: 900,
  /** The days begin within this part of it: the rest is for the last day, which has most of the work. */
  daysShare: 0.6,
  /** The world's work is cut into pieces of this length (ms), one a frame, so the map goes on moving; and the longer pieces once the player has asked to skip. */
  sliceMs: 8.5,
  /** ...and how long a piece may grow in a week that is late, while the pictures still come on time (a picture lasts 16.7 ms). */
  lateSliceMs: 11,
  skipSliceMs: 24,
  /** Behind another window Windows hands out about one frame a second: then nobody is looking, and the pieces are this long, or the week would crawl. */
  unseenSliceMs: 250,
  /** Fallback treasury only — a real campaign seeds a nation-specific starting
   *  treasury from the economy model (sim/nationLedger.startingTreasuryFor), and
   *  the treasury then drifts at the nation's net balance (revenue − spending).
   *  See config/economy.ts for the fiscal ruleset. */
  startingTreasury: 250_000_000_000, // $250B
} as const;

/** Flat 2D map camera feel (Equal Earth projected space). */
export const MAP = {
  /** Extra framing around the map bounds at startup (1 = tight fit). */
  fitPadding: 1.08,
  minZoom: 0.9, // can't zoom out past the whole map much
  maxZoom: 1500, // extreme deep zoom (street level); vector stays crisp
  /** Damping for pan + zoom inertia (0..1 per frame; higher = snappier). */
  panDamping: 0.18,
  zoomDamping: 0.16,
  wheelZoomStep: 1.12, // multiplier per wheel notch
  /** Zoom range over which terrain fades in, fills become a tint, and internal
   *  (district) borders appear. Below `start`: clean political map. */
  reveal: { start: 5, end: 22 },
  /** Zoom range over which city structures + labels fade in (hidden when out). */
  cityReveal: { start: 7, end: 16 },
  /** Min zoom and a per-zoom population gate for showing city name labels. */
  labelZoom: 11,
  /** Equal-Earth horizontal period (2 × equator half-width) for the wrap. */
  worldPeriod: 5.4126,
} as const;

/** 3D globe camera + reveals (the live renderer; see GlobeScene). Distances are
 *  in globe radii (GLOBE_R = 1). Reveals are keyed on camera ALTITUDE above the
 *  surface (= distance − 1): larger = farther out. `start` > `end` because
 *  zooming IN lowers the altitude. */
export const GLOBE = {
  fov: 38, // vertical field of view (degrees)
  minDist: 1.02, // closest dolly (≈ street level — perspective flattens the view)
  /** Coming down, the camera leans to the south and takes a long lens, from the first height to the second (globe radii): one angle for the whole living map, so a zone keeps its shape and a step of the land its height. Then it may come as near as `minDist`. */
  lean: { from: 0.2, to: 0.085, tilt: 0.86, fov: 8, minDist: 1.0034 },
  /** The living map takes over from the paper map between these heights; its ground is made ready from the first. */
  living: { ready: 0.13, start: 0.1, full: 0.082 },
  maxDist: 1.8, // farthest dolly: the globe fills the view, so the whole planet and its atmosphere rim are never visible
  /** The title: how far the camera stands, over which latitude, how far to the right of the middle the globe sits (share of the width), how far up while a country is picked (share of the height), radians a second, pictures a second. */
  title: { dist: 3.5, lat: 0.32, up: 0.06, warm: 20 },
  maxLat: 1.45, // clamp camera latitude (~83°) so it never flips over a pole
  damping: 0.16, // orbit + dolly inertia (per-frame, higher = snappier)
  wheelZoomStep: 1.1, // dolly multiplier per wheel notch
  /** Altitude band over which shaded relief + terrain character fade in and
   *  district borders appear. */
  reliefReveal: { start: 0.95, end: 0.22 },
  /** City-province reveal ladder (cities colour their WHOLE province): the
   *  capital glows gold from far out, metropolises appear closer, towns only
   *  near the ground. Labels follow the same bands. The Sovereignty view is
   *  DEFINED by these tints (it shows no terrain colours), so they arrive
   *  early and generously. */
  capitalReveal: { start: 2.2, end: 1.2 },
  cityReveal: { start: 0.9, end: 0.45 },
  townReveal: { start: 0.28, end: 0.12 },
  /** Render-on-demand: when nothing is moving (camera settled, no drag, no
   *  overlay fade, no recent interaction) the multi-pass render drops to the
   *  ambient fps — the ocean keeps breathing but the iGPU idles. Any activity
   *  snaps back to full frame rate instantly. */
  idle: {
    fps: 12, // ambient cadence while idle
    living: 30, // near the ground, where things move by themselves
    graceMs: 500, // stay at full rate this long after the last interaction
  },
} as const;

/** Hover/pick throttling so the CPU pick + store write don't run every pixel. */
export const PICK = {
  throttleMs: 16,
} as const;
