/**
 * ============================================================================
 *  AETHERION — DIPLOMATIC DIALOGUE  (GDD Ch.06, talks, ultimata, ceasefires)
 * ============================================================================
 *  Diplomacy has been a menu of things the player DOES TO the world. Nothing
 *  ever came back. The AI could denounce you, sanction you and invade you, and
 *  it could never once ASK you anything — not for an alliance, not for a
 *  ceasefire, not even to stop doing something. The gap was named in
 *  `sim/aiForeignPolicy` from the day it shipped: "a treaty binds both sides
 *  and the player has not been asked".
 *
 *  The same hole ran the other way and was easier to miss: the PLAYER's treaty
 *  actions bound the other side without asking them either. Signing an alliance
 *  with China was a button, and China had no say in it.
 *
 *  Both are one missing thing — a PROPOSAL: an offer, from someone, with a
 *  deadline, that can be accepted or refused, and that costs something either
 *  way. Three beliefs are built into the numbers:
 *
 *    A DEADLINE IS PART OF THE OFFER. A proposal that waits for ever is a menu
 *    item with extra steps. Silence is an answer, and it is read as one.
 *
 *    REFUSING IS NOT FREE, AND NEITHER IS DEMANDING. An alliance declined
 *    cools a relationship. An ultimatum defied forces the issuer to act or be
 *    seen not to — which is the whole reason ultimata are dangerous.
 *
 *    NOTHING HERE IS RANDOM. Whether an AI accepts is a function of the world,
 *    not a die roll: the same offer in the same world is answered the same way.
 *    A replayed campaign has to reproduce exactly, and a player has to be able
 *    to learn what will work.
 */
import type { TreatyType } from '@/config/diplomacy';
import { PACTS, ULTIMATUM } from '@/config/diplomacyDictionary';

export const DIALOGUE = {
  /** How long an offer stands before it lapses, in game-days. Long enough to
   *  be seen at any sim speed, short enough that the desk does not silt up. */
  expiryDays: {
    /** A treaty offer is a standing invitation; there is no hurry. */
    TREATY: 90,
    /** An ultimatum is a clock. That is what makes it an ultimatum. */
    ULTIMATUM: 30,
    /** Guns are firing while this one waits: two turns, and the front has moved on. */
    CEASEFIRE: 14,
    /** Two turns to say whether a third country may host; three to answer a friend's call or terms of peace (S7). */
    MEDIATION: 14,
    /** The next step out of an old hatred (store/peacePath). */
    PATH: 28,
    CALL: 14,
    PEACE: 21,
    COUNTER: 21,
    /** A friendly act, a quiet request, a base on our land (S11). */
    BASING: 14,
    GESTURE: 21,
    DEMAND: 14,
    LEASE: 28,
  } as const,

  /** Most proposals the desk will hold at once. Beyond this the oldest lapse:
   *  a player who has ignored eight offers is not going to read the ninth. */
  maxPending: 8,

  /** Game-days between offer-generation passes. Expiry is swept daily — it is
   *  a comparison — but deciding whether anyone wants to ASK for something is
   *  the expensive half: it scores treaties, which costs a walk over both
   *  sides' pact partners.
   *
   *  Measured, not guessed. Run daily it put the 95th-percentile game-day at
   *  25ms against a 16.7ms frame — the first thing in this simulation ever to
   *  blow the budget. Nothing about an offer needs to be a daily event; wars
   *  last years and a treaty offer stands for three months. */
  offerEveryDays: 5,

  /** Game-days before ANY power may put another treaty to the player.
   *
   *  A per-pair cooldown is not enough, and measurement is what showed it:
   *  there are ~103 powers, each individually quiet for months, and between
   *  them they produced SEVENTY offers a year. The desk overflowed continuously
   *  and the player was charged the refusal price for offers that scrolled past
   *  unread. Diplomacy has a tempo, and it is not weekly. */
  offerCooldownDays: 60,

  /* ---- who accepts a treaty (6.1, Alliance Invitation) ------------------- */
  /** Acceptance is a SCORE against a threshold, never a die roll — the same
   *  offer in the same world is answered the same way, which is what makes
   *  diplomacy learnable and a replayed campaign reproducible.
   *
   *  The score starts at the offeree's opinion of the offerer (-100..100) and
   *  is adjusted by what the treaty is worth to them. */
  treaty: {
    /** Opinion at which each treaty is signed, all else equal. An alliance is
     *  the heaviest promise in the game and is priced like one; a
     *  non-aggression pact is what wary neighbours sign, so it needs less
     *  warmth and MORE wariness (see `napTensionBonus`). */
    threshold: Object.fromEntries(Object.entries(PACTS).map(([k, v]) => [k, v.needs.regard])) as Record<TreatyType, number>,
    /** A shared military bloc makes an alliance nearly automatic; a shared
     *  economic one does the same for trade. Added to the score. */
    sharedBlocBonus: 30,
    /** Facing the same enemy is the classic reason to sign. Added when both
     *  sides are hostile to a common third power. */
    sharedThreatBonus: 22,
    /** Two states that dislike each other still sign non-aggression pacts —
     *  that is what they are FOR. Applied to NAP only, scaled by how cool the
     *  pair is, so the tensest pairs are the likeliest to want one. */
    napTensionBonus: 35,
    /** A power will not bind itself to a state at war with someone: the pact
     *  would drag it in. Subtracted while the offerer is fighting. */
    atWarPenalty: 45,
    /** Beyond this reach (in `WAR_RULES.projectionRange` units), two states
     *  could not threaten each other, so a non-aggression pact between them is
     *  an agreement about nothing. Without it, Australia and Bhutan were
     *  offering Poland non-aggression pacts.
     *
     *  MEASURED, not picked. Poland's neighbours sit at 0.09-0.31, Poland to
     *  Russia at 0.56, India to Pakistan 0.20, the US to Cuba 0.33 — and
     *  Poland to Eritrea is 0.68, to Nepal 0.95, to Australia 2.12. 0.6 is the
     *  gap in that distribution: it keeps every pair with a real border
     *  question, including the ones two thousand miles apart that still watch
     *  each other, and drops every pair that has never had one. */
    napReachLimit: 0.6,
    /** What a refusal costs the relationship. Asking and being told no is not
     *  free — which is what stops an alliance offer being a free reroll. */
    refusalOpinion: -8,
    /** And what signing is worth to both sides, beyond the treaty itself. */
    signedOpinion: 10,
  },

  /* ---- the Ultimatum Resolution Engine (6.2) ---------------------------- */
  /** GDD 6.2's compliance calculation, with its published weights. Two of the
   *  five inputs are approximated from what this simulation actually holds,
   *  and both are named where they are computed (`sim/dialogue`) rather than
   *  quietly fudged. */
  ultimatum: {
    weights: {
      /** Military power ratio in the issuer's favour. */
      power: 0.35,
      /** Economic dependency on the issuer. */
      dependency: 0.2,
      /** Coalition support behind the issuer. */
      coalition: 0.2,
      /** Cost of compliance — NEGATIVE: the more it costs, the less likely. */
      cost: -0.15,
      /** Historical humiliation — NEGATIVE: pride. */
      pride: -0.1,
    },
    /** Above this, the target complies.
     *
     *  NOT the GDD's 0.70 (owner's decision, 2026-10-01). As written, the
     *  positive weights sum to 0.75, so a demand costing 1 — land, or a
     *  programme — topped out at 0.60 and could never be obeyed by anyone.
     *  0.55 sits under that ceiling: a state overmatched, without a protector,
     *  and dependent on the issuer for three quarters of what it cannot do
     *  without (0.35 + 0.2 + 0.2 × 0.75 − 0.15) gives way. Measured on
     *  2026-10-01: tribute from Cuba and Mexico to the United States and from
     *  Pakistan to China is now paid; no programme halt complies without that
     *  kind of dependency. */
    comply: 0.55,
    /** Between this and `comply`, it asks to negotiate. Below, it defies. */
    negotiate: 0.4,
    /** What the issuer loses with EVERY nation if it backs down after being
     *  defied. GDD 6.2's -25: the price of a bluff called. */
    credibilityLoss: ULTIMATUM.bluff.world,
    /** What complying costs the target's standing with everyone else — a state
     *  that folds is read as one that can be leaned on. */
    complianceStanding: -6,
    /** And what defiance earns it, if it survives. */
    defianceStanding: 8,
    /** Tribute demanded, as a share of the target's yearly output. */
    tributeShare: 0.04,
  },

  /* ---- ceasefire (6.3) --------------------------------------------------- */
  ceasefire: {
    /** Neither side will talk before this much exhaustion. A war has to have
     *  cost something before stopping it is worth discussing. */
    minExhaustion: 0.3,
    /** An AI accepts a ceasefire when its own exhaustion is at least this far
     *  above the enemy's advantage at the front — a side that is winning
     *  comfortably has no reason to stop. */
    acceptWhenLosingBy: 12,
    /** What agreeing to stop is worth between the two of them. */
    thawOpinion: 14,
    /** Days before the same pair may be asked again. A refused ceasefire is a
     *  position, not an invitation to keep asking. */
    cooldownDays: 120,
  },
} as const;
