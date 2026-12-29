/**
 * ============================================================================
 *  AETHERION — COVERT OPERATIONS  (GDD 19.1)
 * ============================================================================
 *  Conflict below the threshold of war. Each operation acts through a system
 *  that already exists — the target's classes, its elections, its provinces,
 *  its officer corps — so an operation is never a number on its own: it is a
 *  push on something the target's government already has to answer for.
 *
 *  EXPOSURE is deterministic, like everything else in this game. The target's
 *  services build EVIDENCE every day, at a rate set by the chapter's
 *  detection-risk tier times the target's view of us in the discipline that
 *  would catch it. The day evidence reaches 1, the operation is blown. So a
 *  player can be told BEFORE launching: "they would uncover this in about N
 *  days" — or "not before it has run its course". A risk you can read is a
 *  decision; a die roll is a lottery ticket.
 *
 *  Sabotage goes for what an army lives on: an air defence site, an arms
 *  plant, the railway, the depots (store/sabotage). The cyber attack on a
 *  grid is store/warfare's.
 */
import type { Discipline } from '@/config/intelligence';

export type CovertOp = 'DISINFORMATION' | 'ELECTION' | 'INSURGENCY' | 'COUP' | 'THEFT' | 'SABOTAGE';
export const COVERT_OPS: readonly CovertOp[] = ['DISINFORMATION', 'ELECTION', 'INSURGENCY', 'COUP', 'THEFT', 'SABOTAGE'];

/** What saboteurs can go for (war spec 24.3), in the order a service picks when nobody tells it. */
export type SabotageAim = 'shield' | 'plant' | 'bridge' | 'depot' | 'dam';
export const SABOTAGE = {
  /** Chance that it works at our best reach. */
  chance: 0.75,
  aims: {
    shield: { label: 'Air defence site', loss: 0.6 },
    plant: { label: 'Arms plant', loss: 1 },
    bridge: { label: 'Railway and bridges', loss: 1 },
    depot: { label: 'Depots', loss: 0.2 },
    dam: { label: 'Greatest dam', loss: 2.8 },
  } as Record<SabotageAim, { label: string; /** Share of it lost: of a site’s health, of the ammunition and oil in store. */ loss: number }>,
} as const;

/** GDD 19.1's "Detection Risk" column. */
export type RiskTier = 'LOW_MEDIUM' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

export interface CovertDef {
  label: string;
  /** What it does, in the plainest words that are accurate. */
  about: string;
  /** The discipline OUR reach is measured in — how well we can do it. */
  reach: Discipline;
  /** The discipline THEIR services would catch it in — the chapter's column. */
  caughtBy: Discipline;
  risk: RiskTier;
  /** How long it runs, days. */
  days: number;
  /** What it costs, as a share of OUR annual intelligence budget. */
  costShare: number;
}

export const COVERT: Record<CovertOp, CovertDef> = {
  DISINFORMATION: {
    label: 'Disinformation campaign',
    about: 'Feed their media and their malcontents. Their classes grow angrier and the government loses standing.',
    reach: 'SIGINT',
    // "Low-Medium: Media fingerprint analysis" — a signals problem.
    caughtBy: 'SIGINT',
    risk: 'LOW_MEDIUM',
    days: 180,
    costShare: 0.02,
  },
  ELECTION: {
    label: 'Election interference',
    about: 'Money and messaging aimed at their next vote. The government goes into it weaker.',
    reach: 'SIGINT',
    // "Medium: Financial trail; timing correlation."
    caughtBy: 'SIGINT',
    risk: 'MEDIUM',
    days: 360,
    costShare: 0.05,
  },
  INSURGENCY: {
    label: 'Fund insurgents',
    about: 'Money and arms to rebels already fighting them. Their revolt grows stronger and harder to put down.',
    reach: 'HUMINT',
    // "High: Money trail; arms serial numbers."
    caughtBy: 'HUMINT',
    risk: 'HIGH',
    days: 360,
    costShare: 0.08,
  },
  COUP: {
    label: 'Fund a coup',
    about: 'Buy the officers. If the army moves while we are paying, the new regime owes us.',
    reach: 'HUMINT',
    // Assassination's "Very High: Protection service alert" is the nearest
    // row; a coup is the same apparatus watching the same people.
    caughtBy: 'HUMINT',
    risk: 'VERY_HIGH',
    days: 180,
    costShare: 0.1,
  },
  THEFT: {
    label: 'Steal technology',
    about: 'Copy the most valuable thing they know and we do not. It may fail, and we then need time to learn it.',
    reach: 'HUMINT',
    // "Medium: network intrusion logs; insider reports." (config/dealsDictionary TECH.theft says what it brings)
    caughtBy: 'SIGINT',
    risk: 'MEDIUM',
    days: 180,
    costShare: 0.06,
  },
  SABOTAGE: {
    label: 'Sabotage',
    about: 'Saboteurs go for one thing their army lives on. It may fail, and if they are caught it is a reason for war.',
    reach: 'HUMINT',
    // "High: Physical evidence at site."
    caughtBy: 'HUMINT',
    risk: 'HIGH',
    days: 56,
    costShare: 0.05,
  },
};

export const COVERT_RULES = {
  /** Days of evidence-gathering to uncover an operation when the target sees
   *  us PERFECTLY (coverage 1) — divided by their actual view. Ordered by the
   *  chapter's tiers; the values are a modelling choice, spaced so a Very High
   *  operation is caught within its own run by anyone who can see us at all,
   *  and a Low-Medium one only by a service that sees us well. */
  uncoverDays: { LOW_MEDIUM: 240, MEDIUM: 150, HIGH: 90, VERY_HIGH: 45 } as Record<RiskTier, number>,

  /* -- what each operation does at FULL reach (scaled by ours, 0..1) ------ */

  /** Militancy points of agitation, before each class's sensitivity. */
  disinformationAgitation: 12,
  /** Legitimacy points the government loses while it runs. */
  disinformationLegitimacy: 5,
  /** Points off the incumbent's margin at the vote. */
  electionSwing: 10,
  /** GDD 19.1: "Boosts rebel strength 10–40%." The chapter's own range, from
   *  our weakest reach to our strongest — applied to the insurgency's own
   *  strength (it grows that much faster, and suppression bites that much
   *  less), never to unrest: money sustains a revolt, it does not start one. */
  insurgencyBoost: { min: 0.1, max: 0.4 },
  /** Loyalty points the officers are bought away from their government. */
  coupLoyalty: 25,

  /* -- what being caught costs ---------------------------------------------- */
  exposure: {
    /** Their opinion of us, by tier. */
    opinion: { LOW_MEDIUM: -20, MEDIUM: -30, HIGH: -45, VERY_HIGH: -60 } as Record<RiskTier, number>,
    /** Their ALLIES' — the ones who share their intelligence and their
     *  grievance. Not the whole world: moving every capital's opinion on every
     *  exposure made a feedback loop — the world turned on the culprit, which
     *  put it in the hostile band of dozens of states, which ran operations of
     *  their own, which were exposed in turn. Measured, live operations doubled
     *  and the check suite's twenty-year world took four times as long. */
    allies: { LOW_MEDIUM: -2, MEDIUM: -4, HIGH: -6, VERY_HIGH: -10 } as Record<RiskTier, number>,
  },

  /** Evidence at which the target's services know SOMETHING is being done to
   *  them, without yet knowing who. Halfway, because a case half built is a
   *  suspicion and not an accusation. */
  suspicion: 0.5,

  /** The share of a service's budget that can be tied up in live operations
   *  at once. Most of what a service spends goes on collection and analysis,
   *  not action; a modelling choice that lets a large service run several
   *  operations and a small one a single cheap one. */
  covertBudgetShare: 0.25,

  /** A government that came in on our money, or won an election we bought,
   *  starts out thinking well of us. */
  gratitude: { COUP: 45, ELECTION: 25 } as Partial<Record<CovertOp, number>>,
} as const;
