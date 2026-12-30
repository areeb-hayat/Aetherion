/**
 * ============================================================================
 *  AETHERION — GOVERNMENT POLICY  (GDD Ch.13 / Ch.21)
 * ============================================================================
 *  Five dials every government has, for the player and for every AI power.
 *
 *  A level is an OFFSET FROM THE NATION'S CUSTOMARY STANCE: 0 means "governs the
 *  way this country already does", so a campaign that never touches a slider is
 *  byte-identical to one before this file existed — every balance sweep behind
 *  `config/regime`, `config/pops` and `config/economy` stays valid. Moving a
 *  dial buys something and costs something, and every price is paid by a
 *  specific class so the panel can say whom.
 *
 *  Each effect below is PER LEVEL and linear. They are deliberately modest: a
 *  slider is a lever on a country, not a replacement for one.
 */
import type { PopClass } from '@/config/pops';

export type PolicyId = 'TAX' | 'SUBSIDIES' | 'RATIONING' | 'CONSCRIPTION' | 'LIBERTIES';

export const POLICY_IDS: readonly PolicyId[] = ['TAX', 'SUBSIDIES', 'RATIONING', 'CONSCRIPTION', 'LIBERTIES'];

export type PolicyLevels = Record<PolicyId, number>;

export const NEUTRAL_POLICY: Readonly<PolicyLevels> = {
  TAX: 0,
  SUBSIDIES: 0,
  RATIONING: 0,
  CONSCRIPTION: 0,
  LIBERTIES: 0,
};

export interface PolicyDial {
  label: string;
  min: number;
  max: number;
  /** What the lowest and highest settings are called, for the panel. */
  lowName: string;
  highName: string;
  /** One plain sentence: what the dial does. */
  about: string;
}

export const DIALS: Record<PolicyId, PolicyDial> = {
  TAX: {
    label: 'Taxation',
    min: -2,
    max: 2,
    lowName: 'Light',
    highName: 'Heavy',
    about: 'Collects more or less of the economy. Fills the treasury; the capitalists and the labourers pay for it.',
  },
  SUBSIDIES: {
    label: 'Welfare and subsidies',
    min: -2,
    max: 2,
    lowName: 'Cut',
    highName: 'Generous',
    about: 'Spends on food, fuel and wages for the poor. Calms labourers and farmers; the bill lands on the social budget.',
  },
  RATIONING: {
    label: 'Rationing',
    min: 0,
    max: 2,
    lowName: 'Free market',
    highName: 'Strict',
    about: 'Shares out scarce food and goods. Blunts a supply shock; slows the economy and angers anyone with money.',
  },
  CONSCRIPTION: {
    label: 'Conscription',
    min: 0,
    max: 2,
    lowName: 'Volunteers',
    highName: 'Mass levy',
    about: 'Raises more soldiers. A larger army, paid for by the farms, the factories and the voters.',
  },
  LIBERTIES: {
    label: 'Civil liberties',
    min: -2,
    max: 2,
    lowName: 'Police state',
    highName: 'Open society',
    about: 'Repression quiets the streets and buys the army, at the price of the thinking classes. Openness does the reverse: thinkers and clergy calm down, everybody else speaks up, so unrest can rise.',
  },
};

/** Per-level effects. Missing keys are zero. */
export interface PolicyEffectTable {
  /** Multiplier on the tax line, per level (taxMult = 1 + v × level). */
  taxMult?: number;
  /** Multiplier on the social-spending line, per level. */
  socialMult?: number;
  /** Multiplier on GDP, per level — what the policy costs (or yields) in output. */
  gdp?: number;
  /** Multiplier on active-duty personnel, per level. */
  manpower?: number;
  /** Share of a supply shock (food, goods) the policy absorbs, per level. */
  shockRelief?: number;
  /** Militancy points added to each class, per level. Negative calms. */
  militancy?: Partial<Record<PopClass, number>>;
  /** Scale on EVERY class's militancy, per level (1 + v × level). */
  militancyScale?: number;
  /** Legitimacy points, per level, in a government that answers to voters. */
  legitimacyVoters?: number;
  /** Legitimacy points, per level, everywhere. */
  legitimacy?: number;
  /** Officer loyalty points, per level. */
  loyalty?: number;
}

export const EFFECTS: Record<PolicyId, PolicyEffectTable> = {
  TAX: {
    taxMult: 0.12,
    gdp: -0.008,
    militancy: { CAPITALISTS: 3, OLIGARCHS: 2, LABOURERS: 1.5 },
  },
  SUBSIDIES: {
    socialMult: 0.25,
    militancy: { LABOURERS: -4, FARMERS: -4, BUREAUCRATS: -1.5, CAPITALISTS: 1.5 },
    legitimacyVoters: 1.2,
  },
  RATIONING: {
    shockRelief: 0.25,
    gdp: -0.006,
    militancy: { CAPITALISTS: 3.5, OLIGARCHS: 2 },
  },
  CONSCRIPTION: {
    manpower: 0.2,
    gdp: -0.01,
    militancy: { FARMERS: 4, LABOURERS: 3, INTELLIGENTSIA: 2, OFFICERS: -2 },
    legitimacyVoters: -1.5,
    loyalty: 2,
  },
  LIBERTIES: {
    // Repression is negative, so these read backwards on purpose: every
    // coefficient is "per level of OPENNESS".
    militancyScale: 0.07,
    militancy: { INTELLIGENTSIA: -5, CLERGY: -1.5 },
    legitimacyVoters: 2.5,
    loyalty: -2.5,
  },
};

export const POLICY = {
  /** Days a dial is held after it moves. A government cannot lurch. */
  cooldownDays: 60,
  /** How far one decision can move a dial. */
  maxStep: 1,
  /** The player's own laws have no lock: they move this much of a step each turn toward what was applied, so sliding to and fro gains nothing. */
  perTurn: 0.25,

  /** AI governments review their dials this often (the regime pass runs every
   *  30 days; this is a multiple of it). */
  aiReviewDays: 30,

  /** GDD 13.2: "election loss shifts all policy sliders". The winners govern on
   *  a platform, and the platform is whatever the classes that put them in
   *  office were angriest about. Each class's grievance this far above the
   *  mean wins its remedy a step. */
  platformAnger: 8,
  /** A coup government's stance: the barracks writes its own platform. */
  juntaStance: { TAX: 0, SUBSIDIES: -1, RATIONING: 1, CONSCRIPTION: 1, LIBERTIES: -2 } as Partial<PolicyLevels>,
} as const;

/** Which dial answers which class's grievance: the platform an opposition
 *  runs on. [dial, direction] — direction is the step that class wants. */
export const REMEDY: Partial<Record<PopClass, readonly [PolicyId, number]>> = {
  LABOURERS: ['SUBSIDIES', 1],
  FARMERS: ['CONSCRIPTION', -1],
  CAPITALISTS: ['TAX', -1],
  OLIGARCHS: ['RATIONING', -1],
  INTELLIGENTSIA: ['LIBERTIES', 1],
  BUREAUCRATS: ['SUBSIDIES', 1],
  CLERGY: ['LIBERTIES', -1],
};
