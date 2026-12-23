/**
 * D4: every number a deal reads (spec 21, 24.1). Time is turns (a week). The generated page is docs/DEALS_DICTIONARY.md; the
 * checks `deals:` hold this table to DEAL_CALIBRATION at the bottom. Prices of goods are the market's (config/stockMarket), prices
 * of units the recruiting desk's; this table says how a country weighs them, who may ask for what, and what a promise costs to break.
 */
import type { StockId } from './stockpiles';

export type Tier = 0 | 1 | 2 | 3 | 4;
/** How close two countries are: the lower of what regard and trust allow (spec 21.2). Bloc ties, a sworn pact and fear add to regard here. */
export const TIER = {
  names: ['Hostile', 'Neutral', 'Friendly', 'Close', 'Ally'],
  /** What is asked for at each, in a sentence about them. */
  wants: ['', 'must dislike us less first', 'must be friendly with us first', 'must be close to us first', 'must be our ally first'],
  regard: [-101, -30, 30, 50, 62], trust: [0, 20, 40, 50, 55],
  bloc: 8, sworn: 12,
  /** Fear above `from` counts as regard at `per` a point, up to `most`: a frightened neighbour sells what a neutral one would not. */
  fear: { from: 40, per: 0.25, most: 12 },
} as const;

/** The tier each thing can first be asked for at. */
export const GOODS_TIER: Record<StockId, Tier> = { FOOD: 1, POWER: 1, OIL: 2, METAL: 2, RARE: 2, AMMO: 2, STEEL: 1, ALLOY: 2, CHIPS: 2, BLAST: 2, URANIUM: 3 };
export const ITEM_TIER = { money: 1, loan: 2, vote: 2, stand: 2, forgive: 2, duty: 1, lift: 1, tech: 3, design: 3, joint: 4, NAP: 1, TRADE: 1, TRANSIT: 2, DEFENCE: 3, ALLIANCE: 3, lease: 3 } as const satisfies Record<string, Tier>;
/** A design is sold by its generation: up to each of these, at this tier. A technology that costs this much research, or opens this late, is top technology. */
export const GEN_TIER: readonly [number, Tier][] = [[3, 2], [4, 3], [9, 4]];
export const TOP_TECH = { cost: 1200, year: 2028 } as const;

/** The most a deal may hold at each tier (0 to 4). */
export const SIZE = {
  /** Share of what they can spare of a good; share of their reserves paid at once; share of the largest loan; units in one order; turns a standing deal may run. */
  goods: [0, 0.25, 0.5, 1, 1], money: [0, 0.05, 0.15, 0.3, 0.4], loan: [0, 0, 0.4, 0.75, 1], units: [0, 0, 2, 4, 8], turns: [0, 13, 26, 52, 104],
} as const;

/** What moves the price a leader asks, as a share on top of an even trade. */
export const ASK = {
  /** Only just close enough: this much, fading to nothing `over` points above the line. */
  thin: 0.1, over: 15,
  /** The leader: greed asks for more, a clean one lets friends off; a cautious one dislikes a long term and a far-off ally. */
  greed: 0.2, kind: 0.05, caution: 0.08, longTurns: 26, far: 0.5,
  /** The same kind of rule, or the opposite kind, to a leader who believes in it. */
  creed: { believer: 0.6, kin: -0.03, foe: 0.05 },
  /** Where it leaves them: a rival; under sanctions; our war with their enemy, or a war of theirs; what they depend on us for, we on them; a friend of theirs who hates us. */
  rival: 0.15, sanctioned: 0.25, sameEnemy: -0.05, theirWar: 0.1, leverage: 0.05, friendObjects: 0.05,
  /** The mood of the quarter, either way, and the turns it lasts. */
  mood: 0.03, moodTurns: 13,
  /** The least and the most a leader may ask: nobody ever takes less than this under an even trade. */
  least: -0.05, most: 0.8,
} as const;

/** What a thing is worth to them beyond its price. */
export const NEED = {
  /** Cash to a treasury with less than `poor` years of income in it, and to one with more than `rich`. */
  cash: { poor: 0.08, poorWorth: 1.05, rich: 0.5, richWorth: 0.95 },
  /** Oil, metal and ammunition to a country at war. */
  war: 0.2, warGoods: ['OIL', 'METAL', 'AMMO'] as StockId[],
  /** One point of their goodwill (a treaty they are not quite ready for, a vote they would not cast) as a share of a year of their state income. */
  point: 0.001,
  /** The most points a sweetener can buy. */
  treatyPoints: 15, votePoints: 40, basePoints: 15,
  /** What our vote, or our sanctions on somebody they hate, are worth to them: this share of the points at stake. */
  favour: 0.3,
} as const;

/** Governments that must be asked: a deal that gives away this share of a year's output takes so many turns; a cautious leader one more. */
export const CONSULT = { shares: [[0.004, 1], [0.01, 2], [0.03, 4]] as [number, number][], cautious: 1 } as const;

/** What a poor offer, a broken deal and a promise broken cost. */
export const HONOUR = {
  /** Sent although it was worth less than this share of its price: the proud ones take it badly, once in so many turns. */
  insult: { below: 0.6, regard: -3, proud: 0.65, rest: 8 },
  /** Ending or failing a standing deal: trust and name, times the share of the term still to run. Regard is the market's own row. */
  broken: { trust: 10, name: 4 },
  /** A promise to vote, to keep sanctions on somebody, or about how weapons are used. */
  promise: { trust: 15, name: 6, regard: 8, turns: 52 },
  /** Saying no to a creditor who asks a favour. */
  refuseCreditor: { regard: 4, trust: 3 },
  /** Goodwill of a deal signed and done, once in so many turns with one country. */
  signed: { regard: 1, rest: 13 },
} as const;

/** Money lent (spec 21.4). Rates are a year's. The largest loan is config/finance BILATERAL's share of both countries' output, times SIZE.loan. */
export const LOAN = {
  /** Lenders ask the borrower's own market rate, more in war or when the state is shaky, less for a friend; never under what the lender pays itself. */
  war: 0.02, shaky: { below: 40, add: 0.015 }, friend: 0.03, least: 0.015,
  /** What is pledged takes this share off the part above `safe`. */
  safe: 0.03, pledge: 0.4,
  /** A borrower that stops paying costs its lender this share of what is owed; the yearly chance follows from its rate, so a loan to a shaky state pays no more than a safe one in the end. */
  lost: 0.6,
  least$: 1e7, turns: [13, 26, 52, 104, 208, 416] as number[],
  mostTurns: [0, 0, 208, 416, 520],
  /** Paid back within a year: this fee; and regard for a debt repaid, by how much of the term it ran. */
  early: { fee: 0.01, under: 52 }, repaid: 4,
  /** Turns missed in a row before a creditor asks for new terms, and before it calls the debt broken; each missed turn costs this. */
  missed: { ask: 3, broken: 13, trust: 2, regard: 1, prestige: 0.5 },
  /** New terms: this much longer, and this much dearer. A debtor of ours who had stopped pays only this share of what it owed; making it pay takes this share in goods. */
  again: { longer: 1.5, rate: 0.02, keep: 0.4 }, seize: 0.3,
  /** Forgiving a debt: regard for each hundredth of their yearly output, up to the most (a fifth again as trust). */
  forgive: { perPercent: 6, most: 25, trust: 0.3 },
  /** Punishing one: regard; the sanctions and the reason for war are the usual ones. */
  punish: -10,
  /** A creditor may ask a favour every so many turns while we owe it. */
  favourEvery: 26,
} as const;

/** Units made to order (spec 21.5). */
export const ORDER = {
  /** Over the maker's own price, by the tier the design needs; more for a buyer at war. */
  margin: [0, 0, 0.1, 0.2, 0.35], warBuyer: 0.15,
  /** What they build at once (a line), turns at sea or on the rail, and turns their own war adds. */
  lines: 6, ship: 2, warDelay: 4,
  /** Older designs come out of the ranks at a discount: one in so many they have. */
  fromRanks: 8, usedPrice: 0.65,
  /** Turns a unit waits for a base with room before the maker sends it home and keeps the money. */
  waits: 26,
} as const;

/** Knowledge (spec 21.6). */
export const TECH = {
  /** What finding out a point of research costs, and the share of it a licence costs. */
  point: 4e8, licence: 0.1,
  /** Learning to use it takes this share of the time finding it out would, between these. */
  absorb: 0.25, turns: [8, 104],
  /** The right to build a design: this many units' price, and turns to train and tool up. */
  design: 4, designTurns: 26,
  /** Each partner in a joint programme gets this share of the other's research. */
  joint: 1,
  /** Stealing it (a covert operation) works this often at full reach, and what was copied takes this much longer to learn than what was taught. Caught, it costs this besides what any exposed operation does. */
  theft: { chance: 0.7, slower: 1.5, caught: { trust: 10, prestige: 2 } },
} as const;

/** Offers they make us through the same scales. A country that asked does not ask again for `again` turns. */
export const OFFER = { lasts: 3, otherEvery: 6, atMost: 4, again: 13 } as const;

/** What the checks hold the table to (spec 24.1 D4). */
export const DEAL_CALIBRATION = {
  /** Offers and answers until a counter is accepted. */
  rounds: 3,
  /** Lending, borrowing and paying back in any order never leaves more than this above the safe rate, a year. */
  loanProfit: 0.005,
  /** A bought technology costs less than finding it out, and never less than this share of it. */
  techLeast: 0.05,
} as const;
