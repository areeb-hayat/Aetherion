/**
 * ============================================================================
 *  AETHERION — WAR RULESET  (GDD Ch.18, operational warfare)
 * ============================================================================
 *  What decides a war, and what a war costs. The Hardware Registry says what
 *  each side is worth; this says what happens when they use it.
 *
 *  Two beliefs are built into these numbers, and both are load-bearing:
 *
 *    DEFENDING IS EASIER THAN ATTACKING. An invader must move, supply and
 *    take; a defender must only refuse. That is why a modest edge does not
 *    win a war and why most wars end in exhaustion rather than conquest.
 *
 *    WARS ARE PAID FOR AT HOME. Exhaustion is the real clock — a nation runs
 *    out of patience long before it runs out of soldiers. The front can be
 *    winning and the war still lost.
 */
export const WAR_RULES = {
  /** Front position runs -100 (defender at the aggressor's capital) to +100
   *  (aggressor has taken what it came for). This is how far it moves per
   *  game-day at a decisive advantage: eight months from the border to a
   *  conquest, which is fast for a war and slow for a campaign.
   *
   *  It has to be at least this fast or CONQUEST NEVER HAPPENS — at 0.22 the
   *  overwhelmed defender always broke at home first, and an ending the model
   *  can describe but never reach is not an ending. */
  frontPerDay: 0.4,

  /** War declared with no casus belli (play test: the player could not start a war at all). It is allowed and heavy. */
  noGrounds: { treasuryShare: 0.06, worldOpinion: -4 },

  /** The front responds to the LOG of the power ratio, divided by this. It is
   *  the effective advantage at which a front moves at its full rate: about
   *  twenty to one, `ln(20) ~ 3`. Measured against the alternative — at 1.6
   *  every mismatch from Korea to Cuba saturated the same clamp, and the front
   *  became decoration while exhaustion decided every war. */
  advantageScale: 3.0,

  /** The defender's edge, as a multiplier on its effective strength. Ground it
   *  knows, prepared positions, shorter supply, and a population that has
   *  nowhere else to be. */
  defenderEdge: 1.35,

  /** Days for a defender taken by surprise to earn that edge back: reserves
   *  called up, positions dug, the chain of command stood up. A modelling
   *  choice between Israel's 72-hour reserve call-up in 1973 and the weeks the
   *  Red Army needed in 1941; a month is the order of both (GDD 19, SWI). */
  mobilisationDays: 30,

  /** Force falls off with distance from home. A war on your border is a
   *  different proposition from one on the other side of the world, and this
   *  is the one thing a capability index cannot see. Effective strength is
   *  multiplied by `1 / (1 + projectionSlope x reach)`, where reach is the
   *  distance between the two nations' centroids over `projectionRange`. */
  projectionSlope: 0.9,
  /** Distance, in projected map units, at which the penalty is fully felt.
   *  The map spans about 5.4 units end to end, so this is roughly the width of
   *  a continent. */
  projectionRange: 1.1,

  /** Exhaustion, 0..1, accrues daily and is what actually ends most wars.
   *  Scaled by how big the war is against the nation that is fighting it: a
   *  superpower's intervention is a headline, a small state's war is its
   *  whole existence.
   *
   *  Calibrated against the three shapes a war takes. Two comparable powers
   *  reach `wearyEnough` in about three and a half years; a small state losing
   *  to a great power reaches `breakingPoint` inside a year; a great power
   *  fighting a small one never tires at all, which is why the small one
   *  always breaks first. */
  exhaustionPerDay: 0.00045,
  /** How much harder exhaustion bites the side that is LOSING ground. */
  losingMultiplier: 1.8,
  /** Burden scales with the enemy's weight relative to your own, capped so a
   *  hopeless war is ruinous but not instantly fatal. */
  burdenCap: 3.5,
  /** Peace becomes possible once both sides are this tired. */
  wearyEnough: 0.55,
  /** An AI war that has not moved the line (|front| under `stalemateFront`) in this many days is
   *  a stalemate and ends in talks, whatever the exhaustion says (wars with no common border never move). */
  stalemateDays: 540,
  stalemateFront: 12,
  /** Above this, a side will accept almost any terms to stop. */
  breakingPoint: 0.85,
  /** Exhaustion fades in peacetime at this share of the remainder per year. */
  recoveryPerYear: 0.5,

  /** War weariness added to every province's unrest while the owner fights.
   *  Sits alongside `unrest.warWearinessWeight`, scaled by exhaustion so a
   *  long war is what breaks a country, not the declaration. */
  unrestPerExhaustion: 8,

  /** Terms of a defeat, as shares of the loser's yearly output. */
  indemnity: {
    /** Conquest: the winner took what it came for. */
    decisive: 0.09,
    /** Exhaustion peace: both sides stop, the one further behind pays less. */
    negotiated: 0.03,
  },

  /** How badly a war marks an economy, beyond the ongoing drag in sim/growth.
   *  Applied to the growth scar at the peace, once. */
  defeatScar: 0.94,

  /** Opinion consequences, applied at the peace. */
  opinion: {
    /** What the loser thinks of the winner, for a generation. */
    resentment: -25,
    /** What the world thinks of a nation that conquered another. */
    conquerorStanding: -14,
    /** Relief between two sides that stopped by agreement. */
    negotiatedThaw: 12,
  },

  /** A war cannot end in the first weeks, whatever the numbers say — the
   *  minimum a state needs to find out that it was wrong. */
  minimumDays: 45,

  /** Years neither side may declare war on the other again after a peace.
   *
   *  A stand-in, and worth naming as one. A casus belli that comes from
   *  baseline hostility never expires — Azerbaijan will always have a quarrel
   *  with Armenia — so without a truce the same pair fights every year for
   *  ever, and the world produced 477 wars in thirty years. What should end
   *  that is a peace SETTLING something: territory changing hands, a claim
   *  satisfied or renounced. Territory arrives with the frontline model; until
   *  then, this is the promise the treaty makes. Ten years is the model's own
   *  healing time — roughly what `recoveryPerYear` takes to carry a broken
   *  country from the breaking point back to nothing. */
  truceYears: 10,

  /** Fronts at which a war is worth reporting. A war that runs for three years
   *  and is mentioned twice — once when it starts, once when it ends — is a
   *  war the player never watched. These are the moments a wire desk would
   *  actually file on: the border broken, and the end in sight.
   *
   *  Reported for EVERYONE'S wars, but only the player's reach the top of the
   *  feed — a world of thirty simultaneous wars would otherwise bury the one
   *  being fought in your own provinces. */
  milestones: {
    /** The invader is over the border in force / has been thrown back over it. */
    breakthrough: 30,
    /** Within reach of a decision. */
    decisive: 75,
  },

  /* ---- what makes the AI go to war ------------------------------------- */
  ai: {
    /** It will not attack into a nuclear deterrent it cannot answer. This is
     *  the difference in deterrence (0..1) above which the target is simply
     *  off the table, no matter how weak its conventional forces. */
    deterrenceVeto: 0.25,
    /** Distance beyond which a target is somebody else's problem, in
     *  `projectionRange` units. */
    reachLimit: 1.6,
    /** Appetite is the margin over `WAR.aiPowerRatioToAttack`, scaled — kept
     *  small so war never outbids ordinary diplomacy on a whim. */
    appetiteScale: 6,
  },
} as const;
