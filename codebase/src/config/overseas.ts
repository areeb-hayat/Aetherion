/** FOREIGN INVESTMENT AND MILITARY BASES (P-021 E). Every number. */
export const INVEST = {
  /** Smallest stake, dollars, and the largest share of the host's GDP one investor may hold. */
  min: 50_000_000, maxShareOfGdp: 0.08,
  /** Annual return: base + (1 - host development) x poorerBonus. A poor host pays more and breaks more. */
  baseYield: 0.04, poorerBonus: 0.08,
  /** Influence points (0..100) a stake worth `perPoint` of the host's GDP buys, capped. */
  influencePerPctGdp: 12, influenceCap: 60,
  /** Opinion the host feels toward the investor per influence point (a friendly hand on the economy), capped. */
  opinionPerInfluence: 0.15, opinionCap: 8,
  /** Yearly chance the host nationalises: base + the nationalism of its people x w + a bad opinion x w2 (opinion below 0), + at war with the investor. */
  riskBase: 0.003, riskNationalism: 0.03, riskBadOpinion: 0.05, riskWar: 0.25,
  /** A nationalisation costs the investor this much opinion with the host, and the stake. */
  nationalisedOpinion: -30,
  /** Sanctions between the two freeze the stake: no yield while they last. */
  frozenBySanction: true,
};

export const BASES = {
  /** Kinds: setup cost, yearly upkeep (dollars), what it gives. 'AIR'/'NAVAL' give an installation the owner can rebase aircraft and ships to. */
  kinds: {
    AIR: { label: 'Air base', setup: 400_000_000, upkeep: 60_000_000, installation: 'AIR_BASE' as const },
    NAVAL: { label: 'Naval base', setup: 600_000_000, upkeep: 90_000_000, installation: 'NAVAL_YARD' as const },
    GARRISON: { label: 'Garrison and logistics hub', setup: 250_000_000, upkeep: 40_000_000, installation: null },
  },
  /** Host consent: opinion toward us + allied bonus + payment bonus must reach this. */
  consentAt: 25, alliedBonus: 30, paymentBonus: 10,
  /** Local resentment: opinion points the host loses toward the owner, per tier plus per brigade stationed, capped; allies feel half. */
  protestPerTier: 3, protestPerBrigade: 0.5, protestMax: 18, alliedRelief: 0.5,
  /** Neighbours that are rivals of the owner (baseline opinion below rivalBelow) feel a base next door: opinion points per tier, capped. */
  rivalBelow: -20, threatPerTier: 2, threatMax: 8,
  /** The host orders it closed when its opinion of the owner falls below this. */
  ejectBelow: -35,
  /** Tiers: 1 post, 2 base, 3 large base; cost and upkeep scale by this x tier. */
  tierScale: 0.6,
  /** Seeded at a new campaign: well-known presences (owner, host, kind). Not exhaustive; an opening position. */
  seeds: [
    ['USA', 'DEU', 'AIR', 3], ['USA', 'JPN', 'NAVAL', 3], ['USA', 'KOR', 'GARRISON', 2], ['USA', 'ITA', 'AIR', 2], ['USA', 'GBR', 'AIR', 2],
    ['USA', 'QAT', 'AIR', 2], ['USA', 'BHR', 'NAVAL', 2], ['USA', 'DJI', 'GARRISON', 1],
    ['RUS', 'SYR', 'NAVAL', 2], ['RUS', 'BLR', 'GARRISON', 2], ['RUS', 'ARM', 'GARRISON', 1], ['RUS', 'KAZ', 'AIR', 1],
    ['FRA', 'DJI', 'GARRISON', 2], ['FRA', 'ARE', 'NAVAL', 1], ['FRA', 'CIV', 'GARRISON', 1],
    ['CHN', 'DJI', 'NAVAL', 2], ['GBR', 'CYP', 'AIR', 2], ['TUR', 'QAT', 'GARRISON', 1], ['TUR', 'SOM', 'GARRISON', 1],
  ] as [string, string, 'AIR' | 'NAVAL' | 'GARRISON', 1 | 2 | 3][],
};
