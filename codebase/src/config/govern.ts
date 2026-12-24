/**
 * Governing (S12; war spec 18, 19, 22.1, 22.2, 24.6): the ground we take, the people we call up, the regions and who runs them, what runs on standing orders, the goal
 * and the first turns. Every number is here. A turn is a week; shares are of the thing named; "a year" is 52 turns.
 */

/** Land taken in a war and not yet ours (22.1). Anger runs from 0 to 100 and moves a share of the way to where things push it each turn. */
export const OCCUPY = {
  /** Anger with nobody keeping order: a start for any people, more for a proud one, more for one unlike ours, more for one that trusted its own government. */
  base: 35, pride: 40, unlike: 12, loyal: 20,
  /** What holds it down. Police and militia cost a share of what the place makes in a year; soldiers standing there do more than both. */
  guards: [
    { id: 'none', label: 'Nobody', says: 'No cost. Anger grows and rebels may take it back.', calm: 0, share: 0 },
    { id: 'police', label: 'Police', says: 'Keeps order in quiet ground.', calm: 30, share: 0.004 },
    { id: 'militia', label: 'Militia', says: 'Holds angry ground, at a price.', calm: 48, share: 0.01 },
  ],
  troops: 50,
  /** The share of the way to its level anger moves in a turn. */
  pace: 0.12,
  /** Rebels take a place back from this much anger on, with nobody of ours standing in it; the chance a turn at 100. */
  revoltFrom: 65, revolt: 0.3,
  /** What anger takes off what the ground yields us, at 100. */
  yieldLost: 0.6,
  /** Taking what is there: this share of so many weeks of its output in money, and of its stores of food, oil and metal; the anger, our standing and our own streets pay. */
  seize: { weeks: 6, cash: 0.2, stock: 0.5, anger: 25, infamy: 1, unrest: 0.3, restTurns: 10 },
  /** Making it ours without a treaty: turns held, the most anger, the price (a share of a year's output there), infamy, prestige. Held quietly for a year it is ours for nothing. */
  annex: { turns: 8, anger: 40, price: 0.5, infamy: 3, prestige: 3, quietTurns: 52, quietAnger: 20 },
  /** How long a people takes to accept a new flag, as a share of a generation: like us, half; proud, longer. */
  settle: { like: 0.6, pride: 0.8, floor: 0.35 },
} as const;
export type Guard = 0 | 1 | 2;

/** People of service age beyond the army a country starts with (22.2), as a share of those of working age, by how it recruits (the conscription dial: volunteers, a draft, a mass levy). */
export const SERVICE = {
  share: [0.03, 0.055, 0.09],
  /** The spirit a new unit starts with: volunteers want to be there, conscripts less so. */
  spirit: [1, 0.85, 0.7],
  /** Losses come back as people grow up: this share of the whole pool a year. */
  refill: 0.04,
  /** Of those lost in a battle, the share who do not come back to the pool at once (the rest are wounded who heal). */
  dead: 0.6,
} as const;

/** How far a country is called up (22.2). `pool` and `raise` multiply; `output` is lost; `unrest` is pushed each month; `fear` multiplies how strong neighbours think us. */
export const MOBILISE = {
  levels: [
    { label: 'Peacetime', says: 'Regulars and volunteers only.', pool: 1, raise: 1, output: 0, unrest: 0, fear: 1, regard: 0 },
    { label: 'Partial', says: 'Reservists called up.', pool: 1.7, raise: 0.8, output: 0.015, unrest: 0.15, fear: 1.15, regard: -3 },
    { label: 'Full', says: 'The whole country under arms.', pool: 3, raise: 0.6, output: 0.06, unrest: 0.6, fear: 1.35, regard: -8 },
  ],
  /** Turns from one step to the next, up and down. */
  turns: 3,
  /** The others: partly when at war, fully when the war goes this badly (0 to 1 of exhaustion) or the pool is this empty. */
  ai: { full: 0.55, empty: 0.25 },
} as const;
export type Level = 0 | 1 | 2;

/** Factories turned over to the war (22.2). Works make more weapons and shells; homes get less; the streets tire of it, a little more each month up to `worst`. */
export const WAR_ECONOMY = { turns: 4, arms: 1.4, shells: 1.5, output: 0.05, unrest: 0.25, more: 0.06, worst: 1, /** The others switch after this many turns of war, or when shells run short. */ ai: 40 } as const;

/** What a government tells its own people about the war (22.3). `heart`: spirit each unit gets back a turn on top of rest; `calm`: unrest taken off a month; `share`: of a year's output, a year; `trust`: lost with every other country a month. A lie comes out by chance each month, sooner when we are losing. */
export const PROPAGANDA = {
  modes: [
    { label: 'Say nothing', says: 'People read the news and think for themselves.', heart: 0, calm: 0, share: 0, trust: 0 },
    { label: 'Rally them', says: 'Speeches, songs and posters. Units get their spirit back faster. It costs money, and others trust our word a little less.', heart: 4, calm: 0.2, share: 0.0006, trust: 0.2 },
    { label: 'Say we are winning', says: 'Whatever the truth is. It lifts units most. If the lie comes out we lose prestige and people are furious.', heart: 8, calm: 0.4, share: 0.0008, trust: 0.5 },
  ],
  found: { chance: 0.08, losing: 0.25, prestige: 6, unrest: 3, trust: 6 },
  /** The others: from this much war exhaustion on, and a lie from governments this ready to break their word. */
  ai: { from: 0.3, lie: 0.65 },
} as const;
export type Story = 0 | 1 | 2;

/** What a war leaves behind, for the winner too (22.7): pensions for each soldier lost (times income a head) and rebuilding (a share of output for each year fought), paid over `years`. */
export const AFTER_WAR = { years: 3, perLost: 4, rebuild: 0.002, mostYears: 3 } as const;

/** The player's regions (18, 24.6). */
export const REGIONS = {
  /** Defaults: a country starts with about as many as the root of its provinces, at least one, at most `most`; under `whole` provinces it is one. */
  most: 12, whole: 6,
  /** No region holds more than this share of a big country (`big` provinces and up). */
  cap: 0.35, big: 24,
  nameMax: 28,
} as const;

/** What a region's minister does with the money, in order of what they look at first. */
export type Policy = 'balanced' | 'build' | 'order' | 'repair';
export const MINISTER = {
  policies: { balanced: 'A bit of everything', build: 'Build first', order: 'Order first', repair: 'Repair first' } as Record<Policy, string>,
  /** Candidates offered for a post. */
  candidates: 3,
  /** Yearly budgets offered, as shares of what the region yields the treasury. */
  budgets: [0.02, 0.05, 0.1, 0.2],
  /** The share skimmed off: corruption times this, less what a free press and a good secret service deter. */
  skim: 0.45, /** A minister who is not loyal gives this share of building contracts to friends: the work costs that much more. */ cronies: 0.25,
  /** Skill: works cost this much less at the best, and as much more at the worst. */
  thrift: 0.15,
  /** Unrest a month in the region: neglect (no budget), abuse (a large skim) and care (order first, a skilled hand). */
  neglect: 1.2, abuse: 3, care: 2.5,
  /** An audit: its price as a share of the yearly budget, turns it takes, and the chance it finds everything (better with a good service). */
  audit: { price: 0.05, turns: 4, finds: 0.55, service: 0.45 },
  /** Letting one go: unrest in the region for a while, and the chance their friends hit back (times ambition times disloyalty). */
  oust: { unrest: 4, months: 3, backlash: 0.8, nation: 1.5, caught: 0.4 },
  /** More police in one province: a share of what the region yields in a year, and the unrest it takes off (it fades). */
  police: { price: 0.004, relief: 12 },
  /** Orders a minister gives in a turn, at the most. */
  works: 2,
} as const;

/** What runs by itself until we say stop (18). */
export const STANDING = {
  rules: 8, /** Orders placed for one rule in a turn. */ orders: 2, /** Most of the treasury one rule may spend in a turn. */ spend: 0.1,
  /** Front commanders: brigades moved for one front in a turn; a brigade under this strength is sent back to heal. */
  moves: 6, heal: 0.45, /** How far from the front a brigade may stand and still be his to use, km; the turns he lets a place rest for each attack it has cost him. */ reachKm: 400, again: 3, /** Brigades kept back at a base near the front, ours or leased. */ reserve: 0.2,
} as const;
export type FrontAim = 'hold' | 'push' | 'take';
export const AIMS: Record<FrontAim, { label: string; says: string }> = {
  hold: { label: 'Hold the line', says: 'Fills gaps, digs in, sends tired units back.' },
  push: { label: 'Push forward', says: 'Attacks where the odds are good.' },
  take: { label: 'Take a place', says: 'Drives for one province.' },
};

/** The goal (19). The sandbox ends when every province on earth is ours and quiet; a chosen goal is tracked beside it. */
export type GoalId = 'free' | 'grow' | 'conquer' | 'bloc' | 'survive';
export const GOALS: Record<GoalId, { label: string; says: string }> = {
  free: { label: 'No goal', says: 'Play as you like.' },
  grow: { label: 'Grow', says: 'Double our output.' },
  conquer: { label: 'Conquer', says: 'Hold three times the land we began with.' },
  bloc: { label: 'Lead a bloc', says: 'Be sworn to eight countries, and strongest of them.' },
  survive: { label: 'Survive', says: 'Ten years without losing a province.' },
};
export const GOAL = { grow: 2, conquer: 3, bloc: 8, surviveYears: 10 } as const;

/** The first turns (19): nobody attacks us unless we began it, and fewer questions are put to us. */
export const SAFE_START = { turns: 13, questions: 0.5 } as const;

/** What the advisor looks at (19): runs out of money in this many turns; a stock this many turns from empty; stability and pool this low. */
export const ADVISOR = { word: 8, broke: 26, stock: 4, stability: 35, pool: 0.15, idleCash: 0.35 } as const;

/** A start for everyone (ship report, owner's decision 6): at least this many units on land, more for a bigger country, and at least one free place at each base. */
export const START_FORCE = { least: 1, perPeople: 4_000_000, most: 3, freePlaces: 1 } as const;
