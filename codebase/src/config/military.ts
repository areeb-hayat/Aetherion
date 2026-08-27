/**
 * ============================================================================
 *  AETHERION — MILITARY RULESET  (GDD Ch.16, the Hardware Registry)
 * ============================================================================
 *  Every knob that turns a nation's money and people into combat power. The
 *  numbers a nation is SEEDED with live in `nationMilitary.json`; this file
 *  holds only the rules that read them.
 *
 *  The one idea the chapter insists on: **a generation gap is decisive.** "A
 *  Gen 3 fleet can be dismantled by a Gen 5 force before detecting them." So
 *  quality is geometric in generation, not linear — which is what makes a rich
 *  small air force beat a large obsolete one, and what makes buying new
 *  hardware worth more than buying more hardware.
 */
import type { MacroSeed } from './economy';
import seed from './nationMilitary.json';

export interface MilitarySeed {
  /** Annual defence budget, $bn. */
  b: number;
  /** Active-duty personnel, thousands. */
  p: number;
  /** Mean hardware generation, 2..5 (GDD Ch.16 scale). */
  g: number;
  /** Deliverable nuclear warheads (absent = none). */
  n?: number;
}

export const FORCES: Record<string, MilitarySeed> = seed.nations as Record<string, MilitarySeed>;

export const MILITARY = {
  /** What one generation of hardware advantage is worth. A Gen 5 force is
   *  `genStep` times the fighting value of the same money spent on Gen 4 —
   *  the single most consequential constant in the model, and the reason the
   *  seed table's `g` matters more than its `b`. */
  genStep: 2.0,
  /** Generation the scale is centred on (quality = 1 at this generation). */
  genPivot: 4,
  /** Bounds on the generation a force can be seeded or derived at. */
  genFloor: 2,
  genCeil: 5,

  /** Mean service life of major hardware, in years. A nation's equipment stock
   *  is what its budget has bought over that window, so this — not an invented
   *  "power score" — is what converts a yearly budget into a standing force. */
  serviceLife: 25,
  /** Share of the budget that buys and sustains equipment rather than paying
   *  and feeding people. The rest is the wage bill. */
  equipShare: 0.55,

  /** A dollar buys more army in a poor country than a rich one. Wages, fuel,
   *  construction and domestic production are all locally priced, and SIPRI
   *  publishes PPP-adjusted military spending for exactly this reason: India's
   *  $81bn and Britain's $68bn do not buy comparable establishments. Imported
   *  hardware costs the same everywhere, which is why the edge is partial and
   *  scales with how much of the force a nation builds for itself.
   *
   *  Multiplier on the equipment stock is `1 + domesticEdge x (1 - dev)`. */
  domesticEdge: 0.8,

  /** How the equipment stock divides between the domains. Land is where mass
   *  goes; naval is where the most expensive single items are. */
  domains: { land: 0.42, air: 0.34, naval: 0.24 },

  /** A landlocked nation buys no navy: its naval share is redistributed. This
   *  is derived from the map (no coastal province), never hand-listed. */
  landlockedRedistribution: { land: 0.6, air: 0.4 },

  /** What a soldier is worth in the field beyond the equipment they are
   *  issued, in the same units as equipment power.
   *
   *  Mass ADDS to land power; it does not cap it. The first version made the
   *  crew count a ceiling on equipment, on the theory that hardware nobody can
   *  crew is a parade — but the data says otherwise: the United States is the
   *  most capital-intensive army on earth (~$6.7m of equipment per soldier
   *  against Saudi Arabia's $2.1m), so a ceiling calibrated to bind on the
   *  Gulf binds on Washington far harder. Capital intensity is an ADVANTAGE,
   *  not a symptom. What mass really buys is the thing North Korea has and
   *  money cannot quickly replace: bodies holding ground. */
  powerPerSoldier: 0.0001,
  /** Share of personnel that are ground forces. */
  landManpowerShare: 0.7,

  /** Nuclear deterrence is not combat power and must never be added to it: it
   *  is a separate line the diplomacy layer reads. This is only what one
   *  warhead is worth as DETERRENCE, on the same 0..1 scale as a stance. */
  deterrencePerWarhead: 0.0016,
  /** Deterrence saturates: the 400th warhead deters no better than the 200th. */
  deterrenceCeiling: 0.95,

  /* ---- deriving the nations the table does not name ---------------------- */
  /** Defence as a share of GDP for an unseeded nation, before the archetype
   *  adjustment. Roughly the world median. */
  fallbackGdpShare: 0.015,
  /** Personnel as a share of population for an unseeded nation. */
  fallbackPersonnelShare: 0.0022,
  /** Generation an unseeded nation fields, interpolated across the development
   *  index: a poor state flies what it was given decades ago. */
  fallbackGen: { poor: 2.6, rich: 4.4 },

  /** Government archetypes that spend more or less than the median on defence.
   *  Multiplies `fallbackGdpShare`; seeded nations ignore it entirely. */
  archetypeSpend: {
    'Absolute Monarchy': 2.2,
    'One-Party State': 1.6,
    'Military Junta': 2.0,
    'Theocratic Republic': 1.6,
    'Authoritarian Republic': 1.3,
    'Constitutional Monarchy': 0.9,
    'Parliamentary Republic': 0.85,
    'Parliamentary Democracy': 0.85,
  } as Record<string, number>,

  /** Peacetime budgets track the economy: a nation that doubles its GDP over a
   *  campaign fields a force to match, with a lag. This is the share of the
   *  gap it closes per year. */
  budgetTracking: 0.12,
} as const;

/** Generation → fighting value per dollar of equipment. Geometric, per Ch.16. */
export function genQuality(generation: number): number {
  return Math.pow(MILITARY.genStep, generation - MILITARY.genPivot);
}

/** Defence share of GDP for a nation the seed table does not name. */
export function fallbackShare(macro: MacroSeed | undefined): number {
  return MILITARY.fallbackGdpShare * (MILITARY.archetypeSpend[macro?.g ?? ''] ?? 1);
}
