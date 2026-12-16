/** INTERNAL SECURITY, TERRORISM AND FOREIGN AGENTS (queue J3). Every number. */
export const SECURITY = {
  levels: ['Minimal', 'Normal', 'Strong', 'Extreme'] as const,
  /** Annual cost, share of GDP, per level (police / intelligence / counter-terror). */
  cost: { police: [0.002, 0.005, 0.009, 0.015], intel: [0.0005, 0.001, 0.002, 0.004], counterTerror: [0, 0.0006, 0.0015, 0.003] },
  /** What each level adds to the chance a plot is found (detection) and to arrests. */
  detect: { police: [0, 0.1, 0.2, 0.3], intel: [0, 0.12, 0.24, 0.36], counterTerror: [0, 0.1, 0.22, 0.34] },
  /** Laws: extra detection and the freedom they cost, per level. Freedom lost is points of 100; unrest is the monthly push they cause in a free society. */
  laws: {
    surveillance: { label: 'Surveillance', says: ['Warrants only', 'Targeted watching', 'Mass surveillance'], detect: [0, 0.1, 0.22], freedom: [0, 8, 22], unrest: [0, 0.2, 0.7] },
    detention: { label: 'Detention', says: ['Charge or release', 'Short holding', 'Indefinite detention'], detect: [0, 0.06, 0.15], freedom: [0, 6, 18], unrest: [0, 0.15, 0.6] },
    emergency: { label: 'Emergency powers', says: ['Normal law', 'Curfews and checkpoints', 'Rule by decree'], detect: [0, 0.08, 0.2], freedom: [0, 10, 28], unrest: [0, 0.3, 0.9] },
  },
  /** Group formation: chance per nation-month = base x grievance. Groups per nation capped. */
  formBase: 0.05, maxGroups: 3,
  /** Grievance weights (0..1 each): war weariness, occupation, nationalism, closed regime, foreign backing. */
  grievance: { weary: 0.25, occupied: 0.35, nationalism: 0.2, closed: 0.1, base: 0.08 },
  /** Strength (0..100): growth per month = grievance x this + foreign funding x fund; suppression per month = effectiveness x this. */
  grow: 7, fund: 6, suppress: 9,
  /** Chance per month an active group attacks = strength/100 x this. Foiled with the nation's detection odds. */
  attackRate: 0.45,
  /** Casualties: strength x (low + hash x span). */
  casualties: { low: 0.15, span: 0.6 },
  /** Cost to the state of a successful attack, share of monthly GDP per 10 dead; unrest per 10 dead. */
  gdpHit: 0.00004, unrestPerTen: 0.8,
  /** Foreign agents. Tries per month world-wide; chance scales with hostility; kinds. */
  agentTries: 5, agentBase: 0.35, kinds: ['theft', 'bribery', 'sabotage', 'influence'] as const,
  /** A crackdown on a group: cost share of GDP, strength removed, freedom lost, unrest. */
  crackdown: { cost: 0.0004, strength: 30, unrest: 1.5 },
  /** Monthly freedom cost of mass arrests is in the laws; incident feed size. */
  keep: 120,
} as const;
