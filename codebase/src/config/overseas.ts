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
    GARRISON: { label: 'Garrison and logistics hub', setup: 250_000_000, upkeep: 40_000_000, installation: 'ACADEMY' as const },
  },
  /** The regard at which a host stops minding a post (an ally counts as `alliedBonus` more, a base `perSize` more for each size): below it every point missing goes on the rent. */
  consentAt: 25, alliedBonus: 30, perSize: 8,
  /** Local resentment: opinion points the host loses toward the owner, per tier plus per unit stationed, capped; allies feel half. */
  protestPerTier: 3, protestPerBrigade: 0.5, protestMax: 18, alliedRelief: 0.5,
  /** Neighbours that are rivals of the owner (baseline opinion below rivalBelow) feel a base next door: opinion points per tier, capped. */
  rivalBelow: -20, threatPerTier: 2, threatPerUnit: 0.25, threatMax: 8,
  /** The host asks us to leave when its opinion of the owner falls below this (and takes it back when it rises `easesBy` above). */
  ejectBelow: -35, easesBy: 10,
  /** The lease itself (S7b, war spec 14). Turns are weeks, money is dollars a year. */
  lease: {
    /** Terms on offer, the one the form starts with, and the longest a country signs by how close we are (Hostile to Ally). */
    terms: [26, 52, 104, 208, 520], standard: 104, mostTurns: [0, 0, 0, 208, 520],
    /** Units a post, a base and a large base have room for: aircraft, ships, brigades. A home base holds 3 (config/installations). */
    berths: { AIR_BASE: [1, 2, 3], NAVAL_YARD: [1, 2, 3], ACADEMY: [2, 4, 6] },
    /** The least a host asks a year for each size, however poor the ground. */
    least: 20_000_000,
    /** What a zone earns of its province's output, against its share of the land (the city, which is never leased, makes most of it). */
    landShare: 0.25,
    /** A point of missing regard costs this share of a point of goodwill (config/dealsDictionary NEED.point), every year. */
    resent: 0.5,
    /** Turns: notice before a lease runs out, turns to go once told to leave, turns of rent unpaid before they tell us, turns of rent owed for leaving early. */
    warn: 4, leave: 3, missed: 3, quit: 13,
    /** Staying after being told to go: the host's regard and its friends' while it lasts, trust once. */
    defied: { regard: -20, friends: -6, trust: 15 },
    /** Telling a guest to go before its term is up. */
    evict: { regard: -8, trust: 8 },
    /** Striking a base on neutral ground: that country's regard, once a turn. */
    struck: { regard: -15, trust: 5 },
    /** A new owner of the land keeps the lease if it thinks this well of us. */
    honourAt: 25,
    /** Provinces the form offers. */
    sites: 12,
  },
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
