/** Old ships and aircraft that change hands (docs/SPEC_REALISM.md 6). */
export const USED = {
  /** On offer in the whole world at once; new ones a turn; turns one stays before its owner scraps it. */
  most: 30, new: 2, stays: 26,
  /** A country sells what has this much of its life behind it, and never its last of a kind. */
  worn: 0.55,
  /** What is asked falls by this each turn nobody comes, down to this share of the first price. */
  falls: 0.015, least: 0.6,
  /** One country in so many looks at the list in a turn; this many sales in the world a turn at most. */
  looks: 8, sales: 1,
  /** The share of its treasury a country spends on one, and of its yearly income on keeping it. */
  purse: 0.35, keep: 0.02,
  /** What an owner must think of a buyer, and a buyer of the owner. */
  regard: 0,
  /** Nobody buys what is this many generations behind its own forces. */
  behind: 0.4,
  /** Turns on the way. */
  way: 3,
} as const;
