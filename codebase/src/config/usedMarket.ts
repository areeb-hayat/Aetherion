/** What changes hands on the arms market (docs/SPEC_REALISM.md 6, docs/SPEC_CLEAR_PLAY.md 8b): used units of every kind, and what stands ready in a factory's store. */
export const USED = {
  /** On offer in the whole world at once; new ones a turn; turns one stays before its owner scraps it. */
  most: 40, new: 3, stays: 26,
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
  /** No more than so many of one kind on the list at once. */
  alike: 4,
  /** On the first turn of a campaign the list is not empty: so many tries to fill it. */
  opens: 24,
  /** Missiles go by the crate; whoever makes them sells one when its store is this full. */
  crate: 20, plenty: 0.95,
  /** Ours: what a buyer finds one worth, times this much and up to `spread` more, by who it is; `first`: more for whoever has none of its kind; asked up to `haggle` times that, it bids lower instead of walking on. */
  finds: { least: 0.9, spread: 0.3, first: 0.15, haggle: 1.35 },
  /** Its buyer's enemies and rivals think so much less of whoever sold it to him. */
  anger: 5,
  /** Turns before the same country comes back for a thing we would not let it have. */
  again: 8,
} as const;
