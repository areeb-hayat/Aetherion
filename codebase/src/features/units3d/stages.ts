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

const CHAR = '#3a342e', RUBBLE = '#8d8477', SOOT = '#57514a', FLAME = '#e0743a', EMBER = '#eab64a', SMOKE = '#77726c';
const hash = (i: number) => { const v = Math.sin(i * 91.7) * 43758.5453; return v - Math.floor(v); };
const dull = (hex: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.5 + 30).toString(16).padStart(2, '0')).join('')}`;
/** Some pieces torn down, the rest scorched and cut to uneven heights. */
const wreck = (parts: Part[], keep: number): Part[] => parts.flatMap((p, i): Part[] => {
  const k = keep + hash(i) * 0.4;
  if ('face' in p) return hash(i + 3) < 0.45 && p.face.some((v) => v[2] > 6) ? [] : [{ ...p, c: dull(p.c), face: p.face.map(([x, y, z]) => [x, y, z * k] as V) }];
  if (hash(i + 7) < 0.18 && p.z > 4) return [];
  return [{ ...p, c: dull(p.c), z: p.z * k, h: p.h * k }];
});
const rubble = (n: number): Part[] => Array.from({ length: n }, (_, i): Part => ({ pts: round(-38 + hash(i + 11) * 76, -26 + hash(i + 29) * 52, 2 + hash(i + 5) * 4, 5), z: 0, h: 2 + hash(i + 2) * 4, c: i % 3 ? RUBBLE : CHAR, top: { s: 0.4 }, bias: 900 }));
const fire = (x: number, y: number): Part[] => [
  { face: [[x - 6, y, 2], [x - 2, y, 20], [x, y, 9], [x + 3, y, 25], [x + 7, y, 2]], c: FLAME, bias: 2000 },
  { face: [[x - 2, y + 0.2, 2], [x, y + 0.2, 13], [x + 4, y + 0.2, 2]], c: EMBER, bias: 2010 },
  ...[0, 1, 2].map((i): Part => ({ pts: round(x + i * 5, y - i * 3, 5 + i * 2.4, 9), z: 30 + i * 12, h: 5 + i, c: SMOKE, top: { s: 0.6 }, bias: 2100 + i * 30, noShadow: true })),
];
const crater = (x: number, y: number, r: number): Part[] => [{ pts: round(x, y, r, 10), z: 0, h: 2.4, c: SOOT, top: { s: 0.66 }, bias: -80 }, { face: round(x, y, r * 0.55, 10).map(([a, b]) => [a, b, 2.6] as V), c: CHAR, bias: -60 }];
/** Bombed, burnt and looted. */
export const pillaged = (parts: Part[]): Part[] => [ground, ...crater(24, 20, 11), ...wreck(parts, 0.3), ...rubble(16), ...fire(-16, 4), ...crater(-30, -18, 8)];
/** Scaffolding round what is being put back up. */
export const repairing = (parts: Part[]): Part[] => [
  ground, ...wreck(parts, 0.62), ...rubble(6),
  ...[-38, -13, 12, 37].flatMap((x): Part[] => [{ face: [[x, 30, 0], [x + 1.4, 30, 0], [x + 1.4, 30, 30], [x, 30, 30]], c: WOOD, bias: 1500 }]),
  ...[12, 24].map((z): Part => ({ face: [[-38, 30.2, z], [38.4, 30.2, z], [38.4, 30.2, z + 2.2], [-38, 30.2, z + 2.2]], c: YELLOW, bias: 1600 })),
  slab(-30, -16, 34, 40, 0, 4, WOOD, 1700), slab(-28, -18, 35, 39, 4, 3, WOOD, 1710), slab(20, 34, 34, 41, 0, 9, YELLOW, 1700),
];

export const building = (parts: Part[]): Part[] => [
  ground,
  ...parts.map((p): Part => ('face' in p ? { ...p, face: p.face.map(([x, y, z]) => [x, y, z * 0.45] as V) } : { ...p, z: p.z * 0.45, h: p.h * 0.45 })),
  slab(34, 37, 20, 23, 0, 52, YELLOW, 30), slab(2, 46, 20.5, 22.5, 52, 2.5, YELLOW, 40), slab(8, 9, 21, 22, 30, 22, DARK, 36), slab(5, 12, 18, 25, 24, 6, DARK, 38),
];
