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
  /** Days an observer with PERFECT coverage needs to notice it; divided by
   *  the observer's real coverage. 0 = the whole world knows at once. */
  signatureDays: number;
  /** The discipline that would notice it. */
  seenBy: Discipline;
}

/** How far a country has come, as others can find out. It is read off what it really does (store/nuclearStore): enrichment being learnt or under way; a weapon being worked out or a warhead plant; warheads on
 *  their way; the first one ready; enough of them. signatureDays: what the best service needs to notice it. */
export const STAGES: Record<NuclearStage, StageDef> = {
  1: { label: 'Enrichment', about: 'It turns uranium into fuel that could become a weapon.', signatureDays: 270, seenBy: 'SIGINT' },
  2: { label: 'Weapon design', about: 'It works out a warhead. There is no civilian explanation any more.', signatureDays: 120, seenBy: 'GEOINT' },
  3: { label: 'Warheads', about: 'Its warhead plant is at work.', signatureDays: 30, seenBy: 'GEOINT' },
  4: { label: 'First test', about: 'A warhead goes off under ground. Every seismograph on earth records it.', signatureDays: 0, seenBy: 'GEOINT' },
  5: { label: 'Deterrence', about: 'Enough warheads that striking first is suicide for anyone.', signatureDays: 0, seenBy: 'GEOINT' },
};

/** The steps of research, in their order (config/research), and the two buildings. */
export const NUCLEAR_TECHS = ['enrichment', 'tacticalBomb', 'atomicBomb', 'hydrogenBomb'] as const;
export const isNuclearTech = (id: string): boolean => (NUCLEAR_TECHS as readonly string[]).includes(id);
export const ENRICH = { code: 'MIL-18', /** Tonnes of uranium a turn, kilograms of weapon fuel out of it, and dollars. */ uranium: 3, fuel: 5, cost: 4e6, /** It rests when this much lies in store. */ full: 600 } as const;
export const WARHEAD_PLANT = 'MIL-19';

export const NUCLEAR = {
  /** Stage 1 needs uranium: out of our own ground, or bought. GDD 17: "Uranium RGO". */
  needsUranium: 'uranium',
  /** Closeness a country asks before it sells uranium (config/dealsDictionary TIER): a close friend. */
  uraniumTier: 3,
  /** A weapon that is ready and was never tested (owner, 2026-12-27: the test is optional). days: how long the best spies need to find it out, divided by what they really see. awe: how much of its weight it carries with those who found it out.
   *  opinion: how much of the anger of a test they feel. The full answer of the world waits for the test. Our picks. */
  secret: { days: 360, awe: 0.6, opinion: 0.5 },

  /** Stage 5: enough of them. */
  minimumDeterrent: 5,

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

/** The three kinds (docs/SPEC_DOMINATION.md 6A.2). */
export type StrikeKind = 'TACTICAL' | 'ATOMIC' | 'HYDROGEN';
export const KINDS: readonly StrikeKind[] = ['TACTICAL', 'ATOMIC', 'HYDROGEN'];
export const STRIKE_LABEL: Record<StrikeKind, string> = { TACTICAL: 'Tactical weapon', ATOMIC: 'Atomic bomb', HYDROGEN: 'Hydrogen bomb' };
export const STRIKE_ABOUT: Record<StrikeKind, string> = {
  TACTICAL: 'Falls on one zone. Little is left of the units there.',
  ATOMIC: 'Falls on a zone and those round it. A town hit by it is gone.',
  HYDROGEN: 'Takes a province and what lies beyond.',
};
export const TECH_OF: Record<StrikeKind, string> = { TACTICAL: 'tacticalBomb', ATOMIC: 'atomicBomb', HYDROGEN: 'hydrogenBomb' };
/** What one warhead takes in a warhead plant: kilograms of weapon fuel, turns of one plant, dollars, and tonnes of goods. */
export const WARHEADS: Record<StrikeKind, { fuel: number; turns: number; cost: number; needs: Partial<Record<'CHIPS' | 'BLAST' | 'ALLOY', number>> }> = {
  TACTICAL: { fuel: 10, turns: 4, cost: 60e6, needs: { CHIPS: 0.5, BLAST: 2, ALLOY: 0.5 } },
  ATOMIC: { fuel: 25, turns: 8, cost: 150e6, needs: { CHIPS: 1, BLAST: 4, ALLOY: 1 } },
  HYDROGEN: { fuel: 60, turns: 16, cost: 500e6, needs: { CHIPS: 3, BLAST: 8, ALLOY: 3 } },
};
/** Warheads at the start, scaled down (owner, 2026-12-29), and how many silos and missile submarines carry them. */
export const START_ARSENAL: Readonly<Record<string, Readonly<Record<StrikeKind, number>>>> = {
  RUS: { TACTICAL: 20, ATOMIC: 28, HYDROGEN: 12 }, USA: { TACTICAL: 16, ATOMIC: 30, HYDROGEN: 14 }, CHN: { TACTICAL: 4, ATOMIC: 12, HYDROGEN: 4 }, FRA: { TACTICAL: 2, ATOMIC: 7, HYDROGEN: 3 }, GBR: { TACTICAL: 0, ATOMIC: 7, HYDROGEN: 2 },
  IND: { TACTICAL: 2, ATOMIC: 4, HYDROGEN: 1 }, PAK: { TACTICAL: 4, ATOMIC: 3, HYDROGEN: 0 }, ISR: { TACTICAL: 2, ATOMIC: 3, HYDROGEN: 0 }, PRK: { TACTICAL: 1, ATOMIC: 2, HYDROGEN: 0 },
};
export const START_CARRIERS: Readonly<Record<string, { silos: number; subs: number }>> = { RUS: { silos: 4, subs: 3 }, USA: { silos: 4, subs: 4 }, CHN: { silos: 3, subs: 2 }, FRA: { silos: 1, subs: 2 }, GBR: { silos: 1, subs: 2 }, IND: { silos: 2, subs: 1 }, PAK: { silos: 2, subs: 0 }, ISR: { silos: 1, subs: 0 }, PRK: { silos: 1, subs: 0 } };
/** What carries them: how many each, and how far one flies (a bomber as far as it always does). A longer missile known makes it go farther. */
export const CARRY = { silo: 1, sub: 4, bomber: 1, km: [[null, 1500], ['mediumMissiles', 4000], ['longMissiles', 14000]] as readonly (readonly [string | null, number])[] } as const;
/** What one blow does. ring: how many rings of zones round the one it is aimed at. units, dead: the share lost on that one, and on each ring outwards. turns: how long nothing can be built there. wind: zones downwind that are poisoned as well, for half as long. */
export const NUKE_BLAST = {
  TACTICAL: { ring: 0, units: [0.92], dead: [0.05], turns: 26, wind: 1 },
  ATOMIC: { ring: 1, units: [0.98, 0.7], dead: [0.4, 0.15], turns: 78, wind: 3 },
  HYDROGEN: { ring: 3, units: [0.99, 0.95, 0.8, 0.45], dead: [0.75, 0.5, 0.25, 0.08], turns: 130, wind: 8 },
  /** Under this strength nothing is left of a unit. */
  nothingLeft: 0.12,
} as const;

/** What the world does (docs/SPEC_DOMINATION.md 6A.4). How bad it is, 0 to 1: the kind, a town or an army under it, the first or an answer, a country that fights for its last land. Each government then sets that against what it thinks of whoever fired. */
export const JUDGED = {
  kind: { TACTICAL: 0.35, ATOMIC: 0.6, HYDROGEN: 0.85 } as Record<StrikeKind, number>, town: 0.25, answer: 0.25, lastStand: 0.55,
  /** Anger: bad x 100, less half of its regard, less this for a pact with the striker and for the striker's weight in the world, more for a tie to the victim or a rivalry with the striker. */
  regard: 0.5, pact: 40, weight: 20, tied: 30, rival: 15,
  /** From this anger on an embargo, for so many turns and one more for each point; from that on war, if it has a reason to be in it. */
  embargo: 40, turns: 10, war: 75,
  /** Regard lost for each point of anger. */
  cold: 0.7,
  /** From this many joining, the striker's own friends come in on its side: two camps, and a world war. */
  camps: 3, friend: 45,
} as const;
/** Nuclear winter: weapons used in the world (a tactical one counts little, a hydrogen bomb double), the share of every harvest lost, and for how many years it fades. */
export const WINTER = { counts: { TACTICAL: 0.3, ATOMIC: 1, HYDROGEN: 2 } as Record<StrikeKind, number>, steps: [[10, 0.12, 3], [25, 0.3, 6], [50, 0.55, 10]] as readonly (readonly [number, number, number])[] } as const;

export const FIRST_USE = {
  /** Roads and rails through a struck province are cut this long. */
  roadDays: 90,
  /** Opinion of the striker in a country the blast reached that had no part in the war. */
  bystander: -60,

  /** How many provinces a government that names no zone looks at for an army to hit: those nearest its enemy. */
  tacticalProvinces: 3,

  /** What it does to the war. TACTICAL breaks the front toward the striker,
   *  on the war's own -100..+100 scale. STRATEGIC adds to the victim's
   *  exhaustion (0..1): a capital gone is a government with less to fight for. */
  front: { TACTICAL: 25, ATOMIC: 30, HYDROGEN: 40 } as Record<StrikeKind, number>,
  exhaustion: { TACTICAL: 0.05, ATOMIC: 0.2, HYDROGEN: 0.4 } as Record<StrikeKind, number>,

  /** GDD 17: "global trade volume drops 20–40%". The two ends of that range,
   *  one per kind. A second strike while the first is still felt deepens it
   *  to the larger of the two, never past the top of the range. */
  tradeDrop: { TACTICAL: 0.1, ATOMIC: 0.2, HYDROGEN: 0.35 } as Record<StrikeKind, number>,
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
  falloutUnrest: { TACTICAL: 12, ATOMIC: 30, HYDROGEN: 45 } as Record<StrikeKind, number>,
  falloutYears: 30,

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
  /** The last of its land is about to fall: this little of what was its own is left, or its capital is gone. */
  lastLand: 0.35,
  /** Turns after a blow in which firing back is an answer and not a first use. */
  answer: 6,
  /** An answer: as many as came, and never more than this; "launch everything" has no limit. */
  back: 3,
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
