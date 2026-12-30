/**
 * What the player is told, and how (slice S10; war spec 9, ship report decision 8). Every notice belongs to one kind; the notices of one kind from one turn are one
 * card. What is not about our own country goes to the event log and nowhere else. The turn account names money by cause and keeps the last turns.
 */
export type NoticeKind = 'answer' | 'offers' | 'battle' | 'strikes' | 'war' | 'home' | 'supplies' | 'power' | 'money' | 'works' | 'forces' | 'abroad' | 'secret' | 'trade' | 'said' | 'account' | 'made' | 'race';

interface KindDef {
  /** Where its card stands: low numbers on top. */
  order: number;
  /** A card for everything of this kind, or only for what is of some weight; the rest is told in the turn account. */
  card: 'all' | 'weighty';
  /** Each on its own card, since each needs its own answer. */
  alone?: true;
  /** Reports of later turns join the card instead of replacing it: nothing on it may go unread. */
  gathers?: true;
  /** Turns it waits if nobody touches it. An answer waits until it is given or the matter lapses. */
  turns: number;
  /** What several of them are called. */
  many: string;
}
export const NOTICES: Record<NoticeKind, KindDef> = {
  answer: { order: 0, card: 'all', alone: true, turns: Infinity, many: 'questions for us' },
  offers: { order: 1, card: 'all', gathers: true, turns: Infinity, many: 'offers waiting for an answer' },
  battle: { order: 1, card: 'all', gathers: true, turns: 2, many: 'battle reports' },
  strikes: { order: 2, card: 'all', turns: 2, many: 'strikes' },
  war: { order: 3, card: 'weighty', turns: 2, many: 'reports from the war' },
  made: { order: 2, card: 'all', alone: true, turns: Infinity, many: 'units ready to recruit' },
  home: { order: 4, card: 'weighty', turns: 2, many: 'reports from home' },
  power: { order: 5, card: 'weighty', turns: 2, many: 'reports on our Power' },
  supplies: { order: 5, card: 'weighty', turns: 2, many: 'reports on our stocks' },
  money: { order: 6, card: 'weighty', turns: 2, many: 'reports on our money' },
  race: { order: 3, card: 'all', gathers: true, turns: 3, many: 'reports on the great powers' },
  abroad: { order: 8, card: 'weighty', turns: 2, many: 'reports from abroad' },
  secret: { order: 9, card: 'weighty', turns: 2, many: 'secret service reports' },
  works: { order: 10, card: 'all', turns: 1, many: 'works finished' },
  forces: { order: 11, card: 'weighty', turns: 1, many: 'reports on our units' },
  trade: { order: 12, card: 'weighty', turns: 1, many: 'trade reports' },
  said: { order: 13, card: 'all', turns: 1, many: 'answers' },
  account: { order: 2, card: 'all', alone: true, turns: 1, many: 'turn accounts' },
};

/** Lines a card shows before "and 7 more". */
export const CARD_LINES = 3;

/** Why money came in or went out in one go. The steady budget is not here: it is what is left of the change (store/turnAccount). */
export const MONEY = { power: 'Power over the border',
  build: 'Building',
  units: 'Raising units and bases',
  drills: 'Exercises and doctrine',
  nuclear: 'Nuclear weapons',
  study: 'Research',
  plants: 'Making arms',
  arms: 'Arms bought from abroad',
  goods: 'Goods bought and sold',
  deals: 'Deals with other countries',
  loans: 'Loans and bonds',
  bases: 'Bases abroad',
  invest: 'Investments abroad',
  diplomacy: 'Diplomacy and aid',
  peace: 'Terms of peace and tribute',
  secret: 'Secret service',
  home: 'Decisions at home',
  attacks: 'Damage by attackers',
  seized: 'Taken from land we occupy',
  annexed: 'Land made ours',
} as const;
export type MoneyCause = 'power' | keyof typeof MONEY;

/** Turn accounts kept, and the longest list in one. */
/** So many turns of strikes are kept for the reports. */
export const ACCOUNT_TURNS = 4;
export const ACCOUNT = { keep: 26, lines: 12, /** Points of stability that make a line. */ stability: 2, /** Points of unrest short of revolt at which a province is named. */ nearRevolt: 6 };

/** Battle reports: how many are kept whole, how much of a story, how many causes, and what a cause must weigh to be named (a fire ratio of 1.05 is not worth a word). */
export const REPORT = { keep: 60, story: 30, causes: 4, weighs: 0.05 };

/** What a brigade's lost strength was, for the loss lines: pieces in a full unit (the usual establishments; IISS, The Military Balance). */
export const PIECES: Partial<Record<string, { n: number; one: string; many: string }>> = {
  ARMOURED: { n: 90, one: 'tank', many: 'tanks' },
  MECHANISED: { n: 120, one: 'fighting vehicle', many: 'fighting vehicles' },
  ARTILLERY: { n: 54, one: 'gun', many: 'guns' },
  SAM_LONG: { n: 8, one: 'launcher', many: 'launchers' },
  SAM_MEDIUM: { n: 18, one: 'launcher', many: 'launchers' },
};
