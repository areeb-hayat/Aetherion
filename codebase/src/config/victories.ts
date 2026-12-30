/** Winning (docs/SPEC_DOMINATION.md 15): one way only. Whoever holds half of the world's land and half of its people, its vassals counted in, has won. */
export const GAME = {
  /** The part of the world's land, and of its people, that wins. */
  land: 0.5, people: 0.5,
  /** Land taken in a war that is not over counts so much for whoever stands on it. */
  occupied: 0.5,
  /** So does a province whose people want a country of their own (config/peoples leave.from). */
  unhappy: 0.5,
  /** Countries that our glory is measured against. */
  rivals: 4,
  /** A peace of ours binds this many times shorter than between two others: ten years would be most of a campaign. */
  truce: 4,
} as const;

/** A capital that falls: shares of the money and of the Influence there is; points of support, prestige and unrest. The blow comes once in `restTurns`. `home`: support when the government goes back. */
export const SEAT = { money: 0.15, influence: 0.5, support: 8, prestige: 8, unrest: 6, home: 4, restTurns: 26 } as const;

export const VICTORY = {
  /** Countries counted besides us and our rivals: this many of the richest. */
  field: 14,
  /** We are told when somebody else has come this far. */
  warnAt: [0.4, 0.6, 0.8, 0.92],
  /** A good name: points a month; what a war it began and its infamy cost. */
  fame: { month: 0.7, atWar: -0.8, infamy: -0.02, most: 100, /** A great name fades: this part a month of what stands above the mark. */ fadeFrom: 60, fade: 0.04 },
} as const;

/** What a deed adds to a name that stands so high: all of it up to the mark, less and less above it, nothing at the top. Losses count in full. */
export const fameStep = (was: number, by: number): number => (by <= 0 ? by : by * Math.min(1, Math.max(0, VICTORY.fame.most - was) / (VICTORY.fame.most - VICTORY.fame.fadeFrom)));
