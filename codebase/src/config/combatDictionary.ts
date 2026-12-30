/**
 * ============================================================================
 *  AETHERION — THE COMBAT DICTIONARY  (slice D1; docs/SPEC_WAR_AND_DIPLOMACY.md 24.1 and 24.2)
 * ============================================================================
 *  Every number the war slices (S1 to S6) read: how fast a unit moves, what ground costs to cross, how many units a zone holds, how fast a unit digs
 *  in, what weather does, how long a unit's supply lasts and how fast a push without it collapses, how wide luck swings, and how a skill is learnt.
 *  A slice reads this file and decides nothing. The generated document is `docs/COMBAT_DICTIONARY.md` (`node scripts/combat-dict.mjs`); the checks
 *  `combat dictionary:` hold it to the calibration rules of the spec (24.1 D1) and fail if the document has drifted.
 *
 *  Measures: distance is ZONES (a province holds several) and PROVINCES, time is TURNS (a week); a battle runs in daily steps inside a turn.
 *  Every figure is a modelling choice, chosen to satisfy the rules in `CALIBRATION` below; where two rules clash the owner's wins.
 */
import type { TerrainId } from '@/config/terrain';

/* -- speed: zones a turn, one per live model (owner, 2026-12-21: foot 2, mechanised 4, fast recon 6) ------------------------------------------ */
export const SPEED: Record<string, number> = {
  // foot: two zones a turn; special forces and the future infantry are quicker on their feet
  'INF-01': 2, 'INF-05': 2, 'INF-03': 2, 'INF-04': 2, 'INF-02': 3, 'FUT-04': 3,
  // on lorries, on skis and mules, off the boats, with bridges and diggers
  'INF-07': 4, 'INF-08': 2, 'INF-09': 2, 'INF-10': 3,
  // tracked armour four, a wheeled carrier outruns it; the future tank and carrier are quicker still
  'ARM-01': 4, 'ARM-02': 4, 'ARM-03': 4, 'FUT-01': 5, 'VEH-02': 5, 'FUT-03': 5, 'VEH-01': 4, 'ARM-04': 6, 'ARM-05': 3, 'ARM-06': 4,
  // towed guns two, self-propelled and rocket artillery three (they must deploy to fire); missile batteries move like towed guns
  'FIR-01': 2, 'FIR-02': 3, 'ADA-01': 3, 'ADA-04': 2, 'FIR-03': 2, 'ADA-05': 2, 'ADA-02': 3, 'ADA-03': 2,
  // aircraft rebase by their own speed (zones a turn, limited by base range); helicopters eight in transit
  'AIR-02': 12, 'AIR-03': 14, 'ATK-02': 12, 'DRN-02': 8, 'ATK-01': 10, 'BMB-02': 8, 'BMB-04': 10, 'HEL-01': 8, 'AIR-04': 14, 'ATK-03': 12, 'ATK-04': 9, 'DRN-01': 8, 'DRN-03': 8,
  // ships by sea zone: surface four to eight, carriers four to five, submarines three to six
  'NAV-02': 8, 'NAV-03': 5, 'NAV-09': 5, 'NAV-10': 5, 'NAV-11': 5, 'NAV-04': 7, 'NAV-05': 7, 'FUT-05': 7, 'NAV-06': 5, 'NAV-12': 8, 'NAV-13': 8, 'NAV-07': 5, 'SUB-01': 5, 'SUB-02': 6, 'FUT-06': 6,
};

/** What the speeds mean on the map. A zone of the map is about two of the stages a province is measured in (they were made larger in December 2026), so a unit makes its zones a turn on them;
 *  `home`: over ground of its own side it goes by road and rail, twice as far in a turn. */
export const PACE = { stages: 2, home: 2, /** Fleets that meet settle it within a turn: their fire a day against the plain figure of the unit dictionary (sim/specFire). */ sea: 6 };

/* -- ground: what a zone hop costs by the land's kind (spec 16) ---------------------------------------------------------------------------- */
/** Multiplier on a hop's movement cost by terrain: open ground 1, hills and forest 1.5, desert 1.25, snow 1.4, mountain, jungle and swamp 2. */
export const HOP_COST: Record<TerrainId, number> = {
  GRASSLAND: 1, STEPPE: 1, SAVANNA: 1,
  HILLS: 1.5, HIGHLANDS: 1.5, FOREST: 1.5, TAIGA: 1.5,
  DESERT: 1.25,
  TUNDRA: 1.4, POLAR: 1.4,
  MOUNTAINS: 2, ALPINE: 2,
  RAINFOREST: 2, SWAMP: 2, WETLAND: 2, MANGROVE: 2,
};
/** What a road or a railway leaves of that cost; a river with no bridge or ford costs one extra hop. */
export const HOP_LINK = { road: 0.67, rail: 0.5, riverCrossing: 1 };
/** Below half strength or out of supply a unit is slower: its speed is multiplied by this. */
export const HOP_WEAK = 0.7;

/* -- zones: how many units stand in one ----------------------------------------------------------------------------------------------------- */
/** A zone holds this many units of one country, whatever they are and whatever goes on there: brigades, air defences, missiles, aircraft (owner, December 2026; it took the
 *  place of a limit that grew in a battle). Ships lie on the water, and a yard berths as many (config/installations). The rest wait in the next zone. */
export const ZONE_CAP = 3;

/* -- lethality (owner: realistic grind) ------------------------------------------------------------------------------------------------------- */
export const LETHALITY = {
  /** What an even fight costs each side in a day, as a share of its strength: between these. */
  fairPerDay: [0.02, 0.06] as const,
  /** A decisive breakthrough costs the loser at least this a day. */
  breakthrough: 0.1,
  /** The share of units that survive a battle (not destroyed) in an ordinary fight: at least. */
  surviveShare: 0.8,
};

/* -- entrenchment: dig-in over turns, lost on moving (spec 24.2) ------------------------------------------------------------------------------ */
export const ENTRENCH = {
  /** Gained each turn a unit holds, up to its cap. */
  perTurn: 0.1,
  /** Cap by ground (0..1 of the best cover): rock will not dig, soil does. */
  cap: { open: 0.6, broken: 0.8, hard: 0.4, urban: 0.9 },
  /** The extra defence at a full dig-in. */
  defenceBonus: 0.35,
  /** Kept when it moves one zone (a unit that attacks or marches loses it). */
  keptOnMove: 0,
};

/* -- weather and seasons (spec 22.5): multipliers on a hop's cost and on fire -------------------------------------------------------------- */
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASON_MOVE: Record<Season, { snow: number; mud: number; desert: number; other: number }> = {
  winter: { snow: 1.4, mud: 1.1, desert: 1, other: 1.15 },
  spring: { snow: 1.1, mud: 1.5, desert: 1, other: 1.1 },
  summer: { snow: 1, mud: 1, desert: 1.2, other: 1 },
  autumn: { snow: 1.1, mud: 1.3, desert: 1, other: 1.05 },
};
/** Daily weather: chance by season of a bad day, and what it does (multiplier on air sorties, naval speed, recon sight, and fire). */
export const WEATHER = {
  badDayChance: { winter: 0.35, spring: 0.3, summer: 0.15, autumn: 0.3 } as Record<Season, number>,
  airSorties: 0.4, shipSpeed: 0.8, sight: 0.5, fire: 0.9,
  /** Cold bleeds strength a turn from units not in supply and not in a town. */
  coldBleedPerTurn: 0.02,
};

/* -- supply and attrition (spec 16.2): reach in zones; carry and bleed by how a unit moves --------------------------------------------------- */
export const SUPPLY = {
  /** Zones from a depot, base, port or airhead a unit still draws supply. */
  reach: { depot: 4, base: 5, port: 6, airhead: 3, leased: 5 },
  /** Turns of food and of oil a brigade carries for when nothing reaches it (docs/SPEC_DOMINATION.md 5.1). */
  carries: 4,
  /** What a brigade in enemy land takes from the stores at home every turn, on top of what it takes anywhere: thousand barrels by how it moves, thousand tonnes of food; more for each stage of the way it comes, up to `most` times. */
  abroad: { oil: { foot: 2, wheeled: 6, tracked: 12, rotor: 3, air: 0, drone: 1, ship: 0, sub: 0 } as Record<string, number>, food: 0.2, perStage: 0.15, most: 3 },
  /** With nothing left to eat, each turn: morale lost from the first, strength from this turn on (mechanised loses it faster than foot). */
  starveFrom: 3,
  bleedPerTurn: { foot: 0.03, wheeled: 0.06, tracked: 0.07, rotor: 0.05, air: 0.05, drone: 0.04, ship: 0.02, sub: 0.02 } as Record<string, number>,
  /** The partial-supply band runs from the depot reach to this many times it, then stays thin (never gone while a line holds). */
  bandFactor: 2,
  moraleLossPerTurn: 12,
  fireWhenOut: 0.6,
  /** A country with no ammunition left: its brigades defend at this share of their fire, and nobody attacks. */
  noShells: 0.45,
  /** Turns of ammunition a unit carries (it runs out before fuel or food). */
  ammoTurns: 2,
  /** A deep push collapses in a few turns, never one and never a dozen: between these many turns out of supply from full strength to half. */
  collapseTurns: [3, 8] as const,
};

/* -- luck (spec 1 and 12 item 4): small, bounded, seeded; upsets one in a hundred, independent, never smoothed ------------------------------------ */
export const LUCK = {
  /** A fair day's swing on a side's fire, as a share, at no uncertainty. */
  swing: 0.06,
  /** The swing grows with uncertainty (fog, bad weather, surprise, new doctrine, low competence, bad supply) by this much for each, to a cap. */
  perUncertainty: 0.02,
  maxSwing: 0.2,
  /** Chance an eligible engagement ends in an upset: one in a hundred. */
  upsetRate: 0.01,
  /** An upset needs this many lined-up factors besides a generation gap of one; a gap of two needs three more (spec 1). */
  factorsNeeded: { 0: 0, 1: 2, 2: 3, 3: 4 } as Record<number, number>,
  /** No single factor beats a two-generation gap: a side's total bonus from one cause is capped at this share. */
  singleFactorCap: 0.25,
};

/* -- competence: per skill 0..100 (spec 1) --------------------------------------------------------------------------------------------------- */
export const SKILLS = [
  'armour', 'assault', 'defence', 'artillery', 'night', 'amphibious', 'siege', 'airToAir', 'airToGround', 'antiShip', 'antiSub', 'airDefence', 'logistics',
] as const;
export type Skill = (typeof SKILLS)[number];
export const COMPETENCE = {
  /** A new unit starts here in each skill its kind uses; the nation's training lifts it by its level (see `START_SKILL`). */
  start: 40,
  /** What a day of battle teaches in the skills it used, and what a turn of drill does in the one skill drilled (a turn of fighting teaches more, and costs lives). */
  perBattleDay: 0.6,
  perDrillTurn: 1.5,
  /** Joint drill with allies teaches this many times more. */
  jointFactor: 1.5,
  /** Drills teach up to here and no further: only fighting makes a veteran. */
  drillMost: 70,
  /** Skill fades each turn without use, towards `floor`, as a share of what is above it. The floor is what garrison life keeps up (the starting rating): a unit
   *  that drills one skill is never worse in the others than one that never drilled. */
  fadePerTurn: 0.004,
  floor: 40,
  /** Veterans break later: the morale hold at skill 100 over skill 0, as a share. */
  veteranHold: 0.3,
  /** How much of a skill's rating goes into fire: at 100 the unit fires this much above, at 0 this much below, a skill-40 unit exactly 1. */
  fireSpread: 0.25,
};
/** Which skills a kind of unit uses. */
export const SKILLS_OF: Record<string, Skill[]> = {
  INFANTRY: ['assault', 'defence', 'night'], AIRBORNE: ['assault', 'amphibious'], SPECIAL_FORCES: ['assault', 'night', 'siege'],
  MECHANISED: ['armour', 'assault', 'logistics'], ARMOURED: ['armour', 'assault', 'logistics'], ARTILLERY: ['artillery', 'siege', 'logistics'],
  FIGHTER: ['airToAir'], STRIKE: ['airToGround', 'antiShip'], BOMBER: ['airToGround', 'siege'], HELICOPTER: ['airToGround', 'armour'],
  DESTROYER: ['antiShip', 'antiSub', 'airDefence'], FRIGATE: ['antiSub', 'airDefence'], CARRIER: ['airToAir', 'logistics'], SUBMARINE: ['antiShip', 'antiSub'],
  AMPHIBIOUS: ['amphibious', 'logistics'], BALLISTIC: ['artillery'], CRUISE: ['artillery'], COASTAL: ['antiShip'],
};

/* -- how a nation trains to fight (S9; spec 1, 22.4) ------------------------------------------------------------------------------------------------- */
/** An exercise: turns off the line; money as a share of the unit's yearly running cost; ammunition as a share of one attack's; fuel as so many times what it burns standing. */
export const DRILL = { turns: 4, costShare: 1 / 12, ammo: 0.5, fuel: 2, /** With a partner: turns it takes the memory of it to halve, and joint exercises that make a partner as ready to sell us arms as training can. */ partnerHalfLife: 52, partnerFull: 3 };
/** What having trained together is worth to a seller of arms, at its fullest: points of regard and trust towards the closeness an arms order needs, and a share off the maker's margin. */
export const DRILL_FRIENDS = { regard: 8, trust: 6, margin: 0.5 };
/** Computer-played countries: one unit in so many on exercise at a time, in peace. */
export const DRILL_AI = { oneIn: 12 };

/** National doctrine: what the whole army is trained for. Points on each skill of every unit; each row adds 30 and takes 15, so none is simply better. */
export interface DoctrineRow { name: string; says: string; skills: Partial<Record<Skill, number>> }
export const DOCTRINES = {
  manoeuvre: { name: 'Manoeuvre', says: 'Armour strikes fast and deep. Weaker in sieges and at holding ground.', skills: { armour: 12, logistics: 10, night: 8, siege: -8, defence: -7 } },
  depth: { name: 'Defence in depth', says: 'Layered lines and air defence wear an attacker out. Weaker on the attack.', skills: { defence: 14, airDefence: 10, siege: 6, assault: -8, armour: -7 } },
  firepower: { name: 'Firepower', says: 'Guns and bombs do the work before the infantry moves. Weaker at night and on beaches.', skills: { artillery: 14, siege: 8, airToGround: 8, night: -8, amphibious: -7 } },
  sea: { name: 'Sea control', says: 'The fleet comes first, and landings with it. Weaker with tanks and guns on land.', skills: { antiShip: 12, antiSub: 10, amphibious: 8, armour: -8, artillery: -7 } },
  air: { name: 'Air superiority', says: 'Win the sky, then strike from it. Weaker in ground attacks and at hunting submarines.', skills: { airToAir: 12, airToGround: 12, airDefence: 6, assault: -8, antiSub: -7 } },
  people: { name: 'People’s war', says: 'Infantry that knows the ground, in light and dark. Weaker in the air and with tanks.', skills: { night: 12, assault: 10, defence: 8, airToAir: -8, armour: -7 } },
} satisfies Record<string, DoctrineRow>;
export type DoctrineId = keyof typeof DOCTRINES;
export const DOCTRINE_IDS = Object.keys(DOCTRINES) as DoctrineId[];
/** Changing it: a share of a year's defence budget; turns until the army has learnt it (its fights are less certain meanwhile); turns before it can be changed again. */
export const DOCTRINE_CHANGE = { cost: 0.05, turns: 26, again: 52 };
/** What each country trains for when the campaign begins (our reading of its forces and its wars). Unlisted: manoeuvre with modern equipment, people's war where a soldier has little money behind them, otherwise defence in depth. */
export const DOCTRINE_OF: Record<string, DoctrineId> = {
  USA: 'air', ISR: 'air', SAU: 'air', ARE: 'air', QAT: 'air', SGP: 'air', CAN: 'air',
  GBR: 'sea', JPN: 'sea', AUS: 'sea', ITA: 'sea', GRC: 'sea', ESP: 'sea', PRT: 'sea', NLD: 'sea', IDN: 'sea', PHL: 'sea', CHL: 'sea', NZL: 'sea', MYS: 'sea', BRA: 'sea',
  RUS: 'firepower', CHN: 'firepower', PRK: 'firepower', KOR: 'firepower', TUR: 'firepower', BLR: 'firepower', SYR: 'firepower', KAZ: 'firepower', AZE: 'firepower', IRQ: 'firepower',
  FRA: 'manoeuvre', DEU: 'manoeuvre', POL: 'manoeuvre', IND: 'manoeuvre', EGY: 'manoeuvre', JOR: 'manoeuvre',
  UKR: 'depth', PAK: 'depth', TWN: 'depth', FIN: 'depth', CHE: 'depth', SWE: 'depth', EST: 'depth', LVA: 'depth', LTU: 'depth', ARM: 'depth', ROU: 'depth',
  IRN: 'people', VNM: 'people', AFG: 'people', CUB: 'people', YEM: 'people', ERI: 'people', ETH: 'people', LAO: 'people', DZA: 'people', VEN: 'people', MMR: 'people',
};
export const DOCTRINE_FIT = { manoeuvre: 3.6, /** Defence budget behind each soldier, dollars a year. */ people: 9000 };

/** What a general adds to the skills of the units under them, by what they are known for. */
export const COMMANDER_SKILLS: Record<string, Partial<Record<Skill, number>>> = {
  tactician: { assault: 12, defence: 12, night: 6 },
  strategist: { airToAir: 8, airToGround: 8, antiShip: 8, antiSub: 8, airDefence: 8, logistics: 8 },
  armour: { armour: 18, logistics: 6 },
  artillery: { artillery: 18, siege: 12 },
  logistician: { logistics: 15 },
};
/** A general learns from winning and may fall at the front; good ones steady their men, and losing one shakes them. */
export const COMMANDERS = {
  /** Competence (0 to 1) gained for each battle won, up to the most. */
  perWin: 0.02, winMost: 0.2,
  /** Chance of being killed in each battle fought, won or lost. */
  dies: { won: 0.01, lost: 0.03 },
  /** Share of a day's morale loss a general of full competence, not stretched, spares the units under them. */
  steadies: 0.3,
  /** Morale the units under them lose when they are killed, sacked or taken from them. */
  lost: 10,
};

/* -- morale (spec 22.3) --------------------------------------------------------------------------------------------------------------------------- */
export const MORALE = {
  full: 100,
  /** A unit below this routs, below `surrender` and cut off it surrenders. */
  rout: 25,
  surrender: 10,
  /** Lost in a day by cause (share of the full scale). */
  loss: { heavyLosses: 12, encircled: 15, noSupply: 8, defeat: 10, badNews: 3 },
  /** Regained in a turn at rest in friendly ground, and in a base of its own kind. */
  restPerTurn: 10,
  basePerTurn: 20,
};

/* -- the rules the checks hold the table to (spec 24.1 D1) ---------------------------------------------------------------------------------------- */
export const CALIBRATION = {
  foot: 2, mechanised: [4, 5] as const, towed: 2, selfPropelled: 3, helicopter: 8,
  surfaceShips: [4, 8] as const, carriers: [4, 5] as const, submarines: [3, 6] as const,
  /** A siege of a typical city lasts weeks, not days. */
  siegeWeeks: [3, 20] as const,
  /** A two-generation gap wins this many of a hundred. */
  gapWins: 99,
  /** A fair fight in the open (equal forces): the two sides' mean loss a day, and the least and most either side loses; a decisive breakthrough (three to one) costs the beaten side at least this much; most units survive: the winner keeps at least this share. */
  fairMean: [0.02, 0.06] as const,
  fairEach: [0.015, 0.08] as const,
  breakthrough: 0.1,
  winnerKeeps: 0.5,
};

/* -- unit state at the start (spec 1: age, wear, morale, skills) ------------------------------------------------------------------------------- */
export const UNIT_STATE = {
  /** Years old a unit with no birthday counts as (one made up for a report); every unit on the map has its own. */
  startAgeYears: 8,
  /** How much of its life a unit of the starting force has behind it: `mid` in an army of generation `gen`, more by `perGen` for each generation behind it, spread evenly this far each way (SPEC_ARMS 11: a generation 3 army is mostly in mid-life). */
  start: { mid: 0.35, gen: 4.5, perGen: 0.08, spread: 0.3, least: 0.02, most: 0.85 },
  /** Wear is the share of its life used up (its years over UNIT_LIFE), and this much for each day of battle. */
  wearPerBattleDay: 0.004,
  /** A unit below `hurtBelow` of its strength wears faster: at half strength, half of `hurt` times the years go by on top. */
  hurtBelow: 0.95,
  hurt: 3,
  /** Kept up badly (the depots short of materials or rare materials): the years count up to this much more. */
  neglect: 1,
  /** As good as new up to `sound`; `worn` out at 1, fighting at `atWorn`; past repair at `spent`, fighting at `floor`, and then it is retired whatever we say. Gently, then steeply (war spec 24.5). */
  sound: 0.6,
  worn: 1,
  spent: 1.4,
  atWorn: 0.85,
  floor: 0.5,
  /** Refurbished: this share of its price new, these turns out of action, back to `back` of its life (`more` further on for each time before), at most `most` times, and not before `from`. */
  refit: { cost: 0.3, turns: 6, back: 0.45, more: 0.2, most: 2, from: 0.6 },
  /** New weapons out of our plants: the training and the fitting, as a share of what they cost. */
  upgradeCost: 0.1,
  /** Retired and scrapped: what the metal brings, as a share of its price new. */
  scrap: 0.02,
  /** ...and the share of its steel and aluminium that can be melted down. */
  metal: 0.3,
  /** Kept in reserve (store/reserve): the share of its upkeep, and the turns until it is back. */
  reserve: { upkeep: 0.1, turns: 4 },
  /** Kept as it is: asked again after so many turns. */
  askAgain: 52,
  /** New weapons asked of a plant: asked again after so many. */
  askMade: 12,
  /** What the others see to in a month, and how worn a unit gets before they stop waiting for new weapons. */
  aiPerMonth: 2,
  aiWaits: 1.1,
  /** Years a missile keeps. */
  missileYears: 15,
};

/** Years a unit serves before it is worn out, by the code of what it is equipped with; the rest by its domain. Service lives of the real things, rounded: a rifle or a hull lasts long, a fighter's airframe less, a drone little. */
export const UNIT_LIFE: Record<string, number> = {
  'INF-01': 40, 'INF-05': 45, 'INF-02': 30, 'INF-03': 35, 'INF-04': 40, 'FUT-04': 20, 'INF-07': 35, 'INF-08': 40, 'INF-09': 35, 'INF-10': 35,
  'ARM-01': 40, 'ARM-02': 40, 'ARM-03': 35, 'FUT-01': 25, 'VEH-02': 35, 'FUT-03': 20, 'VEH-01': 35, 'ARM-04': 35, 'ARM-05': 40, 'ARM-06': 35,
  'FIR-01': 45, 'FIR-02': 35, 'ADA-01': 30, 'ADA-04': 25, 'FIR-03': 25, 'ADA-05': 25, 'ADA-02': 30, 'ADA-03': 30,
  'AIR-02': 30, 'AIR-03': 30, 'ATK-02': 30, 'ATK-01': 35, 'DRN-02': 10, 'HEL-01': 30, 'BMB-02': 35, 'BMB-04': 35, 'AIR-04': 30, 'ATK-03': 30, 'ATK-04': 40, 'DRN-01': 12, 'DRN-03': 10,
  'NAV-02': 35, 'NAV-03': 40, 'NAV-09': 35, 'NAV-10': 35, 'NAV-11': 50, 'NAV-04': 30, 'NAV-05': 35, 'NAV-06': 40, 'NAV-12': 25, 'NAV-13': 40, 'NAV-07': 35, 'SUB-01': 33, 'SUB-02': 40, 'FUT-05': 15, 'FUT-06': 10,
};
export const LIFE_BY_DOMAIN: Record<string, number> = { land: 35, air: 30, naval: 35, missile: 25, drone: 10, recon: 10 };

/** The words a player reads for each skill (no ids on screen). */
export const SKILL_LABELS: Record<Skill, string> = {
  armour: 'armoured manoeuvre', assault: 'infantry assault', defence: 'defence and fieldworks', artillery: 'artillery', night: 'night and weather fighting',
  amphibious: 'amphibious landings', siege: 'siege warfare', airToAir: 'air combat', airToGround: 'ground attack from the air', antiShip: 'anti-ship warfare',
  antiSub: 'anti-submarine warfare', airDefence: 'air defence', logistics: 'supply and logistics',
};

/* -- ground battles (spec 3 and 17): phases, flanks, reserves, pursuit, clusters ------------------------------------------------------------------ */
export const BATTLE = {
  /** The first day of a fight is the approach: positions are taken, recon and surprise count; the line fights from the second. */
  approachDays: 1,
  /** Extra fire for each further direction the attackers come from (a defender cannot face them all), up to the cap. */
  flankPerDirection: 0.12,
  flankCap: 0.36,
  /** A line below this share of its starting strength has lost its cohesion: reserves go in. */
  reserveCommitAt: 0.75,
  /** The share of its strength a committed reserve adds back to the line's fire (it is fresh). */
  reserveFresh: 0.2,
  /** Days of a fight with neither side's losses ahead by this margin make a stalemate (a hold, not a break). */
  stalemateMargin: 0.15,
  stalemateDays: 4,
  /** The loser's strength lost on the retreat, by how hard it is pursued: mobile units in the winner's force, no road, rain, cut off. */
  pursuit: { base: 0.04, perMobileShare: 0.1, noRoad: 0.03, rain: 0.02, cutOff: 0.12 },
  /** Morale lost on a retreat (share of the full scale), more if pursued. */
  retreatMorale: { clean: 10, pursued: 20 },
  /** A broken side's units inside an encirclement: share that surrenders (the rest tries to break out at a cost of this share of strength). */
  trapped: { surrender: 0.5, breakoutCost: 0.25 },
  /** Cluster size in provinces: a big nation is capped, a small one may be one whole cluster (never a large country). */
  /** A border whose crossing is slower than this (an unbridged great river, a crest) is a natural boundary a cluster does not cross. */
  barrierBelow: 0.6,
  clusterCap: { big: 4, small: 8, smallNationProvinces: 12 },
  /** Prisoners taken from a broken line, share of what it lost. */
  prisoners: 0.3,
  /** Of the tanks and guns of a brigade that gives up, the share the winner can use (war spec 22.8). */
  captured: 0.3,
};

/* -- sieges (spec 3.3, 12.3 and 17): the rule is CALIBRATION.siegeWeeks, a city nobody relieves holds out for weeks, not days ------------------------- */
export const SIEGE = {
  /** Turns of food in a city when the ring closes: a town's, what a big city adds (all of it at `bigAt` people), a capital's, a fortified place's, the most. */
  stores: { base: 3, big: 4, bigAt: 3_000_000, capital: 2, perFort: 0.5, max: 12 },
  /** Turns of food that come in for each turn a road or the port is open. */
  refillPerTurn: 1,
  /** People one air transport keeps fed. */
  airliftFeeds: 300_000,
  /** Share of a province's people in its city when the city list does not know it. */
  townShare: 0.3,
  /** The city's share of what the province makes, lost while the ring is closed: at least and at most. */
  cityShare: [0.3, 0.9] as const,
  /** Civilians dead a turn, as a share of the people inside: while there is food, for each turn of hunger, at most, and what shelling adds. */
  deaths: { fed: 0.0001, hungryPerTurn: 0.001, hungryMax: 0.005, shelled: 0.0003 },
  /** Morale a garrison loses a turn while it eats, and what shelling adds; hungry it loses SUPPLY.moraleLossPerTurn. */
  morale: { fed: 2, shelled: 5 },
  /** With the food gone a garrison gives up at this morale, or after this many turns without. */
  giveUpMorale: 25,
  lastTurns: 3,
  /** Legitimacy a turn of siege costs each government (times the city's weight, at most 1), the most sieges can move it, and the turns it takes to fade by half. */
  shame: { fed: 0.15, hungry: 0.8, most: 12, halfLifeTurns: 13 },
  /** The besieger lets civilians out: what is left of the deaths and of the shame, how much less is eaten, and the share of the people who leave a turn. */
  corridor: { deaths: 0.35, shame: 0.3, eats: 0.75, leavePerTurn: 0.04 },
  /** Points of unrest in the province: while surrounded, for each turn of hunger, at most. */
  unrest: { surrounded: 4, perHungryTurn: 4, max: 24 },
  /** Storming a city: the attackers' fire in its streets, less again with nobody there trained for sieges; an AI storms at this many to one. */
  assault: { fire: 0.75, untrained: 0.8, aiRatio: 4 },
  /** A breakout meets the ring where it is thinnest: the odds against an equal force there, what each doubling adds, the bounds, and how many provinces it can cross. */
  breakout: { even: 0.5, perDoubling: 0.25, least: 0.05, most: 0.95, reach: 3 },
  /** Days in a row a road must be open for the siege to be over. */
  liftDays: 3,
  /** Wear on a besieged province's works is patched at this share of the usual rate. */
  patch: 0.25,
  /** A city that falls after a siege, and one that is relieved: standing at home and in the world, times the city's weight. */
  fall: { legitimacy: { loser: 6, winner: 3 }, prestige: { loser: 6, winner: 4 } },
  relieved: { legitimacy: 3, prestige: 3 },
};

/* -- the air war (D5's air half; spec 4 and 24.2): the rules are AIR_CALIBRATION, held by the checks ------------------------------------------------ */
export const AIR_WAR = {
  /** Fighters on patrol over the same sky: the most a squadron loses in a day of it, however badly outmatched (it breaks off). */
  contestMost: 0.1,
  /** Share of the fighting strength over a sky at which one side holds it; between the two it is contested. */
  holdsAt: 0.67,
  /** A strike nobody saw coming: the chance of it when the other side has no early-warning aircraft, radar vehicle or long-range site watching, the chance with
   *  stealth aircraft leading, and what is left of the fighters that would have gone up to meet it. */
  surprise: { chance: 0.15, stealth: 0.5, scramble: 0.4 },
  /** Fire of the side an upset favours. */
  upsetFire: 1.5,
  /** Skill rating between the two sides that counts as one of the factors of an upset. */
  skillGap: 15,
  /** Share of its aircraft a base still gets up when its runways are as damaged as they can be without being shut. */
  crateredSorties: 0.4,
  /** Share of a site's fire an aircraft meets that only crosses its circle on the way to somewhere else. */
  transit: 0.35,
  /** How much of a site's fire finds each aircraft, by model: stealth, and low flying under the radar (everything else meets all of it). */
  exposure: { 'AIR-03': 0.35, 'ATK-02': 0.25, 'BMB-04': 0.3, 'BMB-05': 0.25, 'DRN-02': 0.6, 'ATK-01': 0.85, 'HEL-01': 0.8, 'ATK-03': 0.35, 'ATK-04': 1.3, 'DRN-01': 0.9, 'DRN-03': 0.8 } as Record<string, number>,
  /** Exposure at or below which an aircraft counts as stealthy. */
  stealthy: 0.4,
  /** Missiles one site, battery or ship can shoot at in a turn: beyond it the salvo leaks. A ship's is times its air-defence role. */
  shotsPerTurn: { SAM_MEDIUM: 16, SAM_LONG: 48, ship: 24 } as Record<string, number>,
  /** Chance one shot stops one missile, at full effectiveness. */
  shotChance: {
    CRUISE: { SAM_MEDIUM: 0.6, SAM_LONG: 0.75, ship: 0.6 },
    BALLISTIC: { SAM_MEDIUM: 0, SAM_LONG: 0.5, ship: 0.3 },
  } as Record<'CRUISE' | 'BALLISTIC', Record<string, number>>,
  /** What is left of that chance against a missile built to slip through (the arms slices name which missiles are which). */
  slips: { plain: 1, stealth: 0.6, hypersonic: 0.35 },
  /** A strong site draws the blow: at this effectiveness or better it takes this share of the damage on itself, times its effectiveness, and what is left is ignored below `weak`
   *  points of damage. */
  absorb: { least: 0.5, share: 0.4, weak: 8 },
  /** An AI keeps this share of its fighters on the ground to answer strikes, and puts up at most this many patrols over a front. */
  ai: { atHome: 0.5, patrols: 3 },
};
export const AIR_CALIBRATION = {
  /** Aircraft two generations ahead win this many of a hundred equal-sized fights. */
  gapWins: 99,
  /** Equal squadrons in a day of fighting each lose between these shares (the Battle of Britain's rate was about 1.3% a day). */
  fairDay: [0.01, 0.04] as const,
  /** A salvo this many times what a site can shoot at in a turn leaks at least this share. */
  saturated: { times: 3, leaks: 0.6 },
};

/* -- the war at sea (D5's naval half; spec 5, 12.2, 24.2, 24.3): the rules are SEA_CALIBRATION, held by the checks ----------------------------------- */
export const BLOCKADE = {
  /** What a full-strength ship on station is worth, in destroyers. A submarine sinks shipping but cannot stop and search it. */
  worth: { CARRIER: 1.5, DESTROYER: 1, FRIGATE: 0.8, SUBMARINE: 0.6, AMPHIBIOUS: 0.2 } as Record<string, number>,
  /** Destroyers it takes to close a stretch of sea: a bare coast, and more for each tier of the best harbour on it. */
  need: { base: 2, perHarbour: 1 },
  /** The harbour a coastal province has from the start, by its people: one tier for each of these it reaches. What is built there adds to it. */
  harbourPeople: [200_000, 1_000_000, 3_000_000, 8_000_000, 15_000_000],
  /** A coastal battery in reach counts against the ships as this many destroyers. */
  shoreGuns: 0.5,
  /** Share of the blockaders' work lost when the other side alone holds the sky over them; what a storm leaves of it (by the season's share of stormy days). */
  enemySky: 0.5, badWeather: 0.6,
  /** Ships far from any port of ours or our partners do less: full up to `full` km, falling to `least` at `none` km. A supply ship with them makes up for it. */
  supply: { full: 3000, none: 9000, least: 0.4 },
  /** A port that loses less than this is not blockaded at all; a besieged port that loses this much no longer feeds its city. */
  noticed: 0.05, starves: 0.5,
  /** Days it can lapse before it counts as over; the share of our sea trade from which losing it is grave news. */
  lapse: 3, grave: 0.1,
  /** Blockading a country we are not at war with: what it thinks of us, what everyone else does, and our prestige (spec 5: grounds for war). */
  peace: { regard: 40, world: 6, prestige: 5 },
  /** Neutral ships a turn that try to run it (its largest trading partners), how often one bound for our enemy will not turn back and is taken, how often it is sunk rather
   *  than seized, and what each costs us with its country. */
  neutral: { ships: 3, resist: 0.35, sunk: 0.2, regard: { 'turned back': 1, seized: 6, sunk: 20 } as Record<string, number> },
};
export const SEA_WAR = {
  /** Finding the enemy: each side's eyes over a stretch of sea are its ships', more for a carrier and for aircraft overhead. The side that finds the other first fires alone at
   *  first: the other's fire on the first day is cut to `late`. */
  eyes: { CARRIER: 2, DESTROYER: 1, FRIGATE: 0.8, SUBMARINE: 1.2, AMPHIBIOUS: 0.2,  } as Record<string, number>,
  eyesAloft: 2, late: 0.5,
  /** Chance a day that one full-strength ship that hunts submarines finds one, the most any number of them can reach, and what is left of it against a quiet modern boat. */
  sonar: { perShip: 0.35, most: 0.9, quiet: 0.6 },
  /** Generation from which a submarine is a quiet one. */
  quietFrom: 4,
  /** Breaking off: a side this many times weaker tries to get away and make for port; the chance a day, and less or more by how fast it is against them. */
  breakOff: { outmatched: 3, chance: 0.5, speed: 0.3 },
  /** Fire of the side an upset favours. */
  upsetFire: 1.5,
  /** A ship crippled in a battle its side is losing is run down and sunk this often; otherwise it gets away to port. */
  caught: 0.4,
  /** Troops at sea: brigades carried by whatever shipping can be pressed into service, and by each amphibious ship. Found by enemy warships with none of ours beside them, a
   *  brigade loses this much of itself a day for each destroyer's worth that finds it (shared among those sailing together), and below `lost` nobody comes ashore. */
  convoy: { pressed: 3, perShip: 2, dailyLoss: 0.25, lost: 0.3 },
  /** Landing on a held coast: attack left on the first day, and what shore batteries and an enemy sky take off that in turn. */
  beach: { shoreGuns: 0.85, enemySky: 0.8 },
  /** Airborne drops: brigades in the air at once, attack left on the first day (they land light), and turns they fight on what they carried. */
  drop: { lift: 2, light: 0.7, carries: 1 },
};
export const SEA_CALIBRATION = {
  /** A carrier alone against submarines is lost, or driven off, more often than one with two escorts: at least this many times as often. */
  escortsMatter: 2,
  /** Three submarines beat two destroyers' worth of ships that cannot hunt them, this often in a hundred. */
  submarinesWin: 90,
  /** Two destroyers on station leave a great harbour (tier 5) at least this open; three close a coast with no harbour. */
  openAtTwo: 0.6,
};

/* -- what the war ledger counts (spec 22.10): provisional, D2 weighs them for the peace table ------------------------------------------------------- */
export const WAR_SCORE = {
  /** A battle won; each brigade's worth of the enemy destroyed. */
  battleWon: 2, perBrigade: 1,
  /** A province taken, times what its city weighs. */
  zone: 5,
  /** A siege that ends with the city taken, or broken, times the city's weight. */
  siegeFell: 5, siegeBroken: 3,
  /** An enemy squadron's worth of aircraft shot down; an installation (power, rail, port, runway) knocked out by a strike. */
  squadronDowned: 1, knockedOut: 1,
  /** A warship sunk; a turn of blockade that stops all of a country's sea trade (less by the share it stops). */
  shipSunk: 2, blockadeTurn: 2,
};
