/**
 * ============================================================================
 *  AETHERION — LAND COMBAT  (WAR_MODEL slice 3; GDD 18.1)
 * ============================================================================
 *  Opposing brigades in one province fight, once a game-day, deterministically.
 *
 *  WHAT A UNIT BRINGS is its share of its nation's power (sim/units
 *  `unitPower`) — so a battle is fought with the same strength the rest of the
 *  game has always reasoned about — shaped by its ROLE (the owner's matrix in
 *  WAR_MODEL.md), the TERRAIN (GDD 18.1, only what the chapter states) and the
 *  FORTIFICATIONS of the province (the fortification slot's own +25% a tier).
 *
 *  WHAT IT COSTS is Lanchester's square law in daily steps: each side loses a
 *  share of its strength in proportion to the fire the other side brings
 *  against it, scaled so two equal forces each lose ~2% a day — the daily
 *  casualty rate Dupuy measured for divisions in sustained combat.
 */
import type { UnitType } from '@/config/units';

export type TerrainClass = 'OPEN' | 'MOUNTAIN' | 'JUNGLE' | 'DESERT' | 'URBAN';

/** GDD 18.1's rows, with the game's 16 terrains assigned to them. Terrains
 *  the chapter does not name (hills, highlands, forest, taiga, tundra, polar)
 *  fight as open ground — no modifier the chapter does not give. URBAN is
 *  not a terrain type but a density (below). */
export const TERRAIN_CLASS: Record<string, TerrainClass> = {
  MOUNTAINS: 'MOUNTAIN',
  ALPINE: 'MOUNTAIN',
  RAINFOREST: 'JUNGLE',
  SWAMP: 'JUNGLE',
  WETLAND: 'JUNGLE',
  MANGROVE: 'JUNGLE',
  DESERT: 'DESERT',
};

/** A province is an urban zone above the UN's "urban centre" density
 *  (Degree of Urbanisation, 2020): 1,500 people per km². */
export const URBAN_DENSITY = 1500;

export interface TerrainCombat {
  /** GDD 18.1's combat width, in BRIGADES: the chapter's divisions × 3 (a
   *  triangular division), at the middle of its range. Only this many fight
   *  on each side at once; the rest wait. */
  width: number;
  /** The defender's multiplier. */
  defence: number;
  /** Multipliers on attacking ARMOUR, and on defending INFANTRY. */
  armourAttack: number;
  infantryDefence: number;
  /** Close terrain: infantry's anti-armour weapons fight at full effect
   *  (an armoured column in a city or a jungle meets its ATGMs at 50 m). */
  close: boolean;
}

export const TERRAIN_COMBAT: Record<TerrainClass, TerrainCombat> = {
  // "8–12 divisions; no penalty, no bonus."
  OPEN: { width: 30, defence: 1, armourAttack: 1, infantryDefence: 1, close: false },
  // "1–2 divisions; +80% entrenchment."
  MOUNTAIN: { width: 4, defence: 1.8, armourAttack: 1, infantryDefence: 1, close: true },
  // "2–3 divisions; +20% concealment."
  JUNGLE: { width: 7, defence: 1.2, armourAttack: 1, infantryDefence: 1, close: true },
  // "6–8 divisions; heat attrition; visibility negated." (No combat modifier stated.)
  DESERT: { width: 21, defence: 1, armourAttack: 1, infantryDefence: 1, close: false },
  // "4–6 divisions; −30% armour, +50% infantry."
  URBAN: { width: 15, defence: 1, armourAttack: 0.7, infantryDefence: 1.5, close: true },
};

/** The owner's role matrix (WAR_MODEL.md) in numbers. A MODELLING CHOICE —
 *  the GDD gives roles, not values — kept so that the average brigade is ~1
 *  and the force model's totals still decide who is stronger overall; the
 *  roles decide WHERE each is strong.
 *    attack / defence  how hard it hits going in / holding
 *    hard              share of it that is armour (what anti-armour fire must defeat)
 *    antiArmour        how well its fire defeats armour (soft targets: always 1)
 *    holds             can take and hold ground (artillery cannot)
 *    support           fires into an ADJACENT engagement instead of joining it */
export interface Role {
  attack: number;
  defence: number;
  hard: number;
  antiArmour: number;
  holds: boolean;
  support: boolean;
}
export const ROLES: Partial<Record<UnitType, Role>> = {
  INFANTRY: { attack: 0.8, defence: 1.2, hard: 0, antiArmour: 0.6, holds: true, support: false },
  MECHANISED: { attack: 1, defence: 1, hard: 0.5, antiArmour: 0.8, holds: true, support: false },
  ARMOURED: { attack: 1.4, defence: 0.9, hard: 1, antiArmour: 1, holds: true, support: false },
  ARTILLERY: { attack: 1, defence: 0.3, hard: 0.2, antiArmour: 0.4, holds: false, support: true },
  AIRBORNE: { attack: 0.9, defence: 1, hard: 0, antiArmour: 0.5, holds: true, support: false },
  SPECIAL_FORCES: { attack: 0.4, defence: 0.4, hard: 0, antiArmour: 0.3, holds: true, support: false },
  // Engineers, supply, command and sensors: they help, and barely fight.
  SUPPORT: { attack: 0, defence: 0.15, hard: 0, antiArmour: 0.1, holds: false, support: false },
};

/** In close terrain infantry's anti-armour fire counts this much more. */
export const CLOSE_ANTI_ARMOUR = 1.5;

export const COMBAT = {
  /** Brigades in a district to one defender at which the occupation goes on through the fighting. */
  overwhelm: 3,
  /** Strength lost per day by each of two equal forces (Dupuy), set so a fair fight and a decisive breakthrough meet the D1 rules (combatDictionary CALIBRATION). */
  dailyLoss: 0.025,
  /** Below this strength a unit is combat-ineffective and falls back — the
   *  doctrinal 50% at which a formation can no longer fight as one. */
  breakAt: 0.5,
  /** Beaten below this share of its strength a brigade is no brigade any more: it is destroyed. */
  wreckAt: 0.05,
  /** Lost on the way out when the enemy takes the province they stand in (assumed: aircraft that cannot fly are left, and half the trucks of a battery). */
  leaves: { aircraft: 0.1, batteries: 0.25 },
  /** Strength a unit out of contact in its own territory recovers a day as
   *  replacements arrive — and every point of it is a stranger to the unit
   *  (it dilutes experience: ServiceRecord.replaced). */
  replacementPerDay: 0.01,
  /** Brigades per division, to read GDD 18.1's widths. */
  brigadesPerDivision: 3,
};

/* -- supply (slice 4, GDD 18.2 and 16.2) ----------------------------------------- */

/** "Armies trace supply via road/rail graph back to domestic hubs. Full
 *  supply = 100% effectiveness." Traced here over the province graph,
 *  through ground the unit's side holds (its own, its allies'), back to
 *  ground it holds AT HOME. */
export const SUPPLY = {
  /** Distance through held ground beyond home before the line strains: about
   *  a supply truck's daily round trip (US Army logistics planning puts the
   *  effective radius of a forward supply point at ~150 km). */
  fullKm: 250, // was 150 at district scale; provinces are ~1.7x wider since the merge
  /** By this distance the line has fallen to the bottom of the GDD's
   *  "partial supply (50–80%)" band, and stays there: further out it is
   *  thin, not gone. */
  floorKm: 500,
  partialFloor: 0.5,
  /** GDD 16.2: "Encircled or supply-cut forces degrade 5% combat
   *  effectiveness per Daily Tick" — */
  cutDecayPerDay: 0.05,
  /** — "collapse after 21 ticks without supply"; 18.2: "mass surrender
   *  events fire within 21 Daily Ticks regardless of defensive position". */
  surrenderDays: 21,
  /** A piece of its own country this large feeds the army in it when the road to the capital is cut (assumed: its share of the home ground still held). Before, a ring round the
   *  capital starved every brigade of the country at once, and three weeks later all of them laid down their arms; losing the capital did not. */
  feedsItself: 0.25,
};

/* -- detection and ambush (slice 7b) ---------------------------------------------- */

/** Hours from the order until a march meets an enemy standing in the next province: the two fight at the border, not at its middle. Ground nobody holds takes the whole march. */
export const CONTACT_HOURS = 24;

export const DETECTION = {
  /** A reconnaissance drone's ground coverage around its orbit: an MQ-9's or
   *  TB2's sensors from medium altitude reach roughly 50–100 km to the side;
   *  a patrol line sweeps about this radius. */
  isrRadiusKm: 150,
  /** Ground radar of an air defence battery, and what a warship's radar and helicopter find ashore (SPEC_SHIP 7): about a frigate's
   *  helicopter patrol, and half of a drone's. */
  radarRadiusKm: 80,
  shipRadiusKm: 120,
  /** The share of an enemy's brigades our agents inside that country report, per point of coverage. */
  spyShare: 0.5,
  /** Defenders the attacker had not seen, in close terrain (cities, jungle,
   *  mountains), fight the first day of the battle at this multiple — the
   *  ambush. A MODELLING CHOICE: the GDD names ambushes, not their weight;
   *  this is the jungle's concealment (+20%) and the city's infantry edge
   *  (+50%) taken together at their larger. */
  ambush: 1.5,
};

/* -- the enemy's commander (slice 8a) ---------------------------------------------- */

/** How an AI side decides to attack: like the "3:1 rule" of every staff
 *  college since the 19th century (US Army FM 3-0 plans with it), counted
 *  brigade for brigade; the ratio below has the defender's advantages in it. */
export const OFFENSIVE = {
  /** The attackers' fire over the defenders' with their advantage of place already counted (WAR_RULES.defenderEdge, their role in defence): infantry against infantry this is three brigades for each of theirs. Measured by the odds themselves (2026-12-28): it wins about eight times in ten. */
  ratio: 1.25,
  /** It plans once a week. */
  everyDays: 7,
  /** It draws brigades from about three days' march (wheeled ~100 km/day). */
  reachKm: 300,
  /** It commits at most this many brigades a week, so a war is fought in
   *  thrusts rather than a single lunge. */
  maxCommit: 12,
  /** A brigade below this strength is left to recover, not sent in. */
  minStrength: 0.8,
};

/** The covering force (slice 8b): how an AI side mans its frontier with the
 *  enemy once a war starts. A brigade per frontier province is the covering
 *  force every staff manual opens with — a screen that sees the enemy coming
 *  and buys the reserve time. Half the army at most goes forward; the other
 *  half is the depth and the counter-attack, as in FM 3-90's mobile defence
 *  (a fixing force and a striking force). */
/** The AI's marching orders share a daily routing budget, in A* nodes. A war
 *  that drags in sixty nations (measured: a coalition war in an 8-year India
 *  campaign) otherwise has every commander search the whole map every day —
 *  20 s of a game-day. Orders past the budget wait for tomorrow; the player's
 *  never do. Roughly three cross-continent searches. */
export const ROUTING = { dailyNodes: 80_000, supplyRetraces: 4, armiesPerDay: 6 };

export const COVER = {
  maxShare: 0.5,
  /** Orders a day — routing is paid for a few brigades at a time, the same
   *  pace the commander's counter-march is given. */
  ordersPerDay: 12,
  /** Days after a war opens in which an AI side stands up its army on the frontier at once. */
  musterDays: 3,
};

/* -- recovery (owner, 2026-12-21: units regain health idle in friendly territory, quickly on military bases) ---------------------- */

/** Strength a unit regains a day while it stands idle (no march, sailing, mission, raid or fire order) and out of the fighting, in ground
 *  its own side holds; and the multiple of that on a base of its own kind in the same province (an army base for brigades, an air base for
 *  squadrons and batteries, a naval base for ships). 1% a day heals a brigade in a hundred days; on a base, in about five weeks. */
export const RECOVERY = { idlePerDay: COMBAT.replacementPerDay, onBase: 3 };
