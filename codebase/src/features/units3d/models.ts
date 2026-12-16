/** Sample models: one row per family, one column per generation. */
import type { P, Part, V } from './iso';

/** Box footprint, clockwise from above. */
export const box = (x0: number, x1: number, y0: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const round = (cx: number, cy: number, r: number, n = 8): P[] => Array.from({ length: n }, (_, i) => [cx + Math.cos((2 * Math.PI * (i + 0.5)) / n) * r, cy + Math.sin((2 * Math.PI * (i + 0.5)) / n) * r]);
/** The same sheet mirrored across the centre line. */
const pair = (pts: V[], c: string, bias = 0): Part[] => [{ face: pts, c, bias }, { face: pts.map(([x, y, z]) => [x, -y, z] as V), c, bias }];

const OLIVE = '#8b8a55', SAND = '#b9a675', SLATE = '#8695a0', HULL = '#7d8a93', DECK = '#9aa4a8', TRACK = '#4b453c', DARK = '#57524a', RED = '#b5482f', CREAM = '#e9dfc4';

const tracks = (len: number, half: number): Part[] => [
  ...Array.from({ length: 5 }, (_, i): Part => ({ face: round(-len + 7 + (i * (2 * len - 14)) / 4, 0, 3.6, 10).map(([x, z]) => [x, half + 5.2, z + 4.5] as V), c: '#8a8172', bias: 6 })),
  { pts: box(-len, len, -half - 5, -half + 4), z: 0, h: 9, c: TRACK, top: { s: 0.92 } },
  { pts: box(-len, len, half - 4, half + 5), z: 0, h: 9, c: TRACK, top: { s: 0.92 } },
];
const gun = (x0: number, x1: number, z: number, r = 2): Part => ({ pts: box(x0, x1, -r, r), z, h: r * 2, c: DARK, bias: 14 });

const tank1: Part[] = [
  ...tracks(28, 15),
  { pts: box(-27, 27, -12, 12), z: 6, h: 11, c: OLIVE, top: { s: 0.94 } },
  { pts: round(-3, 0, 14), z: 17, h: 12, c: OLIVE, top: { s: 0.6 } },
  gun(8, 36, 21),
  { pts: round(-7, -3, 4), z: 29, h: 4, c: OLIVE, bias: 6 },
];
const tank3: Part[] = [
  ...tracks(34, 16),
  { pts: box(-33, 33, -18, 18), z: 6, h: 8, c: SAND, top: { s: 0.96, dx: -2 } },
  { pts: [[-22, -12], [6, -12], [18, -5], [18, 5], [6, 12], [-22, 12]], z: 14, h: 9, c: SAND, top: { s: 0.82, dx: -2 } },
  gun(15, 56, 17),
  { pts: box(34, 39, -3, 3), z: 16, h: 6, c: DARK, bias: 15 },
  { pts: box(-27, -18, -13, -6), z: 14, h: 5, c: OLIVE, bias: 1 },
  { pts: box(-16, -15, 7, 8), z: 23, h: 14, c: DARK, bias: 14 },
  { pts: box(-12, -5, -8, -1), z: 23, h: 4, c: SAND, bias: 6 },
  { face: [[-20, 12.2, 19], [-9, 12.2, 19], [-9, 12.2, 15], [-20, 12.2, 15]], c: RED, bias: 9 },
];
const tank5: Part[] = [
  ...tracks(36, 17),
  { pts: [[-35, -19], [24, -19], [38, -9], [38, 9], [24, 19], [-35, 19]], z: 5, h: 9, c: SLATE, top: { s: 0.9, dx: -3 } },
  { pts: [[-20, -10], [2, -10], [20, -3], [20, 3], [2, 10], [-20, 10]], z: 14, h: 8, c: SLATE, top: { s: 0.68, dx: -3 } },
  gun(14, 60, 16, 2.4),
  { pts: box(-10, -2, -4, 4), z: 22, h: 6, c: DARK, bias: 6 },
  { pts: box(-4, 10, -1, 1), z: 25, h: 2, c: DARK, bias: 10 },
  { pts: box(-30, -22, -11, -5), z: 14, h: 6, c: DARK },
];

/** A missile or tank slung under each wing. */
const stores = (x: number, y: number): Part[] => [-y, y].flatMap((v): Part[] => [{ pts: box(x - 9, x + 7, v - 1.6, v + 1.6), z: 12, h: 3, c: CREAM, bias: -1 }, { pts: box(x + 7, x + 11, v - 1, v + 1), z: 12.5, h: 2, c: RED, bias: -1 }]);
/** A mast with a dish and yards. */
const mast = (x: number, z: number): Part[] => [{ pts: box(x - 1, x + 1, -7, 7), z: z + 12, h: 1.6, c: DARK, bias: 12 }, { pts: round(x, 0, 3.2), z: z + 18, h: 2, c: CREAM, bias: 14 }];
const rails = (x0: number, x1: number, y: number, z: number): Part[] => Array.from({ length: Math.floor((x1 - x0) / 8) + 1 }, (_, i): Part => ({ pts: box(x0 + i * 8, x0 + i * 8 + 1, y - 0.5, y + 0.5), z, h: 3.5, c: DARK, bias: 2 }));

const fuselage = (nose: number, tail: number, w: number, c: string): Part[] => [
  { pts: [[tail, -w], [nose - 22, -w], [nose, -1], [nose, 1], [nose - 22, w], [tail, w]], z: 14, h: 8, c, top: { s: 0.82, sy: 0.55 }, bias: 2 },
  { pts: box(tail - 4, tail, -w + 2, w - 2), z: 15, h: 6, c: DARK },
];
const canopy = (x: number): Part => ({ pts: [[x - 9, -3], [x + 3, -3], [x + 11, 0], [x + 3, 3], [x - 9, 3]], z: 22, h: 4, c: '#5c86a8', top: { s: 0.45 }, bias: 12 });
const roundel = (x: number, y: number, z: number): Part => ({ face: round(x, y, 3.6, 10).map(([a, b]) => [a, b, z] as V), c: RED, bias: 16 });

const jet3: Part[] = [
  ...fuselage(48, -34, 7, OLIVE),
  ...pair([[12, 6, 17], [-24, 6, 17], [-24, 34, 17], [-16, 34, 17]], SAND, -3),
  ...pair([[-24, 5, 18], [-36, 5, 18], [-40, 18, 18], [-34, 18, 18]], SAND, -3),
  { face: [[-18, 0, 22], [-36, 0, 22], [-40, 0, 44], [-32, 0, 44]], c: SAND, bias: 4 },
  canopy(20), roundel(-14, 20, 17.5), ...stores(-8, 18),
];
const jet4: Part[] = [
  ...fuselage(50, -32, 6.5, SLATE),
  ...pair([[22, 5, 17], [6, 9, 17], [-14, 34, 17], [-22, 34, 17], [-18, 6, 17]], DECK, -3),
  ...pair([[-20, 5, 18], [-30, 5, 18], [-38, 18, 18], [-33, 18, 18]], DECK, -3),
  { face: [[-10, 0, 22], [-30, 0, 22], [-38, 0, 46], [-30, 0, 46]], c: DECK, bias: 4 },
  canopy(26), roundel(-10, 20, 17.5), ...stores(-10, 22), ...stores(-14, 31),
];
const jet5: Part[] = [
  { pts: [[-30, -12], [20, -10], [54, -1], [54, 1], [20, 10], [-30, 12]], z: 14, h: 7, c: DARK, top: { s: 0.8, sy: 0.5 }, bias: 2 },
  ...pair([[18, 9, 17], [-14, 36, 17], [-24, 36, 17], [-20, 10, 17]], '#6b6a66', -3),
  ...pair([[-22, 10, 17], [-30, 10, 17], [-42, 26, 17], [-36, 26, 17]], '#6b6a66', -3),
  ...pair([[-14, 9, 19], [-30, 9, 19], [-40, 18, 36], [-30, 18, 36]], '#77756f', 4),
  canopy(30), roundel(-9, 22, 17.5),
];

const hull = (len: number, w: number, h: number, c: string): Part => ({ pts: [[-len, -w], [len - 22, -w], [len + 8, 0], [len - 22, w], [-len, w]], z: 0, h, c, top: { s: 1.04 }, bias: -30 });
const turret = (x: number, z: number): Part[] => [{ pts: round(x, 0, 5.5), z, h: 5, c: DARK, top: { s: 0.7 } }, { pts: box(x + 3, x + 17, -1.2, 1.2), z: z + 1.5, h: 2.4, c: DARK, bias: 8 }];
const ship1: Part[] = [
  hull(52, 11, 10, HULL), ...turret(34, 10), ...turret(-38, 10),
  { pts: box(-14, 12, -7, 7), z: 10, h: 11, c: CREAM },
  { pts: round(-4, 0, 4), z: 21, h: 14, c: DARK }, { pts: round(-13, 0, 4), z: 21, h: 11, c: DARK },
  { pts: box(8, 10, -1, 1), z: 21, h: 26, c: DARK, bias: 8 },
];
const ship3: Part[] = [
  hull(56, 12, 10, HULL), ...turret(38, 10),
  { pts: box(18, 30, -6, 6), z: 10, h: 3, c: DARK },
  ...mast(4, 27), ...rails(-30, 40, 11.5, 10),
  { pts: box(-8, 16, -9, 9), z: 10, h: 17, c: DECK, top: { s: 0.72 } },
  { pts: box(-28, -14, -8, 8), z: 10, h: 12, c: DECK, top: { s: 0.75 } },
  { pts: box(2, 6, -2, 2), z: 27, h: 18, c: DARK, bias: 8 },
  { face: [[-52, -9, 10.5], [-34, -9, 10.5], [-34, 9, 10.5], [-52, 9, 10.5]], c: DARK },
];
const carrier: Part[] = [
  hull(58, 10, 11, HULL),
  { pts: [[-62, -18], [40, -18], [62, -8], [62, 10], [10, 14], [-20, 24], [-62, 18]], z: 11, h: 4, c: DECK, bias: -16 },
  { face: [[-56, 4, 15.5], [52, -5, 15.5], [52, -2, 15.5], [-56, 7, 15.5]], c: CREAM, bias: -4 },
  { pts: box(2, 20, -17, -9), z: 15, h: 17, c: CREAM, top: { s: 0.8 } },
  { pts: box(9, 11, -14, -12), z: 32, h: 16, c: DARK, bias: 8 },
  ...[-40, -24].map((x): Part => ({ face: [[x + 9, 8, 16], [x - 5, 2, 16], [x - 3, 8, 16], [x - 5, 14, 16]], c: SLATE, bias: 6 })),
];

const wheels = (xs: number[], half: number): Part[] => xs.flatMap((x) => [-half, half].map((y): Part => ({ pts: round(x, y, 6), z: 0, h: 6, c: TRACK, bias: y < 0 ? -8 : 8 })));
const gunTowed: Part[] = [
  ...wheels([0], 12),
  { pts: box(-34, 2, -9, -5), z: 3, h: 4, c: OLIVE }, { pts: box(-34, 2, 5, 9), z: 3, h: 4, c: OLIVE },
  { pts: box(-4, 8, -10, 10), z: 6, h: 9, c: OLIVE },
  { face: [[2, 0, 12], [44, 0, 30], [44, 0, 34], [2, 0, 17]], c: DARK, bias: 10 },
];
const gunSp: Part[] = [
  ...tracks(30, 14),
  { pts: box(-29, 29, -13, 13), z: 6, h: 8, c: SAND },
  { pts: box(-24, 4, -12, 12), z: 14, h: 13, c: SAND, top: { s: 0.86 } },
  { face: [[2, 0, 19], [58, 0, 34], [58, 0, 38], [2, 0, 24]], c: DARK, bias: 14 },
];
const missileTruck: Part[] = [
  ...wheels([-28, -8, 24], 11),
  { pts: box(-40, 26, -11, 11), z: 6, h: 6, c: SLATE },
  { pts: box(24, 40, -11, 11), z: 6, h: 17, c: SLATE, top: { s: 0.85, dx: -2 }, bias: 4 },
  { pts: box(-38, 14, -8, 8), z: 12, h: 9, c: DARK },
  { face: [[-36, -4, 24], [20, -4, 40], [20, 4, 40], [-36, 4, 24]], c: CREAM, bias: 14 },
  { face: [[20, -4, 40], [34, 0, 44], [20, 4, 40]], c: RED, bias: 16 },
];

export const FAMILIES: { name: string; models: { gen: string; name: string; parts: Part[] }[] }[] = [
  { name: 'Armour', models: [{ gen: 'Gen I', name: 'Cast-turret tank', parts: tank1 }, { gen: 'Gen III', name: 'Main battle tank', parts: tank3 }, { gen: 'Gen V', name: 'Unmanned-turret tank', parts: tank5 }] },
  { name: 'Aircraft', models: [{ gen: 'Gen III', name: 'Swept-wing fighter', parts: jet3 }, { gen: 'Gen IV', name: 'Multirole fighter', parts: jet4 }, { gen: 'Gen V', name: 'Stealth fighter', parts: jet5 }] },
  { name: 'Warships', models: [{ gen: 'Old', name: 'Gun destroyer', parts: ship1 }, { gen: 'Modern', name: 'Missile destroyer', parts: ship3 }, { gen: 'Capital', name: 'Aircraft carrier', parts: carrier }] },
  { name: 'Fires', models: [{ gen: 'Gen I', name: 'Towed howitzer', parts: gunTowed }, { gen: 'Gen III', name: 'Self-propelled gun', parts: gunSp }, { gen: 'Gen IV', name: 'Missile launcher', parts: missileTruck }] },
];
