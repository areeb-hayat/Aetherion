/**
 * ============================================================================
 *  AETHERION — THE HARD WAR  (WAR_MODEL slice 12; single source of truth)
 * ============================================================================
 *  Why a district is hard to take, and why a small force that has prepared can
 *  hold a large one that has not. Every number here is a MODELLING CHOICE (the
 *  GDD gives roles and ranges, not weights) unless a source is named; the
 *  proofs in `pnpm check` ("war model: the hard war") assert the relationships
 *  between them rather than the figures, so a retune cannot silently break the
 *  promise: preparation beats numbers, and numbers still beat nothing.
 *
 *  Nothing here is random. A reason the player reads is built from `label`s
 *  below, never from an identifier (CLAUDE.md "Plain words").
 */
import type { UnitType } from '@/config/units';

/* -- 1. the hold: a district is taken over time, not on contact ---------------------- */

export const HOLD = {
  /** Days one brigade needs to take an empty, ordinary district (a rural one,
   *  no works, no resistance): a town hall, a bridge, a crossroads. */
  baseDays: 3,
  /** The quickest any district falls and the longest anything holds out. */
  minDays: 1,
  maxDays: 75,
  /** Extra resistance from a built-up district: scales with how close its
   *  density is to the UN's urban-centre line (config/combat URBAN_DENSITY),
   *  by square root so a market town already resists. A city is a siege. */
  urban: 2.2,
  /** Per tier of fortification: concrete has to be reduced, not walked into. */
  fort: 0.55,
  /** Per unit the ground's defence score exceeds open ground (mountains 1.8). */
  ground: 1.1,
  /** Per tier of obstacles (mines, wire, demolitions) laid in the district. */
  mines: 0.5,
  /** The capital: a government that will not move. Added resistance. */
  capital: 3,
  /** Bigger districts take longer to cover: resistance × (area / ref)^exp. */
  refAreaKm2: 8_000,
  sizeExp: 0.3,
  /** Resistance scales with how unwilling the people are: unrest 0..100. */
  unrest: 0.012,
  /** A developed state's cities are harder (offices, concrete, utilities): urban resistance x (1 + this x development 0..1). */
  devUrban: 0.6,
  /** A big, dense city is a siege of its own: added resistance at full density and bigCityPop people (street fighting, rubble, civilians). */
  city: 1.4,
  bigCityPop: 3_000_000,
  /** A bank province of a navigable river reach: resistance per reach (capped by REACH.maxReaches). */
  river: 0.45,
  /** Resistance per sqrt(brigade-equivalents of local force still standing): militia, police, reservists. */
  local: 1.1,
  /** More brigades on the ground cover it faster, by square root. */
  garrisonExp: 0.5,
  /** Roads let an occupier consolidate: relief per infrastructure tier (of 5). */
  roadRelief: 0.08,
  /** Progress lost a day when no taker stands in the district, and when the
   *  rightful holder is back in it (a counter-attack unwinds the clock fast). */
  fadePerDay: 0.12,
  contestedUnwind: 2,
  /** Retaking your own ground is easier than the first taking: the people help. */
  liberationEase: 0.5,
} as const;

/* -- 2. dig-in, fatigue ---------------------------------------------------------------- */

export const DIG = {
  /** The most a long-standing defender adds to its fire (field works, sited
   *  weapons, registered fire). US Army FM 3-90: a prepared position roughly
   *  doubles a defender's worth; half of that is the fortification slot's own
   *  per-tier value, so dig-in alone gives the other half. */
  max: 0.5,
  /** Days to reach ~63% of it. */
  tauDays: 10,
  /** The entrenchment posture digs this much faster. */
  entrenchRate: 2,
  /** Dig-in scales with how well the ground holds a work (config/terrain's
   *  `building` score is -1..+1; frozen ground and bog are slow to dig). */
  groundReach: 0.4,
  /** A unit that has not moved for this many days is as dug-in as it will be. */
  capDays: 60,
} as const;

export const FATIGUE = {
  /** Added a day to units fighting as the attacker / the defender. */
  attack: 0.04,
  defend: 0.015,
  /** Taken off a day out of contact. */
  rest: 0.05,
  /** Fire lost at full fatigue. */
  fireLoss: 0.35,
  /** A forced march (+ASSAULT's doubling) arrives this tired. */
  forcedMarch: 0.15,
  /** A unit this tired will not be sent forward by the AI commander. */
  aiLimit: 0.5,
} as const;

/* -- 3. postures --------------------------------------------------------------------------- */

export type Posture = 'HOLD' | 'ENTRENCH' | 'ELASTIC' | 'ASSAULT' | 'WITHDRAW';
export const POSTURES: Record<Posture, {
  label: string;
  /** Plain words: what it is for, and what it costs. */
  reason: string;
  /** Multiplier on the unit's own fire when it attacks / defends. */
  attack: number;
  defence: number;
  /** Multiplier on the share of strength it loses in a day (guard < 1 saves it). */
  guard: number;
  /** Multiplier on the OTHER side's losses when this posture is the one that
   *  is defending: the cost of walking through prepared ground. */
  delay: number;
  digRate: number;
  fatigue: number;
  /** Strength at which it breaks off or gives ground: a brigade that lost a third is spent (the engine's `breakAt`, 0.5, is where it can do nothing more). */
  withdrawAt: number;
  /** May it be ordered to march (the order cancels the posture)? */
  mobile: boolean;
}> = {
  HOLD: {
    label: 'Hold the line',
    reason: 'Stand and fight. The default: no bonus, no cost.',
    attack: 1, defence: 1, guard: 1, delay: 1, digRate: 1, fatigue: 1, withdrawAt: 0.65, mobile: true,
  },
  ENTRENCH: {
    label: 'Dig in',
    reason: 'Digs twice as fast and fights harder from its works, but will not attack and cannot march until the order is lifted.',
    attack: 0.5, defence: 1.15, guard: 1, delay: 1.05, digRate: 2, fatigue: 1, withdrawAt: 0.65, mobile: false,
  },
  ELASTIC: {
    label: 'Defence in depth',
    reason: 'Bleeds the attacker and saves itself: loses far less and costs the enemy more, but gives up the province as soon as it is outmatched.',
    attack: 0.8, defence: 1, guard: 0.6, delay: 1.2, digRate: 1, fatigue: 0.7, withdrawAt: 0.75, mobile: true,
  },
  ASSAULT: {
    label: 'All-out assault',
    reason: 'Hits much harder and pays for it in blood and exhaustion. It does not break off until half of it is gone.',
    attack: 1.6, defence: 0.9, guard: 1.3, delay: 1, digRate: 0, fatigue: 1.5, withdrawAt: 0.5, mobile: true,
  },
  WITHDRAW: {
    label: 'Fall back',
    reason: 'Breaks off at once and falls back to friendly ground. It does not fight on the way, but the enemy may catch it on the road.',
    attack: 0, defence: 0.5, guard: 1, delay: 1, digRate: 0, fatigue: 1, withdrawAt: 1, mobile: true,
  },
};
export const POSTURE_ORDER: Posture[] = ['HOLD', 'ENTRENCH', 'ELASTIC', 'ASSAULT', 'WITHDRAW'];

/** ELASTIC withdraws when the other side's fire is at least this multiple of
 *  its own (a fight it cannot win and need not take). */
export const ELASTIC_OUTMATCH = 2;

/* -- 4. combined arms ------------------------------------------------------------------------ */

/** The arms a force needs on the day. Each is satisfied in proportion to its
 *  share of what is needed (1 = fully); a force's coverage is the weighted sum
 *  and its fire is multiplied by `min + (max − min) × coverage`. A mono-type
 *  army fires at `min`; a combined one at `max`. The 1.35 ceiling is Dupuy's
 *  measured spread between well-integrated and badly-integrated formations
 *  of equal strength (Numbers, Predictions and War) taken at the high end. */
export const ARMS = {
  min: 0.8,
  max: 1.35,
  /** `need`: share of the line's power it should be; `weight`: its say. */
  attacker: {
    screen: { need: 0.25, weight: 0.2, label: 'infantry to hold what armour takes' },
    punch: { need: 0.3, weight: 0.3, label: 'armour to break the line' },
    fires: { need: 0.12, weight: 0.25, label: 'artillery to soften it' },
    air: { need: 1, weight: 0.15, label: 'air superiority overhead' },
    shield: { need: 1, weight: 0.1, label: 'air defence over the columns' },
  },
  defender: {
    screen: { need: 0.4, weight: 0.35, label: 'infantry holding the works' },
    punch: { need: 0.15, weight: 0.15, label: 'a mobile reserve to counter-attack' },
    fires: { need: 0.12, weight: 0.25, label: 'artillery registered on the approaches' },
    air: { need: 1, weight: 0.15, label: 'air superiority overhead' },
    shield: { need: 1, weight: 0.1, label: 'air defence over the position' },
  },
} as const;
export type Arm = keyof typeof ARMS.attacker;
export const ARM_ORDER: Arm[] = ['screen', 'punch', 'fires', 'air', 'shield'];

/** Which arm a unit type counts as on the line. */
export const ARM_OF: Partial<Record<UnitType, Arm>> = {
  INFANTRY: 'screen',
  AIRBORNE: 'screen',
  MECHANISED: 'punch',
  ARMOURED: 'punch',
  ARTILLERY: 'fires',
};

/* -- 5. obstacles ------------------------------------------------------------------------------ */

export const MINES = {
  maxTier: 3,
  /** Cost of the first tier at a reference district (the fortification slot's
   *  first tier is $0.9B; a minefield belt is a fraction of that), scaled by
   *  sim/hold `workCost`. */
  baseCost: 0.12e9,
  /** Days to lay a tier. */
  days: 8,
  /** Extra share of the attackers' daily losses, per tier (3 tiers: +75%). */
  attackerLoss: 0.25,
  /** Tiers cleared a day while an enemy stands on them. */
  clearPerDay: 0.12,
  /** A province taken or abandoned loses its field. */
  survivesConquest: false,
} as const;

/* -- 6. air cover over a battle -------------------------------------------------------------- */

export const AIR_COVER = {
  /** Fire bonus at full air superiority. */
  max: 0.25,
  /** SAM cover (a battery in or beside the district) takes this share of the
   *  enemy's air bonus away. */
  samDenial: 0.5,
  /** Drones: strike drones over a battle hit armour harder than anything else
   *  that flies — multiplier on damage to a target by its hardness. */
  droneVsArmour: 0.6,
} as const;

/* -- 7. stats / forecast vocabulary ---------------------------------------------------------- */

/** A battle's phase as the player sees it (plain words). */
export const PHASE_LABEL = {
  quiet: 'Quiet',
  battle: 'Battle under way',
  siege: 'Being taken',
  recovering: 'Recovering',
} as const;
export type Phase = keyof typeof PHASE_LABEL;

/* -- 8. raids and fire missions (slice 12c) -------------------------------------------------- */

export interface RaidDef {
  /** How far from the nearest ground we hold the target may be, km. */
  reachKm: number;
  days: number;
  /** Weight of its blow against the garrison's guard. */
  strike: number;
  /** How much concealing ground and surprise add to it. */
  stealth: number;
  label: string;
}
export const RAID_TYPES: Partial<Record<UnitType, RaidDef>> = {
  SPECIAL_FORCES: { reachKm: 500, days: 3, strike: 1.4, stealth: 0.9, label: 'Special forces raid' },
  AIRBORNE: { reachKm: 900, days: 2, strike: 1.2, stealth: 0.25, label: 'Airborne raid' },
  ARMOURED: { reachKm: 200, days: 2, strike: 1.6, stealth: 0, label: 'Armoured thrust' },
  MECHANISED: { reachKm: 200, days: 2, strike: 1.2, stealth: 0, label: 'Mechanised raid' },
};

export const RAID = {
  /** Days a depot raid at full effect cuts supply to what stands in and beside
   *  the district. */
  disruptDays: 20,
  /** What is left of a line's supply while it is disrupted. */
  supplyHit: 0.6,
  /** The most of the guns, depots and air defence in the district it destroys. */
  softMax: 0.35,
  /** Raiders' loss: floor, and what a hopeless raid costs. */
  floorLoss: 0.02,
  maxLoss: 0.6,
  /** A raider below this strength is not sent. */
  minStrength: 0.7,
  /** Raiders tire like an assault. */
  fatigue: 0.2,
  /** A raid that finds nobody to hit still costs the enemy this share of its
   *  supply days (an empty depot is the easiest of targets). */
  emptyRatio: 0.95,
};

export const FIRE = {
  /** Share of strength a battery's fire takes off the enemy in the district it
   *  shells, per unit of its worth against the enemy's, a day. */
  lossPerPower: 0.03,
  /** Never more than this a day: shelling wears; it does not annihilate. */
  maxLoss: 0.05,
  /** What the enemy's guns take off the battery that has been seen, at the
   *  same rate (counter-battery). */
  counterBattery: 0.04,
  /** A battery fires at a district at most this many districts from it. */
  range: 1,
};

/* -- 1b. local forces: a district with people puts up a fight with no army in it (P-016) ---- */

export const LOCAL = {
  /** People per brigade-equivalent of local defenders (militia, police, gendarmerie, reservists). */
  popPerBrigade: 600_000,
  /** No district raises more than this many brigade-equivalents on its own. */
  cap: 6,
  /** Quality of the force, 0..1: a floor, plus development (small arms, training) and national feeling. */
  qBase: 0.3, qDev: 0.35, qNation: 0.2,
  /** A closed regime keeps a heavier police and a paramilitary: added quality. */
  closedBonus: 0.1,
  /** Arming the district: tier 0 none, 1 militia, 2 defence force. Quality multiplier, cost per head of the district's people, and unrest points a tier adds to the nation (people dislike a gun in every house). */
  armedMult: [1, 1.5, 2.2] as const,
  armCostPerHead: [0, 4, 11] as const,
  armUnrest: [0, 1.5, 4] as const,
  /** Share of an occupier's strength lost a day, per brigade-equivalent of local force still standing, split between the occupiers present. */
  lossPerDay: 0.012,
  /** Share of the local force that melts away a day once the occupier stands in the district (it is overrun by the clock itself: strength x (1 - progress)). */
  moraleFloor: 0.2,
};

/* -- 1b. the urban centre: every province has one zone that is its city (P-050) -------------- */

/** What an occupier gets out of ground it holds but does not own: this share of
 *  its output, its buildings and its base capacity. The owner gets none. */
export const OCCUPIED = { yield: 0.4 } as const;

export const CENTRE = {
  /** Resistance the centre adds, per unit of its weight: the hardest ground in the province. */
  resist: 1.8,
  /** Weight of a village's centre; a city of `bigCityPop` people weighs 1 more; a capital this much more. */
  minWeight: 0.35,
  bigCityPop: 3_000_000,
  capital: 1,
  /** Each brigade of the holder standing ON the centre zone adds this share to its resistance, up to `mannedMax` brigades. */
  manned: 0.25,
  mannedMax: 4,
  /** When the centre falls (the province changes hands), per unit of weight: */
  /** unrest points on the loser (fades over 18 months) and relief of the winner's streets... */
  unrest: 4,
  /** fatigue the loser's nearby brigades take (the shock), within `shockKm`. */
  shock: 0.3,
  shockKm: 900,
  /** share of the province's output it takes the owner while held, on top of its plain share (the city is where the money is). */
  income: 0.6,
  /** how much more the war front counts it than an empty district, and how much more the AI wants it. */
  front: 1,
  ai: 1,
};
