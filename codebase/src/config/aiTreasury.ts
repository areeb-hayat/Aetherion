/** The AI's books (slice E1, docs/SPEC_WAR_AND_DIPLOMACY.md 23.1): every AI nation holds money like the player and pays for what it builds, raises and keeps up.
 *  The calibration lives in the checks (`ai economy:` in scripts/check/run.ts); these are the knobs they hold. */
export const AI_TREASURY = {
  /** The most reserves a nation holds, in years of its revenue: past it the surplus goes to what the state spends on its people (it does not pile up). */
  capYears: 1,
  /** A month is this many game-hours (accrual and upkeep settle in whole months). */
  monthHours: 720,
  /** Share of a year's revenue an AI sets aside for works and arms even in a deficit year (the infrastructure and procurement lines of its budget): the player's ledger carries the same lines. */
  setAsideShare: 0.01,
} as const;
