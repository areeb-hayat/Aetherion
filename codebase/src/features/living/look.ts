/**
 * The living map: every colour, size and number of its look in one place. The land, the paper and the sides come from the game's own
 * config (mapLook, tokens); what is new is how far each balance goes from cut paper towards the real thing.
 */
import * as THREE from 'three';
import { STEPS } from '@/config/mapLook';
import { countryColour } from '@/config/countryColours';
import { nations } from './nations';

export const lin = (hex: string) => new THREE.Color(hex);

/** One balance between paper and real. All of it is a number, so the same pieces, light and code serve all three. */
export interface Balance {
  name: string; line: string;
  /** Grain: how strong the paper shows, and how deep its fibres catch the light. */ grain: number; relief: number;
  /** 1: every face is one flat cut, 0: round things are round. */ facet: number;
  /** Ink round things; the light line of a cut edge. */ ink: number; cut: number;
  /** Shine of metal, glass and water. */ shine: number;
  /** Edge of a shadow: 0 cut with a knife, 1 as the sun makes it. */ soft: number;
  /** Real detail in the ground and on things (dirt, wear, wet). */ detail: number;
  /** Water: 0 strips of paper, 1 water. */ water: number;
  /** Smoke: 0 torn paper, 1 smoke. */ smoke: number;
  /** People: how far the sheets are bent over a real head. */ form: number;
  /** Air, focus, saturation. */ haze: number; focus: number; sat: number;
}
export const BALANCES: Record<'P' | 'A' | 'B' | 'C', Balance> = {
  P: { name: 'Chosen', line: 'The middle, a little more paper', grain: 0.92, relief: 0.92, facet: 0.6, ink: 0.55, cut: 0.8, shine: 0.42, soft: 0.4, detail: 0.5, water: 0.35, smoke: 0.45, form: 0.6, haze: 0.0, focus: 0, sat: 0.94 },
  A: { name: 'More paper', line: 'A model cut from card', grain: 1.25, relief: 1.2, facet: 1, ink: 0.95, cut: 1, shine: 0.04, soft: 0.0, detail: 0.05, water: 0, smoke: 0, form: 0.3, haze: 0.35, focus: 0.18, sat: 0.9 },
  B: { name: 'In the middle', line: 'Paper land, real light, real things', grain: 0.72, relief: 0.72, facet: 0.35, ink: 0.3, cut: 0.6, shine: 0.6, soft: 0.6, detail: 0.62, water: 0.55, smoke: 0.62, form: 0.7, haze: 0.65, focus: 0.3, sat: 0.92 },
  C: { name: 'More real', line: 'A real place, a trace of paper', grain: 0.26, relief: 0.22, facet: 0, ink: 0, cut: 0.15, shine: 1, soft: 1, detail: 1, water: 1, smoke: 1, form: 1, haze: 1, focus: 0.45, sat: 0.94 },
};
export type BalanceId = keyof typeof BALANCES;

/** One light for everything, by day and by night. The sun stands low in the north-west, so shadows fall to the right and towards us, as everywhere in the game. */
export const LIGHTS = {
  day: { sun: new THREE.Vector3(-0.72, 0.66, -0.42).normalize(), sunCol: lin('#ffeacd').multiplyScalar(1.58), up: lin('#b9c6d2').multiplyScalar(0.5), hor: lin('#ece1cd').multiplyScalar(0.36), bounce: lin('#857762').multiplyScalar(0.3), haze: lin('#e6dfce').multiplyScalar(0.92), night: 0, exposure: 1 },
  night: { sun: new THREE.Vector3(-0.62, 0.74, -0.36).normalize(), sunCol: lin('#a8c0ee').multiplyScalar(0.7), up: lin('#5674ab').multiplyScalar(0.42), hor: lin('#48608f').multiplyScalar(0.3), bounce: lin('#2a3450').multiplyScalar(0.3), haze: lin('#2a3858').multiplyScalar(0.6), night: 1, exposure: 1.15 },
} as const;
export type LightId = keyof typeof LIGHTS;

/** The ground: the game's own colour for each kind of land. */
export const GROUND: Record<string, string> = STEPS.kinds;
/** Height of one step of the land, and how far things stand from the water. */
export const STEP = 0.62, WATER_Y = -0.55;

/** What lies in the ground, or what has been laid on it. `kind`: the pattern in the ground shader (0 none, 1 oil, 2 crops, 3 ore, 4 rows of bushes, 5 town, 6 levels of a mine, 7 flooded fields, 8 basins, 9 gas, 10 sands, 11 grass, 12 paved, 13 water), `c`: its three colours. A new resource is one row here. */
const lies = (kind: number, a = '#8a8272', b = a, c = b) => ({ kind, c: [a, b, c] });
export const RESOURCES = {
  none: lies(0), oil: lies(1), town: lies(5), water: lies(13, '#3f8f93', '#2f6f7c'), lake: lies(13, '#7d8f6a', '#5f7a66'),
  // fuel
  coal: lies(3, '#2a282a', '#3a373a', '#5d564f'), gas: lies(9, '#c9b27a', '#b89a5c', '#e3cf8a'), uranium: lies(3, '#c3b435', '#77823a', '#b5a65f'),
  // food
  wheat: lies(2, '#c79f54', '#d6b468', '#8f9545'), maize: lies(2, '#7d8f3c', '#93a04a', '#c9a84c'), rice: lies(7, '#7fa045', '#a3b657', '#8b7a52'), livestock: lies(11, '#8fa35a', '#a3b26a', '#8a7a55'),
  // things that grow
  cotton: lies(4, '#5b7038', '#e6e0d0', '#9a7a55'), coffee: lies(4, '#3f5a30', '#587038', '#94583c'), cocoa: lies(4, '#4c5d2c', '#6b6a30', '#8a5a34'), sugar: lies(2, '#93ab4e', '#a9bb62', '#7f9a42'), tea: lies(4, '#5f8a3a', '#7ba348', '#8c7a50'), rubber: lies(4, '#48663c', '#5f7a4a', '#8a7452'), timber: lies(4, '#3f5a3c', '#54704a', '#7d6a4a'),
  // ores and stones
  iron: lies(3, '#8a3d2a', '#a8573a', '#b0705a'), copper: lies(3, '#3f8f78', '#b06a3c', '#a88a62'), bauxite: lies(3, '#b5532f', '#cf7a48', '#c08058'), nickel: lies(3, '#6f8f5a', '#93a86a', '#9a8a60'), zinc: lies(3, '#7f8fa3', '#a5b2c0', '#a09a92'), tin: lies(3, '#6d6a66', '#9a938a', '#a89478'), phosphate: lies(3, '#e2d8bd', '#cbbd98', '#d8ccae'),
  gold: lies(3, '#d6a432', '#a88046', '#c0a064'), gems: lies(3, '#4f78b5', '#8a5aa8', '#8d8a8c'), rare_earths: lies(3, '#b0668a', '#d08a5c', '#b89a90'), lithium: lies(8, '#4fb3ab', '#b9cf8a', '#e8dfae'), cobalt: lies(3, '#2f56a0', '#5a7fc0', '#7f8698'), titanium: lies(10, '#4a4844', '#76736c', '#c9b68c'),
  // the levels of a mine take the colours of its ore
  stone: lies(6, '#9a8f7e', '#b3a894', '#a3957c'),
  // laid by people
  concrete: lies(12, '#b3ab9a', '#a39b8b', '#8d8576'), gravel: lies(12, '#a5987f', '#b0a48b', '#8a7d66'), tarmac: lies(12, '#6f6c67', '#7c7972', '#5a5752'), plaza: lies(12, '#cdbfa2', '#c2b190', '#a89a7f'), lawn: lies(11, '#8aa05a', '#97aa64', '#c2b190'),
} satisfies Record<string, { kind: number; c: string[] }>;
export type ResourceId = keyof typeof RESOURCES;
/** The levels of an open mine: the same colours, another pattern. */
const MINES = ['coal', 'uranium', 'iron', 'copper', 'bauxite', 'nickel', 'zinc', 'tin', 'phosphate', 'gold', 'gems', 'rare_earths', 'cobalt'] as const;
export type HoldId = ResourceId | `${(typeof MINES)[number]}Mine`;
/** Every pattern by its number in the shader. */
const table: Record<string, { kind: number; c: string[] }> = { ...RESOURCES, ...Object.fromEntries(MINES.map((m) => [`${m}Mine`, { ...RESOURCES[m], kind: 6 }])) };
export const HOLDS = Object.keys(table) as HoldId[], KINDS = HOLDS.map((h) => table[h].kind), PALETTE = HOLDS.flatMap((h) => table[h].c.map(lin));
export interface Hold { id: HoldId; /** People work it: its ground is cut to the zone. */ worked?: boolean; /** How far it goes from the middle, if not by the size of the zone. */ reach?: number; /** Its own middle, if it is not that of the zone. */ at?: [number, number] }

/** Who takes part: the number on a thing is its place here. In the game this is the list of all nations; the flag is the game's picture, the colour the game's map colour. */
export const NATIONS = nations();
const PLACE = new Map(NATIONS.map((n, i) => [n.id, i]));
/** The number of a nation; 0 if the list does not know it. */
export const sideOf = (id: string | null | undefined): Side => (id ? PLACE.get(id) ?? 0 : 0);
export const SIDES = NATIONS.map((n) => lin(n.colour ?? (n.id ? countryColour(n.id) : '#8a8272')));
export type Side = number;
/** The army's paint, quietly different for each nation: olive, ours; green, an ally; dry earth, the enemy. */
export const COATS = NATIONS.map((n) => { const [a, b, c] = ({ IRN: [0.66, 1.06, 1.12], IND: [1.5, 1.1, 0.78], USA: [1.45, 1.28, 1.05], CHN: [0.8, 1.02, 0.8], RUS: [0.72, 0.85, 0.72], GBR: [0.9, 0.92, 0.82], FRA: [1.12, 1.0, 0.8], TUR: [0.95, 0.98, 0.95], SAU: [1.75, 1.45, 1.15], JPN: [0.85, 0.92, 0.78], EGY: [1.6, 1.32, 0.95] } as Record<string, number[]>)[n.id] ?? (n.id && n.id !== 'PAK' ? [0, 1, 2].map((k) => 0.8 + 0.5 * Math.abs(Math.sin([...n.id].reduce((h, c) => h * 7 + c.charCodeAt(0), 3 + k * (k === 1 ? 0.12 : 0.2))))) : [1, 1, 1]); return new THREE.Vector3(a, b, c); });

/** What things are made of. The number is read by the shader (last part of a vertex colour). */
export const MAT = { paint: 0, metal: 1, rubber: 2, glass: 3, lamp: 4, side: 5, leaf: 6, hot: 7, cloth: 8, track: 9, stone: 10, frond: 11, flag: 12, roundel: 13, pane: 14 } as const;

/** Colours of things. Serious and a little dusty; one place, so a new piece never picks its own. */
export const C = {
  olive: '#6f7159', oliveDark: '#53553f', oliveLight: '#878a6c', sand: '#a4957a', dark: '#2b2a28', rubber: '#24221f', steel: '#7d8286', steelDark: '#575756', rust: '#80503d', red: '#97493a',
  cream: '#e5d9bd', white: '#efe8d8', concrete: '#b5ad9b', concreteDark: '#8d8677', brick: '#99604c', roof: '#a56c55', slate: '#6d6f70', wood: '#8b6a45', woodLight: '#b08d5f', ochre: '#d9a23b', glass: '#29343b', lamp: '#ffd38a',
  skin: '#a87450', cloth: '#7b7a62', clothDark: '#5c5c49', leaf: '#76804f', leafDark: '#566141', leafDry: '#97905f', trunk: '#6b5a45', wheat: '#cfae62', soil: '#8a7053', coal: '#2c2a2c', iron: '#8f543f', oil: '#17120f', jet: '#8b949b', jetDark: '#666f77', ship: '#7f8a92',
} as const;
