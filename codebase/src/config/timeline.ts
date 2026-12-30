/** THE CHRONICLE (queue H1/H2). Every number. */
export const TIMELINE = {
  /** Importance-1 entries kept (importance 2 and 3 are kept forever). The oldest 1s thin first. */
  keepMinor: 400,
  /** Thousand soldiers' worth of one brigade-equivalent of strength lost; civilians hurt per day of a battle, share of the district. */
  menPerBrigade: 3000, civilianPerDay: 0.0008, /** The most who die in one battle for a zone. */ civilianMost: 40_000,
  /** A war whose front ended past these is decisive / a marginal victory (front is -100..100). */
  decisiveFront: 80, marginalFront: 30,
  ordinals: ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'],
  /** Treaties reaching importance 3 (alliances) vs 2. */
  loud: ['ALLIANCE'],
} as const;
