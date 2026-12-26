/** The rest of the order of battle: bombers, drones, support aircraft, helicopters,
 *  vehicles, infantry, ships, submarines, munitions, space, and what comes next. */
import type { P, Part, V } from './iso';
import { beam, box, both, drum, face, FAMILIES, mark, move, on, poly, round, slab } from './models';

const OLIVE = '#8b8a55', OLIVE2 = '#74744a', SAND = '#b9a675', SAND2 = '#a39162', SLATE = '#8695a0', SLATE2 = '#6f7d88', HULL = '#7d8a93', DECK = '#6f767b', TRACK = '#4b453c', DARK = '#57524a', BLACK = '#38342e', RED = '#b5482f', CREAM = '#e9dfc4', GLASS = '#5c86a8', STEEL = '#a7b2b8', STEEL2 = '#939fa6', WHITE = '#f4f0e4', GOLD = '#d9a93f', STEALTH = '#66645f', STEALTH2 = '#57554f', NAVY = '#4f6377', LASER = '#e0624a', PLASMA = '#79c7d9';
const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [x, -y] as P).reverse();
/** A whole outline from its starboard half, nose first. */
const sym = (half: P[]): P[] => [...mirror(half), ...half];
const dot = (x: number, y: number, z: number, r: number, c: string): Part => mark(round(x, y, r, 10), z, c);
const star = (x: number, y: number, z: number): Part[] => [dot(x, y, z, 3.4, RED), dot(x, y, z + 0.1, 1.4, CREAM)];

/* ---- aircraft ------------------------------------------------------------- */

/** A fuselage along x: belly under the wings, spine above, pointed nose. */
const body = (tail: number, nose: number, w: number, c: string, under = c, z = 15): Part[] => [
  ...on(0, poly(sym([[nose, 0.4], [nose - 9, w * 0.7], [nose - 20, w], [tail + 14, w], [tail, w * 0.45]]), z - 3, 3.4, under)),
  ...on(2, poly(sym([[nose - 2, 0.4], [nose - 11, w * 0.65], [nose - 20, w * 0.92], [tail + 14, w * 0.92], [tail + 2, w * 0.4]]), z + 0.4, w * 0.7, c, { s: 0.94, sy: 0.55 })),
];
const canopy = (x: number, w: number, z: number, c = GLASS): Part[] => on(4, poly(sym([[x + 7, 0.3], [x, w], [x - 8, w]]), z, 3, c, { s: 0.55 }));
const wing = (root0: number, root1: number, tip0: number, tip1: number, y0: number, y1: number, z: number, c: string): Part[] => on(1, both([[root0, y0], [tip0, y1], [tip1, y1], [root1, y0]], z, 1.6, c));
const vfin = (x: number, chord: number, y: number, z: number, h: number, sweep: number, c: string, cant = 0): Part[] => on(y + cant > 0 ? 6 : 5, face([[x, y, z], [x + chord, y, z], [x + chord - sweep, y + cant, z + h], [x + chord - sweep - chord * 0.45, y + cant, z + h]], c));
/** An engine slung under each wing. */
const pod = (x: number, y: number, z: number, r = 2.6, c = STEEL2): Part[] => [-y, y].flatMap((v) => on(0, beam([x - 8, v, z], [x + 7, v, z], r, c), face([[x + 7.2, v - r + 0.6, z - r + 0.6], [x + 7.2, v + r - 0.6, z - r + 0.6], [x + 7.2, v + r - 0.6, z + r - 0.6], [x + 7.2, v - r + 0.6, z + r - 0.6]], BLACK, 3)));
/** A propeller: hub and three blades. */
const prop = (x: number, y: number, z: number, r = 7): Part[] => on(3, [0, 2.09, 4.19].map((a) => face([[x, y, z], [x + 0.4, y + Math.cos(a) * r - 0.8, z + Math.sin(a) * r], [x + 0.4, y + Math.cos(a) * r + 0.8, z + Math.sin(a) * r]], BLACK)), face(Array.from({ length: 8 }, (_, i): V => [x + 0.8, y + Math.cos(i * 0.785) * 1.3, z + Math.sin(i * 0.785) * 1.3]), GOLD, 2));

const propBomber: Part[] = [
  ...body(-46, 48, 5.5, STEEL), ...wing(16, -4, 4, -6, 4, 48, 17, STEEL), ...wing(-32, -44, -38, -45, 2, 18, 18, STEEL),
  ...[16, 31].flatMap((y) => [-y, y].flatMap((v) => [...on(0, beam([0, v, 16], [17, v, 16], 2.4, STEEL2)), ...prop(18, v, 16)])),
  ...canopy(38, 3, 20), ...on(4, dot(-2, 0, 21, 2.6, GLASS), dot(-26, 0, 21, 2, GLASS), star(-2, 30, 18.8), star(-2, -30, 18.8)),
  ...vfin(-44, 18, 0, 19, 22, 10, STEEL),
];
const heavyBomber: Part[] = [
  ...body(-56, 58, 5, OLIVE, OLIVE2), ...wing(18, -2, -20, -28, 4, 58, 18, OLIVE), ...wing(-42, -52, -54, -58, 3, 24, 18, OLIVE),
  ...pod(10, 17, 13), ...pod(5, 23, 13), ...pod(-4, 36, 13.5), ...pod(-9, 42, 13.5),
  ...canopy(48, 3, 20), ...on(4, star(-16, 34, 19.8), star(-16, -34, 19.8), mark(box(-20, 30, -0.5, 0.5), 21.6, OLIVE2)),
  ...vfin(-54, 17, 0, 19, 24, 13, OLIVE),
];
const swingBomber: Part[] = [
  ...body(-48, 58, 6, WHITE, STEEL),
  ...on(1, both([[30, 5], [4, 16], [-30, 14], [-32, 5]], 16.6, 2, WHITE), both([[2, 15], [-30, 44], [-37, 44], [-22, 14]], 16.8, 1.6, STEEL), both([[-34, 5], [-48, 20], [-53, 20], [-48, 4]], 17, 1.6, WHITE)),
  ...pod(-22, 9, 12.5, 3.4, SLATE), ...canopy(46, 3.4, 20.5, SLATE2), ...on(4, star(-24, 26, 18.6), star(-24, -26, 18.6)),
  ...vfin(-46, 18, 0, 19, 19, 14, WHITE),
];
const flyingWing: Part[] = [
  ...on(1, poly(sym([[30, 0.2], [-14, 56], [-22, 54], [-15, 34], [-27, 20], [-19, 10], [-28, 0.2]]), 14, 2.6, STEALTH2)),
  ...on(2, poly(sym([[30, 0.2], [8, 14], [-14, 16], [-24, 0.2]]), 16.6, 5, STEALTH, { s: 0.7 })),
  ...on(3, poly(sym([[20, 0.2], [13, 7], [6, 6]]), 21.6, 2, BLACK, { s: 0.6 }), mark(box(-6, 2, 8, 12), 21.7, BLACK), mark(box(-6, 2, -12, -8), 21.7, BLACK)),
];
const futureBomber: Part[] = [
  ...on(1, poly(sym([[34, 0.2], [-10, 50], [-18, 50], [-16, 30], [-28, 0.2]]), 14, 2.4, '#4b4f55')),
  ...on(2, poly(sym([[34, 0.2], [6, 13], [-18, 12], [-26, 0.2]]), 16.4, 4.4, '#5b6068', { s: 0.68 })),
  ...on(3, poly(sym([[22, 0.2], [14, 5], [8, 4]]), 20.8, 1.6, GOLD, { s: 0.6 }), mark(box(-20, -16, -9, 9), 20.9, PLASMA)),
];
const attackJet: Part[] = [
  ...body(-42, 44, 5, OLIVE, OLIVE2), ...wing(10, -10, 6, -6, 4, 40, 16, OLIVE), ...on(1, both([[-30, 3], [-32, 18], [-40, 18], [-40, 3]], 18, 1.6, OLIVE)),
  ...on(3, both(box(-28, -10, 5.5, 11.5), 20, 6, OLIVE2), [-8.5, 8.5].map((y) => dot(-9, y, 26.1, 2.2, BLACK))),
  ...[14, 24, 33].flatMap((y) => [-y, y].flatMap((v) => on(0, beam([-6, v, 13], [9, v, 13], 1.1, WHITE)))),
  ...canopy(34, 3, 19.5), ...on(4, beam([44, 0, 14], [52, 0, 14], 0.9, DARK)),
  ...vfin(-42, 11, -18, 18, 13, 5, OLIVE), ...vfin(-42, 11, 18, 18, 13, 5, OLIVE),
];
const sixthGen: Part[] = [
  ...on(1, poly(sym([[54, 0.2], [20, 9], [-18, 36], [-25, 36], [-22, 16], [-38, 10], [-34, 0.2]]), 15, 2.2, '#4b4f55')),
  ...on(2, poly(sym([[50, 0.2], [18, 6], [-24, 8], [-33, 0.2]]), 17.2, 3.6, '#5b6068', { s: 0.7 })),
  ...canopy(24, 3, 20.8, GOLD), ...on(5, mark(box(-33, -29, -7, 7), 21, PLASMA), dot(-12, 20, 17.4, 2.6, SLATE), dot(-12, -20, 17.4, 2.6, SLATE)),
];

/* drones */
const maleDrone: Part[] = [
  ...body(-32, 34, 3.4, STEEL, STEEL2), ...wing(6, -2, 2, -3, 3, 52, 17, STEEL),
  ...on(3, drum(26, 0, 4, 17, 2.5, STEEL, 0.6, 10), drum(22, 0, 2.4, 9, 3, BLACK, 0.8, 8)),
  ...[13, 22].flatMap((y) => [-y, y].flatMap((v) => on(0, beam([-4, v, 13], [8, v, 13], 0.9, WHITE)))),
  ...vfin(-32, 7, 0, 17, 10, 6, STEEL, 9), ...vfin(-32, 7, 0, 17, 10, 6, STEEL, -9), ...prop(-33.5, 0, 17, 8),
];
const wingman: Part[] = [
  ...body(-30, 36, 4.4, SLATE, SLATE2), ...wing(8, -14, -12, -20, 4, 26, 16.6, SLATE),
  ...on(3, mark(box(20, 26, -2, 2), 20.4, PLASMA), face([[14, 4.6, 13], [6, 4.6, 13], [6, 4.6, 16], [14, 4.6, 16]], BLACK)),
  ...vfin(-28, 9, -4, 18, 10, 7, SLATE, -5), ...vfin(-28, 9, 4, 18, 10, 7, SLATE, 5),
];
const kamikaze: Part[] = [
  ...on(1, poly(sym([[12, 0.2], [-20, 24], [-26, 24], [-24, 0.2]]), 15, 1.6, CREAM)), ...on(2, beam([-24, 0, 18], [20, 0, 18], 2.4, SAND)),
  ...on(3, beam([20, 0, 18], [25, 0, 18], 1.4, DARK), face([[-26, -23, 15], [-19, -23, 15], [-24, -23, 23]], SAND), face([[-26, 23, 15], [-19, 23, 15], [-24, 23, 23]], SAND)), ...prop(-26, 0, 18, 6),
];
const quad = (x: number, y: number, z: number, k: number): Part[] => [
  ...on(1, beam([x - 9 * k, y - 9 * k, z], [x + 9 * k, y + 9 * k, z], 0.8 * k, DARK), beam([x - 9 * k, y + 9 * k, z], [x + 9 * k, y - 9 * k, z], 0.8 * k, DARK)),
  ...on(2, slab(x - 3 * k, x + 3 * k, y - 3 * k, y + 3 * k, z - 1, 3 * k, SLATE2), [[-9, -9], [9, -9], [-9, 9], [9, 9]].flatMap(([a, b]) => [drum(x + a * k, y + b * k, 1.4 * k, z, 2 * k, BLACK, 1, 8), dot(x + a * k, y + b * k, z + 2.4 * k, 5 * k, '#cfd6da')])),
  ...on(3, drum(x + 3 * k, y, 1.4 * k, z - 3, 2, BLACK, 0.8, 8)),
];
const swarm: Part[] = [[-26, -14, 22], [-4, -24, 26], [18, -10, 20], [-18, 10, 28], [6, 6, 24], [28, 16, 26], [-4, 24, 18]].flatMap(([x, y, z]) => quad(x, y, z, 0.62));

/* support aircraft */
const transport: Part[] = [
  ...body(-46, 46, 8, OLIVE, OLIVE2, 13), ...wing(12, -6, 5, -5, 4, 52, 20, OLIVE), ...on(1, both([[-34, 3], [-37, 22], [-45, 22], [-46, 3]], 21, 1.6, OLIVE)),
  ...[16, 30].flatMap((y) => [-y, y].flatMap((v) => [...on(2, beam([2, v, 20], [15, v, 20], 2.2, DARK)), ...prop(16, v, 20)])),
  ...canopy(36, 4, 19.5), ...vfin(-46, 16, 0, 20, 21, 9, OLIVE),
];
const airlifter: Part[] = [
  ...body(-50, 50, 8.5, SLATE, SLATE2, 13), ...wing(16, -4, -10, -18, 5, 54, 20.6, SLATE),
  ...pod(8, 18, 16, 3), ...pod(-1, 33, 16.5, 3), ...canopy(40, 4.4, 20),
  ...vfin(-50, 16, 0, 20, 24, 14, SLATE), ...on(7, both([[-52, 0], [-62, 20], [-67, 20], [-62, 0]], 44, 1.6, SLATE)),
];
const tanker: Part[] = [
  ...body(-48, 52, 5.5, STEEL, STEEL2), ...wing(14, -4, -18, -26, 4, 50, 16.6, STEEL), ...wing(-34, -44, -44, -49, 2, 20, 18, STEEL),
  ...pod(6, 17, 11, 3), ...pod(-6, 31, 11.5, 3), ...canopy(42, 3.2, 20),
  ...on(0, beam([-44, 0, 13], [-70, 0, 4], 0.8, GOLD), face([[-68, -6, 6], [-72, 0, 4], [-68, 6, 6]], GOLD)),
  ...vfin(-46, 15, 0, 19, 20, 11, STEEL),
];
const awacs: Part[] = [
  ...body(-46, 50, 5.5, WHITE, STEEL), ...wing(14, -4, -14, -22, 4, 46, 16.6, STEEL), ...wing(-34, -43, -42, -47, 2, 19, 18, STEEL),
  ...pod(5, 16, 11, 3), ...pod(-4, 28, 11.5, 3), ...canopy(40, 3.2, 20),
  ...on(5, beam([-14, -3, 19], [-16, -3, 30], 0.9, DARK), beam([-14, 3, 19], [-16, 3, 30], 0.9, DARK)),
  ...on(8, drum(-16, 0, 17, 30, 3.5, DARK, 0.94, 20), mark(box(-31, -1, -3, 3), 33.7, WHITE)), ...vfin(-45, 15, 0, 19, 19, 11, WHITE),
];

/* helicopters */
const rotor = (x: number, y: number, z: number, r: number): Part[] => on(8, drum(x, y, 2, z - 3, 3, DARK, 1, 8), [0.5, 2.07, 3.64, 5.21].map((a) => face([[x, y - 1, z], [x + Math.cos(a) * r, y + Math.sin(a) * r - 1, z], [x + Math.cos(a) * r, y + Math.sin(a) * r + 1, z], [x, y + 1, z]], BLACK)));
const skid = (y: number): Part[] => [beam([-8, y, 2], [18, y, 2], 0.8, DARK), beam([-2, y, 2], [0, y * 0.5, 9], 0.6, DARK), beam([12, y, 2], [10, y * 0.5, 9], 0.6, DARK)].flat();
const tailBoom = (c: string): Part[] => [...on(1, beam([-12, 0, 16], [-46, 0, 18], 2, c)), ...on(3, face([[-44, 0, 17], [-37, 0, 18], [-46, 0, 32], [-51, 0, 32]], c), face(round(-47, 26, 7, 10).map(([x, z]): V => [x, 2.6, z]), '#cfd6da'), face([[-48, 2.8, 20], [-46, 2.8, 20], [-46, 2.8, 32], [-48, 2.8, 32]], BLACK, 2))];
const attackHeli: Part[] = [
  ...tailBoom(OLIVE2), ...on(0, skid(-7)), ...on(2, poly(sym([[30, 1], [22, 4], [-12, 6], [-16, 3]]), 10, 9, OLIVE, { s: 0.92 })),
  ...on(3, poly(box(10, 22, -3.6, 3.6), 19, 5, GLASS, { s: 0.6 }), poly(box(-2, 10, -3.8, 3.8), 19, 7, GLASS, { s: 0.66 }), both(box(-8, 0, 5, 16), 12, 1.6, OLIVE), both(box(-10, 3, 11, 16), 8, 4, DARK), slab(-10, 4, -4, 4, 19, 5, OLIVE2), beam([26, 0, 9], [38, 0, 9], 0.9, BLACK)),
  ...rotor(-2, 0, 30, 34), ...on(6, skid(7)),
];
const utilityHeli: Part[] = [
  ...tailBoom(SAND2), ...on(2, poly(sym([[28, 2], [20, 8], [-14, 9], [-18, 4]]), 7, 13, SAND, { s: 0.9 })),
  ...on(3, face([[22, 8, 13], [12, 8.8, 13], [12, 8.4, 19], [20, 7.6, 18]], GLASS), face([[8, 9, 9], [-6, 9, 9], [-6, 8.6, 19], [8, 8.6, 19]], BLACK), slab(-12, 8, -5, 5, 20, 4, SAND2)),
  ...[-11, 11].flatMap((y) => on(y > 0 ? 6 : 0, drum(14, y, 3, 0, 5, BLACK, 1, 8), beam([14, y, 4], [12, y * 0.6, 10], 0.6, DARK))), ...rotor(-2, 0, 30, 34),
];
const tandemHeli: Part[] = [
  ...on(2, poly(sym([[38, 3], [30, 9], [-30, 9], [-38, 5]]), 6, 14, OLIVE, { s: 0.92 })),
  ...on(3, face([[36, 6, 13], [27, 9.2, 13], [27, 8.6, 19], [33, 6, 19]], GLASS), Array.from({ length: 4 }, (_, i) => face([[14 - i * 9, 9.2, 13], [18 - i * 9, 9.2, 13], [18 - i * 9, 9, 17], [14 - i * 9, 9, 17]], BLACK)), slab(22, 32, -4, 4, 20, 6, OLIVE2), poly(box(-36, -22, -4, 4), 20, 14, OLIVE2, { s: 0.7 })),
  ...on(0, [-24, 0, 24].map((x) => drum(x, -10, 3, 0, 5, BLACK, 1, 8))), ...rotor(27, 0, 30, 30), ...rotor(-30, 0, 39, 30), ...on(6, [-24, 24].map((x) => drum(x, 11, 3, 0, 5, BLACK, 1, 8))),
];
const tiltrotor: Part[] = [
  ...body(-40, 42, 6.5, SLATE, SLATE2, 13), ...wing(10, -4, 8, -4, 4, 34, 20, SLATE), ...on(1, slab(-40, -31, -14, 14, 18, 1.6, SLATE)),
  ...[-35, 35].flatMap((y) => [...on(2, beam([0, y, 21], [2, y, 33], 3.6, SLATE2)), ...rotor(2.4, y, 37, 22)]),
  ...canopy(32, 4, 19), ...vfin(-40, 10, -14, 18, 13, 5, SLATE), ...vfin(-40, 10, 14, 18, 13, 5, SLATE),
];

/* ---- vehicles ------------------------------------------------------------- */

const wheel = (x: number, y: number, r: number): Part[] => [face(Array.from({ length: 12 }, (_, i): V => [x + Math.cos(i * 0.524) * r, y, r + Math.sin(i * 0.524) * r]), BLACK), face(Array.from({ length: 8 }, (_, i): V => [x + Math.cos(i * 0.785) * r * 0.45, y + 0.2, r + Math.sin(i * 0.785) * r * 0.45]), '#8a8172', 2)];
const axles = (xs: number[], half: number, r = 6): Part[] => [...on(0, xs.map((x) => wheel(x, -half, r)).flat()), ...on(7, xs.map((x) => wheel(x, half + 1, r)).flat())];
const tracked = (len: number, half: number): Part[] => [-1, 1].flatMap((s) => on(s > 0 ? 6 : 0, poly(box(-len, len, s * half - 4, s * half + 5), 0, 9, TRACK), Array.from({ length: 6 }, (_, i) => face(round(-len + 7 + (i * (2 * len - 14)) / 5, 4.4, 3.4, 9).map(([x, z]): V => [x, s * (half + 6), z]), '#8a8172', 4)), slab(-len - 1, len + 1, s * half - 4.5, s * half + 5.5, 9.4, 1.4, DARK)));
const slit = (x: number, y0: number, y1: number, z: number): Part => face([[x, y0, z], [x, y1, z], [x, y1, z + 3], [x, y0, z + 3]], BLACK, 2);
const side = (x0: number, x1: number, y: number, z0: number, z1: number, c: string): Part => face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], c, 2);
const mg = (x: number, z: number, c = DARK): Part[] => [drum(x, 0, 2.6, z, 2.5, c, 0.9, 8), ...beam([x, 0, z + 3.4], [x + 14, 0, z + 3.4], 0.7, BLACK)];

const ifv: Part[] = [
  ...tracked(34, 13), ...on(2, poly(sym([[40, 7], [30, 13], [-34, 13]]), 9, 10, SAND, { s: 0.94 })),
  ...on(3, slit(38.6, -5, 5, 12), side(-28, -10, 13.2, 12, 17, SAND2), slab(-34, -33, -6, 6, 10, 8, SAND2)), ...on(4, poly(box(-10, 12, -8, 8), 19, 7, SAND, { s: 0.82 })),
  ...on(5, beam([12, 0, 23], [40, 0, 23], 1.1, DARK), [-6, 6].flatMap((y) => beam([-6, y, 27], [6, y, 27], 1.7, SAND2)), slab(-4, -3.4, -3, -2.4, 26, 10, BLACK)),
];
const apc8: Part[] = [
  ...axles([-26, -10, 8, 24], 13), ...on(2, poly(sym([[40, 6], [30, 12], [-36, 12]]), 7, 12, OLIVE, { s: 0.9 })),
  ...on(3, slit(37.4, -5, 5, 13), [-24, -12, 0, 12].map((x) => side(x, x + 6, 11.6, 14, 17, BLACK))), ...on(4, drum(6, 0, 6, 19, 3, OLIVE2, 0.85, 10)), ...on(5, mg(6, 22)),
];
const mrap: Part[] = [
  ...axles([-20, 20], 12, 7.5), ...on(2, poly(sym([[34, 8], [16, 11], [-28, 11]]), 8, 7, SAND, { s: 0.96 }), poly(box(-28, 14, -11, 11), 15, 12, SAND, { s: 0.88 })),
  ...on(3, slit(13.6, -8, -1, 20), slit(13.6, 1, 8, 20), side(-20, -12, 10.4, 19, 23, BLACK), side(-6, 4, 10.4, 19, 23, BLACK)), ...on(4, drum(-8, 0, 5, 27, 3, SAND2, 0.9, 10)), ...on(5, mg(-8, 30)),
];
const jeep: Part[] = [
  ...axles([-16, 18], 10, 6), ...on(2, slab(-24, 28, -9, 9, 6, 6, OLIVE)), ...on(3, slab(14, 28, -8, 8, 12, 3, OLIVE2), slab(-24, -10, -9, 9, 12, 4, OLIVE2)),
  ...on(4, face([[10, -9, 12], [10, 9, 12], [7, 9, 21], [7, -9, 21]], GLASS), beam([-8, -8, 12], [-8, -8, 22], 0.7, DARK), beam([-8, 8, 12], [-8, 8, 22], 0.7, DARK), beam([-8, -8, 22], [-8, 8, 22], 0.7, DARK)), ...on(5, mg(-8, 23)),
];
const cab = (c: string): Part[] => [...on(2, poly(box(18, 34, -10, 10), 9, 15, c, { s: 0.9, dx: -1 })), ...on(3, slit(33.6, -7.5, -0.5, 17), slit(33.6, 0.5, 7.5, 17), side(22, 30, 9.8, 17, 21, BLACK))];
const chassis = (): Part[] => [...axles([-28, -14, 24], 11, 6), ...on(1, slab(-38, 36, -8, 8, 6, 4, DARK))];
const cargoTruck: Part[] = [...chassis(), ...cab(OLIVE), ...on(2, slab(-38, 14, -11, 11, 10, 4, OLIVE2)), ...on(3, poly(box(-37, 13, -10.5, 10.5), 14, 14, SAND2, { s: 1, sy: 0.6 }), [-28, -16, -4, 8].map((x) => side(x, x + 1.2, 10.7, 14, 23, DARK)))];
const fuelTruck: Part[] = [...chassis(), ...cab(SAND), ...on(3, beam([-37, 0, 19], [13, 0, 19], 9, SAND2), [-26, -6].flatMap((x) => beam([x, 0, 19], [x + 2, 0, 19], 9.6, DARK)), drum(-16, 0, 2.4, 28, 2, BLACK, 1, 8), side(-20, -8, 9.4, 15, 21, RED))];
const dozer: Part[] = [...tracked(26, 12), ...on(2, slab(-24, 18, -11, 11, 9, 8, GOLD)), ...on(3, slab(-18, -2, -8, 8, 17, 13, GOLD), slit(-1.8, -6, 6, 22), beam([10, 6, 17], [10, 6, 30], 1.2, BLACK)), ...on(8, poly(box(34, 39, -23, 23), 0, 16, STEEL2), beam([20, -18, 7], [34, -18, 7], 1.6, DARK), beam([20, 18, 7], [34, 18, 7], 1.6, DARK))];
const bridgeLayer: Part[] = [...tracked(36, 14), ...on(2, slab(-34, 32, -13, 13, 9, 7, OLIVE)), ...on(4, [-9, 4].map((y) => slab(-48, 52, y, y + 5, 22, 3, STEEL2)), Array.from({ length: 9 }, (_, i) => slab(-46 + i * 11, -43 + i * 11, -4, 4, 22.4, 1.6, DARK))), ...on(3, beam([-10, 0, 16], [6, 0, 22], 2.4, DARK), slit(32.6, -8, 8, 11))];
const command: Part[] = [...chassis(), ...cab(OLIVE), ...on(2, slab(-38, 14, -11, 11, 10, 18, OLIVE2)), ...on(3, side(-30, -22, 11.2, 18, 23, BLACK), side(-10, -4, 11.2, 12, 24, DARK)), ...on(4, [-32, -10, 8].flatMap((x) => beam([x, -6, 28], [x - 2, -6, 48], 0.6, BLACK)), drum(-20, 3, 7, 28, 2.5, WHITE, 0.6, 14))];

/* missiles and air defence */
const mlrs: Part[] = [...chassis(), ...cab(SAND), ...on(2, beam([-30, 0, 11], [-14, 0, 22], 2, DARK)), ...on(4, poly(box(-36, 8, -10, 10), 19, 13, SAND2)), ...on(5, [0, 1].flatMap((r) => [-6, 0, 6].map((y) => face(round(y, 22.5 + r * 6, 2.3, 8).map(([a, z]): V => [8.2, a, z]), BLACK, 3))))];
const spaag: Part[] = [...tracked(34, 14), ...on(2, slab(-32, 32, -13, 13, 9, 8, OLIVE)), ...on(4, poly(box(-18, 12, -9, 9), 17, 11, OLIVE2, { s: 0.86 })), ...on(5, [-13, 13].flatMap((y) => [slab(-8, 8, y - 3, y + 3, 19, 7, OLIVE), ...beam([8, y, 23], [40, y, 28], 1, BLACK)])), ...on(6, beam([-14, 0, 28], [-14, 0, 36], 1, DARK), face([[-14, -9, 34], [-14, 9, 34], [-17, 9, 42], [-17, -9, 42]], STEEL), dot(10, 0, 28.2, 4, STEEL))];
const longSam: Part[] = [...axles([-30, -16, 8, 28], 11, 6), ...on(1, slab(-40, 36, -8, 8, 6, 5, DARK)), ...cab(OLIVE), ...on(4, [-30, -18].flatMap((x) => [-5.5, 5.5].map((y) => drum(x, y, 4.6, 11, 40, x < -20 ? OLIVE2 : OLIVE, 1, 10)))), ...on(5, [-30, -18].flatMap((x) => [-5.5, 5.5].map((y) => drum(x, y, 4.8, 51, 2, BLACK, 1, 10))))];
const ballistic: Part[] = [...axles([-42, -30, -16, 16, 32], 11, 6), ...on(1, slab(-52, 42, -8, 8, 6, 5, SLATE2)), ...on(2, poly(box(26, 46, -10, 10), 11, 12, SLATE, { s: 0.92 })), ...on(3, slit(45.6, -7, 7, 16)), ...on(4, beam([-48, 0, 30], [32, 0, 30], 6, OLIVE), beam([32, 0, 30], [44, 0, 30], 3.6, CREAM), beam([44, 0, 30], [50, 0, 30], 1.6, RED)), ...on(5, [-34, -8, 18].flatMap((x) => beam([x, 0, 30], [x + 2.5, 0, 30], 6.4, DARK)), face([[-48, 0, 36], [-38, 0, 36], [-46, 0, 45]], OLIVE2))];
const coastal: Part[] = [...chassis(), ...cab(SLATE), ...on(2, beam([-10, 0, 10], [-4, 0, 22], 1.8, DARK)), ...[-6, 6].flatMap((y) => on(y > 0 ? 4 : 3, beam([-36, y, 17], [8, y, 30], 5, NAVY), beam([8, y, 30], [11, y, 31], 4, CREAM)))];
const radarTruck = (dish: string): Part[] => [...chassis(), ...cab(OLIVE), ...on(2, slab(-36, 12, -10, 10, 10, 9, OLIVE2)), ...on(4, beam([-20, 0, 19], [-20, 0, 27], 2, DARK)), ...on(5, face([[-22, -18, 26], [-22, 18, 26], [-28, 18, 48], [-28, -18, 48]], dish), [-9, 0, 9].map((y) => face([[-22.4, y, 28], [-22.4, y + 1, 28], [-27.6, y + 1, 46], [-27.6, y, 46]], DARK, 2)))];

/* ---- infantry -------------------------------------------------------------- */

type Kit = { uniform: string; helmet: string; arm?: 'rifle' | 'at' | 'none' | 'shield'; big?: boolean };
/** One soldier, about 24 tall: boots, legs, torso, pack, head, helmet, weapon. */
const soldier = (x: number, y: number, k: Kit): Part[] => move([
  ...on(0, slab(-1.6, 1.4, -3, -0.6, 0, 7, DARK), slab(-0.6, 2.4, 0.6, 3, 0, 7, DARK), slab(-5, -2, -2.4, 2.4, 9, 6, OLIVE2)),
  ...on(1, poly(box(-2.4, 2.4, -3.4, 3.4), 7, 9, k.uniform, { s: 0.92 })),
  ...on(2, slab(-1.6, 1.8, -1.8, 1.8, 16, 3.4, '#c89a74'), drum(0, 0, 2.9, 19, 2.6, k.helmet, 0.7, 8), face([[2.6, -3.4, 9], [2.6, 3.4, 9], [2.6, 3.4, 11], [2.6, -3.4, 11]], DARK)),
  ...(k.arm === 'at' ? on(3, beam([-8, 4, 17], [10, 4, 18], 1.5, OLIVE2), beam([10, 4, 18], [13, 4, 18.2], 2, DARK)) : k.arm === 'shield' ? on(3, face([[4, -4, 2], [4, 4, 2], [4, 4, 16], [4, -4, 16]], '#8fa9bd')) : k.arm === 'none' ? [] : on(3, beam([-1, 3, 11], [10, 3, 14], 0.7, BLACK), slab(1, 3, 2.4, 3.6, 9, 3, BLACK))),
], { x, y, s: k.big ? 1.25 : 1 });
const SQUAD: [number, number][] = [[-24, -10], [-6, -18], [14, -10], [-14, 8], [6, 2], [24, 10], [-2, 18]];
const squad = (k: Kit, spots = SQUAD): Part[] => spots.flatMap(([x, y], i) => soldier(x, y, i === 3 && !k.arm ? { ...k, arm: 'at' } : k));
const rifles = squad({ uniform: OLIVE, helmet: OLIVE2 });
const special = squad({ uniform: '#4e5046', helmet: BLACK }, SQUAD.slice(0, 5));
const militia = squad({ uniform: '#9a7b5a', helmet: RED });
const police = squad({ uniform: '#3f5874', helmet: WHITE, arm: 'shield' }, SQUAD.slice(0, 6));
const EXO: [number, number][] = [[-20, -8], [4, -16], [-6, 12], [20, 6]];
const exo: Part[] = [...squad({ uniform: '#6b7079', helmet: '#5b6068', big: true }, EXO), ...on(9, EXO.map(([x, y]) => dot(x + 3.4, y, 21, 1, PLASMA)))];
const mortar: Part[] = [...on(0, drum(0, 0, 6, 0, 1.6, DARK, 1, 10)), ...on(3, beam([0, 0, 2], [9, 0, 22], 1.8, DARK), beam([8, 0, 17], [16, -6, 0], 0.6, BLACK), beam([8, 0, 17], [16, 6, 0], 0.6, BLACK)), ...soldier(-13, -8, { uniform: OLIVE, helmet: OLIVE2, arm: 'none' }), ...soldier(-6, 14, { uniform: OLIVE, helmet: OLIVE2, arm: 'none' }), ...on(1, [0, 1, 2].map((i) => drum(18 + i * 5, 12, 1.8, 0, 7, SAND2, 0.7, 8)))];
const paratroops: Part[] = [[-24, -14, 26], [6, -2, 40], [22, 18, 18]].flatMap(([x, y, z]) => [
  ...move(soldier(0, 0, { uniform: OLIVE, helmet: OLIVE2 }), { x, y, z }),
  ...on(8, poly(round(x, y, 13, 12), z + 32, 5, SAND, { s: 0.45 }), [[-10, 0], [10, 0], [0, -10], [0, 10]].flatMap(([a, b]) => beam([x + a, y + b, z + 32], [x, y, z + 17], 0.25, BLACK))),
]);

/* ---- ships and submarines ------------------------------------------------- */

const hull = (len: number, w: number, h: number, c: string): Part[] => {
  const line = sym([[len, 0.2], [len * 0.78, w * 0.62], [len * 0.45, w], [-len * 0.6, w], [-len, w * 0.78]]);
  return [...on(-2, poly(line.map(([x, y]): P => [x * 0.96, y * 0.96]), 0, 3, RED, { s: 1.02 })), ...on(-1, poly(line.map(([x, y]): P => [x * 0.98, y * 0.98]), 3, h - 3, c, { s: 1.03 }))];
};
const house = (x0: number, x1: number, w: number, z: number, h: number, c: string): Part[] => [poly(box(x0, x1, -w, w), z, h, c, { s: 0.92 }), ...on(1, face([[x1 - 0.3, -w * 0.7, z + h * 0.55], [x1 - 0.3, w * 0.7, z + h * 0.55], [x1 - 0.3, w * 0.7, z + h * 0.8], [x1 - 0.3, -w * 0.7, z + h * 0.8]], BLACK))];
const gunMount = (x: number, z: number): Part[] => [drum(x, 0, 4.4, z, 4, STEEL, 0.8, 8), ...beam([x + 3, 0, z + 3], [x + 14, 0, z + 3.4], 0.7, DARK)];
const mastAt = (x: number, z: number, h: number): Part[] => [...beam([x, 0, z], [x, 0, z + h], 0.9, DARK), ...beam([x, -7, z + h * 0.7], [x, 7, z + h * 0.7], 0.5, DARK), drum(x, 0, 2, z + h, 2, WHITE, 0.7, 8)];
/** A small helicopter for flight decks. */
const deckHeli: Part[] = [slab(-6, 7, -3, 3, 1, 5, OLIVE), ...beam([-6, 0, 4], [-14, 0, 5], 0.8, OLIVE), ...beam([-11, -1, 7], [11, 1, 7], 0.45, BLACK), ...beam([1, -11, 7.2], [-1, 11, 7.2], 0.45, BLACK)];
const corvette: Part[] = [...hull(48, 9, 9, HULL), ...on(1, gunMount(30, 9), house(-10, 18, 6, 9, 9, SLATE)), ...on(2, house(-2, 12, 4.5, 18, 6, SLATE), [-22, -30].flatMap((x) => beam([x, -5, 11], [x + 8, 5, 15], 1.8, DARK))), ...on(3, mastAt(2, 24, 16))];
const frigate: Part[] = [...hull(64, 10, 11, HULL), ...on(1, gunMount(42, 11), Array.from({ length: 8 }, (_, i) => mark(box(24 + (i % 4) * 3.4, 26.4 + (i % 4) * 3.4, -3.4 + Math.floor(i / 4) * 3.6, -0.8 + Math.floor(i / 4) * 3.6), 11.2, BLACK)), house(-22, 20, 7.5, 11, 10, SLATE), mark(box(-62, -38, -8, 8), 11.2, DECK), dot(-50, 0, 11.4, 5.5, CREAM)), ...on(2, house(2, 16, 6, 21, 7, SLATE), drum(-12, 0, 4, 21, 9, SLATE2, 0.85, 10)), ...on(3, mastAt(6, 28, 20))];
const amphib: Part[] = [
  ...hull(78, 15, 14, HULL), ...on(1, poly(sym([[80, 12], [70, 18], [-80, 18]]), 14, 3, DECK)),
  ...on(2, [-56, -30, -4, 22, 48].map((x) => dot(x, -6, 17.2, 7, '#8d9499')), mark(box(-74, 74, -0.4, 0.4), 17.3, CREAM), face([[-80.4, -10, 3], [-80.4, 10, 3], [-80.4, 10, 12], [-80.4, -10, 12]], BLACK)),
  ...on(9, house(-14, 14, 4, 17, 11, STEEL), slab(-8, 4, 10, 16, 17, 14, STEEL), house(-24, 2, 4, 28, 5, SLATE)), ...on(10, mastAt(-10, 30, 18)),
  ...on(11, [-56, -30, 22, 48].flatMap((x) => move(deckHeli, { x, y: -6, z: 17 }))),
];
const landingCraft: Part[] = [...on(-1, poly(box(-40, 34, -13, 13), 0, 6, HULL)), ...on(1, mark(box(-22, 32, -10, 10), 6.2, DECK), [-13, 10].map((y) => slab(-22, 34, y, y + 3, 6, 6, HULL)), slab(-40, -24, -11, 11, 6, 12, SLATE)), ...on(2, face([[34, -12, 2], [34, 12, 2], [46, 12, 10], [46, -12, 10]], SLATE2), slit(-23.8, -8, 8, 13)), ...on(3, move([slab(-8, 8, -5, 5, 0, 5, OLIVE), slab(-4, 4, -3, 3, 5, 3, OLIVE2), ...beam([2, 0, 7], [13, 0, 7], 0.8, DARK)], { z: 6 }))];
const oiler: Part[] = [...hull(72, 13, 12, HULL), ...on(1, slab(-62, -38, -9, 9, 12, 14, STEEL), mark(box(-30, 56, -7, 7), 12.2, DECK)), ...on(2, house(-56, -42, 7, 26, 8, CREAM), [-20, 8, 36].flatMap((x) => [...beam([x, -9, 12], [x, -9, 30], 1, DARK), ...beam([x, 9, 12], [x, 9, 30], 1, DARK), ...beam([x, -9, 30], [x, 9, 30], 0.8, DARK)]), beam([-30, 0, 15], [52, 0, 15], 1.4, BLACK)), ...on(3, drum(-58, 0, 3.4, 34, 8, DARK, 0.9, 8))];
/** A submarine shows its casing and sail; the rest is under the water line. */
const submarine = (len: number, c: string, tubes: number, sailX: number): Part[] => [
  ...on(-1, poly(sym([[len, 0.3], [len - 8, 5], [len - 18, 8], [-len + 28, 8], [-len, 0.6]]), 0, 7, c, { s: 0.72, sy: 0.6 })),
  ...on(1, Array.from({ length: tubes }, (_, i) => [dot(sailX - 16 - i * 6, -2.4, 7.2, 1.7, BLACK), dot(sailX - 16 - i * 6, 2.4, 7.2, 1.7, BLACK)]).flat()),
  ...on(2, poly(sym([[sailX + 9, 0.6], [sailX + 4, 3.2], [sailX - 9, 3]]), 7, 13, c, { s: 0.82 })),
  ...on(3, slab(sailX - 1, sailX + 3, -10, 10, 13, 1.4, c), beam([sailX - 2, 0, 20], [sailX - 2, 0, 29], 0.5, DARK)),
  ...on(4, face([[-len + 8, 0, 3], [-len + 16, 0, 3], [-len + 8, 0, 14]], c), face([[-len + 8, -9, 3], [-len + 16, 0, 3], [-len + 8, 9, 3]], c)),
];

/* ---- munitions (what the animations throw) --------------------------------- */

const fins = (x: number, z: number, r: number, c: string): Part[] => [face([[x, 0, z], [x + 10, 0, z], [x, 0, z + r]], c), face([[x, 0, z], [x + 10, 0, z], [x, r, z]], c), face([[x, 0, z], [x + 10, 0, z], [x, -r, z]], c)];
const bomb: Part[] = [...on(1, poly(sym([[22, 1], [14, 8], [-8, 8], [-18, 3]]), 10, 9, OLIVE, { s: 0.7 })), ...on(2, fins(-28, 14, 11, OLIVE2), beam([-20, 0, 14], [-10, 0, 14], 2.4, OLIVE2), side(6, 10, 7.6, 11, 17, GOLD))];
const cruise: Part[] = [...on(0, poly([[6, 0], [-10, 24], [-15, 24], [-8, 0]], 16, 1.2, STEEL), poly(mirror([[6, 0], [-10, 24], [-15, 24], [-8, 0]]), 16, 1.2, STEEL)), ...on(1, beam([-34, 0, 18], [26, 0, 18], 3.4, WHITE), beam([26, 0, 18], [34, 0, 18], 1.8, DARK)), ...on(2, fins(-34, 20, 10, STEEL2))];
const icbm: Part[] = [...on(1, drum(0, 0, 7, 0, 30, WHITE, 1, 14)), ...on(2, drum(0, 0, 7.2, 30, 2, BLACK, 1, 14)), ...on(3, drum(0, 0, 5.6, 32, 18, CREAM, 1, 14)), ...on(4, drum(0, 0, 5.6, 50, 12, RED, 0.08, 14)), ...on(5, face([[7, 0, 0], [13, 0, 0], [7, 0, 14]], SLATE), face([[0, 7, 0], [0, 13, 0], [0, 7, 14]], SLATE))];
const hyper: Part[] = [...on(1, poly(sym([[40, 0.2], [-22, 18], [-26, 0.2]]), 14, 2.4, '#4b4f55')), ...on(2, poly(sym([[30, 0.2], [-22, 8], [-24, 0.2]]), 16.4, 4, '#5b6068', { s: 0.6 })), ...on(3, fins(-26, 20, 9, '#4b4f55'), mark(box(-25, -22, -6, 6), 17, LASER), beam([40, 0, 15], [44, 0, 15], 0.6, LASER))];
const torpedo: Part[] = [...on(1, beam([-28, 0, 10], [22, 0, 10], 3.6, OLIVE2), beam([22, 0, 10], [28, 0, 10], 2.2, RED)), ...on(2, fins(-30, 12, 8, DARK))];
const interceptor: Part[] = [...on(0, beam([-34, 0, 7], [-24, 0, 11], 1.6, LASER)), ...on(1, beam([-22, 0, 12], [24, 0, 30], 2.4, WHITE), beam([24, 0, 30], [30, 0, 32.4], 1.2, RED)), ...on(2, face([[-22, 0, 14], [-12, 0, 18], [-24, 0, 26]], SLATE), face([[-22, 0, 10], [-12, 3, 14], [-22, 12, 10]], SLATE))];

/* ---- future forces ---------------------------------------------------------- */

const railTank: Part[] = [...tracked(40, 16), ...on(2, poly(sym([[46, 7], [28, 16], [-38, 16]]), 9, 8, '#5b6068', { s: 0.93 })), ...on(7, side(-30, 24, 23.6, 3, 6, PLASMA)), ...on(4, poly(sym([[18, 4], [2, 12], [-24, 10]]), 17, 9, '#6b7079', { s: 0.78 })), ...on(5, [-3.4, 3.4].flatMap((y) => beam([12, y, 22], [66, y, 22], 1.3, STEEL2))), ...on(6, [20, 32, 44, 56].flatMap((x) => beam([x, 0, 22], [x + 3, 0, 22], 4.4, DARK)), mark(box(-18, -6, -5, 5), 26.2, PLASMA))];
const laserTruck: Part[] = [...chassis(), ...cab(SLATE), ...on(2, slab(-36, 12, -10, 10, 10, 8, SLATE2)), ...on(4, drum(-14, 0, 9, 18, 8, STEEL, 0.9, 14)), ...on(5, drum(-14, 0, 6, 26, 8, SLATE, 0.8, 12), beam([-10, 0, 31], [6, 0, 34], 3.4, STEEL2), beam([6, 0, 34], [8, 0, 34.4], 2.6, LASER)), ...on(6, beam([9, 0, 34.6], [52, 0, 43], 0.6, LASER))];
const ugv: Part[] = [...tracked(20, 9), ...on(2, poly(sym([[26, 4], [16, 9], [-20, 9]]), 7, 7, '#6b7079', { s: 0.9 })), ...on(4, drum(-4, 0, 6, 14, 5, '#5b6068', 0.8, 10)), ...on(5, beam([-2, 0, 17], [24, 0, 17], 1, BLACK), [-8, 8].flatMap((y) => beam([-8, y, 18], [6, y, 18], 1.6, STEEL2)), dot(-8, 0, 19.2, 2.2, LASER))];
const droneShip: Part[] = [...on(-1, [-13, 13].map((y) => poly([[52, y], [30, y + 4], [-46, y + 4], [-46, y - 4], [30, y - 4]], 0, 7, '#5b6068'))), ...on(1, poly(sym([[26, 6], [12, 17], [-40, 17]]), 7, 4, '#6b7079')), ...on(2, poly(box(-12, 8, -7, 7), 11, 9, '#5b6068', { s: 0.6 }), Array.from({ length: 12 }, (_, i) => mark(box(-38 + (i % 4) * 5, -34.6 + (i % 4) * 5, -8 + Math.floor(i / 4) * 6, -4 + Math.floor(i / 4) * 6), 11.2, BLACK)), mark(box(14, 22, -4, 4), 11.3, PLASMA)), ...on(3, mastAt(-2, 20, 12))];
const uuv: Part[] = [...on(1, beam([-30, 0, 8], [24, 0, 8], 5, '#5b6068'), beam([24, 0, 8], [30, 0, 8], 3, PLASMA)), ...on(2, face([[-28, 0, 12], [-20, 0, 12], [-30, 0, 22]], '#6b7079'), face([[-28, 5, 8], [-20, 5, 8], [-30, 14, 8]], '#6b7079')), ...on(3, [-4, 8].flatMap((x) => beam([x, 0, 8], [x + 2, 0, 8], 5.6, GOLD)), slab(-2, 6, -2, 2, 13, 3, DARK))];

/* ---- space ------------------------------------------------------------------ */

const panels = (c: string): Part[] => [-1, 1].flatMap((s) => [...beam([0, s * 8, 30], [0, s * 14, 30], 0.7, DARK), ...[0, 1, 2].map((i) => face([[-9, s * (14 + i * 11), 26], [9, s * (14 + i * 11), 34], [9, s * (23 + i * 11), 34], [-9, s * (23 + i * 11), 26]], c))]);
const reconSat: Part[] = [...on(0, panels('#4f6f96')), ...on(1, slab(-10, 10, -8, 8, 22, 16, GOLD)), ...on(2, beam([10, 0, 30], [24, 0, 30], 5.4, STEEL), beam([24, 0, 30], [25, 0, 30], 4, BLACK), beam([-6, 0, 38], [-10, 0, 50], 0.5, DARK))];
const commSat: Part[] = [...on(0, panels('#3f5874')), ...on(1, slab(-8, 8, -8, 8, 22, 16, STEEL)), ...on(2, beam([0, 0, 38], [0, 0, 42], 0.6, DARK), drum(0, 0, 12, 42, 4, WHITE, 1.3, 16), beam([0, 0, 46], [0, 0, 56], 0.6, DARK))];
const killSat: Part[] = [...on(0, panels('#4b4f55')), ...on(1, slab(-14, 12, -8, 8, 22, 15, '#5b6068')), ...on(2, beam([12, 0, 29], [34, 0, 29], 3.4, STEEL2), beam([34, 0, 29], [58, 0, 29], 0.7, LASER), dot(-4, 0, 37.2, 4, PLASMA))];

export interface Kind { code: string; group: string; name: string; parts: Part[] }
const set = (group: string, rows: [string, string, Part[]][]): Kind[] => rows.map(([code, name, parts]) => ({ code, group, name, parts }));
const flatTop = (): Part[] => FAMILIES.find((f) => f.name === 'Warships')!.models[2].parts;
export const FLEET: Kind[] = [
  ...set('Bombers and strike', [['BMB-01', 'Propeller heavy bomber', propBomber], ['BMB-02', 'Jet strategic bomber', heavyBomber], ['BMB-03', 'Swing-wing bomber', swingBomber], ['BMB-04', 'Stealth flying wing', flyingWing], ['BMB-05', 'Future stealth bomber', futureBomber], ['ATK-01', 'Ground attack jet', attackJet], ['ATK-02', 'Sixth-generation fighter', sixthGen]]),
  ...set('Drones', [['DRN-01', 'Armed surveillance drone', maleDrone], ['DRN-02', 'Loyal wingman', wingman], ['DRN-03', 'One-way attack drone', kamikaze], ['DRN-04', 'Quadcopter', quad(0, 0, 18, 1.8)], ['DRN-05', 'Drone swarm', swarm]]),
  ...set('Support aircraft', [['SUP-01', 'Tactical transport', transport], ['SUP-02', 'Strategic airlifter', airlifter], ['SUP-03', 'Refuelling tanker', tanker], ['SUP-04', 'Airborne early warning', awacs]]),
  ...set('Helicopters', [['HEL-01', 'Attack helicopter', attackHeli], ['HEL-02', 'Utility helicopter', utilityHeli], ['HEL-03', 'Heavy tandem helicopter', tandemHeli], ['HEL-04', 'Tiltrotor', tiltrotor]]),
  ...set('Armoured and support vehicles', [['VEH-01', 'Infantry fighting vehicle', ifv], ['VEH-02', 'Wheeled carrier', apc8], ['VEH-03', 'Mine-protected truck', mrap], ['VEH-04', 'Light utility vehicle', jeep], ['VEH-05', 'Cargo truck', cargoTruck], ['VEH-06', 'Fuel truck', fuelTruck], ['VEH-07', 'Engineer dozer', dozer], ['VEH-08', 'Bridge layer', bridgeLayer], ['VEH-09', 'Command post', command]]),
  ...set('Missiles and air defence', [['ADA-01', 'Rocket artillery', mlrs], ['ADA-02', 'Anti-aircraft gun', spaag], ['ADA-03', 'Long-range air defence', longSam], ['ADA-04', 'Ballistic missile launcher', ballistic], ['ADA-05', 'Coastal anti-ship battery', coastal], ['ADA-06', 'Radar vehicle', radarTruck(STEEL)], ['ADA-07', 'Electronic warfare vehicle', radarTruck(SAND)]]),
  ...set('Infantry', [['INF-01', 'Rifle squad', rifles], ['INF-02', 'Special forces', special], ['INF-03', 'Paratroopers', paratroops], ['INF-04', 'Mortar team', mortar], ['INF-05', 'Militia', militia], ['INF-06', 'Riot police', police]]),
  ...set('Fleet', [['NAV-04', 'Corvette', corvette], ['NAV-05', 'Frigate', frigate], ['NAV-09', 'Helicopter carrier', amphib], ['NAV-10', 'Light carrier', flatTop()], ['NAV-11', 'Supercarrier', flatTop()], ['NAV-06', 'Amphibious assault ship', amphib], ['NAV-07', 'Landing craft', landingCraft], ['NAV-08', 'Fleet oiler', oiler], ['SUB-01', 'Attack submarine', submarine(52, '#4f5a63', 0, 10)], ['SUB-02', 'Ballistic missile submarine', submarine(68, '#46505a', 8, 30)]]),
  ...set('Munitions', [['MUN-01', 'Bomb', bomb], ['MUN-02', 'Cruise missile', cruise], ['MUN-03', 'Ballistic missile', icbm], ['MUN-04', 'Hypersonic glider', hyper], ['MUN-05', 'Torpedo', torpedo], ['MUN-06', 'Interceptor', interceptor]]),
  ...set('Future forces', [['FUT-01', 'Railgun tank', railTank], ['FUT-02', 'Laser air defence', laserTruck], ['FUT-03', 'Robot combat vehicle', ugv], ['FUT-04', 'Powered-armour squad', exo], ['FUT-05', 'Drone warship', droneShip], ['FUT-06', 'Unmanned submarine', uuv]]),
  ...set('Space', [['SPC-01', 'Reconnaissance satellite', reconSat], ['SPC-02', 'Communications satellite', commSat], ['SPC-03', 'Anti-satellite platform', killSat]]).map((a) => ({ ...a, parts: a.parts.map((p) => ({ ...p, noShadow: true })) })),
];
