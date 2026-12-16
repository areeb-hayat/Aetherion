/** Military installations. Water is never drawn: coastal ones are seated on the map's own shore. */
import type { P, Part } from './iso';
import { beam, box, drum, face, FAMILIES, mark, move, on, parked, poly, round, slab } from './models';

const EARTH = '#c3a77f', EARTH2 = '#ae9169', CREAM = '#efe6cd', RED = '#b5482f', STEEL = '#a7b2b8', SLATE = '#8695a0', DARK = '#57524a', BLACK = '#38342e', OLIVE = '#8b8a55', OLIVE2 = '#74744a', CONCRETE = '#c9c3b3', TARMAC = '#6d6a64', WHITE = '#f4f0e4', GLASS = '#7fa6bd', GOLD = '#d9a93f';
const model = (family: number, i: number) => FAMILIES[family].models[i].parts;
const ground = (pts: P[], c: string) => ({ ...mark(pts, 0.2, c), bias: -3000, noShadow: true });
const pad = (x0: number, x1: number, y0: number, y1: number, c = EARTH) => ground(box(x0, x1, y0, y1), c);

const fence = (x0: number, x1: number, y0: number, y1: number): Part[] => {
  const post = (x: number, y: number) => face([[x, y, 0], [x + 1, y, 0], [x + 1, y, 6], [x, y, 6]], DARK);
  const out: Part[] = [];
  for (let x = x0; x <= x1; x += 8) out.push(post(x, y0), post(x, y1));
  for (let y = y0; y <= y1; y += 8) out.push(post(x0, y), post(x1, y));
  for (const [a, b] of [[[x0, y0], [x1, y0]], [[x0, y1], [x1, y1]], [[x0, y0], [x0, y1]], [[x1, y0], [x1, y1]]]) out.push(face([[a[0], a[1], 5], [b[0], b[1], 5], [b[0], b[1], 5.6], [a[0], a[1], 5.6]], DARK));
  return out;
};
const windowRow = (x0: number, x1: number, y: number, z: number, step = 6): Part[] => Array.from({ length: Math.floor((x1 - x0) / step) }, (_, i) => face([[x0 + i * step + 1.5, y, z], [x0 + i * step + 4.5, y, z], [x0 + i * step + 4.5, y, z + 4], [x0 + i * step + 1.5, y, z + 4]], BLACK));
/** A block with a pitched roof, a door and windows. */
const block = (x: number, y: number, w: number, d: number, h: number, wall: string, roof: string): Part[] => [
  slab(x, x + w, y, y + d, 0, h, wall),
  ...on(1, windowRow(x, x + w, y + d + 0.2, h * 0.35), face([[x + w + 0.2, y + d / 2 - 2, 0], [x + w + 0.2, y + d / 2 + 2, 0], [x + w + 0.2, y + d / 2 + 2, h * 0.65], [x + w + 0.2, y + d / 2 - 2, h * 0.65]], DARK)),
  ...on(2, poly(box(x - 1, x + w + 1, y - 1, y + d + 1), h, d * 0.32, roof, { s: 0.96, sy: 0.08 })),
];
/** An arched hangar, built as stacked slabs, with its doors open. */
const hangar = (x: number, y: number, w: number, d: number): Part[] => [
  ...[1, 0.93, 0.8, 0.58].map((k, i): Part => ({ ...slab(x, x + w, y + (d * (1 - k)) / 2, y + d - (d * (1 - k)) / 2, i * 3.6, 3.6, i % 2 ? STEEL : '#99a4aa'), bias: i })),
  ...on(1, face([[x + w + 0.2, y + d * 0.14, 0], [x + w + 0.2, y + d * 0.86, 0], [x + w + 0.2, y + d * 0.86, 9], [x + w + 0.2, y + d * 0.14, 9]], BLACK)),
];
const tower = (x: number, y: number): Part[] => [slab(x, x + 7, y, y + 7, 0, 26, CREAM), ...on(1, poly(box(x - 3, x + 10, y - 3, y + 10), 26, 7, GLASS, { s: 1.14 })), ...on(2, slab(x - 4, x + 11, y - 4, y + 11, 33, 2, DARK), beam([x + 3, y + 3, 35], [x + 3, y + 3, 47], 0.5, BLACK))];
const container = (x: number, y: number, c: string): Part[] => [slab(x, x + 13, y, y + 7, 0, 7, c), ...on(1, [3, 6, 9].map((k) => face([[x + k, y + 7.2, 1], [x + k + 0.8, y + 7.2, 1], [x + k + 0.8, y + 7.2, 6], [x + k, y + 7.2, 6]], DARK)))];
const lorry = (x: number, y: number, c = OLIVE): Part[] => [...[x + 3, x + 14, x + 20].map((w): Part => ({ ...drum(w, y + 8, 2.6, 0, 4, BLACK, 1, 8), bias: 4 })), slab(x, x + 14, y, y + 8, 3, 3, DARK), ...on(1, poly(box(x, x + 13, y, y + 8), 6, 6, c, { s: 1, sy: 0.6 }), slab(x + 15, x + 22, y, y + 8, 3, 9, c)), ...on(2, face([[x + 22.2, y + 1, 8], [x + 22.2, y + 7, 8], [x + 22.2, y + 7, 11], [x + 22.2, y + 1, 11]], GLASS))];
const soldier = (x: number, y: number): Part[] => [slab(x, x + 1.6, y, y + 2.4, 0, 4, OLIVE2), ...on(1, drum(x + 0.8, y + 1.2, 1.3, 4, 2, DARK, 0.6, 6))];

const barracks: Part[] = [
  pad(-52, 52, -38, 38),
  ...block(-46, -30, 40, 13, 10, CREAM, OLIVE), ...block(-46, -10, 40, 13, 10, CREAM, OLIVE), ...block(-46, 10, 40, 13, 10, CREAM, OLIVE),
  ground(box(2, 42, -28, 14), EARTH2),
  ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].flatMap((c) => soldier(10 + c * 6, -20 + r * 7))),
  ...beam([40, -30, 0], [40, -30, 36], 0.7, DARK), face([[40, -30, 36], [52, -30, 34], [40, -30, 28]], RED),
  ...lorry(6, 20), ...lorry(6, 30),
  slab(40, 46, 18, 24, 0, 16, EARTH2), ...on(3, slab(38, 48, 16, 26, 16, 5, OLIVE), slab(37, 49, 15, 27, 23, 2, DARK)),
  ...fence(-52, 52, -38, 40),
];
const navalYard: Part[] = [
  // quay with two dry docks cut toward the water (+y)
  pad(-56, 56, -34, 0, CONCRETE),
  ...[-30, 16].flatMap((x): Part[] => [slab(x - 14, x - 10, -12, 14, 0, 5, CONCRETE), slab(x + 10, x + 14, -12, 14, 0, 5, CONCRETE), slab(x - 14, x + 14, -16, -12, 0, 5, CONCRETE)]),
  ...on(1, move(model(2, 1), { x: -30, y: 4, z: 1, s: 0.36, a: Math.PI / 2 }), move(model(2, 0), { x: 16, y: 2, z: 1, s: 0.34, a: Math.PI / 2 })),
  ...block(-54, -33, 30, 14, 14, STEEL, DARK), ...block(30, -33, 24, 14, 12, CREAM, RED),
  ...on(2, [-12, 4].flatMap((x) => beam([x, -18, 0], [x, -18, 36], 1, GOLD)), slab(-14, 30, -20, -16, 36, 3, GOLD), beam([22, -18, 36], [22, -18, 16], 0.4, BLACK), slab(20, 24, -20, -16, 12, 4, DARK)),
  ...container(-12, -32, RED), ...container(2, -32, OLIVE), ...container(16, -32, SLATE),
];
const silo: Part[] = [
  pad(-46, 46, -36, 36),
  ...[[-20, -10], [18, 12]].flatMap(([x, y], i): Part[] => [
    drum(x, y, 16, 0, 2.5, CONCRETE, 0.95, 14), ...on(1, drum(x, y, 9, 2.5, 1, BLACK, 1, 14)),
    // the lid slid back along its rails
    ...on(2, slab(x - 30 + 6, x - 9, y - 9, y + 9, 2.5, 4, STEEL), mark(box(x - 24, x - 9, y - 8.4, y - 7.4), 6.6, GOLD), mark(box(x - 24, x - 9, y + 7.4, y + 8.4), 6.6, GOLD)),
    ...(i ? on(3, drum(x, y, 4.6, 3, 12, WHITE, 1, 12), drum(x, y, 4.7, 13, 2, BLACK, 1, 12), drum(x, y, 4.6, 15, 9, RED, 0.12, 12)) : []),
  ]),
  ...block(16, -32, 20, 13, 8, CONCRETE, DARK), ...lorry(-38, 22, OLIVE),
  ...beam([40, -30, 0], [40, -30, 30], 0.6, DARK), ...fence(-46, 46, -36, 36),
];
const launcher = (x: number, y: number): Part[] => [
  ...[-9, 1, 11].map((w): Part => ({ ...drum(x + w, y + 7, 3, 0, 4, BLACK, 1, 8), bias: 2 })), slab(x - 14, x + 16, y - 6, y + 6, 4, 4, OLIVE2),
  ...on(1, slab(x + 9, x + 17, y - 6, y + 6, 8, 8, OLIVE), ...[-3.4, 3.4].flatMap((v) => beam([x - 12, y + v, 12], [x + 6, y + v, 26], 2.8, OLIVE))),
  ...on(2, ...[-3.4, 3.4].map((v) => face([[x + 6.2, y + v - 2.4, 23.8], [x + 6.2, y + v + 2.4, 23.8], [x + 6.2, y + v + 2.4, 28.4], [x + 6.2, y + v - 2.4, 28.4]], CREAM))),
];
const berm = (x: number, y: number, r: number): Part[] => Array.from({ length: 12 }, (_, i) => i).filter((i) => i !== 1 && i !== 2).map((i) => { const a = (i / 12) * Math.PI * 2; return drum(x + Math.cos(a) * r, y + Math.sin(a) * r, 5, 0, 4, EARTH2, 0.4, 6); });
const sam: Part[] = [
  pad(-50, 50, -38, 38),
  ...[[-24, -16], [-24, 18], [22, 20]].flatMap(([x, y]) => [...berm(x, y, 20), ...on(1, launcher(x, y))]),
  // the fire-control radar: a flat array on its own truck, and the command van
  ...on(2, slab(14, 36, -24, -12, 3, 6, OLIVE2), face([[34, -28, 9], [34, -8, 9], [28, -8, 30], [28, -28, 30]], STEEL), face([[33.4, -26, 12], [33.4, -10, 12], [29, -10, 27], [29, -26, 27]], SLATE, 1)),
  ...container(0, -6, OLIVE),
];
const radar: Part[] = [
  pad(-42, 42, -34, 34),
  // lattice tower carrying a rotating antenna
  ...[[-22, -10], [-6, -10], [-22, 6], [-6, 6]].flatMap(([x, y]) => beam([x, y, 0], [-14 + (x + 14) * 0.45, -2 + (y + 2) * 0.45, 34], 0.8, DARK)),
  ...on(1, slab(-20, -8, -8, 4, 16, 1.5, DARK), slab(-20, -8, -8, 4, 34, 2.5, STEEL)),
  ...on(2, beam([-14, -2, 36], [-14, -2, 42], 1.4, DARK), face([[-14, -20, 40], [-14, 16, 40], [-10, 16, 56], [-10, -20, 56]], STEEL), ...[-12, -4, 4].map((y) => face([[-13.6, y, 41], [-13.6, y + 1, 41], [-10, y + 1, 55], [-10, y, 55]], SLATE, 1)), beam([-12, -2, 48], [-2, -2, 46], 0.6, BLACK)),
  // the long-range set under its dome
  ...block(12, 0, 24, 18, 9, CONCRETE, DARK),
  ...on(3, drum(24, -20, 10, 0, 6, CONCRETE, 1, 14), drum(24, -20, 10, 6, 8, WHITE, 1.16, 14), drum(24, -20, 11.6, 14, 7, WHITE, 0.86, 14), drum(24, -20, 10, 21, 6, WHITE, 0.3, 14)),
  ...fence(-42, 42, -34, 34),
];
const depot: Part[] = [
  pad(-50, 50, -36, 36),
  ...hangar(-46, -32, 34, 24), ...hangar(-4, -32, 34, 24),
  ...[[-44, 2], [-28, 2], [-12, 2], [-44, 12], [-28, 12]].flatMap(([x, y], i) => container(x, y, [OLIVE, SLATE, OLIVE2, RED, OLIVE][i])),
  ...[6, 14, 22].flatMap((x) => [10, 18].flatMap((y) => [drum(x, y, 3, 0, 7, OLIVE2, 1, 10), { ...drum(x, y, 3.1, 4.6, 1, BLACK, 1, 10), bias: 3 }])),
  ...lorry(-20, 24), ...lorry(12, 26), ...fence(-50, 50, -36, 36),
];
const airfield: Part[] = [
  pad(-64, 64, -40, 36, EARTH),
  ground(box(-64, 64, 12, 30), TARMAC), ground(box(-40, 44, -6, 6), '#8c887f'), ground(box(-24, -16, 6, 12), '#8c887f'), ground(box(26, 34, 6, 12), '#8c887f'),
  ...Array.from({ length: 8 }, (_, i) => ({ ...mark(box(-44 + i * 12, -37 + i * 12, 20.4, 21.6), 0.4, WHITE), bias: -2900, noShadow: true })),
  ...[-60, 54].flatMap((x) => [14, 18, 22, 26].map((y) => ({ ...mark(box(x, x + 7, y, y + 1.6), 0.4, WHITE), bias: -2900, noShadow: true }))),
  ...hangar(-58, -36, 26, 24), ...hangar(-26, -36, 26, 24), ...tower(14, -32),
  ...parked(4, 0, 0.5, 0, 0.26), ...parked(22, 0, 0.5, 0, 0.26), ...parked(40, 0, 0.5, 0, 0.26),
  drum(34, -24, 7, 0, 9, CREAM, 1, 12), drum(50, -24, 7, 0, 9, CREAM, 1, 12),
  ...lorry(-4, -18, SLATE),
];
const fort: Part[] = [
  ground(round(0, 0, 52, 14), EARTH),
  // star trace: a bastion at every corner of the wall
  ...([[-30, -24, 60, 6], [-30, -24, 6, 48], [24, -24, 6, 48], [-30, 18, 22, 6], [8, 18, 22, 6]] as const).map(([x, y, w, d]) => slab(x, x + w, y, y + d, 0, 11, CONCRETE)),
  ...([[-30, -24, -1, -1], [30, -24, 1, -1], [-30, 24, -1, 1], [30, 24, 1, 1]] as const).flatMap(([x, y, sx, sy]): Part[] => {
    const pts: P[] = [[x - sx * 8, y], [x, y - sy * 8], [x + sx * 12, y + sy * 12]];
    return [poly(sx * sy > 0 ? pts : [...pts].reverse(), 0, 13, '#b3ad9d'), ...on(2, drum(x, y, 4, 13, 3, DARK, 0.7, 8), beam([x, y, 15], [x + sx * 9, y + sy * 9, 16], 0.9, BLACK))];
  }),
  ...on(1, Array.from({ length: 9 }, (_, i) => slab(-24 + i * 6, -21 + i * 6, -24, -18, 11, 3, CONCRETE))),
  ...on(3, drum(-4, -2, 13, 0, 10, CONCRETE, 0.72, 10), drum(-4, -2, 7, 10, 4, DARK, 0.6, 10), beam([0, -2, 13], [22, -2, 14], 1.3, BLACK)),
  ...block(6, 2, 14, 10, 8, CREAM, RED),
  ...beam([-18, 8, 0], [-18, 8, 30], 0.6, DARK), face([[-18, 8, 30], [-7, 8, 28], [-18, 8, 23]], RED),
];

export const SITES = { barracks, navalYard, silo, sam, radar, depot, airfield, fort };
