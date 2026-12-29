/** The quarrel between two countries, the way out of an old hatred, and the warmth trade brings (docs/SPEC_CLEAR_PLAY.md 9b). */
export type Step = 0 | 1 | 2 | 3 | 4;
export const STEP_LABEL: readonly string[] = ['Calm', 'Strained', 'Sanctions', 'Crisis', 'War'];
export const STEP_SAYS: readonly string[] = ['Nothing stands between us.', 'A demand was refused, or hard words fell.', 'Goods are banned.', 'Reserves are called up on both sides: whoever attacks now finds the other ready.', 'We are at war.'];
export const QUARREL = {
  /** The fewest turns between one step and the next, and the turns after which a quarrel that nobody drives falls back a step. */
  up: 4, cools: 9,
  /** Turns after something calmed it in which the other governments leave it alone. */
  rest: 13,
  /** A quarrel that ran out of breath by itself does not climb again for this long. */
  tired: 26,
  /** What a country needs to go a step up: how much it dislikes them (of 100), how bold it is, an open demand and a plan against them count for it; the trade it would lose, its fear of them and the friendship path count against it. */
  want: { regard: 0.9, bold: 0.6, asked: 0.2, plan: 0.2, trade: 2.5, fear: 0.5, path: 0.08, from: [0, 0.85, 1.0, 9] },
  /** For a crisis it must believe it would not simply lose. For a war: how good its reason must be (config/diplomacyDictionary GROUNDS; a refused demand alone is none), and how bold its government. */
  crisisOdds: 0.8, reason: 0.25, bold: 0.35,
  /** What the trade it would lose takes from its appetite for a war (its odds, times this for each part of its trade that goes to them). */
  tradeInWar: 3,
  /** An alliance is a promise to fight for somebody: a government wants this much regard before it offers one, and so much more for each country either of the two is bound to already. Our picks. */
  ally: { from: 70, each: 6 },
  /** Standing it costs us for each step we skip, and what every other country thinks of it. */
  skip: { standing: 4, world: -2 },
  /** Acts that calm it, and at which steps. */
  calms: { envoy: [1], gift: [1], improve: [1], exchange: [1], summit: [1, 3], extradite: [1, 2], lift_sanctions: [2], lift_embargo: [2] } as Record<string, readonly number[]>,
  /** Hostile acts, and the step each one brings it to. An embargo goes there at once; the others one step at a time. */
  heats: { denounce: 1, expel_diplomats: 1, close_border: 1, close_sky: 1, export_controls: 1, show_of_force: 1, sanctions: 2, embargo: 2, sever_ties: 2 } as Record<string, 1 | 2>,
  /** From so many countries on, one more that bans goods to the same one has no quarrel of its own with it. */
  crowd: 3,
  /** Asking for talks, a third country as the host, pulling the armies back: how likely each is to be taken, before temper and warmth. */
  talks: { base: 0.45, warm: 0.5, bold: -0.45, host: 0.2 },
  /** Turns neither side may attack once both have pulled back. */
  apart: 8,
} as const;

export interface PathStep { label: string; does: string; /** Turns the step before must have been kept. */ after: number; /** Of the old hatred, in parts of 100. */ lifts: number; /** Influence. */ price: number; /** How willing they must be. */ need: number }
export const PATH: readonly PathStep[] = [
  { label: 'Talks', does: 'Both governments sit down for the first time in years.', after: 0, lifts: 10, price: 6, need: -34 },
  { label: 'A promise', does: 'Neither side attacks the other: a non-aggression pact.', after: 13, lifts: 15, price: 5, need: -28 },
  { label: 'Open border', does: 'Bans and closed borders go on both sides, and a trade agreement is signed.', after: 26, lifts: 20, price: 5, need: -20 },
  { label: 'Dispute settled', does: 'The old dispute is closed for good: neither side can claim that land again.', after: 0, lifts: 30, price: 6, need: -12 },
  { label: 'Friendship', does: 'The two peoples put it behind them.', after: 52, lifts: 25, price: 6, need: -6 },
];
export const PATH_RULES = {
  /** Trade must have run this many turns before the dispute is settled. */
  trade: 52,
  /** How bold and how cold a leader is who never will. */
  never: { bold: 0.72, warm: 0.36 },
  /** What makes a country willing. */
  will: { warm: 60, bold: -50, regard: 0.35, trust: 0.4, goodwill: 0.5, trade: 1, fear: 0.15 },
  /** The old dispute: the border as it is asks more of them; money and land less. */
  line: -8, money: { most: 26, share: 0.002 }, land: 30,
  /** A pair of old enemies this far lifted are rivals no more. */
  over: 70,
  /** Old hatred less than this needs no path. */
  least: 15,
  /** Turns between two tries of the same pair among the others, and between two offers to us. */
  tries: 8, ask: 20,
} as const;

/** Trade makes friends: what one turn of it brings each side, the most it can, how much is left a year after it stops. */
export const TRADE_BOND = { turn: 3, lack: 2, most: 15, yearly: 0.35, least: 0.15 } as const;

/** What an embargo ends, besides goods and arms at once. */
export const EMBARGO = { recall: 13, leave: 4, joins: { regard: 45, loses: 0.02 } } as const;
