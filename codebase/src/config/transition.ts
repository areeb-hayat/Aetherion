/** WHEN A GOVERNMENT CHANGES (queue J1): the game goes on. Every number. */
export const TRANSITION = {
  /** Opinion points the world shifts toward a country whose government changed, by how far apart the two systems are. */
  sameFamily: 3, differentFamily: -8, coupExtra: -10,
  /** Instability pushed at the moment (unrest points), and its monthly decay. */
  instabilityCoup: 14, instabilityRevolution: 10, instabilityElection: 3, decayPerMonth: 0.82,
  /** Share of ministers replaced by the new government (coup / other), chosen by hash so a reload agrees. */
  purgeCoup: 0.6, purgeOther: 0.3,
  /** Months electoral states withhold recognition of a coup government. */
  recognitionMonths: 8,
  /** Powers whose view of us is measured and moved. */
  watchers: ['USA', 'CHN', 'RUS', 'GBR', 'FRA', 'DEU', 'JPN', 'IND', 'BRA', 'TUR', 'SAU', 'ITA', 'IRN', 'ISR', 'PAK', 'KOR', 'CAN', 'AUS', 'UKR', 'POL'],
} as const;
