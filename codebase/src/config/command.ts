/** COMMANDERS (pin P-021 B): what a general brings to the units under them. All tunables. */
export const COMMAND = {
  /** Units one commander handles without strain: base + competence x perCompetence (+ strategist). Beyond it their effect is spread thinner (span / units). */
  spanBase: 3, spanPerCompetence: 5, spanStrategist: 2,
  /** A commander's competence (0..1) moves combat by (competence - 0.5) x 2 x this: a poor general costs, a brilliant one wins. */
  combatPerQuality: 0.14,
  /** The officer who runs units nobody commands: quality below the average general. */
  juniorQuality: -0.25,
  /** Beyond this distance (km) from the capital the commander's grip thins, to a floor, over `distScaleKm`. */
  distKm: 900, distScaleKm: 5000, distFloor: 0.45,
  /** Bounds on the whole combat factor from command. */
  minFactor: 0.88, maxFactor: 1.3,
  /** Skill effects scale with the commander's competence-weighted use of them (SKILLS effects x this). */
  skillWeight: 1.0,
  /** Supply bonus a logistician adds to the units under them (share of their supply level, capped at full). */
  supplyPerLogistician: 1.0,
  /** A commander of this many units (or more) is a power in the army: weight in a coup (command C uses it). */
  bigCommand: 6,
};
