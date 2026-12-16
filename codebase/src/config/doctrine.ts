/**
 * ============================================================================
 *  AETHERION — HOW THE AI MAKES WAR  (WAR_MODEL slice 12d; single source of truth)
 * ============================================================================
 *  A government does not fight better than it governs. How much of the hard
 *  war's toolbox (config/hardWar) an AI side uses, and how well, follows from
 *  three things the simulation already knows:
 *
 *    COMPETENCE  its state capacity (config/economy GOV_TAX_CAPACITY — a
 *                junta cannot collect a tax, nor run a campaign), how long the
 *                present government has held office (a new one is still
 *                learning the levers), and the quality of its army — earned
 *                experience, which fades, and cohesion.
 *    STYLE       how the regime thinks about casualties: an autocrat spends
 *                lives to save time; a democracy cannot.
 *    PLAN        what it has prepared for a given rival before the first shot:
 *                works on the frontier, mines, roads behind it.
 *
 *  No dice. The same world gives the same plan. Named ministers and generals
 *  can plug in through `COMPETENCE_HOOK` (owner decision 2026-12-15: "derived
 *  first, hook for named people later").
 */

export const COMPETENCE = {
  /** Weights of the three derived inputs (sum 1). */
  capacity: 0.3,
  tenure: 0.2,
  army: 0.5,
  /** Years in office for a government to be fully settled. */
  settledYears: 8,
  /** Reference state capacity: the best archetype scores ~1.06. */
  capacityRef: 1.06,
  /** Below this a side improvises: it holds the line and does nothing else. */
  improvises: 0.35,
  /** Needed to use each tool at all. */
  digsIn: 0.4,
  elastic: 0.5,
  assault: 0.5,
  raids: 0.5,
  roads: 0.4,
  works: 0.3,
};

/** Aggression by government: willingness to spend lives for tempo, 0..1. */
export const STYLE: Record<string, number> = {
  'Military Junta': 0.9,
  Authoritarian: 0.8,
  'One-Party State': 0.7,
  Theocracy: 0.7,
  'Absolute Monarchy': 0.6,
  'Hybrid Regime': 0.55,
  Transitional: 0.5,
  Republic: 0.4,
  'Presidential Republic': 0.4,
  'Semi-Presidential Republic': 0.35,
  'Constitutional Monarchy': 0.3,
  'Federal Republic': 0.3,
  'Parliamentary Republic': 0.25,
  'Parliamentary Democracy': 0.25,
};
export const styleOf = (government: string): number => STYLE[government] ?? 0.5;

export const DOCTRINE = {
  /** Local force ratio (enemy : own) at which a side that can, trades space
   *  for time instead of standing. */
  elasticRatio: 2.2,
  /** Ratio at which a competent side digs in rather than just holds. */
  entrenchRatio: 0.8,
  /** An assault is ordered only where the attack has at least this edge, and
   *  the regime's aggression is at least this. */
  assaultEdge: 2,
  assaultAggression: 0.55,
  /** Works on a frontier district, by tier cap; the capital's cap is one more. */
  worksCap: 3,
  /** Frontier districts a competent power fortifies a month, per unit of
   *  competence (rounded up), and its total works never exceed this many tiers
   *  per brigade it fields. */
  worksPerMonth: 2,
  tiersPerBrigade: 0.25,
  /** Mines laid a week at most, and the thickest an AI lays in peacetime. */
  minesPerWeek: 2,
  peaceMines: 1,
  warMines: 2,
  /** Raids and fire missions are planned weekly. */
  planEveryDays: 7,
  /** Roads a side lays behind its front a week, and the most links it will
   *  ever hold (the network a war effort builds, not a lattice over the map). */
  roadsPerWeek: 1,
  maxLinks: 60,
  /** A raid is sent only if the AI's own estimate of its ratio is this good. */
  raidRatio: 0.55,
};
