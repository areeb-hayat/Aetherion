/**
 * ============================================================================
 *  AETHERION — INTELLIGENCE  (GDD Ch.19)
 * ============================================================================
 *  "Intelligence is the nervous system of the simulation." Three disciplines,
 *  each a question one state can ask about another:
 *
 *      SIGINT   what they are SAYING — radio traffic, cables, cyber
 *      GEOINT   what they are DOING — armour on the move, fuel dumps, silos
 *      HUMINT   what they INTEND — ministries, general staffs, the palace
 *
 *  Coverage is `A`'s view of `B` in one discipline, 0..1. It is a CONTEST
 *  between what `A` spends on looking and what `B` spends on not being seen,
 *  times what `A` can physically reach — and the second factor is the one
 *  that matters most. North Korea is a HUMINT black hole for a service with a
 *  hundred times its budget; money does not walk an agent into Pyongyang.
 *
 *  Everything here is derived from figures the game already holds (the
 *  defence budget, development, the constitution, distance, who has cut ties
 *  with whom). There is no intelligence store: like unrest and legitimacy, a
 *  view recomputed from the world cannot drift out of step with it.
 */

export type Discipline = 'SIGINT' | 'GEOINT' | 'HUMINT';
export const DISCIPLINES: readonly Discipline[] = ['SIGINT', 'GEOINT', 'HUMINT'];

export const DISCIPLINE_LABEL: Record<Discipline, string> = {
  SIGINT: 'Signals',
  GEOINT: 'Imagery',
  HUMINT: 'Agents',
};

/** What each discipline tells you, in the plainest words that are accurate. */
export const DISCIPLINE_ABOUT: Record<Discipline, string> = {
  SIGINT: 'What they are saying: military radio, diplomatic cables, cyber traffic.',
  GEOINT: 'What they are doing: armour on the move, fuel build-ups, new missile sites.',
  HUMINT: 'What they intend: ministries, the general staff, the palace.',
};

/** States that fly their OWN reconnaissance satellites (optical or radar), as
 *  publicly reported. Everyone else buys commercial imagery. DATA, not a
 *  threshold: whether a state has a satellite is a fact, and deriving it from
 *  the budget would put Saudi Arabia in orbit and Israel on the ground. */
export const RECON_SATELLITES: ReadonlySet<string> = new Set([
  'USA', 'RUS', 'CHN', 'FRA', 'DEU', 'ITA', 'ISR', 'JPN', 'IND',
  'KOR', 'TUR', 'ESP', 'ARE', 'IRN', 'PRK',
]);

export const INTEL = {
  /** Intelligence spending as a share of the defence budget. Anchored on the
   *  one state that publishes both: the US National + Military Intelligence
   *  Programs (~$100B, FY2023) against ~$860B of defence. Applied to everyone,
   *  because nobody else publishes theirs — named as the stand-in it is. */
  shareOfDefence: 0.116,

  /** PERMEABILITY — how far a foreign service can operate on the ground, by
   *  who the government answers to. Multiplies HUMINT coverage rather than
   *  adding to the target's defence, because a police state is not a bigger
   *  budget to outspend: it is streets an agent cannot walk down. A modelling
   *  choice, ordered by the one thing the game knows about a constitution. */
  permeability: { ELECTORAL: 1, HYBRID: 0.6, CLOSED: 0.25 } as Record<'ELECTORAL' | 'HYBRID' | 'CLOSED', number>,

  /** HUMINT needs presence. An embassy is the station; severing ties expels
   *  the diplomats who are its cover, and what is left is illegals and
   *  defectors. (War alone does not — see `Ties.closed`.) */
  noEmbassy: 0.5,
  /** ...and presence thins with distance: travel, trade, diaspora. Reach is in
   *  `WAR_RULES.projectionRange` units (neighbours 0.1–0.3, the far side of
   *  the world 2+), so a neighbour is reached at ~85% and the antipodes ~30%. */
  humintReachSlope: 1,

  /** Imagery without your own satellites: commercial providers sell it to
   *  anyone, at lower revisit and resolution and with the vendor deciding what
   *  you may see. Half, as a modelling choice. */
  commercialImagery: 0.5,

  /** SHARING. An ally hands over what it sees, at a discount — nobody shares
   *  sources and methods whole. A military bloc or an ALLIANCE treaty. */
  allySharing: 0.7,

  /** How many DECADES of budget advantage buy one unit of log-odds. At 1, a
   *  tenfold advantage sees 73% (e : 1 odds) and a hundredfold 88%; even money
   *  is 50%. One decade per unit of log-odds is the natural scale for a figure
   *  spread over orders of magnitude, and it is the one this game already uses
   *  for power (`WAR_RULES.advantageScale` is ln 20 for the same reason). */
  contestDecade: 1,

  /** GDD 28.2: "If you have HUMINT depth > 40 in the enemy state, you can send
   *  a covert message directly to the enemy leadership." The chapter's number. */
  backchannelDepth: 40,
} as const;
