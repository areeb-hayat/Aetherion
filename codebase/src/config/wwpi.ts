/**
 * ============================================================================
 *  AETHERION — THE WORLD WAR PROXIMITY INDEX  (GDD 4.1, 4.2, 8.4, 26.7)
 * ============================================================================
 *  The Global Stability Monitor: one number for how close the world is to a
 *  general war, and what the world does about it.
 *
 *      WWPI = Σ(escalation level of every war)
 *             × superpower involvement × nuclear proximity × alliance interlock
 *
 *  The bands (40 / 65 / 85) are the GDD's. The levels are DERIVED from what a
 *  war is doing — nothing stores "this war is at L5" — so the index cannot
 *  disagree with the war it describes. The three multipliers are modelling
 *  choices the chapter names but does not price; they were set so the chapter's
 *  own validation case lands where it says: a war between two nuclear
 *  neighbours that draws in a coalition and a great power reaches the emergency
 *  summit (`wwpiSelfCheck` and the `wwpi` check section hold that).
 */

/** GDD 4.2's bands. */
export const BANDS = { elevated: 40, crisis: 65, emergency: 85 } as const;
export type Band = 'NORMAL' | 'ELEVATED' | 'CRISIS' | 'EMERGENCY';
export const BAND_ORDER: readonly Band[] = ['NORMAL', 'ELEVATED', 'CRISIS', 'EMERGENCY'];

/** What lifts a war up the seven rungs (GDD Ch.4's table, read off the war). */
export const LEVELS = {
  /** L4, ground forces across a border: any province held, or a front that has
   *  moved this far (|front|, of 100). */
  l4: { front: 8, occupied: 1 },
  /** L5, a declared regional war: allies drawn in, a front well past the
   *  border, or a real slice of the country held. */
  l5: { allies: 1, front: 35, occupied: 6 },
  /** L6, a continental war: a great power fighting, with this many others. */
  l6: { allies: 3 },
} as const;

/** The great powers: the first this many in the world's power ranking. */
export const SUPERPOWERS = 5;

export const MULTIPLIERS = {
  /** +this per great power at war, and again if great powers face each other. */
  superpower: 0.45,
  superpowerOpposed: 0.9,
  /** +this per nuclear state at war, capped; and again if two face each other. */
  nuclear: 0.3,
  nuclearMax: 1.9,
  nuclearOpposed: 0.5,
  /** +this per state bound by a pact to someone at war and not yet in it, capped. */
  interlock: 0.05,
  interlockMax: 1.8,
} as const;

/** What each band does to the world's behaviour (GDD 4.2). */
export const BRAKES = {
  /** ELEVATED: nations look for the exit. A ceasefire is easier to accept. */
  elevated: { minExhaustionRelief: 0.1, acceptWhenLosingByRelief: 8 },
  /** CRISIS: non-critical escalation stops (no new wars), and the exit is wide. */
  crisis: { minExhaustionRelief: 0.2, acceptWhenLosingByRelief: 20, freezeWars: true },
  /** EMERGENCY: the summit. Every belligerent is at the table. */
  emergency: { minExhaustionRelief: 0.3, acceptWhenLosingByRelief: 40, freezeWars: true },
  /** CRISIS back-channel: opposing great powers thaw this much a month. */
  backChannelOpinion: 3,
  /** A band must hold this many days before it is called off (no flicker). */
  holdDays: 7,
} as const;
