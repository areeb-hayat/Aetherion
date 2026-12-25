/** What the design page shows: the real campaign of Pakistan on 5 March 2026 (turn 10), read out of the game, never made up. */
import type { PaintedName } from '@/ui/icons/Painted';
import scenes from './data/scenes.json';
import strike from './data/strike.json';
import build from './data/build.json';

export type Dir = 'a' | 'b' | 'c' | 'd';
export type Sit = 'main' | 'far' | 'base' | 'pick' | 'ask' | 'zone' | 'week' | 'minister' | 'map' | 'signs';
export type SceneId = keyof typeof scenes;

export const DATE = '5 March 2026', TURN = 10;
export interface Figure { id: PaintedName; label: string; value: string; change: string; mood: -1 | 0 | 1; why: string }
export const FIGURES: Figure[] = [
  { id: 'money', label: 'Money', value: '$17.34B', change: '+$30.8M', mood: 1, why: 'What the treasury holds, and what next turn should add or take.' },
  { id: 'people', label: 'People', value: '217.2M', change: '+72.8K', mood: 1, why: 'Everyone who lives in the country, and the change last turn.' },
  { id: 'protest', label: 'Unrest', value: '37', change: '+4', mood: -1, why: 'How angry the people are, out of 100. Past 40 they protest, past 60 they strike.' },
  { id: 'support', label: 'Support', value: '51', change: '−3', mood: -1, why: 'How many stand behind the government, out of 100. Low support loses elections and invites plots.' },
  { id: 'prestige', label: 'Prestige', value: '9', change: '0', mood: 0, why: 'Our name in the world, out of 100. Deals, votes and allies follow it.' },
  { id: 'soldiers', label: 'Soldiers', value: '654.0K', change: '0', mood: 0, why: 'People in uniform, and the change last turn.' },
];
export interface Good { id: PaintedName; label: string; value: string; change: string; lasts: string; low?: boolean }
export const GOODS: Good[] = [
  { id: 'OIL', label: 'Oil', value: '23.7M', change: '−55.0K', lasts: '99 turns and more' }, { id: 'POWER', label: 'Gas and coal', value: '10.1M', change: '−58.2K', lasts: '99 turns and more' },
  { id: 'FOOD', label: 'Food', value: '6.3M', change: '0', lasts: 'holds level' }, { id: 'METAL', label: 'Materials', value: '2.0M', change: '−38.0K', lasts: '53 turns' },
  { id: 'RARE', label: 'Rare materials', value: '130', change: '−7.2', lasts: '19 turns', low: true }, { id: 'URANIUM', label: 'Uranium', value: '15', change: '+0.7', lasts: 'grows' },
  { id: 'AMMO', label: 'Ammunition', value: '20.0K', change: '+800', lasts: 'grows' }, { id: 'BLAST', label: 'Explosives', value: '181', change: '+10', lasts: 'grows' }, { id: 'STEEL', label: 'Steel', value: '18.4K', change: '+1.0K', lasts: 'grows' },
  { id: 'ALLOY', label: 'Aluminium', value: '1.4K', change: '+80', lasts: 'grows' }, { id: 'CHIPS', label: 'Electronics', value: '82', change: '+4', lasts: 'grows' },
];
export const LOW = GOODS.find((g) => g.low)!;

export type Who = 'finance' | 'foreign' | 'army' | 'interior' | 'spy' | 'head';
export const PEOPLE: Record<Who, { name: string; role: string; age: number }> = {
  finance: { name: 'Nasir Marri', role: 'Minister of Finance', age: 51 }, foreign: { name: 'Shahbaz Nasir Raja', role: 'Minister of Foreign Affairs', age: 48 },
  army: { name: 'Waqar Asim Awan', role: 'Chief of the General Staff', age: 45 }, interior: { name: 'Kamran Bilal Awan', role: 'Minister of the Interior and Police', age: 51 },
  spy: { name: 'Imran Umar Sheikh', role: 'Director of Intelligence', age: 62 }, head: { name: 'Sarfraz Faheem Leghari', role: 'Head of state and government', age: 54 },
};
export interface Choice { id: string; label: string; says: string; cost?: string }
export interface Message { who: Who; date: string; title: string; short: string; body: string; act: string; list?: string[]; choices: Choice[] }
export const MESSAGES: Message[] = [
  { who: 'finance', date: '12 Feb', title: 'Debt eats our budget', short: 'Debt eats our budget', act: 'Decide', body: 'Debt service takes 19% of revenue. We need a plan before the markets decide for us.', choices: [
    { id: 'tax', label: 'Raise taxes', says: 'Revenue rises about two points of output. Business and the workers grumble.', cost: 'More unrest' },
    { id: 'cut', label: 'Cut welfare', says: 'The bill falls about two and a half points of output. The poor and the unions will not forget it.', cost: 'More unrest' },
    { id: 'both', label: 'Both, and close the gap', says: 'The books balance for most states. The street is angry for a season.', cost: 'More unrest' },
    { id: 'imf', label: 'Take an IMF programme', says: 'A credit line now. Growth a point lower for two years, and our standing abroad suffers.', cost: '+$3.1B, standing −2' } ] },
  { who: 'foreign', date: '16 Jan', title: 'Bhutan proposes a non-aggression pact', short: 'Bhutan offers a pact', act: 'Answer', body: 'Bhutan would sign a non-aggression pact with us: the terms suit them. Decline and the offer lapses; they will think a little less of us for it.', choices: [
    { id: 'yes', label: 'Sign', says: 'Neither side attacks the other while it runs.' }, { id: 'middle', label: 'Ask for money too', says: 'If they will not pay, their offer stands as it was.', cost: '$3.0M for our signature' },
    { id: 'no', label: 'Decline', says: 'Also if we say nothing.', cost: '−8 regard' } ] },
  { who: 'army', date: '5 Mar', title: '7 reports from the war', short: '7 reports from the war', act: 'Read', body: 'India struck us twice this week, and its navy is off our coast.', list: ['India struck zone 2 of Sheikhu Pura', 'India struck the industry in Southwest Tharparkar', 'India blockades us', 'and 4 more'], choices: [
    { id: 'look', label: 'Show me on the map', says: 'The map goes to the places that were struck.' }, { id: 'ok', label: 'Noted', says: 'The reports stay in the chronicle.' } ] },
  { who: 'interior', date: '5 Mar', title: 'A foreign service is working against us', short: 'A foreign service at work', act: 'Open', body: 'They spread disinformation. What would help: step up counter-intelligence, protest to them, or expose the operation.', choices: [
    { id: 'open', label: 'Open our country', says: 'Counter-intelligence is set there.' }, { id: 'ok', label: 'Noted', says: 'Nothing changes for now.' } ] },
];
export interface Line { icon: PaintedName; text: string; change?: string; mood?: -1 | 1; go?: number }
export const WEEK = { date: '12 March 2026', turn: 11, money: '$17.35B', decide: [
  { icon: 'debt', text: 'Debt eats our budget', go: 0 }, { icon: 'pact', text: 'Bhutan proposes a non-aggression pact', go: 1 } ] as Line[], news: [
  { icon: 'hunger', text: 'Food imports are short by 26%: hunger may follow', mood: -1 }, { icon: 'protest', text: 'Unrest is growing', change: '38 → 40', mood: -1 }, { icon: 'support', text: 'The government loses support', change: '51 → 48', mood: -1 } ] as Line[] };

export interface Unit { id: string; name: string; type: string; piece: string; s: number; says: string; best: string[]; reach: number; striker: boolean }
export const BASE = { name: 'Lahore air base', used: 2, places: 3, units: strike.base as unknown as Unit[] };
export const STRIKERS = BASE.units.filter((u) => u.striker);
export const recruits: { pic: string; name: string }[] = [{ pic: 'multirole', name: 'Multirole fighter' }];
export interface Wave { n: number; units: [string, number, number, number][]; building?: [string, number, number]; aircraft?: [number, number]; missiles?: [number, number]; fighters: number; early: boolean; answer: boolean; uses: string }
export interface Ask { where: string; waves: Wave[] }
const asks = strike.asks as unknown as Record<string, Record<string, Ask>>;
/** The game's own forecast for this place and these strikers. */
export const askOf = (zone: number, on: boolean[]): Ask | null => { const key = on.map((o, i) => (o ? String(i) : '')).join(''); return key ? asks[zone]?.[key] ?? null : null; };
export const TARGET = 227153;
export const targets = new Set(Object.keys(asks).map(Number));

export type Row = [string, string, string, string, number, 0 | string, string[], string];
export interface Ground { place: string; n: number; ground: string; people: number; dep?: string; works?: string; town: null | string; list: Row[] }
export const GROUNDS = build as unknown as Record<string, Ground>;
export const OILZONE = 154642;
export const SCENES = scenes as unknown as Record<SceneId, { labels: [string, number, number, number, 'left' | 'right'][]; posts: Post[]; marks: Mark[]; zones: [number, string, string, string][] }>;
export interface Post { x: number; y: number; up: number; nation: string; s: number; n: number; label: string; piece: string }
export interface Mark { x: number; y: number; side: string; front: boolean; says: string; sil: string; n: string }
export const zoneName = (id: number) => { const g = GROUNDS[id]; return g ? `${g.place}, zone ${g.n}` : ''; };
export const big = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${(n / 1e3).toFixed(1)}K`);
/** Where each situation is played. */
export const SCENE_OF: Record<Sit, SceneId> = { main: 'karachi', far: 'far', base: 'front', pick: 'front', ask: 'front', zone: 'hyderabad', week: 'karachi', minister: 'karachi', map: 'karachi', signs: 'wide' };
export interface Told { kind: 'missiles' | 'aircraft'; head: string; does: string[]; cost: string; bad: boolean; share: [number, number] }
/** The forecast in plain words, a row for each wave. */
export function tell(a: Ask): Told[] {
  return a.waves.map((w) => {
    const hit = w.units.map(([n, lo, hi]) => `${n} loses ${lo === hi ? lo : `${lo}–${hi}`}%`), does = w.building ? [`${w.building[0]}: ${w.building[1]}% chance to put it out of work, ${w.building[2]}% to destroy it`, ...hit] : hit, share: [number, number] = w.units[0] ? [w.units[0][1], w.units[0][2]] : [0, w.building?.[1] ?? 0];
    if (w.missiles) return { kind: 'missiles', head: `${w.missiles[0]} missiles, ${w.missiles[1] ? `about ${w.missiles[1]} shot down` : 'none shot down'}`, does: does.length ? does : ['Nothing we know of is hit'], cost: 'No aircraft at risk', bad: false, share };
    const [lost, of] = w.aircraft ?? [0, 0];
    return { kind: 'aircraft', head: `${of} aircraft, about ${lost} lost`, does: does.length ? does : ['Nothing we know of is hit'], cost: [w.fighters ? `${w.fighters} enemy fighter squadrons in the way` : '', w.early ? 'They turn home early' : ''].filter(Boolean).join('. ') || 'The sky is clear', bad: of > 0 && lost / of > 0.2, share };
  });
}
