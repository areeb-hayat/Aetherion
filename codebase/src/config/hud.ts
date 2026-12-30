/** The layout of the interface (docs/SPEC_SHIP.md 5): four views, twelve panels, and the topics each panel keeps as tabs. */
import type { OverlayId } from '@/types';
import type { IconName } from '@/ui/icons';
import type { PaintedName } from '@/ui/icons/Painted';

export type LensId = 'overview' | 'economy' | 'military' | 'diplomacy';
export const LENSES: Record<LensId, { label: string; says: string; icon: PaintedName; overlay: OverlayId }> = {
  overview: { label: 'Map', says: 'Countries in their colours, and how ours is run.', icon: 'map', overlay: 'sovereignty' },
  economy: { label: 'Build', says: 'Where things are made: works, stocks, research, money.', icon: 'build', overlay: 'industrial' },
  military: { label: 'War', says: 'Friend and foe: wars, our forces, new units.', icon: 'war', overlay: 'sides' },
  diplomacy: { label: 'World', says: 'Who likes us: countries, trade, the council.', icon: 'world', overlay: 'diplomatic' },
};
export const LENS_ORDER = Object.keys(LENSES) as LensId[];

/** `find`: more words the search box knows it by. `wide`: a card that needs room for a table. */
export interface Topic { lens: LensId; title: string; says: string; icon: IconName; find?: string; /** On its tab, where the title is long. */ tab?: string }
export const TOPICS = {
  'waiting': { lens: 'overview', title: 'Waiting for our answer', tab: 'Waiting', says: 'Offers and decisions', icon: 'inbox', find: 'inbox post offer decision question' },
  'nation.summary': { lens: 'overview', title: 'Our country', tab: 'State', says: 'The state of the nation', icon: 'nation', find: 'summary growth output' },
  'nation.goal': { lens: 'overview', title: 'Aims and winning', tab: 'Winning', says: 'What we set out to do, and who is ahead', icon: 'flag', find: 'win victory goal aim glory end score' },
  'nation.government': { lens: 'overview', title: 'Government', tab: 'Cabinet', says: 'Stability, elections, ministers', icon: 'stability', find: 'legitimacy cabinet minister election coup stability' },
  'nation.policy': { lens: 'overview', title: 'Taxes and laws', says: 'Slide them freely; nothing happens until you apply them', icon: 'edit', find: 'law censorship welfare draft autonomy' },
  'nation.living': { lens: 'overview', title: 'People', says: 'How our people live', icon: 'people', find: 'population classes living standard' },
  'nation.peoples': { lens: 'overview', title: 'Peoples and faiths', says: 'Who lives here, what they want, and what we do about it', icon: 'people', find: 'religion culture minority language independence separatist church mosque temple convert' },
  'people.security': { lens: 'overview', title: 'Security and plots', tab: 'Security', says: 'Spies, plots and guards', icon: 'intel', find: 'coup spy secret service police' },
  'people.standing': { lens: 'overview', title: 'Standing', says: 'What the world thinks of us', icon: 'info', find: 'prestige reputation name influence' },
  'briefing': { lens: 'overview', title: 'Briefing', says: 'Where things stand this month', icon: 'info', find: 'report' },
  'history': { lens: 'overview', title: 'Chronicle', says: 'What has happened, and the charts', icon: 'history', find: 'film map look back picture log history statistics charts turn account' },

  'nation.budget': { lens: 'economy', title: 'Treasury', says: 'Taxes, spending, next turn', icon: 'money', find: 'budget tax money income' },
  'stocks': { lens: 'economy', title: 'Stocks', says: 'What we hold, and how long it lasts', icon: 'build', find: 'oil gas coal food materials rare uranium ammunition fuel shortage' },
  'build.steps': { lens: 'economy', title: 'What to do next', tab: 'Advice', says: 'The best step in each province, best first', icon: 'build', find: 'advice next step invest improve province best' },
  'build.now': { lens: 'economy', title: 'Being built', says: 'Works under way and finished', icon: 'build', find: 'queue construction' },
  'build.projects': { lens: 'economy', title: 'National projects', tab: 'Projects', says: 'Great works, stage by stage', icon: 'build', find: 'wonder landmark monument tower moon fusion rail port dam capital games space medicine energy great works' },
  'build.research': { lens: 'economy', title: 'Research', says: 'What our laboratories work on', icon: 'research', find: 'technology tech science' },
  'nation.industry': { lens: 'economy', title: 'Industry and markets', tab: 'Industry', says: 'Prices and what we make', icon: 'build', find: 'commodity factory price' },
  'nation.makers': { lens: 'economy', title: 'Who makes the most', tab: 'Producers', says: 'Our place in the world for every resource, and what it brings', icon: 'world', find: 'producer ranking top most first squeeze market' },
  'nation.debt': { lens: 'economy', title: 'Get money', says: 'Bonds, loans, cuts, and what we owe', icon: 'money', find: 'borrow loan bond credit debt lending stop paying rating' },

  'army.war': { lens: 'military', title: 'Wars', says: 'Score, tiredness, peace terms', icon: 'war', find: 'peace ceasefire talks mediate' },
  'army.fronts': { lens: 'military', title: 'Army groups and their fronts', tab: 'Groups', says: 'One front and one order for many brigades', icon: 'army', find: 'general front command army group hold advance' },
  'army.battles': { lens: 'military', title: 'Battles and sieges', tab: 'Battles', says: 'Every fight we are in', icon: 'war', find: 'battle siege city assault starve' },
  'army.strikes': { lens: 'military', title: 'Strike reports', tab: 'Strikes', says: 'What we hit, and what hit us', icon: 'war', find: 'air strike missile bomb report raid' },
  'army.sea': { lens: 'military', title: 'Blockades', says: 'Shut ports and straits', icon: 'anchor', find: 'blockade strait port navy fleet sea' },
  'army.ground': { lens: 'military', title: 'Land we took', tab: 'Taken land', says: 'Occupied ground and its anger', icon: 'map', find: 'occupation annex captured' },
  'army.forces': { lens: 'military', title: 'My forces', tab: 'Units', says: 'Every unit we have', icon: 'shield', find: 'order of battle brigade squadron ship' },
  'army.recruit': { lens: 'military', title: 'Recruit and buy', tab: 'Recruit', says: 'Bases, new units, weapons', icon: 'army', find: 'raise unit base barracks air base naval base' },
  'army.paths': { lens: 'military', title: 'How to get it', tab: 'How to get it', says: 'Every weapon, step by step', icon: 'research', find: 'steps workflow way aircraft fighter bomber ship submarine carrier missile nuclear build how weapon tank satellite' },
  'army.people': { lens: 'military', title: 'Call-up and factories', tab: 'Call-up', says: 'People of service age, war work', icon: 'people', find: 'mobilise manpower war economy draft' },
  'army.standing': { lens: 'military', title: 'Standing orders', tab: 'Orders', says: 'Keep so many units or so much stock', icon: 'repeat', find: 'auto recruit rule' },
  'army.doctrine': { lens: 'military', title: 'National doctrine', tab: 'Doctrine', says: 'How our army fights', icon: 'edit', find: 'training' },
  'army.commanders': { lens: 'military', title: 'Commanders', tab: 'Generals', says: 'Our generals and their record', icon: 'people', find: 'general admiral' },
  'army.strength': { lens: 'military', title: 'Strength', says: 'Us against the strongest', icon: 'shield', find: 'power ranking' },
  'army.weapons': { lens: 'military', title: 'Missiles, cyber and mines', tab: 'Weapons', says: 'Weapons without a unit', icon: 'war', find: 'missile silo cyber mine operation' },
  'army.nuclear': { lens: 'military', title: 'Nuclear weapons', tab: 'Nuclear', says: 'Every step to the bomb, who knows of it, and its use', icon: 'nuclear', find: 'warhead atomic bomb' },

  'world.countries': { lens: 'diplomacy', title: 'Countries', says: 'Find any country', icon: 'world', find: 'nation' },
  'trade': { lens: 'diplomacy', title: 'Trade', says: 'Market, deals, arms, offers', icon: 'money', find: 'buy sell market deal arms import export' },
  'world.relations': { lens: 'diplomacy', title: 'Friends and rivals', tab: 'Friends', says: 'Who likes us, who does not', icon: 'people', find: 'relations opinion ally rival' },
  'world.abroad': { lens: 'diplomacy', title: 'Abroad', says: 'Bases, aid, routes, embargoes', icon: 'anchor', find: 'lease embargo aid route sanction' },
  'world.sanctions': { lens: 'diplomacy', title: 'Sanctions', says: 'Who holds what against whom, why, and what would end it', icon: 'lock', find: 'sanction embargo outrage amends' },
  'world.un': { lens: 'diplomacy', title: 'Alliances and the UN', tab: 'UN and blocs', says: 'Blocs, votes and summits', icon: 'flag', find: 'nato resolution vote summit bloc' },
} as const satisfies Record<string, Topic>;
export type TopicId = keyof typeof TOPICS;
export const topicOf = (id: TopicId): Topic => TOPICS[id];
export const topicsOf = (lens: LensId): TopicId[] => (Object.keys(TOPICS) as TopicId[]).filter((id) => TOPICS[id].lens === lens);

export type PanelId = 'country' | 'people' | 'build' | 'stocks' | 'research' | 'money' | 'wars' | 'forces' | 'recruit' | 'countries' | 'trade' | 'council';
/** The twelve panels. Every topic lies in exactly one of them. */
export const PANELS: Record<PanelId, { view: LensId; title: string; icon: PaintedName; topics: readonly TopicId[]; wide?: 'table' }> = {
  country: { view: 'overview', title: 'Country', icon: 'country', topics: ['nation.summary', 'waiting', 'nation.goal', 'people.standing', 'briefing', 'history'] },
  people: { view: 'overview', title: 'Government', icon: 'law', topics: ['nation.policy', 'nation.government', 'nation.living', 'nation.peoples', 'people.security'] },
  build: { view: 'economy', title: 'Build', icon: 'build', topics: ['build.steps', 'build.now', 'build.projects'] },
  stocks: { view: 'economy', title: 'Stocks', icon: 'stocks', topics: ['stocks'] },
  research: { view: 'economy', title: 'Research', icon: 'research', topics: ['build.research'] },
  money: { view: 'economy', title: 'Money', icon: 'money', topics: ['nation.budget', 'nation.debt', 'nation.industry', 'nation.makers'] },
  wars: { view: 'military', title: 'Wars', icon: 'war', topics: ['army.war', 'army.battles', 'army.strikes', 'army.fronts', 'army.sea', 'army.ground'] },
  forces: { view: 'military', title: 'Forces', icon: 'forces', topics: ['army.forces', 'army.strength', 'army.commanders', 'army.doctrine', 'army.standing', 'army.weapons', 'army.nuclear'] },
  recruit: { view: 'military', title: 'Recruit', icon: 'recruit', topics: ['army.recruit', 'army.paths', 'army.people'] },
  countries: { view: 'diplomacy', title: 'Countries', icon: 'countries', topics: ['world.countries', 'world.relations', 'world.sanctions', 'world.abroad'] },
  trade: { view: 'diplomacy', title: 'Trade', icon: 'trade', topics: ['trade'], wide: 'table' },
  council: { view: 'diplomacy', title: 'Council', icon: 'council', topics: ['world.un'] },
};
export const PANEL_IDS = Object.keys(PANELS) as PanelId[];
export const viewPanels = (v: LensId): PanelId[] => PANEL_IDS.filter((id) => PANELS[id].view === v);
export const panelOf = (t: TopicId): PanelId => PANEL_IDS.find((id) => PANELS[id].topics.includes(t))!;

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
  /** Orders that can be taken back. */
  undo: 20,
  /** Results under the search box. */
  found: 8,
  /** Turns the first steps are shown for, at the most. */
  firstTurns: 10,
  /** The narrowest window the game is made for. */
  least: { w: 1024, h: 768 },
} as const;
