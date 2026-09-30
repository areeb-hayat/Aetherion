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
 *  ponytail: this is the PROGRAMME. First use — GDD 17's "Phase 5
 *  international intervention", allied deterrent mobilisation, the 20–40%
 *  collapse in world trade and fallout on province nodes — is the second
 *  slice. And no AI power STARTS a programme yet: Iran's is seeded under way,
 *  and the decision to begin one needs a motive model of its own.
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
 *  about seventeen. Ten years at the standard pace sits among them. */
export const STAGES: Record<NuclearStage, StageDef> = {
  1: {
    label: 'Enrichment',
    about: 'Centrifuge cascades turning uranium into fuel that could become a weapon.',
    years: 4,
    // GDD 17: "Low — SIGINT power draw anomaly".
    signatureDays: 540,
    seenBy: 'SIGINT',
  },
  2: {
    label: 'Weaponisation',
    about: 'Designing and building a warhead. There is no civilian explanation any more.',
    years: 2,
    // "HIGH — permanent programme signature".
    signatureDays: 90,
    seenBy: 'GEOINT',
  },
  3: {
    label: 'Delivery',
    about: 'Missiles to carry it. Every test launch is visible from orbit.',
    years: 3,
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
  /** Stage 1 needs uranium in the ground. GDD 17: "Uranium RGO". */
  needsUranium: 'uranium',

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
