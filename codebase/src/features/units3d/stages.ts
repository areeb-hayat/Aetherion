/** Construction: stage 1 a cleared, staked site; stage 2 the thing half up with
 *  a crane beside it; finished is the model itself. */
import type { Part, V } from './iso';
import { box, round } from './models';

const EARTH = '#c3a77f', WOOD = '#a98560', YELLOW = '#ecc55a', DARK = '#6d675f';
const slab = (x0: number, x1: number, y0: number, y1: number, z: number, h: number, c: string, bias = 0): Part => ({ pts: box(x0, x1, y0, y1), z, h, c, bias });
const ground: Part = { face: [[-42, -30, 0.3], [42, -30, 0.3], [42, 30, 0.3], [-42, 30, 0.3]], c: EARTH, bias: -100 };
const stakes: Part[] = [[-40, -28], [38, -28], [-40, 26], [38, 26], [0, -28], [0, 26]].map(([x, y]) => slab(x, x + 2, y, y + 2, 0, 9, WOOD));

export const clearing = (): Part[] => [
  ground, ...stakes,
  { pts: round(-14, -6, 11, 7), z: 0, h: 9, c: EARTH, top: { s: 0.2 } },
  slab(6, 22, 2, 12, 2, 7, YELLOW), slab(10, 18, 4, 10, 9, 6, DARK, 3), slab(22, 26, 1, 13, 0, 7, DARK, 2),
];

export const building = (parts: Part[]): Part[] => [
  ground,
  ...parts.map((p): Part => ('face' in p ? { ...p, face: p.face.map(([x, y, z]) => [x, y, z * 0.45] as V) } : { ...p, z: p.z * 0.45, h: p.h * 0.45 })),
  slab(34, 37, 20, 23, 0, 52, YELLOW, 30), slab(2, 46, 20.5, 22.5, 52, 2.5, YELLOW, 40), slab(8, 9, 21, 22, 30, 22, DARK, 36), slab(5, 12, 18, 25, 24, 6, DARK, 38),
];
