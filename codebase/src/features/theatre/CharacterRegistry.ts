/** A person's look, generated once from their seed and traits. Same person,
 *  same face, every time. No renderer knows about departments or nations. */
import { pick, rng } from './seed';
import type { Personality } from './types';

export type FaceShape = 'square' | 'long' | 'wedge' | 'broad';
export type HairStyle = 'cropped' | 'parted' | 'swept' | 'bald' | 'bun' | 'bob' | 'curls';

export interface Look {
  female: boolean;
  face: FaceShape;
  skin: string;
  skinShade: string;
  hair: string;
  hairShade: string;
  hairStyle: HairStyle;
  eye: string;
  nose: 0 | 1 | 2;
  brow: number; // thickness
  moustache: boolean;
  beard: boolean;
  glasses: boolean;
  lines: 0 | 1 | 2; // age lines
  /** half shoulder width */
  build: number;
}

const SKIN: [string, string][] = [
  ['#f0cfae', '#d9ac86'], ['#e3b68d', '#c58f66'], ['#c99168', '#a86f48'],
  ['#a9714c', '#87543a'], ['#7d4f35', '#613a27'], ['#eac3a2', '#cf9c7c'],
];
const HAIR: [string, string][] = [
  ['#1f1b19', '#0f0d0c'], ['#3b2a20', '#261a13'], ['#6a4328', '#4a2d1a'],
  ['#9a6a33', '#73491f'], ['#2a2a30', '#17171b'], ['#7a2f1c', '#571f11'],
];
const GREY: [string, string] = ['#b9b6b0', '#928f89'];
const SALT: [string, string] = ['#6f6b66', '#514e4a'];

export function lookOf(p: Personality): Look {
  const r = rng(p.lookSeed);
  const female = p.sex === 'f';
  const [skin, skinShade] = pick(r, SKIN);
  const grey = p.age + r() * 12;
  const [hair, hairShade] = grey > 66 ? GREY : grey > 56 ? SALT : pick(r, HAIR);
  const hairStyle = female
    ? pick(r, ['bun', 'bob', 'bob', 'curls'] as const)
    : pick(r, p.age > 55 ? (['cropped', 'parted', 'bald', 'swept'] as const) : (['cropped', 'parted', 'swept', 'curls'] as const));
  return {
    female,
    face: pick(r, ['square', 'long', 'wedge', 'broad'] as const),
    skin, skinShade, hair, hairShade, hairStyle,
    eye: pick(r, ['#2b2118', '#3d5a73', '#4d6b45', '#5a3b22']),
    nose: Math.floor(r() * 3) as 0 | 1 | 2,
    brow: female ? 3.6 + r() * 1.2 : 7 + r() * 3,
    moustache: !female && r() < 0.34,
    beard: !female && r() < 0.14,
    glasses: r() < (p.age > 55 ? 0.34 : 0.18),
    lines: p.age > 62 ? 2 : p.age > 47 ? 1 : 0,
    build: (female ? 106 : 128) + Math.floor(r() * 18),
  };
}
