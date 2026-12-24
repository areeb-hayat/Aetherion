/**
 * FLAGS AND INSIGNIA — what changing one costs (docs/FLAGS_AND_FX_SPEC.md, pin P-008).
 * Units and formations change insignia freely. A vassal's flag needs its consent.
 * Our own nation's flag goes through the state by size: decree, assembly or
 * referendum. Every constant below is a tunable; nothing else holds one.
 */
export type FlagPath = 'DECREE' | 'ASSEMBLY' | 'REFERENDUM';

export const FLAGS = {
  /** Size of change (0 = nothing, 1 = a new flag) below which a decree is enough / an assembly votes. */
  decreeBelow: 0.25,
  assemblyBelow: 0.6,
  /** Unrest points added to every province at full change, tradition 1, nationalism 1... (before relief). */
  unrestMax: 12,
  /** The unrest fades linearly to nothing over this many game-months (spec: ~18). */
  /** All the one-off anger of a country together: past `knee` points each further one counts for `share` of one, and never more than `most`. */
  impulseSoft: { knee: 6, share: 0.35, most: 14 },
  decayMonths: 18,
  /** Share of the unrest an honest process takes away (spec: decree 0, assembly 0.5, referendum 0.8). */
  relief: { DECREE: 0, ASSEMBLY: 0.5, REFERENDUM: 0.8 } as Record<FlagPath, number>,
  /** Days the state takes to vote. */
  days: { DECREE: 0, ASSEMBLY: 30, REFERENDUM: 90 } as Record<FlagPath, number>,
  /** Skipping a required vote (a decree on a big change): unrest x this, and the vote's relief is lost. */
  bypassUnrestMult: 1.5,
  /** An assembly approves when the government's legitimacy (0..100) is at least this + change x assemblyChangeCost. */
  assemblyBase: 35,
  assemblyChangeCost: 30,
  /** A referendum passes when legitimacy is at least this + change x referendumChangeCost (the people are harder to move). */
  referendumBase: 45,
  referendumChangeCost: 40,
  /** A closed regime holds no vote: any change is a decree, and nobody is calmed by it. */
  /** How much of a nation's pride rides on its flag. */
  nationalism: { base: 0.4, atWar: 0.3 },
  /** Tradition by government archetype (0..1); unlisted = 0.5. */
  tradition: {
    'Absolute Monarchy': 0.9, Theocracy: 0.9, 'Constitutional Monarchy': 0.8, 'One-Party State': 0.6,
    'Military Junta': 0.4, Transitional: 0.2, 'Hybrid Regime': 0.4, 'Parliamentary Democracy': 0.5, Republic: 0.5,
  } as Record<string, number>,
  /** A vassal consents to a change when change x autonomyWeight is below this; autonomyWeight is its tier's independenceEase. */
  vassalConsentBelow: 0.3,
  /** Forcing a vassal's flag on it: its unrest, as a multiple of the nation formula. */
  vassalForcedMult: 1.2,
  /** Kept results (bounded). */
  keepResults: 30,
};
