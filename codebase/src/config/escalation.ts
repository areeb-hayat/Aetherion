/**
 * ============================================================================
 *  AETHERION — ESCALATION LOCKS  (GDD 4.1, every number in one place)
 * ============================================================================
 *  "Moving from one level to the next requires clearing Escalation Lock
 *  Conditions. These are structural constraints that the simulation enforces —
 *  not optional. Both sides must evaluate them simultaneously."
 *
 *  Four locks, one per bullet of the chapter. The chapter prices two of them
 *  (backing 70% at L5 and 85% at L6; runway 6 months; MAD 15%) and leaves the
 *  rest to modelling choices, marked here.
 *
 *  A lock is tested against the rung a step WOULD LAND ON: declaring war on a
 *  state that has defenders lands on L5, so it needs what L5 needs.
 */

/** GDD: a lock is checked for the rung the step lands on. Below these rungs a
 *  lock does not apply (the chapter says L5, L6; the rest are choices). */
export const LOCKS = {
  /** The War Backing Score each rung needs, 0..1. GDD: L5 70%, L6 85%. L4 and L7
   *  are modelling choices (L7 asks what L6 asks). */
  backing: { 4: 0.5, 5: 0.7, 6: 0.85, 7: 0.85 } as Record<number, number>,
  /** What lifts the score above the government's own standing at home. */
  backingBonus: {
    /** Being attacked rallies a country. */
    victim: 0.25,
    /** Fighting on recognised grounds (a casus belli) — the Global Alignment test. */
    cause: 0.12,
    /** Unprovoked escalation bleeds support (GDD 4.1, casus belli legitimacy). */
    unprovoked: -0.1,
  },
  /** GDD: "Democracy parliaments vote on each escalation step" — and a vote must
   *  carry, so a democracy needs this much more than the bare threshold. */
  parliamentMargin: 0.05,

  /** GDD: if the runway is under this many months, escalation is blocked. */
  runwayMonths: 6,
  /** What a war at each rung costs per year, as a share of the economy. A
   *  modelling choice: a border war is a rounding error, a world war is the
   *  whole economy turned over. */
  burnOfGdp: { 3: 0.02, 4: 0.04, 5: 0.08, 6: 0.14, 7: 0.22 } as Record<number, number>,
  /** Import access: each state that has sanctioned the country takes this much
   *  off its reserves' reach, to a ceiling. */
  sanctionCut: 0.06,
  sanctionCutMax: 0.5,

  /** Rungs from which the coalition and runway locks apply (the war has stopped
   *  being a skirmish). */
  fromRung: 4,
  /** GDD: "If the enemy coalition is overwhelmingly larger, the AI refuses."
   *  Their strength over ours beyond this is overwhelming. */
  overwhelming: 2.5,

  /** GDD: from L5, with a nuclear state on either side, the MAD brake. */
  nuclearFromRung: 5,
  /** GDD: a hard brake above this probability of mutual annihilation. */
  madLimit: 0.15,
  /** The chance that a war on this rung is fought to the nuclear threshold — a
   *  modelling choice. The chance of mutual annihilation is that, times the
   *  deterrence each side could answer with. One side alone cannot be mutual. */
  madRisk: { 5: 0.3, 6: 0.6, 7: 1 } as Record<number, number>,
} as const;

/** The lock names, in the order the panel shows them. */
export type LockId = 'backing' | 'runway' | 'coalition' | 'nuclear';
export const LOCK_ORDER: readonly LockId[] = ['backing', 'coalition', 'runway', 'nuclear'];

/** What each rung is called to the people who play. */
export const RUNG_LABEL: Record<number, string> = {
  3: 'a limited war',
  4: 'a ground war',
  5: 'a regional war',
  6: 'a continental war',
  7: 'a world war',
};
