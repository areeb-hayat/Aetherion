/**
 * ============================================================================
 *  AETHERION — THE NUCLEAR LIFECYCLE  (GDD Ch.17)
 * ============================================================================
 *  "Nuclear weapons require vast resource dedication and trigger sustained
 *  global responses." A programme is five stages, each louder than the last:
 *
 *      1 ENRICHMENT      uranium + centrifuges   signals: a power-draw anomaly
 *      2 WEAPONISATION   fissile R&D             imagery: a permanent signature
 *      3 DELIVERY        missiles                imagery: test launches
 *      4 FIRST TEST      a warhead on a vector   everyone: global seismic
 *      5 DETERRENCE      4–6 deliverable         MAD
 *
 *  DETECTION reuses the evidence clock from covert operations: an observer
 *  learns of a stage `signatureDays / coverage` after it began, in the
 *  discipline that would catch it (sim/intelligence). Closed form — nobody
 *  keeps a ledger of who knows what; it is computed when asked. A test is
 *  heard by everyone the day it happens.
 *
 *  The world's RESPONSE escalates with what it has learned, through systems
 *  that already exist: opinion, sanctions, a casus belli, an ultimatum
 *  (sim/dialogue), and at the test, isolation.
 *
 *  FIRST USE (slice 2, `FIRST_USE` below) is GDD 17's closing paragraph:
 *  "any nuclear first use, even tactical, immediately triggers" an
 *  international intervention, allied deterrents mobilising, a 20–40% fall in
 *  world trade and fallout on the provinces struck.
 *
 *  DOCTRINE (slice 3, `DOCTRINE` below): when an AI state crosses the line
 *  first. Only to survive, never against anyone who could answer in kind.
 *
 *  MOTIVE (slice 4, `MOTIVE` below): why an AI state begins a programme of
 *  its own. Iran's is seeded under way; every other one is a decision.
 */
import type { Discipline } from '@/config/intelligence';

export type NuclearStage = 1 | 2 | 3 | 4 | 5;

export interface StageDef {
  label: string;
  /** What is happening, in plain words. */
  about: string;
  /** Years of work at the standard pace; 0 = an event, not a phase. */
  years: number;
  /** Days an observer with PERFECT coverage needs to notice it; divided by
   *  the observer's real coverage. 0 = the whole world knows at once. */
  signatureDays: number;
  /** The discipline that would notice it. */
  seenBy: Discipline;
}

/** The stage timings are a modelling choice anchored to the programmes that
 *  have finished: South Africa went from enrichment to six devices in about
 *  five years; Pakistan took over twenty from Kahuta to Chagai; North Korea
 *  about seventeen. Shortened for the game (2026-12-24): three and a half years
 *  with ONE place at work, a third of that with three (store/atom). */
export const STAGES: Record<NuclearStage, StageDef> = {
  1: {
    label: 'Enrichment',
    about: 'Nuclear power stations turn uranium into fuel that could become a weapon.',
    years: 2,
    // GDD 17: "Low — SIGINT power draw anomaly".
    signatureDays: 270, // halved with the stage (2026-12-24)
    seenBy: 'SIGINT',
  },
  2: {
    label: 'Weaponisation',
    about: 'Designing and building a warhead. There is no civilian explanation any more.',
    years: 1,
    // "HIGH — permanent programme signature".
    signatureDays: 90,
    seenBy: 'GEOINT',
  },
  3: {
    label: 'Delivery',
    about: 'A missile factory fits the warhead to a missile. Every test launch is visible from orbit.',
    years: 0.5,
    // "VERY HIGH — test launches visible".
    signatureDays: 10,
    seenBy: 'GEOINT',
  },
  4: {
    label: 'First test',
    about: 'A warhead detonated underground. Every seismograph on earth records it.',
    years: 0,
    // "ABSOLUTE — global seismic detection".
    signatureDays: 0,
    seenBy: 'GEOINT',
  },
  5: {
    label: 'Deterrence',
    about: 'Enough deliverable warheads that striking first is suicide for anyone.',
    years: 0,
    signatureDays: 0,
    seenBy: 'GEOINT',
  },
};

export const NUCLEAR = {
  /** Stage 1 needs uranium: out of our own ground, or bought. GDD 17: "Uranium RGO". */
  needsUranium: 'uranium',
  /** Without ground of its own a country buys it (owner, 2026-12-27): tonnes each station takes a turn while the fuel is made, and what must lie in the depot to begin. Our picks: some 25 kg of weapon fuel out of 5 t each, with what is lost on the way. */
  fuel: { perTurn: 3, start: 15 },
  /** Closeness a country asks before it sells uranium (config/dealsDictionary TIER): a close friend. */
  uraniumTier: 3,
  /** A weapon that is ready and was never tested (owner, 2026-12-27: the test is optional). days: how long the best spies need to find it out, divided by what they really see. awe: how much of its weight it carries with those who found it out.
   *  opinion: how much of the anger of a test they feel. The full answer of the world waits for the test. Our picks. */
  secret: { days: 360, awe: 0.6, opinion: 0.5 },

  /** What a programme costs while it runs, as a share of GDP a year. "Vast
   *  resource dedication" — a modelling choice at the order of the estimates
   *  for Pakistan's and North Korea's programmes. */
  costOfGdp: 0.01,

  /** Stage 5 is "4–6 deliverable warheads + second-strike survivability". At
   *  the first test a state has one; it builds to the minimum at this rate. */
  warheadsPerYear: 5,
  minimumDeterrent: 5,
  /** ...and keeps building afterwards, more slowly — Pakistan and India add
   *  roughly five to ten a year. */
  arsenalGrowthPerYear: 5,
  /** ...each at one missile factory that makes nothing else (store/atom). More places than this at one stage add nothing. */
  mostPlaces: 3,
  /** What one warhead takes once we can make them: money, and tonnes of what goes in (25 kg of weapon fuel is some 5 t of uranium). Our picks. */
  warhead: { cost: 60e6, needs: { URANIUM: 5, CHIPS: 0.5, ALLOY: 0.5, BLAST: 1 } },

  /** THE WORLD'S RESPONSE, per stage, when an observer learns of it. Opinion
   *  is the observer's view of the proliferator. */
  response: {
    1: { opinion: -5 },
    2: { opinion: -15 },
    3: { opinion: -25 },
    4: { opinion: -20 },
    5: { opinion: 0 },
  } as Record<NuclearStage, { opinion: number }>,
  /** At stage 2, an observer that already regards the proliferator as COOL
   *  or worse imposes sanctions ("sanctions threat" made real). */
  sanctionAtStage: 2,
  /** At stage 3, every nuclear-armed observer gains grounds for a pre-emptive
   *  strike ("preemptive strike warnings"). */
  casusBelliAtStage: 3,
  /** At the test: "total economic isolation" — every power with a foreign
   *  policy that is not the proliferator's ally embargoes it — and "credit
   *  collapse": the player's rating is capped here while any embargo stands. */
  isolationRatingCap: 'CCC',
} as const;

/* ---- FIRST USE ------------------------------------------------------------ */

/** The two ways to cross the line. GDD 17: "any nuclear first use, EVEN
 *  TACTICAL" — so the world's answer is the same in kind for both, and only
 *  its size differs. */
export type StrikeKind = 'TACTICAL' | 'STRATEGIC';

export const STRIKE_LABEL: Record<StrikeKind, string> = {
  TACTICAL: 'Nuclear strike, small warheads',
  STRATEGIC: 'Nuclear strike, a large warhead',
};

export const STRIKE_ABOUT: Record<StrikeKind, string> = {
  TACTICAL: 'Smaller warheads on one zone and those beside it. Little is left of the army there, and the front breaks.',
  STRATEGIC: 'A large warhead on one zone and all those round it. A city hit by it is gone, and their will to fight with it.',
};

/** What one blow does to the zones it takes: the one it is aimed at and those round it, across any border (store/nukeBlast). Our picks. */
export const NUKE_BLAST = {
  /** zones: how many one aimed blow takes. each: how many when three fall apart from each other. units, dead: the share lost on the zone it is aimed at, and on those round it. turns: how long nothing can be built there. */
  TACTICAL: { zones: 5, each: 2, units: [0.9, 0.5], dead: [0.06, 0.03], turns: 26 },
  STRATEGIC: { zones: 8, each: 8, units: [0.98, 0.7], dead: [0.4, 0.25], turns: 104 },
  /** Under this strength nothing is left of a unit. */
  nothingLeft: 0.12,
} as const;

export const FIRST_USE = {
  /** Roads and rails through a struck province are cut this long. */
  roadDays: 90,
  /** Opinion of the striker in a country the blast reached that had no part in the war. */
  bystander: -60,

  /** Warheads one strike spends. A tactical strike is a salvo across a front;
   *  a strike on a city is one weapon. */
  warheads: { TACTICAL: 3, STRATEGIC: 1 } as Record<StrikeKind, number>,

  /** How many of the enemy's provinces a strike hits. TACTICAL: the ones
   *  nearest us, which is where the front is (the same ranking a peace uses
   *  to decide what an army reached, sim/territory). STRATEGIC: the capital. */
  tacticalProvinces: 3,

  /** What it does to the war. TACTICAL breaks the front toward the striker,
   *  on the war's own -100..+100 scale. STRATEGIC adds to the victim's
   *  exhaustion (0..1): a capital gone is a government with less to fight for. */
  front: { TACTICAL: 25, STRATEGIC: 0 } as Record<StrikeKind, number>,
  exhaustion: { TACTICAL: 0.05, STRATEGIC: 0.35 } as Record<StrikeKind, number>,

  /** GDD 17: "global trade volume drops 20–40%". The two ends of that range,
   *  one per kind. A second strike while the first is still felt deepens it
   *  to the larger of the two, never past the top of the range. */
  tradeDrop: { TACTICAL: 0.2, STRATEGIC: 0.4 } as Record<StrikeKind, number>,
  tradeDropMax: 0.4,
  /** ...and how long world trade takes to come back, linearly. Anchored to the
   *  nearest thing on record: world trade fell about 12% in 2009 and was back
   *  above its 2008 peak by 2011. Two years. */
  tradeRecoveryYears: 2,

  /** "Atmospheric fallout modifiers apply to affected province nodes": unrest
   *  points in a struck province, fading linearly to nothing over the
   *  half-life of caesium-137, the isotope that keeps Chernobyl's zone closed.
   *  STRATEGIC is set above the 34 a conquered province carries
   *  (config/territory) — the largest single pressure the model applies, and
   *  living in the ash of your own city is worse than living under a new flag. */
  falloutUnrest: { TACTICAL: 20, STRATEGIC: 45 } as Record<StrikeKind, number>,
  falloutYears: 30,

  /** Opinion of the striker, everywhere; its allies feel half.
   *
   *  The rest of the answer is not a number. "Phase 5 international
   *  intervention against the user": the GDD names no Phase 5 of intervention,
   *  and its escalation ladder's rung L5 is a declared regional war with
   *  alliance clauses triggered — so every sovereign power that is not the
   *  striker's ally joins the war against it. "All allied nuclear states
   *  mobilize their deterrent forces": the victim strikes back in kind if it
   *  can, and if it cannot, the strongest nuclear power whose umbrella covers
   *  it does. */
  worldOpinion: -80,

  /** How many states actually go to WAR with a state that has used a nuclear
   *  weapon (owner decision 2026-12-15, after an 8-year run in which 94 did):
   *  the whole world turns on it in OPINION and sanctions, but the war is
   *  joined by those with a reason to be — neighbours of the striker or the
   *  victim, the victim's blocs, the strongest — up to this many. */
  maxJoin: 12,
} as const;

/* ---- DOCTRINE: when an AI state fires first ------------------------------- */

/** GDD 17 makes first use "an existential gamble, not a tactical option", and
 *  that is the whole doctrine — no number in it is invented:
 *
 *    EXISTENTIAL  the war is already taking its land (the front has passed
 *                 `TERRITORY.minFront`, the line past which a peace transfers
 *                 provinces — Pakistan's declared "spatial threshold"), AND the
 *                 war model run forward to its end says it loses.
 *    MAD BRAKE    GDD 4.1's "nuclear shadow": the enemy, or a nuclear ally
 *                 fighting beside it, could answer in kind. The model's
 *                 retaliation is certain, not a probability, so the GDD's 15%
 *                 is crossed by any answerer at all — and no state fires.
 *    WARNING      the player is told first, by ultimatum: a ceasefire, or the
 *                 warheads. An AI enemy gets no letter.
 *
 *  It fires once per war — tactical if it has the warheads for it, a city if it
 *  has fewer. What follows is the same world's answer the player would face. */
export const DOCTRINE = {
  /** Days between steps when the war is run forward to its end. The war model
   *  is linear inside a step, so this only coarsens WHEN it ends, not how. */
  projectionStepDays: 30,
  /** And how far forward it is run. Every war ends long before this
   *  (sim/war's self-check: no war runs for ever). */
  projectionYears: 40,
} as const;

/* ---- MOTIVE: why an AI state begins a programme --------------------------- */

/** Of the three reasons states build the bomb (Sagan, "Why Do States Build
 *  Nuclear Weapons?", 1996) the model has the first, and the one the record
 *  leans on hardest: SECURITY — a nuclear-armed threat with nobody to deter it.
 *  It is an EVENT, not a score, because the decisions on record are answers to
 *  events: Pakistan's at Multan in January 1972, six weeks after losing half
 *  the country to India; its acceleration after India's 1974 test.
 *
 *    DEFEAT       it loses provinces in a peace to a nuclear-armed state.
 *    RIVAL'S BOMB its services learn that a RIVAL has tested — a rivalry on
 *                 the record (blocs.json), or a state it is at war with.
 *
 *  And three things stop it, none of them a number:
 *
 *    UMBRELLA     a nuclear power is bound to defend it — why Japan, South
 *                 Korea and Germany never built one.
 *    URANIUM      none of its own (`NUCLEAR.needsUranium`, the player's rule).
 *    SOVEREIGNTY  a dependency's foreign policy is its sovereign's.
 *
 *  THE WAY BACK. A programme built for a reason ends when the reason does —
 *  reviewed monthly, and only before a test (after one, nobody in this model
 *  gives the bomb up):
 *
 *    UMBRELLA     a nuclear power is now bound to defend it (South Korea,
 *                 1975: Park's programme ended under Washington's pressure
 *                 and its guarantee).
 *    DEFEAT       the provinces it lost are no longer held, or the claim to
 *                 them has passed out of living politics (config/territory).
 *    RIVAL        the rival has neither a programme nor a weapon, and they are
 *                 not at war (Argentina and Brazil, 1990).
 *
 *  And PRESSURE: an ultimatum to dismantle — from the player, or from the
 *  strongest nuclear power that has seen its missiles — answered on GDD 6.2's
 *  compliance formula (sim/dialogue): comply and it is dismantled (Libya,
 *  2003); negotiate and it is frozen (Iran, 2015); defy and the issuer has
 *  grounds for war (Iraq, 2003).
 *
 *  ponytail: the other two of Sagan's three — domestic politics (a nuclear
 *  establishment that wants one) and prestige (a seat at the top table) — are
 *  not modelled. A frozen programme never thaws, and a tested state never
 *  disarms (South Africa's six devices are outside the model).
 *
 *  No constants: every term above is a fact the world already holds. */
