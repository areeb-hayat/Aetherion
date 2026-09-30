/**
 * ============================================================================
 *  AETHERION — THE BRIEFING  (what the world tells you, and how often)
 * ============================================================================
 *  The simulation has always KNOWN what is happening — every figure below is
 *  already computed somewhere. What it did not do was tell anyone. Events
 *  arrived one at a time, in a rolling log, with no sense of the state of
 *  things; you could be six years into a campaign and never have been told
 *  plainly how your economy was doing or which of the world's wars mattered.
 *
 *  The briefing is the answer: a standing report, on a fixed cadence, that
 *  says where you are. It reports STATE, where the event log reports CHANGE,
 *  and the two together are what "knowing what is going on" means.
 *
 *  One rule governs everything here: A BRIEFING NEVER PADS. A line appears
 *  because something crossed a threshold worth a reader's attention, and a
 *  quiet month produces a short briefing. A report that always runs to twelve
 *  lines teaches people to stop reading it.
 */
export const BRIEFING = {
  /** Game-days between briefings. A month is the cadence of a real standing
   *  report, and at the fastest sim speed (12 game-hours a real second) it
   *  arrives about once a minute — often enough to feel like a pulse, rare
   *  enough that it is still an event when it lands. */
  everyDays: 30,

  /** How many past briefings are kept for paging back through. */
  keep: 24,

  /** What is worth a line. Everything is a CROSSING or a magnitude, never a
   *  running commentary. */
  thresholds: {
    /** The band inside which an economy is described as FLAT rather than as
     *  growing or contracting.
     *
     *  This was originally the gate on whether to mention the economy at all,
     *  set at 1.5%, and measuring it caught the cost: a decade of ordinary
     *  German prosperity in which the briefing never once mentioned the German
     *  economy. It now only picks the WORD — which is why it belongs down at
     *  the level where "flat" is actually true. */
    flatBand: 0.005,
    /** Import concentration worth naming: below this a country has a spread of
     *  suppliers and nobody has a lever on it (GDD Ch.11). */
    supplyConcentration: 0.3,
    /** A treasury that will be empty within this many game-years is reported,
     *  because it is the only fiscal fact that ever becomes urgent. */
    runwayYears: 3,
    /** Provinces at or above the insurgency-risk line before the domestic
     *  section says anything. */
    unrestProvinces: 3,
    /** An opinion shift of this size, since the last briefing, is a diplomatic
     *  development rather than noise. */
    opinionSwing: 12,
    /** The world section names at most this many of the world's other wars —
     *  the largest by the combined weight of the belligerents. */
    worldWars: 3,
  },
} as const;
