/** COVERT INFLUENCE ON PEOPLE AND ASSASSINATION (P-021 C2): every cost, chance and consequence. */
export type AssassinationType = 'bomb' | 'poison' | 'sniper' | 'sabotage' | 'cyber';
export type ShadowOp = 'fundOpposition' | 'bribe' | 'supportCoup' | AssassinationType;

export const SHADOW = {
  /** Cost of acts that are not an existing covert operation, dollars; x (1 + rank/2) for the target's rank. */
  bribeCost: 8_000_000,
  /** Target's guard by office class (0..1): who is hard to reach. */
  protection: { head: 0.55, minister: 0.3, general: 0.3, opposition: 0.1, figure: 0.2 } as Record<string, number>,
  /** Counter-intelligence of a nation: base + competence of its intelligence director x w + spymaster skill. */
  counterBase: 0.25, counterComp: 0.4, counterSpy: 0.15,
  /** A funded opposition figure: popularity added, years it lasts. */
  fundPop: 0.18, fundYears: 2,
  /** A backed coup leader: odds added to the coup, years it lasts. */
  coupOddsBoost: 0.15, coupYears: 2,
  /** A bribed person (an asset): how long, and what the briber learns. */
  assetYears: 3,
  /** Bribe success = base + corruption x w - loyalty x w2. */
  bribeBase: 0.25, bribeCorruption: 0.5, bribeLoyalty: 0.35,
  /** Exposure of a bribe or a funded figure: base + counterintelligence x w, less the asset's loyalty to the briber... */
  exposeBase: 0.08, exposeCounter: 0.5,
  /** What exposure costs, in opinion points the exposed nation feels toward the actor, and whether it adds grounds for war. */
  exposedOpinion: -25, attributedOpinion: -55,
  /** Martyr effect: popularity the successor of an assassinated head gains for a time, years. */
  martyrPop: 0.2, martyrYears: 1,
  /** Types: cost ($), base success, chance the act is detected, chance that, if detected, it is traced to us, collateral deaths in words. */
  types: {
    bomb: { label: 'Bomb', cost: 60_000_000, success: 0.55, detect: 0.7, trace: 0.5, collateral: 'Bystanders are likely to die.' },
    poison: { label: 'Poison', cost: 35_000_000, success: 0.45, detect: 0.35, trace: 0.4, collateral: 'Usually no one else is hurt.' },
    sniper: { label: 'Sniper', cost: 45_000_000, success: 0.5, detect: 0.6, trace: 0.35, collateral: 'No one else is hurt, but the shooter is rarely taken alive.' },
    sabotage: { label: 'Staged crash or sabotage', cost: 80_000_000, success: 0.5, detect: 0.3, trace: 0.25, collateral: 'Others aboard or nearby are likely to die.' },
    cyber: { label: 'Cyber or medical tampering', cost: 120_000_000, success: 0.4, detect: 0.2, trace: 0.2, collateral: 'No one else is hurt.' },
  } as Record<AssassinationType, { label: string; cost: number; success: number; detect: number; trace: number; collateral: string }>,
  /** Target protection lowers success by protection x this; a nation's counter-intelligence lowers it by counter x this. */
  protectionWeight: 0.6, counterWeight: 0.35,
  /** AI: chance per month that a hostile AI power funds opposition in a rival (opinion below `aiOpinion`), and attempts an assassination of an enemy head in a war. */
  aiOpinion: -50, aiFundPerMonth: 0.02, aiKillPerMonth: 0.002,
};
