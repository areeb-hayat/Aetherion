/**
 * PERSONALITIES (pin P-021): roles, skills, ageing and death, who speaks which
 * naming culture. Every tunable for the people model lives here.
 */
import type { CultureId } from '@/data/names';

export const PEOPLE = {
  /** World seed for generation: change it and every nation gets different people. */
  seed: 20261216,
  /** Years of age at the campaign start, by role class [min, max]. */
  startAge: { head: [48, 74], minister: [42, 66], general: [44, 64], opposition: [36, 68], figure: [40, 66] } as Record<RoleClass, [number, number]>,
  /** Age at appointment of a replacement, [min, max]. */
  appointAge: [42, 62] as [number, number],
  /** Annual chance of natural death by age (linear between rows), before the health factor. */
  deathByAge: [[30, 0.0015], [45, 0.003], [55, 0.007], [65, 0.017], [75, 0.045], [85, 0.12], [95, 0.30]] as [number, number][],
  /** Health 0..1 scales the death chance: x (healthLow at health 0 ... healthHigh at health 1). */
  healthLow: 2.2, healthHigh: 0.55,
  /** Accident or sudden illness at any age, per year. */
  accidentPerYear: 0.0025,
  /** Resignation (retirement) once past this age, per year chance. */
  retireAge: 72, retirePerYear: 0.12,
  /** Share of women, by role class; scaled by the culture and regime factors. */
  femaleShare: { head: 0.1, minister: 0.22, general: 0.07, opposition: 0.26, figure: 0.15 } as Record<RoleClass, number>,
  cultureFemale: { ANGLO: 1.1, ROMANCE: 1, GERMANIC: 1.3, SLAVIC: 1, ARABIC: 0.45, TURKIC_PERSIAN: 0.6, SOUTH_ASIAN: 0.8, SINITIC: 0.8, JAPANESE: 0.6, AFRICAN: 1, SEASIAN: 1 } as Record<CultureId, number>,
  /** A closed regime promotes fewer women; an electoral one a few more. */
  regimeFemale: { ELECTORAL: 1.1, HYBRID: 1, CLOSED: 0.6 } as Record<string, number>,
  /** Events kept in the feed (newest). */
  keepEvents: 200,
  /** Longest catch-up on a loaded save: months of deaths processed in one pass. */
  maxCatchupMonths: 24,
};

export type RoleClass = 'head' | 'minister' | 'general' | 'opposition' | 'figure';
export type SlotId =
  | 'head' | 'defence' | 'foreign' | 'finance' | 'interior' | 'intel'
  | 'chief' | 'general1' | 'general2' | 'general3'
  | 'opp1' | 'opp2' | 'partyBoss' | 'spyChief';

export interface RoleDef {
  slot: SlotId;
  cls: RoleClass;
  /** Plain label for the office, and the department the UI draws it under. */
  label: string;
  department: 'state' | 'defence' | 'foreign' | 'finance' | 'interior' | 'intel' | 'army' | 'opposition' | 'party';
  /** Paper-theatre rank 1..4 (4 = head of state). */
  rank: 1 | 2 | 3 | 4;
  faction: 'government' | 'military' | 'opposition' | 'security' | 'party';
  /** Skills that suit the office (a person gets 1 or 2). */
  skills: SkillId[];
}

export const ROLES: RoleDef[] = [
  { slot: 'head', cls: 'head', label: 'Head of state and government', department: 'state', rank: 4, faction: 'government', skills: ['demagogue', 'reformer', 'hawk', 'dove', 'economist'] },
  { slot: 'defence', cls: 'minister', label: 'Minister of Defence', department: 'defence', rank: 3, faction: 'government', skills: ['logistician', 'hawk', 'dove', 'reformer'] },
  { slot: 'foreign', cls: 'minister', label: 'Minister of Foreign Affairs', department: 'foreign', rank: 3, faction: 'government', skills: ['diplomat', 'hawk', 'dove'] },
  { slot: 'finance', cls: 'minister', label: 'Minister of Finance', department: 'finance', rank: 3, faction: 'government', skills: ['economist', 'reformer'] },
  { slot: 'interior', cls: 'minister', label: 'Minister of the Interior and Police', department: 'interior', rank: 2, faction: 'security', skills: ['hardliner', 'reformer', 'demagogue'] },
  { slot: 'intel', cls: 'minister', label: 'Director of Intelligence', department: 'intel', rank: 2, faction: 'security', skills: ['spymaster', 'hawk'] },
  { slot: 'chief', cls: 'general', label: 'Chief of the General Staff', department: 'army', rank: 3, faction: 'military', skills: ['strategist', 'logistician', 'tactician'] },
  { slot: 'general1', cls: 'general', label: 'General, First Army', department: 'army', rank: 2, faction: 'military', skills: ['tactician', 'strategist', 'logistician', 'armour'] },
  { slot: 'general2', cls: 'general', label: 'General, Second Army', department: 'army', rank: 2, faction: 'military', skills: ['tactician', 'logistician', 'artillery', 'armour'] },
  { slot: 'general3', cls: 'general', label: 'General, Reserve and Territorial Forces', department: 'army', rank: 1, faction: 'military', skills: ['logistician', 'tactician'] },
  { slot: 'opp1', cls: 'opposition', label: 'Leader of the opposition', department: 'opposition', rank: 2, faction: 'opposition', skills: ['demagogue', 'reformer', 'economist'] },
  { slot: 'opp2', cls: 'opposition', label: 'Opposition figure', department: 'opposition', rank: 1, faction: 'opposition', skills: ['demagogue', 'reformer', 'hardliner'] },
  { slot: 'partyBoss', cls: 'figure', label: 'Ruling-party boss', department: 'party', rank: 1, faction: 'party', skills: ['demagogue', 'hardliner'] },
  { slot: 'spyChief', cls: 'figure', label: 'Chief of the secret service', department: 'intel', rank: 1, faction: 'security', skills: ['spymaster', 'hardliner'] },
];
export const ROLE_BY_SLOT = Object.fromEntries(ROLES.map((r) => [r.slot, r])) as Record<SlotId, RoleDef>;

export type SkillId =
  | 'logistician' | 'tactician' | 'strategist' | 'armour' | 'artillery'
  | 'reformer' | 'demagogue' | 'spymaster' | 'hawk' | 'dove' | 'economist' | 'diplomat' | 'hardliner';

/** Plain words for what a skill does where the person works. `effects` are the numbers the systems read (B, C, D use them). */
export const SKILLS: Record<SkillId, { label: string; says: string; effects: Record<string, number> }> = {
  logistician: { label: 'Logistician', says: 'Armies under this officer keep their supply lines longer and lose less to hunger and distance.', effects: { supply: 0.1 } },
  tactician: { label: 'Tactician', says: 'Wins more of the battles it fights: forces under this commander fight better in the field.', effects: { combat: 0.08 } },
  strategist: { label: 'Strategist', says: 'Plans whole campaigns: the army moves with fewer wasted marches and better initiative.', effects: { initiative: 0.1 } },
  armour: { label: 'Armour specialist', says: 'Gets more from tanks and mechanised brigades.', effects: { armour: 0.1 } },
  artillery: { label: 'Gunnery specialist', says: 'Gets more from artillery and fire missions.', effects: { artillery: 0.1 } },
  reformer: { label: 'Reformer', says: 'Pushes change through: slower to start, steadier results and less waste in what they run.', effects: { efficiency: 0.06 } },
  demagogue: { label: 'Demagogue', says: 'Moves crowds: popular at the polls and in the street, and more dangerous when out of office.', effects: { popularity: 0.1 } },
  spymaster: { label: 'Spymaster', says: 'Intelligence and counter-intelligence work better under this person.', effects: { intel: 0.12 } },
  hawk: { label: 'Hawk', says: 'Pushes for the strong answer: makes crises sharper and war likelier.', effects: { aggression: 0.1 } },
  dove: { label: 'Dove', says: 'Pushes for talks: makes crises cooler and peace easier to reach.', effects: { aggression: -0.1 } },
  economist: { label: 'Economist', says: 'Gets more out of the budget and the economy they steer.', effects: { economy: 0.05 } },
  diplomat: { label: 'Diplomat', says: 'Talks and treaties go better: foreign opinion of the country rises a little.', effects: { opinion: 0.05 } },
  hardliner: { label: 'Hardliner', says: 'Keeps order with a heavy hand: calmer streets for a while, more resentment later.', effects: { order: 0.08 } },
};

/** Which naming culture a nation speaks; unlisted nations use ANGLO. */
const L = (s: string) => s.split(/\s+/);
const GROUPS: Record<CultureId, string[]> = {
  ANGLO: L('USA GBR CAN AUS NZL IRL JAM BHS BRB BLZ GUY TTO ATG KNA LCA VCT GRD DMA'),
  ROMANCE: L('FRA ESP PRT ITA ROU MEX COL VEN PER CHL ARG URY PRY BOL ECU CUB DOM PAN CRI NIC HND SLV GTM BRA HTI MCO SMR AND MLT VAT GRC CYP'),
  GERMANIC: L('DEU AUT CHE LIE NLD BEL LUX DNK NOR SWE ISL FIN'),
  SLAVIC: L('RUS UKR BLR POL CZE SVK SVN HRV SRB BIH MNE MKD BGR LTU LVA EST MDA XKX ALB HUN'),
  ARABIC: L('SAU ARE QAT KWT BHR OMN YEM IRQ SYR JOR LBN EGY LBY TUN DZA MAR SDN PSX ISR MRT SOM DJI COM ESH SAH'),
  TURKIC_PERSIAN: L('IRN AFG TUR AZE KAZ UZB TKM KGZ TJK GEO ARM MNG'),
  SOUTH_ASIAN: L('IND PAK BGD LKA NPL BTN MDV'),
  SINITIC: L('CHN TWN HKG MAC KOR PRK VNM SGP'),
  JAPANESE: L('JPN'),
  AFRICAN: L('AGO BDI BEN BFA BWA CAF CIV CMR COD COG CPV ERI ETH GAB GHA GIN GMB GNB GNQ KEN LBR LSO MDG MLI MOZ MUS MWI NAM NER NGA RWA SDS SEN SLE STP SWZ SYC TCD TGO TZA UGA ZAF ZMB ZWE'),
  SEASIAN: L('IDN MYS THA PHL MMR KHM LAO BRN TLS PNG FJI SLB VUT WSM TON KIR TUV NRU PLW FSM MHL'),
};
export const CULTURE_OF: Record<string, CultureId> = Object.fromEntries(Object.entries(GROUPS).flatMap(([c, ids]) => ids.map((i) => [i, c as CultureId])));
export const cultureOf = (nation: string): CultureId => CULTURE_OF[nation] ?? 'ANGLO';

/** Skin tone range (0 light .. 1 dark) and hair palette weights by culture, for the UI to draw faces from. */
export const APPEARANCE: Record<CultureId, { skin: [number, number]; hair: Record<string, number> }> = {
  ANGLO: { skin: [0.05, 0.5], hair: { brown: 4, blond: 3, black: 2, red: 1 } },
  ROMANCE: { skin: [0.1, 0.6], hair: { brown: 4, black: 4, blond: 1 } },
  GERMANIC: { skin: [0.02, 0.35], hair: { blond: 4, brown: 4, red: 1, black: 1 } },
  SLAVIC: { skin: [0.05, 0.4], hair: { brown: 4, blond: 3, black: 2 } },
  ARABIC: { skin: [0.3, 0.75], hair: { black: 6, brown: 3 } },
  TURKIC_PERSIAN: { skin: [0.2, 0.65], hair: { black: 5, brown: 4 } },
  SOUTH_ASIAN: { skin: [0.35, 0.85], hair: { black: 8, brown: 1 } },
  SINITIC: { skin: [0.2, 0.55], hair: { black: 9 } },
  JAPANESE: { skin: [0.15, 0.45], hair: { black: 9 } },
  AFRICAN: { skin: [0.6, 1], hair: { black: 9 } },
  SEASIAN: { skin: [0.35, 0.8], hair: { black: 8, brown: 2 } },
};
