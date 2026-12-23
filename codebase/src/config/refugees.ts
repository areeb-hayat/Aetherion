/** REFUGEES AND CIVILIAN SUFFERING (queue G3). Every number. */
export const REFUGEES = {
  /** Share of a province's people displaced per month while it is occupied / struck. */
  occupiedPerMonth: 0.04, struckPerMonth: 0.02,
  /** Share of a nation's people displaced per month per point of war weariness (0..1). */
  wearyPerMonth: 0.002,
  /** Share of the camps that goes home per month once their country is at peace; else a small drift. */
  returnPeace: 0.06, drift: 0.005,
  /** Unrest points per 1% of the host's population sheltered (they strain it), capped. */
  hostStrainPerPct: 1.2, hostStrainCap: 12,
  /** Unrest points per 1% of own people displaced, capped. */
  homeStrainPerPct: 0.8, homeStrainCap: 10,
  /** A host with a closer friend opinion takes in more: weight = 1 + opinion/100 (min 0.2). Shut border = 0. */
  stockCap: 0.25,
  /** Asylum: the share of those without a roof at home who come at once, how much likelier others are to choose the country that offers it, and the fewest people worth offering it to. */
  asylum: { share: 0.15, pull: 3, least: 1000 },
} as const;
