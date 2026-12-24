/**
 * ============================================================================
 *  AETHERION — DIPLOMACY RULESET  (stance bands, actions, war-avoidance)
 * ============================================================================
 *  The single source of truth for how nations feel about one another and what
 *  they can do about it. Baselines are DERIVED from blocs.json (no 280×280
 *  matrix is stored); only deviations from actions/events live in the store.
 *  Pure math is in sim/diplomacy.ts; the store is store/diplomacyStore.ts.
 *
 *  War-avoidance is structural: war needs a CASUS BELLI (not just low opinion),
 *  opinion decays toward baseline over time, and the action set is rich in
 *  pressure short of war (sanctions, embargo, severing ties). See sim/diplomacy.
 */
import type { PaintedName } from '@/ui/icons/Painted';
import { color } from '@/config/tokens';
import blocsJson from './blocs.json';
import { VERBS } from './diplomacyDictionary';

/* ---- Blocs & pairwise seeds (typed view of blocs.json) ------------------- */

export interface BlocDef {
  name: string;
  kind: string;
  cohesion: number;
  opposes: string[];
  members: string[];
}
export const BLOCS: Record<string, BlocDef> = blocsJson.blocs as Record<string, BlocDef>;
export const RIVALRIES = blocsJson.rivalries as { a: string; b: string; v: number }[];
export const PARTNERSHIPS = blocsJson.partnerships as { a: string; b: string; v: number }[];
/** Bilateral mutual-defence treaties: bind like a military bloc, nothing else. */
export const DEFENCE_PACTS = blocsJson.defencePacts as { a: string; b: string; name: string; since: number }[];

/* ---- Stance bands -------------------------------------------------------- */

export type StanceId = 'ALLY' | 'FRIENDLY' | 'CORDIAL' | 'NEUTRAL' | 'COOL' | 'TENSE' | 'HOSTILE';

export interface StanceBand {
  id: StanceId;
  label: string;
  /** Inclusive lower bound on opinion (−100..100). */
  min: number;
  color: string;
}

/** Ordered high → low; `stance()` picks the first whose `min` the opinion meets. */
export const STANCE_BANDS: StanceBand[] = [
  { id: 'ALLY', label: 'Allied', min: 60, color: color.ally },
  { id: 'FRIENDLY', label: 'Friendly', min: 30, color: '#4FB477' },
  { id: 'CORDIAL', label: 'Cordial', min: 10, color: '#7FA98C' },
  { id: 'NEUTRAL', label: 'Neutral', min: -10, color: color.neutralGrey },
  { id: 'COOL', label: 'Cool', min: -30, color: '#9E7A5A' },
  { id: 'TENSE', label: 'Tense', min: -60, color: '#C0662B' },
  { id: 'HOSTILE', label: 'Hostile', min: -100, color: color.enemy },
];

/* ---- Treaties & sanctions ------------------------------------------------ */

export type TreatyType = 'NAP' | 'TRADE' | 'ALLIANCE' | 'DEFENCE' | 'TRANSIT' | 'VASSAL';
/** Treaties that oblige each side to fight for the other, and those that open the road to its armies. */
export const bindsToFight = (list: readonly TreatyType[]): boolean => list.includes('ALLIANCE') || list.includes('DEFENCE') || list.includes('VASSAL');
export const givesPassage = (list: readonly TreatyType[]): boolean => list.includes('ALLIANCE') || list.includes('TRANSIT') || list.includes('VASSAL');
export type SanctionType = 'SANCTIONS' | 'EMBARGO';

export const TREATY_LABEL: Record<TreatyType, string> = {
  NAP: 'Non-aggression pact',
  TRADE: 'Trade agreement',
  ALLIANCE: 'Alliance',
  DEFENCE: 'Defence pact',
  TRANSIT: 'Right of passage',
  VASSAL: 'Vassalage',
};
export const SANCTION_LABEL: Record<SanctionType, string> = {
  SANCTIONS: 'Sanctions',
  EMBARGO: 'Trade embargo',
};

/* ---- Action catalog ------------------------------------------------------ */

export type ActionKind = 'positive' | 'negative' | 'aggressive';
/** Where an act stands on a country's card: what warms them, what leans on them, what threatens or strikes them. War is only ever under force. */
export type ActGroup = 'friendly' | 'pressure' | 'force';

export interface ActionRequire {
  minOpinion?: number; // your current opinion of them must be ≥ this
  maxOpinion?: number; // …must be ≤ this
  treaty?: TreatyType; // an existing treaty is required
  noTreaty?: TreatyType; // must NOT already have this treaty
  sanction?: SanctionType; // you must currently impose this
  noSanction?: SanctionType; // you must NOT currently impose this
  severed?: boolean; // ties must be severed
  notSevered?: boolean; // ties must be intact
  casusBelli?: boolean; // a valid casus belli must exist
}

export interface ActionEffect {
  opinionSelf?: number; // change to YOUR opinion of them
  opinionThem?: number; // change to THEIR opinion of you
  addTreaty?: TreatyType;
  removeTreaty?: TreatyType;
  addSanction?: SanctionType;
  removeSanction?: SanctionType;
  sever?: boolean;
  restore?: boolean;
  war?: boolean;
  /** GDD Ch.27: the war needs no declaration — no casus belli, and no treaty
   *  stops it. */
  undeclared?: boolean;
}

export interface ActionDef {
  id: string;
  label: string;
  icon: PaintedName;
  group: ActGroup;
  kind: ActionKind;
  blurb: string;
  /** Treasury cost as a fraction of your yearly government revenue (0 = free). */
  costFrac: number;
  cooldownDays: number;
  requires?: ActionRequire;
  effect: ActionEffect;
}

/** What it is called when another country does it to us. */
export const DONE_TO_US: Record<string, string> = {
  improve: 'wants better relations with us', envoy: 'sends us an envoy', trade_agreement: 'signs a trade agreement with us', non_aggression: 'signs a non-aggression pact with us', alliance: 'becomes our ally',
  denounce: 'denounces us', sanctions: 'puts sanctions on us', lift_sanctions: 'lifts its sanctions on us', embargo: 'stops trading with us', lift_embargo: 'trades with us again',
  export_controls: 'stops selling us arms and technology', lift_controls: 'sells us arms and technology again', close_border: 'closes its border to us', open_border: 'opens its border to us', close_sky: 'closes its sky to our aircraft', open_sky: 'lets our aircraft cross it again',
  press_smugglers: 'wants our smugglers stopped', sever_ties: 'breaks off relations with us', rebuild_ties: 'restores relations with us', declare_war: 'declares war on us', attack: 'attacks us without a warning',
  gift: 'sends us a gift', crisis_aid: 'sends us aid', exchange: 'sends us its artists and students', summit: 'meets us at a summit', share_intel: 'shares its intelligence with us',
  recognise: 'recognises our breakaways', unrecognise: 'no longer recognises our breakaways', request_help: 'asks us for help', defence_pact: 'signs a defence pact with us', transit: 'opens its roads to us, and ours to it',
  asylum: 'shelters people who fled us', extradite: 'hands back those who fled us',
  expel_diplomats: 'expels our diplomats', show_of_force: 'holds exercises on our border',
};

const CATALOGUE: Omit<ActionDef, 'costFrac' | 'cooldownDays'>[] = [
  {
    id: 'improve',
    label: 'Improve relations',
    icon: 'warm', group: 'friendly',
    kind: 'positive',
    blurb: 'A little goodwill, and it can be done again.',
    requires: { notSevered: true },
    effect: {},
  },
  {
    id: 'envoy',
    label: 'Send an envoy',
    icon: 'envoy', group: 'friendly',
    kind: 'positive',
    blurb: 'A minister goes in person: more goodwill, at a higher price.',
    requires: { notSevered: true },
    effect: {},
  },
  {
    id: 'trade_agreement',
    label: 'Offer a trade agreement',
    icon: 'trade', group: 'friendly',
    kind: 'positive',
    blurb: 'No duties either way while it runs, more trade and warmer ties.',
    requires: { minOpinion: 0, noTreaty: 'TRADE', noSanction: 'EMBARGO', notSevered: true },
    effect: { addTreaty: 'TRADE' },
  },
  {
    id: 'non_aggression',
    label: 'Offer a non-aggression pact',
    icon: 'pledge', group: 'friendly',
    kind: 'positive',
    blurb: 'Both promise not to attack.',
    requires: { minOpinion: -20, noTreaty: 'NAP', notSevered: true },
    effect: { addTreaty: 'NAP' },
  },
  {
    id: 'alliance',
    label: 'Propose an alliance',
    icon: 'ally', group: 'friendly',
    kind: 'positive',
    blurb: 'Each fights beside the other.',
    requires: { minOpinion: 40, noTreaty: 'ALLIANCE', notSevered: true },
    effect: { addTreaty: 'ALLIANCE' },
  },
  {
    id: 'denounce',
    label: 'Denounce them',
    icon: 'denounce', group: 'pressure',
    kind: 'negative',
    blurb: 'We blame them in public. It costs nothing and sours relations.',
    requires: { notSevered: true },
    effect: {},
  },
  {
    id: 'sanctions',
    label: 'Impose sanctions',
    icon: 'sanction', group: 'pressure',
    kind: 'negative',
    blurb: 'Hurts their economy, a little of ours, and relations.',
    requires: { noSanction: 'SANCTIONS' },
    effect: { addSanction: 'SANCTIONS' },
  },
  {
    id: 'lift_sanctions',
    label: 'Lift the sanctions',
    icon: 'sanctionOff', group: 'friendly',
    kind: 'positive',
    blurb: 'Ends our sanctions. They take it kindly.',
    requires: { sanction: 'SANCTIONS' },
    effect: { removeSanction: 'SANCTIONS' },
  },
  {
    id: 'embargo',
    label: 'Stop all trade',
    icon: 'embargo', group: 'pressure',
    kind: 'negative',
    blurb: 'No trade at all. It hurts both sides.',
    requires: { noSanction: 'EMBARGO' },
    effect: { addSanction: 'EMBARGO', removeTreaty: 'TRADE' },
  },
  {
    id: 'lift_embargo',
    label: 'Trade with them again',
    icon: 'embargoOff', group: 'friendly',
    kind: 'positive',
    blurb: 'Reopen trade.',
    requires: { sanction: 'EMBARGO' },
    effect: { removeSanction: 'EMBARGO' },
  },
  {
    id: 'export_controls', label: 'Stop arms sales', icon: 'armsStop', group: 'pressure', kind: 'negative', blurb: 'We sell them no weapons, no parts and no technology. Ordinary trade goes on.',
    requires: {}, effect: {},
  },
  {
    id: 'lift_controls', label: 'Allow arms sales', icon: 'armsAllow', group: 'friendly', kind: 'positive', blurb: 'They may buy weapons and technology from us again.',
    requires: {}, effect: {},
  },
  {
    id: 'close_border', label: 'Close the border', icon: 'borderShut', group: 'pressure', kind: 'negative', blurb: 'Nothing and nobody crosses. What can go by sea still does, at a price.',
    requires: {}, effect: {},
  },
  {
    id: 'open_border', label: 'Open the border', icon: 'borderOpen', group: 'friendly', kind: 'positive', blurb: 'Goods and people cross again.',
    requires: {}, effect: {},
  },
  {
    id: 'close_sky', label: 'Close our sky', icon: 'skyShut', group: 'pressure', kind: 'negative', blurb: 'Their aircraft may not cross our country. The land border stays as it is.',
    requires: {}, effect: {},
  },
  {
    id: 'open_sky', label: 'Open our sky', icon: 'skyOpen', group: 'friendly', kind: 'positive', blurb: 'Their aircraft may cross our country again.',
    requires: {}, effect: {},
  },
  {
    id: 'press_smugglers', label: 'Stop their smugglers', icon: 'smugglers', group: 'pressure', kind: 'negative', blurb: 'We demand that they stop letting goods through to those we sanction or blockade. They do it if they like or fear us more.',
    requires: { notSevered: true }, effect: {},
  },
  {
    id: 'sever_ties',
    label: 'Break off relations',
    icon: 'tiesCut', group: 'pressure',
    kind: 'negative',
    blurb: 'We close our embassy. Nothing can be agreed until ties are restored.',
    requires: { notSevered: true },
    effect: { sever: true, removeTreaty: 'ALLIANCE' },
  },
  {
    id: 'rebuild_ties',
    label: 'Restore relations',
    icon: 'tiesBack', group: 'friendly',
    kind: 'positive',
    blurb: 'Our embassy opens again.',
    requires: { severed: true },
    effect: { restore: true },
  },
  {
    id: 'declare_war',
    label: 'Declare war',
    icon: 'war', group: 'force',
    kind: 'aggressive',
    blurb: 'We go to war. A good reason costs little standing, a bad one a great deal.',
    requires: { casusBelli: true },
    effect: { war: true },
  },
  {
    // GDD Ch.27: "Formal war declarations are a diplomatic courtesy, not a
    // mechanical requirement ... a nation can simply attack." Nothing on paper
    // stops it — no casus belli, no pact. What it costs comes after: an attack
    // without grounds bleeds the world's opinion every week it goes on
    // (diplomacyStore `unprovokedBleed`), and one on a state sworn to it is a betrayal
    // the victim never forgets (Ch.22).
    id: 'attack',
    label: 'Attack without a warning',
    icon: 'ambush', group: 'force',
    kind: 'aggressive',
    blurb: 'Cross the border. No grounds needed, no treaty stops us, and the world likes us less every week of it.',
    effect: { war: true, undeclared: true },
  },
  {
    id: 'gift', label: 'Send a gift', icon: 'gift', group: 'friendly', kind: 'positive', blurb: 'Goods, grants or a loan written off. Warm at once, and worth half if it is repeated too soon.',
    requires: { notSevered: true }, effect: {},
  },
  {
    id: 'crisis_aid', label: 'Send crisis aid', icon: 'aid', group: 'friendly', kind: 'positive', blurb: 'Food, money and medicine for a country in trouble. Remembered longer than a gift.',
    requires: { notSevered: true }, effect: {},
  },
  {
    id: 'exchange', label: 'Cultural exchange', icon: 'exchange', group: 'friendly', kind: 'positive', blurb: 'Students, artists and teams go both ways. Small warmth, and they fear us less.',
    requires: { notSevered: true }, effect: {},
  },
  {
    id: 'summit', label: 'Hold a summit', icon: 'summit', group: 'friendly', kind: 'positive', blurb: 'The two leaders meet. Regard, trust and prestige together; how it goes depends on who they are.',
    requires: { minOpinion: -30, notSevered: true }, effect: {},
  },
  {
    id: 'share_intel', label: 'Share intelligence', icon: 'shareIntel', group: 'friendly', kind: 'positive', blurb: 'We tell them what our services know. Little warmth, much trust.',
    requires: { minOpinion: 10, notSevered: true }, effect: {},
  },
  {
    id: 'recognise', label: 'Recognise their breakaways', icon: 'recognise', group: 'pressure', kind: 'negative', blurb: 'We say the land that broke away from them is free. They will not forgive it quickly, and its cause becomes ours: a reason for war we did not have.',
    requires: {}, effect: {},
  },
  {
    id: 'unrecognise', label: 'Withdraw recognition', icon: 'unrecognise', group: 'friendly', kind: 'positive', blurb: 'We say the land that broke away is theirs after all. They warm to us, and we lose our reason to fight over it.',
    requires: {}, effect: {},
  },
  {
    id: 'request_help', label: 'Ask for help', icon: 'askHelp', group: 'friendly', kind: 'positive', blurb: 'We ask a friend for money. They give what they can spare, and the world sees that we asked.',
    requires: { minOpinion: 0, notSevered: true }, effect: {},
  },
  {
    id: 'defence_pact', label: 'Offer a defence pact', icon: 'pact', group: 'friendly', kind: 'positive', blurb: 'If either is attacked, the other joins the war. It does not cover wars either one starts.',
    requires: { minOpinion: 20, noTreaty: 'DEFENCE', notSevered: true }, effect: { addTreaty: 'DEFENCE' },
  },
  {
    id: 'transit', label: 'Ask for passage', icon: 'passage', group: 'friendly', kind: 'positive', blurb: 'Armies and aircraft of each may cross the other’s land and sky.',
    requires: { minOpinion: 0, noTreaty: 'TRANSIT', notSevered: true }, effect: { addTreaty: 'TRANSIT' },
  },
  {
    id: 'asylum', label: 'Offer asylum', icon: 'asylum', group: 'pressure', kind: 'negative', blurb: 'We take in those who flee them, their leaders too. The world respects it. They do not, and may call it a reason for war.',
    requires: {}, effect: {},
  },
  {
    id: 'extradite', label: 'Hand back those who fled', icon: 'cuffs', group: 'friendly', kind: 'positive', blurb: 'We send them home to face their government. It is grateful; the world thinks less of us.',
    requires: { notSevered: true }, effect: {},
  },
  {
    id: 'expel_diplomats', label: 'Expel diplomats', icon: 'expel', group: 'pressure', kind: 'negative', blurb: 'Send their people home. Their spies here lose their cover, and ours there lose theirs.',
    requires: { notSevered: true }, effect: {},
  },
  {
    id: 'show_of_force', label: 'Show of force', icon: 'showForce', group: 'force', kind: 'negative', blurb: 'Exercises on their doorstep, ships off their coast. They fear us more and like us less.',
    effect: {},
  },
];

/** Every number of an act comes from the dictionary (config/diplomacyDictionary VERBS), so no two tables can disagree. */
export const ACTIONS: ActionDef[] = CATALOGUE.map((a) => {
  const v = VERBS[a.id];
  return { ...a, costFrac: v.money ?? 0, cooldownDays: v.turns * 7, effect: { ...a.effect, opinionThem: v.regard, opinionSelf: v.ours } };
});

export const ACTION_BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

/* ---- War-avoidance ------------------------------------------------------- */

export const WAR = {
  /** Opinion at/below which raw hostility alone constitutes a casus belli.
   *  Set BELOW every natural baseline (the coldest real-world pair rests around
   *  −80 with modifiers) so day-one war is impossible — a war needs deliberate
   *  escalation (severing, embargoes, denouncements) or an event-granted cause. */
  casusBelliOpinion: -85,
  /** Baseline opinion decays toward its natural value at this rate per game
   *  year, so grudges from actions cool off (war is not a one-way ratchet). */
  decayPerYear: 8,
  /** AI reluctance: even with a casus belli the AI declares war only if it is
   *  this many× stronger AND has no binding treaty — modelled in the scheduler. */
  aiPowerRatioToAttack: 1.8,
} as const;

/** Clamp opinion to the storable range. */
export const OPINION_MIN = -100;
export const OPINION_MAX = 100;
