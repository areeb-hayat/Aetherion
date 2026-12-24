/**
 * ============================================================================
 *  AETHERION — THE REST OF A REAL WAR  (P-036; every number in one place)
 * ============================================================================
 *  Runways and sorties, stand-off weapons and missile stocks, jamming and air
 *  defence, overflight, sea mines and coastal batteries, satellites, cyber,
 *  civilian harm. Public figures are approximate; the rest are MODELLING
 *  CHOICES, marked.
 */
export const SORTIES = {
  /** Readiness a squadron loses on a day it flies a mission, and wins back on a
   *  day it does not: fighter wings surge for about a week, then sorties fall
   *  by about half (USAF surge planning; MODELLING CHOICE for the rates). */
  tire: 0.05,
  rest: 0.1,
  /** What an exhausted squadron still delivers. */
  floor: 0.5,
};

export const OVERFLIGHT = {
  /** Opinion at which a neutral lets our aircraft and missiles across. */
  friendly: 50,
  /** A route is sampled this often, km, and a point belongs to the nearest
   *  province within `nearKm` of it. */
  stepKm: 200,
  nearKm: 250,
};

export const STOCKS = {
  /** Stocks a nation opens the campaign with, and builds a month, per $1bn of
   *  yearly defence budget. MODELLING CHOICE: the US's ~$900bn gives ~3,600
   *  cruise missiles and ~3,600 interceptors, near public inventory estimates. */
  cruisePerBn: 4,
  interceptorPerBn: 4,
  ballisticPerBn: 3,
  /** Share of the opening stock built each month (about three years to refill). */
  monthly: 0.03,
  /** Cruise missiles a squadron releases on a stand-off sortie. */
  perSortie: 12,
  /** Interceptors a battery fires on a day it engages. */
  perEngagement: 4,
  /** What a battery with none left still does (guns). */
  drySam: 0.25,
  /** Share of the SAM belt's fire that still reaches a stand-off launch. */
  standOffSam: 0.25,
};

export const EW = {
  /** A jammer or radar vehicle counts within this of the target, km. */
  km: 250,
  /** Enemy air defence fire against a jammed package. */
  jam: 0.7,
  /** Air defence cued by a radar vehicle. */
  radar: 1.2,
};

export const SEA_MINES = {
  /** A ship lays one field a voyage; strength 1 when fresh. */
  /** Share of strength an enemy ship in a full field loses a day. */
  damage: 0.05,
  /** A frigate in the cell clears this much a day (mine countermeasures). */
  sweep: 0.05,
  /** Fields silt up and fail. */
  decay: 0.002,
  layers: ['SUBMARINE', 'FRIGATE', 'DESTROYER'] as readonly string[],
};

export const COASTAL = {
  /** Share of strength a warship in range loses a day to one full battery of
   *  equal worth (a Bastion or NMESIS battery against a frigate). */
  daily: 0.02,
};

export const SPACE = {
  /** Each working reconnaissance satellite adds this to the share of the enemy
   *  its owner can see. */
  seen: 0.2,
  seenCap: 0.9,
  /** Chance a month an anti-satellite platform kills an enemy satellite. */
  kill: 0.3,
};

export const CYBER = {
  /** Days between attacks by one nation. */
  cooldownDays: 60,
  /** Chance it works against an undefended grid, and against a state that
   *  itself knows cyber defence. */
  odds: 0.7,
  defendedOdds: 0.35,
  /** Days the province's grid is dark. */
  days: 10,
  /** Chance it is traced, and what that costs in opinion. */
  traced: 0.4,
  opinion: -20,
};

export const HARM = {
  /** Civilians killed per unit of target damage, share of the province's
   *  people, by what hit it. MODELLING CHOICE: a heavy campaign against a city
   *  of a few million kills some thousands, as in recent wars. */
  air: 0.002,
  missile: 0.003,
  infra: 0.001,
  /** Dead at which the world condemns the attacker, then again every this many. */
  condemnEvery: 2000,
  /** Opinion lost with each nation friendly to the victim at each condemnation. */
  opinion: -5,
  /** Unrest at home for the attacker at the first condemnation; the second brings half of it, the third a third, and so on. */
  unrest: 2,
  /** Infamy (what the world holds against a country) and prestige lost at each condemnation. */
  infamy: 3, prestige: 3,
  /** From this many dead on it is called a crime: at each condemnation up to `sanctions` friends of the victim that think less than `dislike` of the attacker answer with sanctions. */
  crimeAt: 6000, sanctions: 3, dislike: 10,
};
