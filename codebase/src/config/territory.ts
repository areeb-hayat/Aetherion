/**
 * ============================================================================
 *  AETHERION — TERRITORIAL SETTLEMENT  (GDD Ch.18/28, what a peace settles)
 * ============================================================================
 *  `config/war.ts` says what decides a war and what it costs. This says what
 *  the winner KEEPS — the part that shows on the map and outlives everyone who
 *  signed it.
 *
 *  Three beliefs are built into these numbers:
 *
 *    A WAR TAKES A BORDER, NOT A COUNTRY. Even a decisive victory annexes a
 *    march, not a nation. Total conquest is the rarest event in the modern
 *    record and the model should not manufacture it weekly.
 *
 *    STATES DO NOT DISAPPEAR. A polity that loses everything takes 276 nations
 *    down to 275 and every index in the simulation with it. A defeated state
 *    keeps its capital and a core, always — which is also what actually
 *    happens.
 *
 *    CONQUERED GROUND IS A LIABILITY FIRST. The province is worth its output;
 *    it is also full of people who were on the other side last year. Holding
 *    it costs the winner unrest for a generation, which is why an appetite for
 *    territory is not a free win.
 */
export const TERRITORY = {
  /** The most of a defeated nation's provinces a single peace may transfer,
   *  reached only when the front went the whole way. Everything short of that
   *  scales by how far the front actually got, so a war that stalled at the
   *  border settles nothing territorial however tired both sides are.
   *
   *  A fifth is a march, a region, a disputed belt — the Sudetenland, Alsace,
   *  the Donbas — and not a partition. */
  maxShare: 0.2,

  /** Below this front position, a peace transfers NOTHING. An armistice at
   *  roughly the starting line leaves the map where it was, which is what an
   *  armistice is. Front runs 0..100 toward the winner. */
  minFront: 25,

  /** What a defeated state keeps whatever the front says: its capital province
   *  and this share of its provinces. The guard that makes "states do not
   *  disappear" a property of the model rather than a hope. */
  coreShare: 0.5,
  /** And never fewer than this many provinces, for the small states where a
   *  share of a handful rounds to nothing. */
  coreFloor: 1,

  /** Occupied ground resents its new flag. Unrest points added to a conquered
   *  province, decaying over `resentmentYears` — this is the cost of holding
   *  what you took, and it is deliberately larger than the unrest any other
   *  single pressure in the model applies. */
  resentmentUnrest: 34,
  /** How long that takes to fade to nothing. A generation, because that is how
   *  long an annexation is remembered by the people living through it. */
  resentmentYears: 25,

  /** A nation that has lost land carries a standing claim to it: the casus
   *  belli a peace CREATES, as against the one it settles. This is what makes
   *  the truce in `config/war.ts` a real term rather than a stand-in — the
   *  quarrel that survives the treaty is now a specific one, about specific
   *  provinces, and it is satisfied by taking them back. */
  revanchism: {
    /** Years the claim stands before the loss passes out of living politics.
     *  Longer than the truce, so a defeated state gets its chance. */
    years: 40,
    /** What the loser thinks of the winner on top of the ordinary resentment
     *  of defeat, for having kept the ground. */
    opinion: -18,
  },

  /** What the world thinks of an annexation, per peace — on top of
   *  `WAR_RULES.opinion.conquerorStanding`, because taking territory is a
   *  different act from winning a war. */
  worldStanding: -10,
} as const;
