/** What the world does about cruel deeds (docs/SPEC_DOMINATION.md 14B.4 to 14B.7): how bad each is, who minds, what they do about it and when they stop. One table for every country, ours too. */
export type DeedKind = 'raze' | 'shift' | 'drive' | 'massacre' | 'settle';
export type Fate = 'move' | 'abroad' | 'kill';
export interface DeedDef { label: string; /** How bad, 0 to 1. */ bad: number; /** Years until the world has forgotten, if nothing mends it. */ years: number; infamy: number; prestige: number; /** Our own support, and unrest in the whole country, when it is done to people of our own land. */ support: number; unrest: number }
export const DEEDS: Record<DeedKind, DeedDef> = {
  raze: { label: 'razed a town', bad: 0.35, years: 2, infamy: 8, prestige: 6, support: 5, unrest: 6 },
  shift: { label: 'moved people by force', bad: 0.45, years: 2, infamy: 8, prestige: 6, support: 5, unrest: 6 },
  settle: { label: 'settles its own people on taken land', bad: 0.3, years: 2, infamy: 4, prestige: 3, support: 0, unrest: 0 },
  drive: { label: 'drove people from their homes', bad: 0.6, years: 4, infamy: 14, prestige: 10, support: 6, unrest: 8 },
  massacre: { label: 'killed civilians', bad: 1, years: 8, infamy: 35, prestige: 25, support: 12, unrest: 14 },
};
export const OUTRAGE = {
  /** A deed counts in full from this many people on; less by the tenfold. */ full: 1_000_000, least: 0.45, /** On land that is ours by every treaty the world minds less. */ own: 0.75,
  /** What weighs in a government's mind, in points. */
  weigh: { bad: 62, kin: 34, victim: 30, regard: 0.24, trade: 90, tradeMost: 22, fear: 0.16, open: 8, harsh: -14, pact: -16, rival: 10 },
  /** From here it speaks, puts on sanctions, stops all trade. */
  words: 32, sanctions: 46, embargo: 66,
  /** Turns after the deed: words, those who mind most, then those who follow; each friend that has acted takes this much off the bar. */
  wave: { words: 1, first: 2, firstOver: 9, rest: 5, friend: 4, friendsMost: 12, council: 4, councilBad: 0.55 },
  /** They stop when it weighs so much less than what they did it for. */
  slack: 10,
  /** What is left of it once the land is given back, once it is paid for, once another rules. */
  mend: { back: 0.4, paid: 0.45, ruler: 0.5 },
  /** Paying for it: so much for each who died or lost a home, $. */
  amends: { dead: 60_000, driven: 12_000, least: 50e6 },
} as const;
export const RAZE = {
  /** The share that dies on the way or is killed, by what becomes of them. */ dead: { move: 0.002, abroad: 0.012, kill: 0.7 } as Record<Fate, number>,
  /** What a province remembers (store/peoples), and what others of the same people feel. */ grief: { move: 12, abroad: 26, kill: 40, kin: 5 },
  /** Anger of an occupied place, and unrest of one of ours, at first. */ anger: { move: 18, abroad: 30, kill: 45 },
  /** Fewer than this is not a people to be driven out. */ least: 500,
  /** A town founded anew: people to come at least and at most, and what a home costs, $. */ found: { least: 5_000, most: 400_000, share: 0.25, home: 9_000 },
  /** The others: how often in a hundred a turn a harsh ruler does it where hatred is greatest, and how seldom it is killing. */ others: { chance: 0.012, kill: 0.18, anger: 65, found: 0.05, rename: 0.08 },
} as const;
/** Family names no town of that people is called after. */
export const NOT_TOWNS: ReadonlySet<string> = new Set(['Fernando', 'Fernandes', 'Silva', 'Perera', 'Singh', 'Smith', 'Jones']);
/** What the words of a people sound like at the end of a town's name. */
export const TOWN_ENDS: Record<string, readonly string[]> = {
  ANGLO: ['ton', 'ford', 'field', 'ville'], ROMANCE: ['ville', 'mont', 'ara', 'ona'], GERMANIC: ['burg', 'dorf', 'stadt', 'heim'], SLAVIC: ['grad', 'sk', 'ovo', 'pol'], ARABIC: ['iya', 'abad', 'an', 'un'], TURKIC_PERSIAN: ['abad', 'kent', 'shahr', 'kale'],
  SOUTH_ASIAN: ['pur', 'nagar', 'abad', 'garh'], SINITIC: ['an', 'zhou', 'yang', 'cheng'], JAPANESE: ['machi', 'yama', 'saki', 'moto'], AFRICAN: ['ville', 'ba', 'kro', 'ani'], SEA: ['buri', 'jaya', 'pura', 'ville'],
};
