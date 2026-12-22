/**
 * ============================================================================
 *  AETHERION — STATISTICS  (the dedicated page; single source of truth)
 * ============================================================================
 *  What is recorded, how often, and how much is kept. The history is a SAMPLE
 *  once a game-month for the player's nation and the world's leaders — never
 *  one entry per unit or per battle — so it grows with the calendar, not with
 *  the size of the war: fifty years is 600 small rows, however many million
 *  brigade-days went into them. War counters are running TOTALS per nation (a
 *  fixed-size record each), not logs.
 */
export const STATS = {
  /** A sample every this many game-days. */
  everyDays: 30,
  /** Samples kept (50 years of months); older ones are thinned, not dropped:
   *  every second sample from the oldest half goes, so the long view survives. */
  keep: 600,
  /** World leaders tracked in each sample. */
  leaders: 8,
};

/** The counters kept per nation across the campaign. */
export interface WarTally {
  /** Brigades' worth of strength lost / inflicted in battle (1 = a brigade). */
  lost: number;
  inflicted: number;
  battles: number;
  provincesTaken: number;
  provincesLost: number;
  surrendered: number;
  raids: number;
  raidsPaid: number;
  shells: number;
  prisoners: number;
}
export const EMPTY_TALLY: WarTally = { lost: 0, inflicted: 0, battles: 0, provincesTaken: 0, provincesLost: 0, surrendered: 0, raids: 0, raidsPaid: 0, shells: 0, prisoners: 0 };
export const TALLY_LABEL: Record<keyof WarTally, string> = {
  lost: 'Strength lost',
  inflicted: 'Strength inflicted',
  battles: 'Battles fought',
  provincesTaken: 'Districts taken',
  provincesLost: 'Districts lost',
  surrendered: 'Brigades surrendered',
  raids: 'Raids launched',
  raidsPaid: 'Raids that paid',
  shells: 'Fire missions',
  prisoners: 'Prisoners taken',
};
