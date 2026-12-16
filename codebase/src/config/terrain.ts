/**
 * ============================================================================
 *  AETHERION — WHAT THE GROUND IS GOOD FOR  (single source of truth)
 * ============================================================================
 *  Every terrain serves somebody and costs somebody else. A navigable river is
 *  a highway for trade and a moat for the defender; a mountain border is a wall
 *  that keeps an army out and keeps goods out with it; a steppe is a motorway
 *  for armour and for grain. This file says which, in one place, and every
 *  system reads it: march and supply (`sim/movement`, `sim/supply`), the day's
 *  battle (`sim/combat`), ambush, attrition (`store/landWar`), what a road or a
 *  port costs (`sim/infrastructure`), and how freely two nations trade across a
 *  shared frontier (`sim/trade`).
 *
 *  THE MODEL
 *    Each terrain has a SCORE from −1 to +1 on each AXIS: how well it serves
 *    the thing the axis names. +1 is as good as ground gets, −1 as bad, 0 is
 *    indifferent. The score is the whole truth about a terrain: its label
 *    ("positive / neutral / negative for X") is read from the sign, and its
 *    effect in the simulation is `1 + score × reach` with the axis's own reach
 *    (below) — so what the panel says and what the sim does cannot drift apart.
 *
 *  MEASURED, NOT INVENTED
 *    Where GDD Ch.18.1 states a number it is the anchor, and the score is
 *    chosen to reproduce it exactly (the self-check in `sim/terrain` proves it):
 *      mountain passes "−60% speed"      → walk −1  at reach 0.6  = ×0.4
 *      jungle and swamp "−50% movement"  → walk −.83 at reach 0.6 = ×0.5
 *      open plains "armour speed ×2"     → drive +1 at reach 1.0  = ×2
 *      mountains "+80% entrenchment"     → defence +1 at reach 0.8 = ×1.8
 *      jungle "+20% concealment"         → defence +.25 at reach 0.8 = ×1.2
 *    The rest — hills, forest, taiga, tundra, the polar cap, the economics —
 *    are modelling choices the chapter does not make, so they are small and
 *    sit in this one file where they can be argued with.
 *
 *  To retune a terrain, edit ONE row below. To change how much an axis matters,
 *  edit its `reach`. Nothing else needs to change.
 */

export const TERRAINS = [
  'MOUNTAINS', 'ALPINE', 'HIGHLANDS', 'HILLS', 'FOREST', 'TAIGA', 'TUNDRA', 'POLAR',
  'GRASSLAND', 'STEPPE', 'SAVANNA', 'DESERT', 'WETLAND', 'SWAMP', 'MANGROVE', 'RAINFOREST',
] as const;
export type TerrainId = (typeof TERRAINS)[number];

/** Plain-words names: the map art, the route plan and the war views all say
 *  the same word for the same class (P-013). The art draws TERRAINS exactly:
 *  scripts/check proves every class has a recipe and a name. */
export const TERRAIN_NAMES: Record<TerrainId, string> = {
  MOUNTAINS: 'Mountains', ALPINE: 'Alpine peaks', HIGHLANDS: 'Highlands', HILLS: 'Hills', FOREST: 'Forest', TAIGA: 'Taiga',
  TUNDRA: 'Tundra', POLAR: 'Polar ice', GRASSLAND: 'Grassland', STEPPE: 'Steppe', SAVANNA: 'Savanna', DESERT: 'Desert',
  WETLAND: 'Wetland', SWAMP: 'Swamp', MANGROVE: 'Mangrove', RAINFOREST: 'Rainforest',
};
/** Which effects a plain-words line mentions, in order, and how it says each. */
export const TERRAIN_WORDS: { axis: AxisId; slow: string; fast: string }[] = [
  { axis: 'walk', slow: 'brigades march at', fast: 'brigades march at' },
  { axis: 'drive', slow: 'vehicles move at', fast: 'vehicles move at' },
  { axis: 'logistics', slow: 'supply lines cost', fast: 'supply lines cost' },
  { axis: 'defence', slow: 'defenders fight at', fast: 'defenders fight at' },
  { axis: 'concealment', slow: 'hiding a force is at', fast: 'hiding a force is at' },
];

/** What a score is asked about. Plain words for the people who read them. */
export type AxisId =
  | 'walk' | 'drive' | 'logistics'
  | 'defence' | 'offence' | 'concealment' | 'attrition'
  | 'building' | 'roadworks' | 'harbour'
  | 'transit' | 'farming' | 'extraction';

export interface AxisDef {
  id: AxisId;
  /** Which part of the game it belongs to — the order the panel lists them in. */
  domain: 'movement' | 'war' | 'economy' | 'trade';
  /** "Good for …": the phrase a score of +1 completes. */
  label: string;
  /** What +1 and −1 mean here, in the language of the person reading. */
  good: string;
  bad: string;
  /** Fractional change in the thing at a score of ±1. */
  reach: number;
}

export const AXES: Record<AxisId, AxisDef> = {
  walk: { id: 'walk', domain: 'movement', label: 'Marching on foot', good: 'brigades make good time', bad: 'brigades crawl', reach: 0.6 },
  drive: { id: 'drive', domain: 'movement', label: 'Armour and vehicles', good: 'tracks and wheels run free', bad: 'vehicles bog down or cannot pass', reach: 1.0 },
  logistics: { id: 'logistics', domain: 'movement', label: 'Supply lines', good: 'convoys run cheap and far', bad: 'every kilometre of line costs double', reach: 0.5 },
  defence: { id: 'defence', domain: 'war', label: 'Defending', good: 'a few can hold against many', bad: 'no cover; the line is easy to break', reach: 0.8 },
  offence: { id: 'offence', domain: 'war', label: 'Attacking', good: 'room to manoeuvre and mass', bad: 'attackers are channelled and bled', reach: 0.3 },
  concealment: { id: 'concealment', domain: 'war', label: 'Hiding a force', good: 'units are hard to find and can ambush', bad: 'nothing can hide', reach: 1.0 },
  attrition: { id: 'attrition', domain: 'war', label: 'Keeping an army healthy', good: 'a force can live here', bad: 'disease, cold and heat wear a foreign army down', reach: 0.003 },
  building: { id: 'building', domain: 'economy', label: 'Building anything', good: 'cheap, quick construction', bad: 'every project costs more and takes longer', reach: 0.4 },
  roadworks: { id: 'roadworks', domain: 'economy', label: 'Roads and rail', good: 'a line can be laid cheaply', bad: 'tunnels, bridges and cuttings drive up the price', reach: 0.5 },
  harbour: { id: 'harbour', domain: 'economy', label: 'Ports', good: 'a natural harbour or river mouth', bad: 'open shore or silting coast', reach: 0.4 },
  transit: { id: 'transit', domain: 'trade', label: 'Moving goods through', good: 'trade flows through here', bad: 'goods are held up or kept out', reach: 0.35 },
  farming: { id: 'farming', domain: 'economy', label: 'Farming', good: 'fertile, easily worked land', bad: 'too steep, too cold or too dry to farm', reach: 0.4 },
  extraction: { id: 'extraction', domain: 'economy', label: 'Mining and timber', good: 'resources are close to the surface', bad: 'little to dig and no way to get it out', reach: 0.4 },
};
export const AXIS_ORDER = Object.keys(AXES) as AxisId[];

/** A score this close to zero is neutral — the sign alone is not a verdict. */
export const NEUTRAL_BAND = 0.1;

export type TerrainScores = Record<AxisId, number>;

/** Column order of the rows below, to keep them one line each. */
const COLS: AxisId[] = ['walk', 'drive', 'logistics', 'defence', 'offence', 'concealment', 'attrition', 'building', 'roadworks', 'harbour', 'transit', 'farming', 'extraction'];
const row = (...v: number[]): TerrainScores => Object.fromEntries(COLS.map((c, i) => [c, v[i]])) as TerrainScores;

export const TERRAIN_SCORES: Record<TerrainId, TerrainScores> = {
  //                 walk   drive  logist defnc  offnc  conceal attrit build  road   harb   trans  farm   extract
  MOUNTAINS: row(-1.00, -0.70, -0.80, 1.00, -0.50, 0.70, -0.40, -0.70, -1.00, 0.00, -0.80, -0.90, 0.90),
  ALPINE: row(-1.00, -0.90, -1.00, 1.00, -0.60, 0.60, -0.70, -0.90, -1.00, 0.00, -0.90, -1.00, 0.40),
  HIGHLANDS: row(-0.40, -0.40, -0.40, 0.35, -0.20, 0.30, -0.10, -0.30, -0.50, 0.00, -0.40, -0.30, 0.50),
  HILLS: row(-0.20, -0.20, -0.20, 0.20, -0.10, 0.30, 0.00, -0.15, -0.30, 0.00, -0.20, 0.10, 0.40),
  FOREST: row(-0.25, -0.50, -0.30, 0.20, -0.30, 0.80, -0.05, -0.20, -0.35, 0.00, -0.30, -0.20, 0.30),
  TAIGA: row(-0.30, -0.55, -0.40, 0.15, -0.30, 0.70, -0.30, -0.40, -0.50, 0.00, -0.40, -0.50, 0.50),
  TUNDRA: row(-0.15, -0.20, -0.50, 0.00, 0.00, -0.30, -0.50, -0.60, -0.60, 0.00, -0.50, -0.90, 0.30),
  POLAR: row(-0.40, -0.50, -0.90, 0.00, -0.10, -0.40, -0.90, -0.90, -0.90, -0.20, -0.90, -1.00, 0.10),
  GRASSLAND: row(0.05, 1.00, 0.60, 0.00, 0.40, -0.50, 0.00, 0.60, 0.70, 0.00, 0.70, 1.00, -0.30),
  STEPPE: row(0.05, 1.00, 0.40, 0.00, 0.40, -0.60, -0.10, 0.50, 0.60, 0.00, 0.50, 0.40, 0.00),
  SAVANNA: row(0.00, 1.00, 0.30, 0.00, 0.30, -0.20, -0.15, 0.40, 0.50, 0.00, 0.40, 0.50, 0.10),
  DESERT: row(-0.10, 0.30, -0.60, 0.00, 0.10, -0.70, -0.60, 0.10, 0.20, -0.10, -0.10, -1.00, 0.60),
  WETLAND: row(-0.83, -0.90, -0.70, 0.25, -0.50, 0.30, -0.40, -0.70, -0.80, 0.20, -0.50, 0.20, -0.20),
  SWAMP: row(-0.83, -1.00, -0.80, 0.25, -0.60, 0.50, -0.60, -0.80, -0.90, 0.00, -0.70, -0.30, -0.30),
  MANGROVE: row(-0.83, -1.00, -0.70, 0.25, -0.50, 0.60, -0.50, -0.70, -0.80, 0.40, -0.40, -0.20, -0.10),
  RAINFOREST: row(-0.83, -0.90, -0.70, 0.25, -0.50, 0.90, -0.70, -0.60, -0.80, 0.00, -0.60, -0.20, 0.40),
};

/** Dense settlement overlays whatever the type: a city is a place armour dies
 *  and goods change hands (GDD 18.1's urban row, `config/combat`). Added to the
 *  province's own scores — it is not a terrain, it is a density. */
export const URBAN_SCORES: Partial<TerrainScores> = {
  walk: -0.2, drive: -0.4, logistics: 0.3, defence: 0.0, offence: -0.3, concealment: 0.5,
  building: -0.2, transit: 0.3, harbour: 0.1,
};

/* ------------------------------------------------------------------------- *
 *  THE GROUND BETWEEN — what a border is made of
 * ------------------------------------------------------------------------- *
 *  `scripts/etl/build-terrain.mjs` measures every border of the province graph
 *  from the elevation model and the river lines: how long it is, whether it
 *  runs along a crest, and whether a river lies on it. A river is graded by the
 *  importance the hydrography gives it (0..1).
 */
export const RIVER = {
  /** Importance bands (the hydrography's own 0..1 grade). */
  stream: 0.15,
  river: 0.35,
  great: 0.8,
  /** A river carries barges when it is a river, on low and gentle ground. */
  navigableFrom: 0.5,
  /** ...where the land through which it runs is not a gorge. Roughness and
   *  height are the ETL's 0..255 scales. */
  navigableMaxRough: 40,
  navigableMaxElev: 120,
  /** Share of a border (0..255 scale) a river must lie on to count as ITS
   *  river; a stream that clips one corner is not a frontier. */
  borderShareMin: 40,
  /** Share of a PROVINCE's cells a river crosses (0..255 scale of 4×share)
   *  before it is the province's river rather than a line through it. */
  provinceShareMin: 12,
};

/** What a river does at each grade. `cross` slows a force that has to ford it
 *  (before a bridge); `defence` is the defender's multiplier over an attacker
 *  who must cross it under fire; `supply` multiplies the cost of a supply line
 *  over it; `trade` is how a river on the border changes the traffic over it
 *  (a navigable one shares a waterway; an impassable one divides). */
export const RIVER_BORDER = {
  stream: { cross: 0.9, defence: 1.05, supply: 1.05 },
  river: { cross: 0.65, defence: 1.25, supply: 1.25 },
  great: { cross: 0.4, defence: 1.5, supply: 1.6 },
  /** A bridge is a road: this tier of the infrastructure slot (both ends,
   *  averaged) has bridged the river completely. */
  bridgedAtRoadTier: 3,
  /** An army caught crossing an opposed river fights at this share of its
   *  strength on the first day (a river is the defender's best friend). */
  navigableTrade: 0.25,
  unnavigableTrade: -0.15,
} as const;

export const CREST = {
  /** A border that crests the ground (ETL ridge, in DEM steps, 0..127). */
  crestFrom: 14,
  fullCrest: 40,
  /** What a full crest does to a crossing: the pass is the only way over. */
  cross: 0.6,
  supply: 1.35,
  /** Trade a mountain wall stops, at a full crest. */
  trade: -0.5,
  /** The defender's gain from standing HIGHER than the force that climbs to
   *  it, per full step of mean height (`heightStepFull`, on the 0..255 scale). */
  highGround: 0.3,
  heightStepFull: 60,
};

/** A border that follows a valley (negative ridge) is a pass or a plain: the
 *  easy way through. */
export const PASS = {
  valleyFrom: -14,
  /** Faster crossing than the terrain either side of it alone would give. */
  cross: 1.1,
  trade: 0.2,
};

/* ------------------------------------------------------------------------- *
 *  CHOKEHOLDS — where a front narrows
 * ------------------------------------------------------------------------- */
export const CHOKE = {
  /** km of a border one brigade needs to deploy abreast through it. */
  kmPerBrigade: 6,
  /** The largest force that can cross a border at once, however wide it is.
   *  The GDD's open-plain width (`config/combat` TERRAIN_COMBAT.OPEN.width). */
  maxBrigades: 30,
  /** A border is a CHOKEHOLD when it is both SHORT beside the provinces it
   *  joins — a neck, not a long frontier: its length over the width of the
   *  smaller province (√area). MEASURED: across 120,786 real borders this is
   *  0.27 at the 5th percentile and 0.38 at the 10th; 0.3 is the bottom ~7% —
   *  and narrow in absolute terms, so a short edge of a vast province is not
   *  one. */
  neckRatio: 0.3,
  narrowBrigades: 8,
  /** What congestion at a chokehold does to the cost of a supply line over it. */
  supplyCost: 1.3,
  /** km per DEM cell at the equator (8192 cells round the world). */
  cellKm: 40075 / 8192,
};

/* ------------------------------------------------------------------------- *
 *  WHAT IT DOES
 * ------------------------------------------------------------------------- */
export const TERRAIN_EFFECTS = {
  /** No ground stops a march outright: a bog drags armour to a fifth of its
   *  pace, it does not pin it for ever (a route must always exist). */
  minSpeed: 0.2,
  /** Armour attacking is worth 1 + offence×reach in every terrain; this is the
   *  floor, so a bog never makes a brigade worth nothing. */
  offenceFloor: 0.6,
  /** A force foreign to the ground loses `-attrition × reach` of its strength
   *  a day, less what its supply line replaces. */
  attritionSupplyRelief: 0.6,
  attritionFloor: 0.05,
  /** Concealment that makes any ground "close" for ambush purposes. */
  ambushConcealment: 0.5,
  /** Which axis prices which development slot. */
  slotAxis: {
    infrastructure: 'roadworks',
    industry: 'building',
    fortification: 'building',
    port: 'harbour',
    airfield: 'building',
    special: 'building',
  } as const,
  /** Cheaper to dig in where the ground helps the defender: a fortification
   *  tier on a hill costs `defence × this` less. */
  fortDefenceDiscount: 0.15,
  /** The floor and ceiling on any terrain cost multiplier. */
  costMin: 0.5,
  costMax: 1.8,
};

/* ------------------------------------------------------------------------- *
 *  TRADE ACROSS THE GROUND
 * ------------------------------------------------------------------------- */
export const TERRAIN_TRADE = {
  /** A land border changes how hard two neighbours trade by up to this much
   *  (the openness of the whole frontier, 0.5–1.5 → pull ×(1 ± this)). */
  borderWeight: 0.6,
  /** A nation's own hinterland — how freely goods move inside it, how much of
   *  it a river or a coast reaches — moves its pull this much at the ends. */
  hinterlandWeight: 0.25,
  /** Share of a nation's provinces that must be sampled for a hinterland. */
  coastWeight: 0.35,
  riverWeight: 0.25,
  transitWeight: 0.4,
};
