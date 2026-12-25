/**
 * ============================================================================
 *  AETHERION — DESIGN TOKENS  (THE SINGLE SOURCE OF TRUTH FOR ALL VISUALS)
 * ============================================================================
 *
 *  Change a value HERE and it propagates everywhere:
 *    • Tailwind utility classes      ← tailwind.config.ts imports this file
 *    • Raw CSS / custom cursor / SVG ← injected as CSS variables (see cssVars.ts)
 *    • Three.js globe + shaders      ← imported directly as numbers/hex
 *
 *  Rule of thumb: NO component should hard-code a hex color, a duration, or a
 *  z-index. Pull it from here. If you find yourself typing "#" in a component,
 *  add a token instead.
 *
 *  Palette source: TDD v1.0 — Chapter 07 (Visual Design Language).
 *  This file is plain data with zero imports so it is safe to load from both
 *  the Node build tooling (Tailwind) and the browser runtime.
 */

/* --------------------------------------------------------------------------
 * 1. COLOR
 * ------------------------------------------------------------------------ */
export const color = {
  // Backgrounds
  navy: '#0D1B2A', // primary bg — ocean, panel backgrounds
  steel: '#1B3A5C', // secondary bg — section/table headers, active states
  ink: '#1A1A2E', // deepest — modal scrim base
  codeDark: '#1E293B', // code/data block backgrounds

  // Accents
  teal: '#0F5F5F', // tertiary — sub-sections, borders, progress
  gold: '#B8860B', // primary accent — highlights, hover, critical labels
  goldLight: '#C8A040', // gold text on dark
  crimson: '#9B2335', // war/critical/hostile

  // Severity (notifications & status)
  info: '#C8A040', // gold
  warning: '#D98324', // orange
  high: '#C0392B', // red
  critical: '#9B2335', // crimson

  // Text
  white: '#FFFFFF',
  offWhite: '#F0F4F8',
  slate: '#6B7A8D', // secondary text, metadata, timestamps
  codeBlue: '#7DD3FC', // monospace data readouts

  // Diplomatic spectrum endpoints (for the alignment overlay ramp)
  ally: '#2E9E5B', // deep green (+100)
  enemy: '#C0392B', // deep red (-100)
  neutralGrey: '#4A5A6A',
} as const;

/* --------------------------------------------------------------------------
 * 2. TYPOGRAPHY
 * ------------------------------------------------------------------------ */
export const font = {
  sans: "Bahnschrift, 'DIN Alternate', 'Inter', system-ui, sans-serif",
  /** Titles and the names of countries: the same face, heavier. */
  title: "Bahnschrift, 'DIN Alternate', 'Inter', system-ui, sans-serif",
} as const;

export const fontWeight = { medium: 500, semibold: 600, heavy: 800 } as const;

/* --------------------------------------------------------------------------
 * 3. SPACING / RADIUS / BORDER  (kept on a small, predictable scale)
 * ------------------------------------------------------------------------ */
/** Every corner is square (index.css holds that for the odd inline one too). */
export const radius = { none: '0px', button: '0px', card: '0px', full: '0px' } as const;

export const border = {
  hairline: '0.5px',
  thin: '1px',
} as const;

/* --------------------------------------------------------------------------
 * 4. MOTION  (the "feel" system — every animation pulls timing from here)
 * ------------------------------------------------------------------------ */
export const motion = {
  /** A press, a panel, a number that rolls (seconds). */
  duration: { instant: 0.12, fast: 0.14, base: 0.24, slow: 0.32, slower: 0.5 },
  /** One curve. Mutable 4-tuples so they are framer-motion's `Easing`. */
  ease: { out: [0.2, 0.8, 0.2, 1] as [number, number, number, number], inOut: [0.2, 0.8, 0.2, 1] as [number, number, number, number], backOut: [0.2, 0.8, 0.2, 1] as [number, number, number, number] },
  /** Paper has weight: it slides, slows and lies still; nothing wobbles for long. */
  spring: { soft: { type: 'spring' as const, stiffness: 260, damping: 30, mass: 0.9 }, snappy: { type: 'spring' as const, stiffness: 520, damping: 36, mass: 0.7 }, drop: { type: 'spring' as const, stiffness: 340, damping: 22, mass: 0.8 } },
} as const;

/* --------------------------------------------------------------------------
 * 5. ELEVATION (z-index) — one ladder so layers never fight
 * ------------------------------------------------------------------------ */
export const z = {
  globe: 0,
  /** War theatres sit UNDER the city labels: a place name is a fact about the
   *  map, a battle is a thing happening on top of it, and the name should
   *  still win when they collide. */
  mapTheatres: 8,
  mapLabels: 10,
  hud: 20,
  tooltip: 30,
  panel: 40,
  toast: 50,
  modal: 60,
  cursor: 9999, // custom cursor always on top
} as const;

/* --------------------------------------------------------------------------
 * 6. SHADOW
 * ------------------------------------------------------------------------ */

/* --------------------------------------------------------------------------
 * 7. MAP VISUALS  (the renderer's single source of truth — every shader knob)
 * ------------------------------------------------------------------------
 *  All numbers here feed the WebGL map (fills, ocean, glow, post-FX). Change a
 *  value and the look shifts everywhere; no shader hard-codes a constant. Tuned
 *  for an "expensive grand-strategy" look: constrained palette, atmospheric
 *  ocean, soft coastline glow, cinematic grade. (GPU: RTX 5050 — see DECISIONS.)
 */
export const mapViz = {
  /** Political fills: pull toward one cohesive painting (kills "Skittles"). */
  fill: {
    saturation: 0.82, // keep this fraction of each fill's chroma (lower = greyer)
    tone: '#6b6f4e', // unifying olive every fill is nudged toward
    toneAmount: 0.14, // 0..1 how far to rotate toward the tone
    tintFloor: 0.14, // residual political tint left when terrain is revealed
    /** Hover: a soft lift, not a white flash. */
    hoverTintAmount: 0.14, // how far the hovered province mixes toward white
    hoverBrighten: 1.06, // brightness lift under the cursor
    /** Selection: a steady gold wash with a slow breath (no extrusion) while
     *  the rest of the world recedes slightly — quiet focus, not a beacon. */
    selectWash: 0.24, // steady mix toward the selection gold
    selectPulse: 0, // breathing amplitude on top of the wash
    selectBrighten: 1.09, // brightness lift on the selected province
    dimOthers: 0.93, // non-selected fills darken to this while something is selected
  },
  /** Ocean: atmospheric water with a depth gradient, layered drifting waves and a
   *  travelling sun-glint so the sea reads as a living surface, not a flat fill. */
  ocean: {
    shallow: '#16435f', // near coasts (lighter, more alive)
    deep: '#081a2c', // open ocean (deep, slightly richer blue)
    glow: '#6fb0d6', // coastline + glint halo color
    glowStrength: 0.5, // halo intensity
    glowWidth: 1.6, // halo falloff (higher = tighter to the coast)
    shimmer: 0.035, // animated wave contrast amount (subtle — fine sheen, not blotches)
    flowSpeed: 0.05, // how fast the waves drift
    glint: 0.16, // travelling sun-glint specular strength
    /** Coastal pulse (driven by the ETL's shore.jpg distance-to-coast field):
     *  shelf water lightens, shimmers and sparkles like the rivers feeding it,
     *  with a slow surf breath rolling along the shoreline. */
    shore: {
      shimmerBoost: 2.0, // extra wave contrast at the coast (× base shimmer)
      glintBoost: 2.6, // extra travelling sparkle at the coast (× base glint)
      colorLift: 0.42, // how far shelf water lifts toward the shallow tone
      pulse: 0.1, // slow surf-breathing amplitude along the coastline
    },
  },
  /** Lakes & inland seas: shaded, gently flowing water (NOT flat dark holes).
   *  Rendered a touch lighter than the ocean so they read as freshwater bodies. */
  lake: {
    deep: '#123a55',
    shallow: '#1d5573',
    glow: '#73b6d4',
    shimmer: 0.05,
    flowSpeed: 0.05,
    glint: 0.4, // travelling-sparkle strength (same cadence as the rivers)
  },
  /** Border hierarchy: coast hard, international receding, province faintest. */
  border: {
    coast: '#0a1822', // thin dark line where land meets sea
    intl: '#070b11', // national outline
    intlOpacity: 0.85,
    internalOpacity: 0.34, // district borders, on zoom-in
    maritime: '#3f6173', // EEZ / territorial-water boundaries — very subtle
    maritimeOpacity: 0.12,
  },
  /** Maritime zones (EEZ) — a faint owner tint over coastal waters. Kept low so
   *  the Voronoi sea cells don't read as a blocky "patchwork" over open ocean. */
  sea: {
    tintOpacity: 0.09,
  },
  /** Quality tiers, auto-selected from the detected GPU (see quality.ts). The
   *  full pipeline is gorgeous but fragment-heavy; integrated GPUs get a lighter
   *  pass. A discrete GPU (RTX/Radeon/Apple) unlocks the works. */
  quality: {
    high: { pixelRatio: 2, maskScale: 0.5, blurPasses: 2, oceanIters: 6 },
    low: { pixelRatio: 1, maskScale: 0.4, blurPasses: 1, oceanIters: 4 },
  },
  /** Rivers — real tapered ribbons on the globe (not uniform lines). Each river
   *  carries a 0..1 importance grade from the source data; width scales with it
   *  in REAL kilometres, so trunk rivers read wide and tributaries fine. The
   *  palette is pulled straight from the ocean/lake family so rivers read as
   *  the same water as the seas they feed — dark channels, not glacial neon. */
  river: {
    core: '#1d5573', // centreline — lake.shallow (the lightest water on the map)
    mid: '#16435f', // main channel — ocean.shallow
    bank: '#081a2c', // shadowed banks — ocean.deep
    glint: '#6fb0d6', // travelling sparkle — ocean.glow, toned down
    widthKm: 5.0, // full width of an importance-1.0 trunk river (km)
    widthMinKm: 0.5, // width of an importance-0 tributary (km)
    widthPow: 2.2, // grade curve between the two
    taperKm: 45, // ends of each polyline taper in over ~this many km
    widthBoostFar: 6.0, // widths are boosted this × when zoomed out (readability)
    flowSpeed: 3.0, // downstream drift of the shimmer (km/s of game-view)
    opacity: 0.95,
    // Zoom fade-in [start, full] in zoom01 — importance-1 rivers appear early,
    // hairline tributaries only up close. Interpolated per river.
    fadeMajor: [0.08, 0.32] as const,
    fadeMinor: [0.5, 0.85] as const,
    minImportance: 0.4, // rivers graded below this are not drawn as ribbons at all (the ground carries them)
  },
  /** Cities are PROVINCES now, not dots: the capital's province glows gold, big
   *  city provinces get a warm urban lift, towns a whisper — each revealed at
   *  its own zoom band (see GLOBE.capitalReveal / cityReveal / townReveal). */
  city: {
    capital: color.gold, // capital province tint
    capitalStrength: 0, // city glow retired: cities are map art now // how far the province blends toward gold
    major: '#d9c69b', // metropolis province tint (warm limestone)
    majorStrength: 0,
    town: '#cbbfa2', // town province tint
    townStrength: 0,
    majorMinPop: 750_000, // population gate for the "major city" class
    townMinPop: 100_000, // towns below this get a label but no province tint
    labelCapital: color.goldLight,
    labelCity: '#f2ead8',
    labelTown: '#c8cdd4',
  },
  /** WAR THEATRES — the fighting, drawn on the map.
   *
   *  A war in this simulation is a FRONT between two capitals (sim/war), and
   *  this layer is that number made visible: a marker sitting where the front
   *  stands, sliding toward whichever side is losing ground, with the two
   *  armies pressing into it. Nothing here is decoration — every position and
   *  every intensity is read off the model, so a war that is going badly LOOKS
   *  like a war that is going badly. */
  war: {
    /** The engagement itself. */
    clash: color.crimson,
    /** The side making ground. */
    advance: '#E8B45C',
    /** The axis between the two capitals, along which the front slides. */
    axis: '#8FA3C4',
    axisOpacity: 0.22,
    /** Radius in px of the pulse that marks a live engagement, and how long
     *  one pulse takes. Slow enough to read as artillery rather than a strobe. */
    pulseRadius: 26,
    pulseSeconds: 2.2,
    /** The advance dash that travels up the axis from the winning side —
     *  "units moving" at the only resolution this model actually knows. */
    advanceSeconds: 3.4,
    /** Marker size in px, and the label beneath it. */
    markerRadius: 5.5,
    labelSize: 8.5,
    /** A theatre this far outside the viewport is not drawn. */
    cullMargin: 80,
  },
  /** Shaded-relief 3D terrain (revealed on zoom). Hillshade from an elevation
   *  heightmap modulates the colour so mountains read as raised; shadows are
   *  pushed cool and lit slopes warm so the relief feels painted, not stamped. */
  terrain: {
    lightAz: 315, // sun azimuth in degrees (NW — the classic cartographic light)
    lightAlt: 42, // sun altitude in degrees
    relief: 1.0, // hillshade strength (0 = flat satellite, 1 = full relief)
    exaggeration: 4.2, // vertical exaggeration of slopes (GEBCO 5 km/px is gentle)
    ambient: 0.42, // shadow floor so valleys aren't crushed to black
    shadowTint: '#8fa3c4', // hillshade shadows lean cool
    lightTint: '#fff3dd', // lit slopes lean warm
    snow: '#e9eef3', // high-elevation tint blended in
    snowStart: 0.38, // elevation (0..1) where snow begins — Alps ≈ 0.40, Everest 0.82 (GEBCO scale)
    /** Civ-6 style province character: when zoomed in, each province blends
     *  from its political colour toward its terrain-type colour (world.json
     *  carries 16 elevation/latitude-derived types), with fine procedural
     *  grain so big provinces don't read as flat plastic. */
    mix: 0.92, // how far fills rotate toward terrain colour at full reveal
    grain: 0.09, // procedural detail amplitude
    /** Arid types deliberately stay in the tan family (no green blobs in the
     *  Sahara); greens are reserved for genuinely temperate/tropical types. */
    palette: {
      GRASSLAND: '#5c7a44',
      PLAINS: '#8f8f5c',
      STEPPE: '#a3905e',
      SAVANNA: '#909448', // dry olive — greener than steppe, drier than grassland
      DESERT: '#cdb47e',
      FOREST: '#3f5e3d',
      RAINFOREST: '#2f5638',
      TAIGA: '#3e5349',
      TUNDRA: '#7e8678',
      POLAR: '#dfe6ea',
      SWAMP: '#4a5c46',
      WETLAND: '#4f6757',
      MANGROVE: '#406052',
      MOUNTAINS: '#8d8577',
      HIGHLANDS: '#8a8266',
      HILLS: '#767b53',
      ALPINE: '#c8cdca',
      OCEAN: '#123048',
    } as Record<string, string>,
  },
  /** Resource cartography — colours for the Resource overlay + UI chips.
   *  One colour per resource id (catalogue in resourceCatalog.json); hues are
   *  grouped by family so the map reads at a glance: agriculture = greens and
   *  harvest golds, fuel = dark carbons and blues, industrial = metal tones,
   *  strategic = jewel tones. `none` fills resource-less provinces. */
  resources: {
    none: '#333a41',
    category: {
      FUEL: '#5d6c7e',
      AGRICULTURE: '#6f8a4f',
      INDUSTRIAL: '#a2755a',
      STRATEGIC: '#9a6fb8',
    } as Record<string, string>,
    palette: {
      coal: '#4e5359',
      oil: '#3c3644',
      gas: '#9db4e8',
      uranium: '#b3e04e',
      wheat: '#cbb27a',
      rice: '#9fbf7a',
      maize: '#c9a227',
      livestock: '#a97e4f',
      fish: '#4f88a8',
      timber: '#4f7a4a',
      cotton: '#e3e0d1',
      coffee: '#6f4e37',
      cocoa: '#8b5a2b',
      sugar: '#d8a7b1',
      tea: '#7fa35c',
      rubber: '#556b52',
      iron: '#963c2e',
      copper: '#cc7a3b',
      bauxite: '#b8695a',
      nickel: '#9aa3ad',
      zinc: '#7c8aa0',
      tin: '#c0c4c9',
      phosphate: '#d6cf9a',
      gold: '#e8c547',
      gems: '#c04f7f',
      rare_earths: '#8e5bc0',
      lithium: '#b57edc',
      cobalt: '#3d5fc4',
      titanium: '#8892b0',
    } as Record<string, string>,
  },
  /** Diplomacy visuals: bloc colours for the Coalition overlay (keys match
   *  blocs.json ids) + the unrest bar ramp (sim/unrest.unrestBand). */
  diplomacy: {
    blocs: {
      NATO: '#3f6ea8',
      EU: '#4a5fa8',
      FIVE_EYES: '#3e8a8a',
      GCC: '#8a7a3e',
      CSTO: '#a04438',
      ASEAN: '#5a8a5a',
      BRICS: '#a8763f',
      ARAB_LEAGUE: '#6f8a4f',
    } as Record<string, string>,
    nonAligned: '#3d4854',
    unrest: {
      calm: '#4f7a4a',
      uneasy: '#c9a227',
      volatile: '#d98324',
      critical: '#9B2335',
    } as Record<string, string>,
  },
  /** 3D globe — the atmosphere rim shell around the planet (see GlobeScene). */
  globe: {
    atmosphere: '#6fb4e8', // rim halo colour (cool sky blue)
    atmosphereStrength: 0.9, // additive intensity at the limb
  },
  /** Final cinematic grade applied in the composite pass. */
  post: {
    space: '#05090f', // backdrop outside the map oval (the composite is opaque)
    vignette: 0.42, // edge darkening (0 = none)
    grain: 0.0, // animated film grain — OFF (read as distracting static)
    gradeShadow: '#0b1a26', // shadows pushed cooler
    gradeHighlight: '#f4ecdc', // highlights pushed warmer
    gradeStrength: 0.1,
  },
} as const;


/* --------------------------------------------------------------------------
 * 4. PAPER, BY DAY AND BY NIGHT (docs/DESIGN.md). One ground for everything on the screen: textured paper with an ink outline and a
 *    hard shadow. The same names in both lights, so a component says `bg-th-panel text-th-ink` and follows (config/cssVars).
 *    Ochre is the one accent; good and war always come with a sign or a shape as well.
 * ------------------------------------------------------------------------ */
export type LightName = 'day' | 'night';
export const LIGHTS: readonly LightName[] = ['day', 'night'];
export const theme = {
  day: {
    page: '#e2d8c1', panel: '#efe7d4', header: '#e2d7bd',
    ink: '#241f18', muted: '#594e3c', hair: '#cfc2a3', line: '#b9a982', shadow: '#0c0a0280',
    action: '#d29a43', onAction: '#241704', actionText: '#734c00',
    good: '#2f6330', war: '#98341d', info: '#2f5780',
    chipGoodBg: '#d3dfc4', chipGoodText: '#28552a',
    chipInfoBg: '#d3dee6', chipInfoText: '#284c70',
    chipWarBg: '#ecd0c0', chipWarText: '#84301b',
    chipNeutralBg: '#ded2b6', chipNeutralText: '#574c3a',
    felt: '#5b6047', feltDeep: '#454a35', onFelt: '#f3ecd9', wood: '#6d4a2b', brass: '#d9b56b', brassDeep: '#8b642b', photo: '#f7f2e4', sheen: '#ffffff52',
  },
  night: {
    page: '#c3b590', panel: '#d6c9aa', header: '#c8b993',
    ink: '#221c12', muted: '#4a3f29', hair: '#b3a37b', line: '#9b8a60', shadow: '#000000a6',
    action: '#d09a44', onAction: '#201403', actionText: '#5a3a00',
    good: '#1f4f25', war: '#7d2410', info: '#1f456b',
    chipGoodBg: '#b9c79f', chipGoodText: '#1c4721',
    chipInfoBg: '#b6c5cc', chipInfoText: '#1d4061',
    chipWarBg: '#dcb099', chipWarText: '#6f200e',
    chipNeutralBg: '#c1b189', chipNeutralText: '#43391f',
    felt: '#373c2e', feltDeep: '#23281d', onFelt: '#ece2c8', wood: '#432c19', brass: '#a98444', brassDeep: '#5e421b', photo: '#dccfb2', sheen: '#ffd68c40',
  },
} as const satisfies Record<LightName, Record<string, string>>;

/** Theme-aware colours for inline styles (style={{ color: tc.war }}): CSS variables,
 *  so they follow the light. Use these in UI code; `color` is for shaders and fixed hex. */
export const tc = {
  ink: 'var(--th-ink)', muted: 'var(--th-muted)', hair: 'var(--th-hair)', panel: 'var(--th-panel)', header: 'var(--th-header)',
  action: 'var(--th-action)', actionText: 'var(--th-action-text)', good: 'var(--th-good)', war: 'var(--th-war)', info: 'var(--th-info)',
} as const;

/** The shape of things, in both lights: sheets of paper with a hair of an edge, square corners, soft shadows away from the sun (up and to the left, as on the map). */
export const shape = {
  outline: '1px', hairline: '1px', meterHeight: '10px',
  /** The five sizes of text (px). micro and label are one size: the small one. */
  text: { micro: '12px', label: '12px', row: '14px', title: '18px', screen: '24px', display: '34px' },
  /** How each shadow falls: near the sheet it is short and dark, farther out long and soft. */
  shade: { panel: '0 1px 1px C, 4px 8px 18px C', card: '0 1px 1px C, 3px 6px 12px C', button: 'inset 0 1px 0 L, 0 1px 1px C, 1px 2px 4px C' },
  durationMs: 160,
} as const;

/** The measures of the screen, in px (docs/SPEC_SHIP.md 4). Gaps are 4, 8, 12, 16, 24 or 32 and nothing else (checked). */
export const space = [4, 8, 12, 16, 24, 32] as const;
export const size = {
  edge: 24, top: 56, sub: 40, row: 32, button: 40, end: 64, round: 56, notice: 48,
  card: 320, panel: 400, table: 720, mini: { w: 288, h: 149 },
  /** The table at the bottom left: always this high, whatever lies on it; and how wide it is with nothing on it. */ bar: 212, barQuiet: 470,
  /** The two bars of figures at the top left; End turn and the row under it at the top right. */ tape: { w: 1340, h: 86 }, turn: { w: 264, h: 122 },
} as const;

/** Map art: the colours the 2D unit and building icons are drawn in (features/paper). Real-world material colours, muted to sit
 *  on the pastel map: never the side blue or a country colour. Which side a unit is on shows as a small strip (unitTint). */
export const mapArt = {
  ink: '#2b2622',
  unit: { land: '#6b7a3a', air: '#6f7f8c', naval: '#7c8791', missile: '#8c7a4a', drone: '#55595c', recon: '#a7a9a3' },
  place: {
    food: '#d6a630', livestock: '#7a9a48', timber: '#4f7a3c', ore: '#8b5a3c', fuel: '#4a433d', industry: '#a5503a', power: '#c98a2e',
    transport: '#7d7365', water: '#3f7e86', military: '#5e6b35', civic: '#c8b79a', state: '#9c7a4a', future: '#4a9a8a',
  },
  town: { roof: '#b5603f', stone: '#d9cdb4', slate: '#6d7680', brick: '#a5503a' },
  /** Stage marks: the crane of works, the char of a pillaged place, the tape of a repair. */
  works: '#d9a23b', char: '#3d3632', fire: '#c0563b',
} as const;

/** Unit tokens by relation (identical in both themes: saturated + outlined). */
export const unitTint = {
  friendly: 'info', hostile: 'war', allied: 'good', neutral: 'muted',
} as const;

/** Convenience flat export of everything for the CSS-variable injector. */
export const tokens = { theme, shape, color, font, fontWeight, radius, border, motion, z, mapViz } as const;
export type Tokens = typeof tokens;
