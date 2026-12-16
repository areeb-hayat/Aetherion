/** FEAR AND ARMY BUILD-UPS (P-021 D). Every number that moves them. */
export const FEAR = {
  /** Weight of a nation's pact partners' strength when it measures itself against a rival (they may not turn up). */
  allyWeightSelf: 0.5, allyWeightFoe: 0.4,
  /** Military fear: max points at a power ratio (foe / us) of ratioFull, nothing at or below ratioZero. */
  mil: 55, ratioZero: 0.5, ratioFull: 3,
  /** Nuclear fear: max points; the foe's warheads against ours. A nation with its own warheads fears them less. */
  nuc: 30, nucScale: 20, ownNucRelief: 0.4,
  /** Proximity multiplier on conventional fear: shared land border, within nearKm of capitals, farther. */
  proxBorder: 1, proxNear: 0.75, proxFar: 0.5, nearKm: 4000,
  /** Past aggression: at war now, and a deep hostility. */
  atWar: 15, hostile: 8, hostileBelow: -40,
  /** Build-up on our border adds up to this many fear points. */
  buildup: 20,
  /** A pact partner stronger than the foe takes this many points off (the umbrella). */
  umbrella: 15,
  /** Fear above these bands. */
  bands: [[25, 'uneasy'], [45, 'worried'], [65, 'frightened'], [85, 'terrified']] as [number, string][],
  /** Effects start at: arming, alliance-seeking, appeasement, bandwagoning, pre-emption. */
  armingAt: 40, allianceAt: 35, appeaseAt: 55, bandwagonAt: 70, preemptAt: 80,
  /** AI: appetite points for a non-aggression pact / an alliance per fear point; alliance with the feared when bandwagoning. */
  pactPerFear: 0.3, allianceBandwagon: 25,
  /** Appeasement: the AI does not denounce or sanction a power it fears this much, and a near-parity rival it fears pre-emptively gets this much margin toward war. */
  preemptMargin: 0.3,
  /** Opinion: a feared neighbour is resented, fearOpinion x fear above the floor. */
  fearOpinion: 0.05, opinionFloor: 25,
  /** Build-up opinion: points per brigade at the border, cap, rivalry scaling (1 + hostility share), bloc-mate relief. */
  buildPerBrigade: 2.5, buildMax: 25, blocRelief: 0.3,
};
