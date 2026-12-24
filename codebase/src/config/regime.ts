/**
 * ============================================================================
 *  AETHERION — REGIMES: LEGITIMACY, ELECTIONS AND COUPS  (GDD Ch.21)
 * ============================================================================
 *  Governments never changed hands. A country could lose a war, lose ground,
 *  lose its economy and lose provinces to insurgency, and the same people would
 *  still be in charge on the last day of the campaign as on the first. This is
 *  the file that ends that.
 *
 *  The government archetype is ALREADY load-bearing in three separate systems:
 *
 *    config/economy.GOV_TAX_CAPACITY   what share of GDP the state can collect
 *    config/autonomy.govUnrest         the governance grievance in every province
 *    sim/diplomacy.governmentAffinity  the democratic/authoritarian divide
 *
 *  So a regime change needs none of those rewired: change the archetype and the
 *  treasury, the streets and the world's opinion all answer on their own. That
 *  is the whole reason this slice is small.
 *
 *  DETERMINISM. GDD 21.1 says coup probability is "rolled each Daily Tick".
 *  There are no rolls in this simulation — a replayed campaign has to reproduce
 *  exactly. So the product the chapter names is computed exactly as written and
 *  then ACCUMULATED rather than sampled: pressure that stays high long enough
 *  becomes a plot, and a plot that is not answered becomes a coup. This is also
 *  the better model. A coup is not a bad Tuesday; it is months of quiet
 *  arithmetic in a barracks, which is why 21.1 has a warning window at all.
 */

/** The three ways a government can be removed, and by whom. */
export type RegimeFamily = 'ELECTORAL' | 'HYBRID' | 'CLOSED';

/** Which family each archetype belongs to. Anything unlisted is HYBRID — the
 *  cautious default: it can be voted out AND it can be overthrown. */
export const FAMILY: Record<string, RegimeFamily> = {
  'Federal Republic': 'ELECTORAL',
  'Parliamentary Republic': 'ELECTORAL',
  'Parliamentary Democracy': 'ELECTORAL',
  'Constitutional Monarchy': 'ELECTORAL',
  'Semi-Presidential Republic': 'ELECTORAL',
  'Presidential Republic': 'ELECTORAL',
  Republic: 'ELECTORAL',
  'Hybrid Regime': 'HYBRID',
  Transitional: 'HYBRID',
  Authoritarian: 'CLOSED',
  'One-Party State': 'CLOSED',
  'Absolute Monarchy': 'CLOSED',
  Theocracy: 'CLOSED',
  'Military Junta': 'CLOSED',
};

export const REGIME = {
  /* -- LEGITIMACY ---------------------------------------------------------
   * Derived on demand from national facts, exactly like province unrest: no
   * integrator, no stored value to drift out of sync with the world. What a
   * government's standing is MADE of, in points out of 100. */
  legitimacy: {
    /** Where an archetype rests when nothing is going wrong. A consolidated
     *  democracy has institutions to fall back on; a transitional state is one
     *  bad year from the street, which is what makes it transitional. */
    base: {
      'Parliamentary Democracy': 68,
      'Parliamentary Republic': 66,
      'Constitutional Monarchy': 66,
      'Federal Republic': 64,
      'Semi-Presidential Republic': 62,
      'Presidential Republic': 60,
      Republic: 60,
      'One-Party State': 58,
      'Absolute Monarchy': 56,
      Theocracy: 52,
      'Hybrid Regime': 48,
      Authoritarian: 46,
      'Military Junta': 40,
      Transitional: 34,
    } as Record<string, number>,
    fallbackBase: 55,

    /** Development is the floor under every government: a rich state survives
     *  scandals that would finish a poor one. Full weight at dev 0. */
    underdevelopment: 18,

    /** Growth, the year's verdict on the government. A contracting economy is
     *  the loudest single thing a population hears, so it is weighted to
     *  matter: −6% a year costs the full amount. */
    growthSwing: 26,
    growthFullAt: 0.06,

    /** War. Not the declaration — the GRIND, the same way unrest reads it. A
     *  war going WELL is worth standing (`victoryBonus`, at front ≥
     *  `frontFullAt`); a war going badly costs more than it ever pays. */
    warWeariness: 30,
    /** One crisis brings many troubles at once (a lost war: no trade, no growth, sanctions, rebels). Together, past `knee` points each further one counts for `share` of one. */
    crisis: { knee: 15, share: 0.35 },
    victoryBonus: 10,
    frontFullAt: 40,

    /** Ground actually lost, per province taken off you, capped. Nothing else
     *  in this model is as visible on a map. */
    perProvinceLost: 1.2,
    lostGroundMax: 22,

    /** Separatist control and foreign pressure. */
    perInsurgency: 3,
    insurgencyMax: 15,
    perSanctioner: 2,
    sanctionMax: 10,

    /** A new government is given the benefit of the doubt, and then it is not.
     *  Full bonus on day one, gone linearly by the end of the honeymoon. */
    honeymoon: 14,
    honeymoonYears: 1.5,

    /** How much of the OFFICER CLASS's own anger counts against the army's
     *  loyalty (GDD Ch.13). Not against legitimacy — the population does not
     *  care what the colonels think, which is exactly why the two numbers have
     *  to be able to diverge. */
    officerWeight: 0.55,

    /** ...and then the opposite: ANTI-INCUMBENCY, per year in power after the
     *  honeymoon, capped.
     *
     *  Measured. Without it, elections existed and changed nothing: over forty
     *  years, eighty-five electoral powers turned out eleven governments
     *  between them, because a healthy democracy sits near 68 and the economic
     *  swing is worth ±13 in a world whose real growth rates are ±3%. Nothing
     *  ever reached the line. Governments do not usually fall because GDP fell
     *  six per cent; they fall because people get tired of them, and this is
     *  that. See `incumbencyPerYear` in the status doc for the sweep that set
     *  the figure. */
    incumbencyPerYear: 3.5,
    incumbencyMax: 24,
  },

  /* -- ELECTIONS ----------------------------------------------------------
   * Only the ELECTORAL and HYBRID families hold them. A CLOSED regime's exit is
   * the barracks or nothing, which is the whole bargain it has made. */
  election: {
    /** Term length by family, in years. Real democracies run to a calendar;
     *  hybrids hold the vote later and mean it less. */
    termYears: { ELECTORAL: 4, HYBRID: 5, CLOSED: 0 } as Record<RegimeFamily, number>,

    /** How far BELOW its own structural standing a government may finish and
     *  still be returned.
     *
     *  An election is a referendum on the TERM, not on the country. Judging it
     *  against an absolute bar was the first version and it was wrong twice
     *  over: measured across forty years, eighty-five electoral powers lost
     *  twenty-five elections between them out of roughly eight hundred and
     *  fifty, because a prosperous democracy sits near 68 and nothing in an
     *  ordinary decade takes it to 52 — while a poor democracy sits beneath the
     *  bar permanently and would have lost every vote it ever held, for being
     *  poor.
     *
     *  Measuring against `structuralLegitimacy` cancels both: the archetype and
     *  the development index drop out, and what is left is what the government
     *  actually did — growth, the war, the ground, the separatists, and the
     *  plain fact of having been there a while. Rich and poor democracies then
     *  turn over on the same rule. */
    slack: 4,

    /** How much the anger of the classes that VOTE counts against a government
     *  at the ballot box (GDD Ch.13, Phase 3's Interest Group Clout). Small,
     *  because most of what those classes are angry about — a slump, a war, a
     *  lost province — is already in the legitimacy this is subtracted from.
     *  What it adds is the part that is not: a specific constituency squeezed
     *  in a specific way. */
    cloutWeight: 0.35,

    /** A hybrid regime's thumb on the scale. Not fraud-proof — a sufficiently
     *  hated hybrid still loses — but it buys a bad year. */
    hybridThumb: 12,

    /** What a change of government does to the world's ledger about you: the
     *  accumulated deltas are scaled by this, back toward the structural
     *  baseline. A new government in Ankara is not the old one and every
     *  capital knows it. It cuts both ways deliberately — grudges fade and so
     *  does goodwill, because an election is not a free amnesty. */
    grudgeRelief: 0.55,
  },

  /* -- COUPS (GDD 21.1) ---------------------------------------------------
   * pressure = loyalty_deficit × economic_stress × war_performance_modifier,
   * exactly as the chapter writes it. Each term is 0..1 except the war
   * modifier, which is a multiplier around 1 — a war going well PROTECTS a
   * government, and that asymmetry is the point of it being a multiplier
   * rather than one more addend. */
  coup: {
    /** Loyalty below this is a deficit; at 0 loyalty the deficit is total. */
    loyaltyFloor: 45,

    /** Economic stress: contraction and an empty treasury, summed and capped,
     *  then floored — a plot needs a grievance, but a barracks never needs a
     *  GOOD one, so the floor is not zero. */
    stressFloor: 0.15,
    /** A barracks that no longer owes the government anything needs no recession to plot: the grievance floor rises with the loyalty deficit (loyalty 0 = this share of full stress). Play test: army loyalty 0/100 read as a 15% coup chance. */
    deficitStress: 0.25,
    contractionFullAt: 0.05,
    fiscalStress: 0.35,

    /** War performance: losing multiplies the pressure, winning divides it. */
    losingWarMult: 1.8,
    winningWarMult: 0.55,

    /** An ELECTORAL government has courts, a press and a next election, and all
     *  three are reasons to wait rather than move. This does not make a coup
     *  impossible; it makes one need a genuine collapse. */
    familyMult: { ELECTORAL: 0.35, HYBRID: 0.8, CLOSED: 1 } as Record<RegimeFamily, number>,

    /** A government younger than this is not plotted against. Not mercy —
     *  arithmetic: without it a junta whose legitimacy is structurally beneath
     *  the coup line is overthrown every three months forever, which is an
     *  oscillator rather than a simulation. An army that has just taken the
     *  capital does not immediately take it again.
     *
     *  A JUNTA gets longer than this — see `consolidateYears`. A junta IS the
     *  army; there is no second armed faction to remove it until the coalition
     *  that made it splits, and by the time that happens it has become the
     *  state. Measured: at three years flat, a failed state was couped by its
     *  own army every 3.1 years for forty years and never once reached the
     *  consolidation that was supposed to end the chain. */
    settleYears: 3,

    /** A junta still standing after this long stops being a junta and becomes
     *  the state: it holds elections it wins, or it simply governs. This is
     *  what gives the CLOSED path an ending instead of a loop, and it is what
     *  actually happens — a coup that lasts a decade is not remembered as a
     *  coup. */
    consolidateYears: 8,
    consolidatesInto: 'Authoritarian',

    /** Above this, officers start talking. Below it a plot DISSOLVES — which is
     *  what makes the warning window a window rather than a countdown. */
    plotThreshold: 0.3,
    /** ...and this is how long the talking lasts before it becomes an action.
     *  GDD 21.1 gives the player a 48-TICK warning; on the daily tick this
     *  model is driven by, that is 48 days. */
    plotDays: 48,
    /** "Never too late" (owner's call, 2026-09-30): however poor the home
     *  service, the player learns of a plot at least this long before it can
     *  move. GDD 26.6's own example — "military faction planning coup in 48
     *  hours" — is the floor. Only a plot a foreign service is paying for gets
     *  near it; a domestic one is always seen with half its run to spare. */
    minWarningDays: 2,

    /** What a successful coup installs. */
    installs: 'Military Junta',

    /** Emergency levers during a plot (GDD 21.1: "loyalty purchases, purges,
     *  promotions"), priced as a share of annual revenue like every other lever
     *  in this game. */
    payOfficersCost: 0.06,
    payOfficersLoyalty: 22,
    /** Bought loyalty is rented, not owned: it is gone within a season. */
    loyaltyDecayDays: 120,

    /** A purge is cheap in money and expensive in everything else. It buys what
     *  money cannot, and it raises unrest in every province you hold. */
    purgeLoyalty: 34,
    purgeUnrest: 9,
    purgeUnrestYears: 3,
    /** And the world sees it. */
    purgeStanding: -12,
  },

  /** How often the regime pass runs, in game-days. Legitimacy is a slow number
   *  and elections are on a calendar; running this daily would cost thirty
   *  times as much to say the same thing. */
  everyDays: 30,
} as const;
