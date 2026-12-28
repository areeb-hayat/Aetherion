/** Paying for what is built and made, a turn at a time (docs/SPEC_CLEAR_PLAY.md 5b; store/works). */
export const WORKS_RULES = {
  /** Turns ahead that we are told the money runs out. */
  warnTurns: 5,
  /** What comes back, in money and goods, of what was paid into works that are given up. */
  back: 0.5,
} as const;
