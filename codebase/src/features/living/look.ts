/**
 * The living map: every colour, size and number of its look in one place. The land, the paper and the sides come from the game's own
 * config (mapLook, tokens); what is new is how far each balance goes from cut paper towards the real thing.
 */
import * as THREE from 'three';
import { STEPS } from '@/config/mapLook';
import { countryColour } from '@/config/countryColours';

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
export const BALANCES: Record<'A' | 'B' | 'C', Balance> = {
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

/** What lies in the ground. The number is the pattern in the ground shader; no two share a colour or a pattern. */
export const RESOURCES = { none: 0, oil: 1, wheat: 2, coal: 3, iron: 4, cotton: 5, town: 6 } as const;
export type ResourceId = keyof typeof RESOURCES;

/** Who takes part: the number on a thing is its place here. In the game this is the list of all nations; the flag is the game's picture, the colour the game's map colour. */
export const NATIONS: { id: string; flag: string }[] = [{ id: '', flag: '' }, { id: 'PAK', flag: 'pk' }, { id: 'IRN', flag: 'ir' }, { id: 'IND', flag: 'in' }];
export const SIDES = NATIONS.map((n) => lin(n.id ? countryColour(n.id) : '#8a8272'));
export type Side = 0 | 1 | 2 | 3;
/** The army's paint, quietly different for each side: olive, ours; green, an ally; dry earth, the enemy. */
export const COATS = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1), new THREE.Vector3(0.66, 1.06, 1.12), new THREE.Vector3(1.5, 1.1, 0.78)];

/** What things are made of. The number is read by the shader (last part of a vertex colour). */
export const MAT = { paint: 0, metal: 1, rubber: 2, glass: 3, lamp: 4, side: 5, leaf: 6, hot: 7, cloth: 8, track: 9, stone: 10, frond: 11, flag: 12 } as const;

/** Colours of things. Serious and a little dusty; one place, so a new piece never picks its own. */
export const C = {
  olive: '#6f7159', oliveDark: '#53553f', oliveLight: '#878a6c', sand: '#a4957a', dark: '#2b2a28', rubber: '#24221f', steel: '#7d8286', steelDark: '#575756', rust: '#80503d', red: '#97493a',
  cream: '#e5d9bd', white: '#efe8d8', concrete: '#b5ad9b', concreteDark: '#8d8677', brick: '#99604c', roof: '#a56c55', slate: '#6d6f70', wood: '#8b6a45', woodLight: '#b08d5f', ochre: '#d9a23b', glass: '#29343b', lamp: '#ffd38a',
  skin: '#a87450', cloth: '#7b7a62', clothDark: '#5c5c49', leaf: '#76804f', leafDark: '#566141', leafDry: '#97905f', trunk: '#6b5a45', wheat: '#cfae62', soil: '#8a7053', coal: '#2c2a2c', iron: '#8f543f', oil: '#17120f', jet: '#8b949b', jetDark: '#666f77', ship: '#7f8a92',
} as const;
