/**
 * ============================================================================
 *  AETHERION — REVERSE ENGINEERING  (GDD Ch.10, 10.3–10.4)
 * ============================================================================
 *  "The highest-risk, highest-reward technology pathway": a covert programme
 *  that turns a seller's hardware into the buyer's own design, and with it
 *  ends the seller's hold (Ch.09's five levers) over that share of the force.
 *
 *  A programme runs the GDD's five phases. WHERE in each phase's range a
 *  programme lands is the buyer's defence industry (DEFENCE_INDUSTRY): a
 *  near-full-spectrum industry at the fast end, an intermediate one at the
 *  slow end, and a basic one cannot attempt it at all.
 *
 *  DETECTION is the nuclear programme's evidence clock (config/nuclear): the
 *  seller learns of a phase `signatureDays / coverage` after it began, in the
 *  discipline that would see it. The GDD rates each phase's risk in words;
 *  the days are read off the scale the nuclear stages already set for those
 *  words — Low 540, High 90 — with the in-between words geometric between
 *  them (Medium √(540·90) ≈ 220, Low-Medium √(540·220) ≈ 345).
 *
 *  ponytail: slice 1 — no licensed production, co-development or technology
 *  transfer packages (10.1's other pathways), no IP litigation or
 *  black-market completion (10.4), no phase 6 surpassing the original.
 */
import type { Discipline } from '@/config/intelligence';

export type RePhase = 1 | 2 | 3 | 4 | 5;

export interface RePhaseDef {
  label: string;
  /** GDD 10.3's duration range, months. */
  months: [number, number];
  /** Days a seller with perfect coverage needs to notice it (header). */
  signatureDays: number;
  seenBy: Discipline;
}

export const RE_PHASES: Record<RePhase, RePhaseDef> = {
  // "HUMINT agents obtain physical access ... Medium: seller may notice
  // missing/damaged unit."
  1: { label: 'Sample acquisition', months: [6, 18], signatureDays: 220, seenBy: 'HUMINT' },
  // "Low: internal process" — only someone inside would know.
  2: { label: 'Structural analysis', months: [12, 24], signatureDays: 540, seenBy: 'HUMINT' },
  // "Low-Medium: chip acquisition activities may flag export controls."
  3: { label: 'Component mapping', months: [18, 36], signatureDays: 345, seenBy: 'SIGINT' },
  // "Medium: test facilities observable by GEOINT satellites."
  4: { label: 'Prototype build', months: [24, 48], signatureDays: 220, seenBy: 'GEOINT' },
  // "Low."
  5: { label: 'Production integration', months: [12, 36], signatureDays: 540, seenBy: 'GEOINT' },
};

export const RE_PHASE_ORDER: RePhase[] = [1, 2, 3, 4, 5];

export const REVERSE = {
  /** Phase 4: "High failure rate: 60% of programs require multiple prototype
   *  iterations ... failure expected and built into timeline". Deterministic,
   *  so as its expectation: 0.6 of a second build on top of the first. */
  prototypeRetries: 0.6,
  /** 10.4: "Public accusation ... international alignment drop with all
   *  technology exporters" — a sanction's weight with each (config/diplomacy
   *  `sanctions`' opinionThem). */
  accusationOpinion: -15,
};

/** Defence industry tiers — Military Assets Reference 4.1, its named
 *  examples. 1 full spectrum, 2 near full, 3 advanced partial, 4
 *  intermediate. Everyone else is the reference's "most of the world": 5,
 *  basic (rifles, ammunition, trucks), and cannot reverse-engineer a combat
 *  platform at all. */
export const DEFENCE_INDUSTRY: Record<string, 1 | 2 | 3 | 4> = {
  USA: 1, RUS: 1, CHN: 1, FRA: 1, GBR: 1,
  IND: 2, DEU: 2, ISR: 2, SWE: 2, JPN: 2, KOR: 2, ITA: 2,
  TUR: 3, BRA: 3, PAK: 3, UKR: 3, NLD: 3, ESP: 3, AUS: 3,
  IDN: 4, EGY: 4, IRN: 4, SAU: 4, POL: 4, CZE: 4, ROU: 4,
};

/** The tier that can attempt it: "Intermediate" and above. */
export const RE_MIN_TIER = 4;
