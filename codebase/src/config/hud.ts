/** The layout of the interface (S13, SPEC_HUD): four lenses, and the topics each one keeps. A topic is one card on the right. */
import type { OverlayId } from '@/types';
import type { IconName } from '@/ui/icons';

export type LensId = 'overview' | 'economy' | 'military' | 'diplomacy';
export const LENSES: Record<LensId, { label: string; says: string; icon: IconName; overlay: OverlayId; empty: string }> = {
  overview: { label: 'Overview', says: 'our country', icon: 'nation', overlay: 'sovereignty', empty: 'Click a place, a unit or a battle on the map. Its card shows what it is and what you can do with it.' },
  economy: { label: 'Economy', says: 'build, stocks, research', icon: 'build', overlay: 'industrial', empty: 'Click one of our provinces, then Build.' },
  military: { label: 'Military', says: 'units and battles', icon: 'army', overlay: 'sides', empty: 'Click a unit, then a gold place to send it there.' },
  diplomacy: { label: 'Diplomacy', says: 'countries, trade, treaties', icon: 'world', overlay: 'diplomatic', empty: 'Click a country on the map to see how it stands with us.' },
};
export const LENS_ORDER = Object.keys(LENSES) as LensId[];

/** `find`: more words the search box knows it by. `wide`: a card that needs room for a table. */
export interface Topic { lens: LensId; title: string; says: string; icon: IconName; find?: string; wide?: true }
export const TOPICS = {
  'waiting': { lens: 'overview', title: 'Waiting for our answer', says: 'Offers and decisions', icon: 'inbox', find: 'inbox post offer decision question' },
  'nation.summary': { lens: 'overview', title: 'Our country', says: 'The state of the nation', icon: 'nation', find: 'summary growth output' },
  'nation.goal': { lens: 'overview', title: 'Our goal', says: 'What we play for, and how far we are', icon: 'flag', find: 'win victory' },
  'nation.government': { lens: 'overview', title: 'Government', says: 'Stability, elections, ministers', icon: 'stability', find: 'legitimacy cabinet minister election coup stability' },
  'nation.regions': { lens: 'overview', title: 'Regions', says: 'Ministers who run a region for us', icon: 'map', find: 'governor audit budget corruption' },
  'nation.policy': { lens: 'overview', title: 'Policy', says: 'Laws, home rule and unrest', icon: 'edit', find: 'law censorship welfare draft autonomy' },
  'nation.living': { lens: 'overview', title: 'People', says: 'How our people live', icon: 'people', find: 'population classes living standard' },
  'people.security': { lens: 'overview', title: 'Security and plots', says: 'Spies, plots and guards', icon: 'intel', find: 'coup spy secret service police' },
  'people.standing': { lens: 'overview', title: 'Standing', says: 'What the world thinks of us', icon: 'info', find: 'prestige reputation' },
  'briefing': { lens: 'overview', title: 'Briefing', says: 'Where things stand this month', icon: 'info', find: 'report' },
  'history': { lens: 'overview', title: 'Chronicle', says: 'What has happened, and the charts', icon: 'history', find: 'log history statistics charts turn account' },

  'nation.budget': { lens: 'economy', title: 'Treasury', says: 'Taxes, spending, next turn', icon: 'money', find: 'budget tax money income' },
  'stocks': { lens: 'economy', title: 'Stocks', says: 'What we hold, and how long it lasts', icon: 'build', find: 'oil gas coal food materials rare uranium ammunition fuel shortage' },
  'build.now': { lens: 'economy', title: 'Being built', says: 'Works under way and finished', icon: 'build', find: 'queue construction' },
  'build.research': { lens: 'economy', title: 'Research', says: 'What our laboratories work on', icon: 'research', find: 'technology tech science' },
  'nation.industry': { lens: 'economy', title: 'Industry and markets', says: 'Prices and what we make', icon: 'build', find: 'commodity factory price' },
  'nation.debt': { lens: 'economy', title: 'Debt and lending', says: 'Bonds, loans and our rating', icon: 'money', find: 'borrow loan bond credit' },

  'army.war': { lens: 'military', title: 'Wars', says: 'Score, tiredness, peace terms', icon: 'war', find: 'peace ceasefire talks mediate' },
  'army.fronts': { lens: 'military', title: 'Who runs the fronts', says: 'Give a front to a general', icon: 'army', find: 'general front command' },
  'army.battles': { lens: 'military', title: 'Battles and sieges', says: 'Every fight we are in', icon: 'war', find: 'battle siege city assault starve' },
  'army.sea': { lens: 'military', title: 'Blockades', says: 'Shut ports and straits', icon: 'anchor', find: 'blockade strait port navy fleet sea' },
  'army.ground': { lens: 'military', title: 'Land we took', says: 'Occupied ground and its anger', icon: 'map', find: 'occupation annex captured' },
  'army.forces': { lens: 'military', title: 'My forces', says: 'Every unit we have', icon: 'shield', find: 'order of battle brigade squadron ship' },
  'army.recruit': { lens: 'military', title: 'Recruit and buy', says: 'Bases, new units, weapons', icon: 'army', find: 'raise unit base barracks air base naval yard' },
  'army.people': { lens: 'military', title: 'Call-up and factories', says: 'People of service age, war work', icon: 'people', find: 'mobilise manpower war economy draft' },
  'army.standing': { lens: 'military', title: 'Standing orders', says: 'Keep so many units or so much stock', icon: 'repeat', find: 'auto recruit rule' },
  'army.doctrine': { lens: 'military', title: 'National doctrine', says: 'How our army fights', icon: 'edit', find: 'training' },
  'army.commanders': { lens: 'military', title: 'Commanders', says: 'Our generals and their record', icon: 'people', find: 'general admiral' },
  'army.strength': { lens: 'military', title: 'Strength', says: 'Us against the strongest', icon: 'shield', find: 'power ranking' },
  'army.weapons': { lens: 'military', title: 'Missiles, cyber and mines', says: 'Weapons without a unit', icon: 'war', find: 'missile silo cyber mine operation' },
  'army.nuclear': { lens: 'military', title: 'Nuclear weapons', says: 'The programme and its release', icon: 'nuclear', find: 'warhead atomic bomb' },

  'world.countries': { lens: 'diplomacy', title: 'Countries', says: 'Find any country', icon: 'world', find: 'nation' },
  'trade': { lens: 'diplomacy', title: 'Trade', says: 'Market, deals, arms, offers', icon: 'money', wide: true, find: 'buy sell market deal arms import export' },
  'world.relations': { lens: 'diplomacy', title: 'Friends and rivals', says: 'Who likes us, who does not', icon: 'people', find: 'relations opinion ally rival' },
  'world.abroad': { lens: 'diplomacy', title: 'Abroad', says: 'Bases, aid, routes, embargoes', icon: 'anchor', find: 'lease embargo aid route sanction' },
  'world.un': { lens: 'diplomacy', title: 'Alliances and the UN', says: 'Blocs, votes and summits', icon: 'flag', find: 'nato resolution vote summit bloc' },
} as const satisfies Record<string, Topic>;
export type TopicId = keyof typeof TOPICS;
export const topicOf = (id: TopicId): Topic => TOPICS[id];
export const topicsOf = (lens: LensId): TopicId[] => (Object.keys(TOPICS) as TopicId[]).filter((id) => TOPICS[id].lens === lens);

/** Words for a thing to do, and the topic or lens that does it (the search box). */
export const VERBS: { words: string; label: string; topic: TopicId }[] = [
  { words: 'blockade', label: 'Blockade a country', topic: 'army.sea' },
  { words: 'declare war attack', label: 'Declare war: pick a country', topic: 'world.countries' },
  { words: 'recruit raise', label: 'Raise a unit', topic: 'army.recruit' },
  { words: 'make peace ceasefire', label: 'Talk peace', topic: 'army.war' },
  { words: 'borrow money', label: 'Borrow money', topic: 'nation.debt' },
  { words: 'raise lower taxes', label: 'Change taxes', topic: 'nation.budget' },
  { words: 'treaty alliance pact', label: 'Sign a treaty: pick a country', topic: 'world.countries' },
  { words: 'embargo', label: 'Embargo: pick a country', topic: 'world.countries' },
];

export const HUD = {
  /** How many stocks stand in the top strip, the worst first. */
  stocks: 3,
  /** Orders that can be taken back. */
  undo: 20,
  /** Results under the search box. */
  found: 8,
  /** Turns the first steps are shown for, at the most. */
  firstTurns: 10,
  /** The narrowest window the game is made for. */
  least: { w: 1024, h: 768 },
} as const;
