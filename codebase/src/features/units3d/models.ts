/** Unit models and the shape helpers every drawing uses.
 *  Model space: x forward, y to starboard (the side you see), z up.
 *  `on(n, …)` lifts pieces into paint layer n, so a detail is never swallowed by what it sits on. */
import { outline, type P, type Part, type V } from './iso';

/** Box footprint, clockwise from above. */
export const box = (x0: number, x1: number, y0: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const round = (cx: number, cy: number, r: number, n = 8): P[] => Array.from({ length: n }, (_, i) => [cx + Math.cos((2 * Math.PI * (i + 0.5)) / n) * r, cy + Math.sin((2 * Math.PI * (i + 0.5)) / n) * r]);

export const slab = (x0: number, x1: number, y0: number, y1: number, z: number, h: number, c: string, bias = 0): Part => ({ pts: box(x0, x1, y0, y1), z, h, c, bias });
export const poly = (pts: P[], z: number, h: number, c: string, top?: { s?: number; sy?: number; dx?: number }): Part => ({ pts, z, h, c, top });
export const drum = (x: number, y: number, r: number, z: number, h: number, c: string, top = 1, n = 12): Part => ({ pts: round(x, y, r, n), z, h, c, top: { s: top } });
export const face = (v: V[], c: string, bias = 0): Part => ({ face: v, c, bias });
/** A flat shape lying at height z. */
export const mark = (pts: P[], z: number, c: string): Part => face(pts.map(([x, y]) => [x, y, z] as V), c);
export const on = (layer: number, ...parts: (Part | Part[])[]): Part[] => parts.flat().map((p) => ({ ...p, bias: (p.bias ?? 0) + layer * 300 }));
/** A footprint and its mirror across the centre line (both wound the same way). */
export const both = (pts: P[], z: number, h: number, c: string): Part[] => [poly(pts, z, h, c), poly(pts.map(([x, y]) => [x, -y] as P).reverse(), z, h, c)];
/** A square-section bar between two points: barrels, missiles, booms, jibs. */
export const beam = ([ax, ay, az]: V, [bx, by, bz]: V, r: number, c: string): Part[] => [
  face([[ax, ay - r, az + r], [bx, by - r, bz + r], [bx, by + r, bz + r], [ax, ay + r, az + r]], c),
  face([[ax, ay + r, az - r], [bx, by + r, bz - r], [bx, by + r, bz + r], [ax, ay + r, az + r]], shade(c)),
  face([[bx, by - r, bz - r], [bx, by + r, bz - r], [bx, by + r, bz + r], [bx, by - r, bz + r]], shade(c)),
];
const shade = (hex: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.74).toString(16).padStart(2, '0')).join('')}`;

/** Copy a model somewhere else, smaller or turned: planes on a deck, a harbour facing its water. */
export function move(parts: Part[], { x = 0, y = 0, z = 0, s = 1, a = 0, bias = 0 }): Part[] {
  const cos = Math.cos(a) * s, sin = Math.sin(a) * s;
  const at = ([px, py]: P): P => [x + px * cos - py * sin, y + px * sin + py * cos];
  return parts.map((p): Part => {
    if ('face' in p) return { ...p, bias: (p.bias ?? 0) * s + bias, face: p.face.map(([px, py, pz]) => [...at([px, py]), z + pz * s] as V) };
    return { c: p.c, bias: (p.bias ?? 0) * s + bias, z: z + p.z * s, h: p.h * s, pts: p.pts.map(at), high: outline(p).high.map(([px, py]) => at([px, py])) };
  });
}

const OLIVE = '#8b8a55', OLIVE2 = '#74744a', SAND = '#b9a675', SAND2 = '#a39162', SLATE = '#8695a0', SLATE2 = '#6f7d88', HULL = '#7d8a93', DECK = '#6f767b', TRACK = '#4b453c', DARK = '#57524a', BLACK = '#38342e', RED = '#b5482f', CREAM = '#e9dfc4', GLASS = '#5c86a8', STEEL = '#a7b2b8', WHITE = '#f4f0e4', GOLD = '#d9a93f';

/* ---- armour ------------------------------------------------------------- */

/** Track belt, road wheels with hubs, and mud guard, both sides. */
const running = (half: number, len: number, wheels: number, guard: string): Part[] => [-1, 1].flatMap((side): Part[] => {
  const y = side * (half + 4), out = y + side * 4.2;
  const belt: V[] = ([[-len + 4, 0], [len - 6, 0], [len + 1, 5], [len - 2, 10], [-len + 2, 10], [-len - 2, 5]] as P[]).map(([px, pz]) => [px, out, pz] as V);
  return [
    poly(box(-len + 2, len - 3, y - 4, y + 4), 0, 10, TRACK),
    ...on(1, face(belt, BLACK),
      Array.from({ length: wheels }, (_, i): Part[] => {
        const cx = -len + 8 + (i * (2 * len - 18)) / (wheels - 1);
        return [face(round(cx, 4.6, 3.9, 10).map(([px, pz]) => [px, out + side * 0.2, pz] as V), '#8a8172', 1), face(round(cx, 4.6, 1.4, 6).map(([px, pz]) => [px, out + side * 0.4, pz] as V), DARK, 2)];
      }).flat()),
    ...on(2, slab(-len - 1, len + 1, y - 4.5, y + 4.8, 10.5, 1.5, guard)),
  ];
});
const hatch = (x: number, y: number, z: number, c: string): Part[] => [drum(x, y, 3.2, z, 2, c, 0.85, 10), slab(x - 1, x + 1, y - 0.6, y + 0.6, z + 2, 0.8, BLACK, 4)];
const grille = (x0: number, x1: number, half: number, z: number): Part[] => Array.from({ length: Math.floor((x1 - x0) / 3) }, (_, i) => mark(box(x0 + i * 3, x0 + i * 3 + 1.6, -half, half), z, BLACK));
/** Round barrel with a fume extractor and a muzzle piece. */
const cannon = (x0: number, x1: number, z: number, r: number, c: string): Part[] => [...beam([x0, 0, z], [x1, 0, z], r, c), ...beam([x0 + (x1 - x0) * 0.45, 0, z], [x0 + (x1 - x0) * 0.62, 0, z], r + 1, c), ...beam([x1 - 4, 0, z], [x1, 0, z], r + 0.7, DARK)];

const tank1: Part[] = [
  ...running(14, 30, 5, OLIVE2),
  ...on(2, poly([[-28, -12], [20, -12], [31, -8], [31, 8], [20, 12], [-28, 12]], 6, 9, OLIVE, { s: 0.94 })),
  ...on(3, grille(-27, -12, 9, 15.2), slab(-31, -28, -9, -2, 9, 5, DARK), slab(-31, -28, 2, 9, 9, 5, DARK), slab(26, 29, 6, 9, 13, 3, CREAM), slab(-20, -8, 14, 19, 12, 4, OLIVE2), slab(2, 12, 14, 19, 12, 4, OLIVE2)),
  ...on(4, drum(-1, 0, 13, 15, 5, OLIVE, 0.94, 14), drum(-1, 0, 12.2, 20, 5, OLIVE, 0.66, 14)),
  ...on(5, cannon(10, 46, 20, 1.5, OLIVE2), slab(9, 14, -4, 4, 16, 8, OLIVE2), hatch(-5, -5, 25, OLIVE2), hatch(-3, 5, 25, OLIVE2)),
  ...on(6, drum(-8, -5, 1, 27, 4, DARK), beam([-8, -5, 31], [6, -5, 31], 0.7, BLACK), slab(-12, -11.4, 7, 7.6, 25, 14, BLACK)),
];
const tank3: Part[] = [
  ...running(15, 37, 7, SAND2),
  ...on(2, poly([[-34, -14], [22, -14], [38, -9], [38, 9], [22, 14], [-34, 14]], 7, 8, SAND, { s: 0.97 })),
  // armoured side skirts in separate plates
  ...on(3, Array.from({ length: 6 }, (_, i) => face([[-35 + i * 12, 23.6, 6], [-24 + i * 12, 23.6, 6], [-24 + i * 12, 23.6, 12], [-35 + i * 12, 23.6, 12]], i % 2 ? SAND : SAND2)), grille(-33, -20, 11, 15.2), slab(32, 35, 8, 11, 13, 3, CREAM), slab(32, 35, -11, -8, 13, 3, CREAM), hatch(24, -3, 15, SAND2)),
  ...on(4, poly([[-20, -13], [8, -13], [20, -5], [20, 5], [8, 13], [-20, 13]], 15, 9, SAND, { s: 0.88, dx: -1 })),
  ...on(5, slab(-30, -20, -11, 11, 17, 6, SAND2), Array.from({ length: 4 }, (_, i) => slab(-31, -30, -10 + i * 6.5, -9 + i * 6.5, 17, 8, DARK, 2)), slab(17, 22, -4, 4, 16, 7, DARK), cannon(20, 62, 19.5, 1.7, SAND2)),
  ...on(6, hatch(-6, -6, 24, SAND2), hatch(-4, 6, 24, SAND2), slab(5, 10, 4, 9, 24, 5, SAND2), mark(box(9.6, 10.2, 5, 8), 29.2, GLASS), [0, 1, 2].map((i) => slab(2 + i * 3, 4 + i * 3, 11, 13.5, 19, 3, BLACK))),
  ...on(7, drum(-10, -6, 1, 26, 3, BLACK), beam([-10, -6, 30], [6, -6, 30], 0.8, BLACK), slab(-18, -17.4, -10, -9.4, 24, 16, BLACK), face([[-16, 13.4, 21], [-7, 13.4, 21], [-7, 13.4, 17], [-16, 13.4, 17]], RED)),
];
const tank5: Part[] = [
  ...running(16, 40, 7, SLATE2),
  ...on(2, poly([[-37, -15], [20, -15], [42, -7], [42, 7], [20, 15], [-37, 15]], 7, 8, SLATE, { s: 0.94, dx: -2 })),
  ...on(3, Array.from({ length: 5 }, (_, i) => face([[-18 + i * 11, 24.6, 5], [-8 + i * 11, 24.6, 5], [-8 + i * 11, 24.6, 13], [-18 + i * 11, 24.6, 13]], i % 2 ? SLATE : SLATE2)), Array.from({ length: 6 }, (_, i) => face([[-38 + i * 3.4, 24.8, 4], [-37 + i * 3.4, 24.8, 4], [-37 + i * 3.4, 24.8, 14], [-38 + i * 3.4, 24.8, 14]], DARK)), grille(-35, -22, 11, 15.2), hatch(27, -7, 15, SLATE2), hatch(27, 0, 15, SLATE2), hatch(27, 7, 15, SLATE2)),
  // the turret is unmanned: narrow, faceted, with the crew down in the hull
  ...on(4, poly([[-18, -9], [4, -9], [18, -3], [18, 3], [4, 9], [-18, 9]], 15, 8, SLATE, { s: 0.74, dx: -2 }), slab(-26, -15, -8, 8, 17, 5, SLATE2)),
  ...on(5, cannon(14, 66, 19, 1.9, SLATE2), [-8, -4, 0].flatMap((x): Part[] => beam([x, 9, 17], [x + 2, 14, 22], 1, BLACK))),
  ...on(6, slab(-12, -3, -4, 3, 23, 4, DARK), beam([-6, 0, 28], [8, 0, 28], 0.8, BLACK), drum(2, -5, 2.6, 23, 6, SLATE2, 0.9, 10), mark(box(3.6, 4.6, -6.5, -3.5), 29.2, GLASS)),
];

/* ---- aircraft ----------------------------------------------------------- */

/** A thin upright fin from its root (x0..x1 at y, z) to its tip, canted by dy. */
const fin = (x0: number, x1: number, y: number, z: number, height: number, sweep: number, dy: number, c: string): Part[] => [
  face([[x0, y, z], [x1, y, z], [x1 - sweep, y + dy, z + height], [x0 - sweep * 0.35, y + dy, z + height]], c),
  face([[x0 + 2, y + dy * 0.1, z + 2], [x0 + 5, y + dy * 0.1, z + 2], [x0 + 3 - sweep * 0.35, y + dy * 0.85, z + height * 0.85], [x0 + 1 - sweep * 0.35, y + dy * 0.85, z + height * 0.85]], shade(c), 1),
];
const missile = (x: number, y: number, z: number): Part[] => [...beam([x - 9, y, z], [x + 7, y, z], 1, WHITE), ...beam([x + 7, y, z], [x + 10, y, z], 0.6, DARK), face([[x - 9, y - 2.6, z], [x - 6, y, z], [x - 9, y + 2.6, z]], DARK)];
const nozzle = (x: number, y: number, w: number): Part[] => [slab(x - 5, x, y - w, y + w, 15, 6, DARK), face([[x - 5.2, y - w + 1, 16], [x - 5.2, y + w - 1, 16], [x - 5.2, y + w - 1, 20], [x - 5.2, y - w + 1, 20]], BLACK)];
const bubble = (x0: number, x1: number, w: number, z: number, c = GLASS): Part[] => [poly([[x0, -w], [x1 - 6, -w], [x1, 0], [x1 - 6, w], [x0, w]], z, 3.5, c, { s: 0.55 }), slab((x0 + x1) / 2 - 1, (x0 + x1) / 2, -w * 0.6, w * 0.6, z + 3, 1, BLACK, 5)];

const jet3: Part[] = [
  ...on(0, poly([[-40, -6], [30, -6], [44, -4], [44, 4], [30, 6], [-40, 6]], 14.4, 3, OLIVE2)),
  ...on(1, both([[14, 6], [-10, 34], [-19, 34], [-17, 6]], 17, 1.6, SAND), both([[-28, 5], [-38, 19], [-44, 19], [-40, 5]], 17, 1.6, SAND)),
  ...on(2, poly([[-40, -6], [30, -6], [44, -4], [44, 4], [30, 6], [-40, 6]], 17.6, 3.4, OLIVE, { s: 0.92, sy: 0.55 }), nozzle(-40, 0, 4.5)),
  // nose intake with its shock cone
  ...on(3, face([[44.2, -4, 14], [44.2, 4, 14], [44.2, 4, 20], [44.2, -4, 20]], BLACK), beam([44, 0, 17], [54, 0, 17], 1.6, CREAM), slab(-30, 18, -2, 2, 22, 2, OLIVE2)),
  ...on(4, bubble(8, 32, 3.2, 22), mark(round(-6, 20, 3.8, 12), 18.8, RED), mark(round(-6, -20, 3.8, 12), 18.8, RED), mark(round(-6, 20, 1.6, 8), 18.9, CREAM), mark(round(-6, -20, 1.6, 8), 18.9, CREAM)),
  ...on(0, missile(1, 24, 14.5), missile(1, -24, 14.5)),
  ...on(5, fin(-37, -18, 0, 21, 17, 13, 0, SAND)),
];
const jet4: Part[] = [
  ...on(0, poly([[-40, -8], [6, -9], [26, -5], [40, -3], [40, 3], [26, 5], [6, 9], [-40, 8]], 14.4, 3, SLATE2)),
  ...on(1, both([[12, 8], [-12, 33], [-20, 33], [-18, 8]], 17, 1.6, STEEL), both([[-26, 8], [-36, 20], [-42, 20], [-40, 8]], 17, 1.6, STEEL), both([[30, 4], [10, 10], [2, 10], [8, 4]], 17, 1.4, SLATE)),
  ...on(2, poly([[-40, -8], [6, -9], [26, -5], [40, -3], [40, 3], [26, 5], [6, 9], [-40, 8]], 17.6, 3.4, SLATE, { s: 0.92, sy: 0.5 }), poly([[40, -3], [56, -0.3], [56, 0.3], [40, 3]], 15, 4.5, SLATE2, { sy: 0.4, dx: -1 }), nozzle(-40, 0, 5)),
  // chin intake under the cockpit
  ...on(3, slab(6, 24, -5, 5, 8, 5, SLATE2, -700), face([[24.2, -4, 8.5], [24.2, 4, 8.5], [24.2, 4, 12.5], [24.2, -4, 12.5]], BLACK, -700), slab(-32, 8, -2.2, 2.2, 21, 2.5, SLATE2)),
  ...on(4, bubble(8, 34, 3.6, 21, '#c9a648'), mark(round(-8, 21, 3.4, 12), 18.8, RED), mark(round(-8, -21, 3.4, 12), 18.8, RED), beam([56, 0, 17], [64, 0, 17], 0.4, DARK)),
  ...on(0, missile(0, 21, 14), missile(0, -21, 14)),
  ...on(1, missile(-15, 34.6, 17), missile(-15, -34.6, 17)),
  ...on(5, fin(-36, -17, 0, 21, 18, 12, 0, STEEL)),
];
const jet5: Part[] = [
  // diamond wings and all-moving tailplanes
  ...on(1, both([[14, 11], [-13, 37], [-19, 37], [-26, 12]], 16, 1.8, '#77756f'), both([[-25, 12], [-37, 26], [-44, 25], [-38, 9]], 16, 1.6, '#6b6a66')),
  ...on(0, poly([[-37, -12], [8, -12], [20, -8], [34, -5], [56, -0.3], [56, 0.3], [34, 5], [20, 8], [8, 12], [-37, 12]], 13, 3, BLACK)),
  ...on(2, poly([[-37, -12], [8, -12], [20, -8], [34, -5], [56, -0.3], [56, 0.3], [34, 5], [20, 8], [8, 12], [-37, 12]], 16.8, 3, DARK, { s: 0.86, sy: 0.5 })),
  ...on(3, both([[20, 7], [8, 12], [-4, 12], [-4, 7]], 15, 4, '#6b6a66'), face([[20.2, 7, 13], [8.2, 12, 13], [8.2, 12, 18], [20.2, 7, 18]], BLACK), nozzle(-37, -4.5, 3.6), nozzle(-37, 4.5, 3.6), poly([[-30, -6], [14, -4], [28, 0], [14, 4], [-30, 6]], 19, 2.5, '#6b6a66', { s: 0.85 })),
  // weapons are carried inside: only the bay doors show
  ...on(4, bubble(14, 38, 3.4, 21, '#c9a648'), mark(box(-10, 8, 5.5, 9.5), 19.2, BLACK), mark(box(-10, 8, -9.5, -5.5), 19.2, BLACK), mark(round(-14, 24, 3, 10), 18, SLATE), mark(round(-14, -24, 3, 10), 18, SLATE)),
  // two canted fins, as on every real fifth-generation fighter
  ...on(5, fin(-32, -15, -9, 19, 13, 9, -6, '#77756f')),
  ...on(6, fin(-32, -15, 9, 19, 13, 9, 6, '#8a887f')),
];

/* ---- warships ----------------------------------------------------------- */

const hull = (len: number, w: number, h: number, c: string): Part[] => {
  const line: P[] = [[-len, -w * 0.8], [-len * 0.55, -w], [len * 0.45, -w], [len * 0.78, -w * 0.6], [len, 0], [len * 0.78, w * 0.6], [len * 0.45, w], [-len * 0.55, w], [-len, w * 0.8]];
  const scaled = (k: number): P[] => line.map(([x, y]) => [x * k, y * k]);
  return [...on(-2, poly(scaled(0.96), 0, 3, RED, { s: 1.02 })), ...on(-1, poly(scaled(0.98), 3, h - 3, c, { s: 1.03 }))];
};
const rails = (x0: number, x1: number, y: number, z: number): Part[] => [...Array.from({ length: Math.floor((x1 - x0) / 7) + 1 }, (_, i) => face([[x0 + i * 7, y, z], [x0 + i * 7 + 0.7, y, z], [x0 + i * 7 + 0.7, y, z + 3], [x0 + i * 7, y, z + 3]], DARK)), face([[x0, y, z + 2.6], [x1, y, z + 2.6], [x1, y, z + 3.2], [x0, y, z + 3.2]], DARK)];
/** A gun mount; `aft` turns it to face the stern. */
const mount = (x: number, z: number, aft = false, c = STEEL): Part[] => [drum(x, 0, 5.5, z, 1.5, DARK, 1, 10), poly([[x - 5, -4], [x + 3, -4], [x + 5, -2], [x + 5, 2], [x + 3, 4], [x - 5, 4]], z + 1.5, 4.5, c, { s: 0.85 }), ...beam([x + (aft ? -4 : 4), 0, z + 4], [x + (aft ? -17 : 17), 0, z + 4.5], 0.8, DARK)];
const lattice = (x: number, z: number, h: number): Part[] => [...beam([x - 3, -3, z], [x, 0, z + h], 0.6, DARK), ...beam([x - 3, 3, z], [x, 0, z + h], 0.6, DARK), ...beam([x + 3, 0, z], [x, 0, z + h], 0.6, DARK), slab(x - 0.6, x + 0.6, -8, 8, z + h * 0.72, 1, DARK), drum(x, 0, 2.4, z + h, 1.6, WHITE, 0.6, 8)];
const stack = (x: number, z: number, h: number, c: string): Part[] => [drum(x, 0, 4, z, h, c, 0.92, 10), drum(x, 0, 4.1, z + h, 2.5, BLACK, 1, 10)];
const windows = (x: number, y0: number, y1: number, z: number): Part => face([[x, y0, z], [x, y1, z], [x, y1, z + 2.4], [x, y0, z + 2.4]], BLACK);

const ship1: Part[] = [
  ...hull(70, 9.5, 11, HULL),
  ...on(1, rails(-60, 46, 9.6, 11), mount(46, 11), mount(31, 15, false), slab(24, 38, -5, 5, 11, 4, HULL), mount(-28, 11, true), mount(-44, 15, true), mount(-59, 11, true), slab(-51, -37, -5, 5, 11, 4, HULL)),
  ...on(2, slab(6, 22, -7, 7, 11, 8, HULL), slab(9, 20, -5.5, 5.5, 19, 6, CREAM), windows(20.2, -4, 4, 21), slab(-20, -8, -6, 6, 11, 5, HULL)),
  // two funnels with torpedo tubes between them
  ...on(3, stack(1, 11, 15, CREAM), stack(-12, 16, 9, CREAM), [-2.6, 0, 2.6].flatMap((y) => beam([-24, y, 17], [-16, y + 4, 17], 0.9, DARK))),
  ...on(4, lattice(13, 25, 24), lattice(-19, 16, 16), face([[-68, 0, 11], [-67, 0, 11], [-67, 0, 24], [-68, 0, 24]], DARK), face([[-67, 0, 24], [-76, 0, 22], [-67, 0, 18]], RED)),
];
const heli: Part[] = [slab(-6, 7, -3, 3, 2, 5, SLATE2), slab(7, 10, -2.2, 2.2, 2, 3.5, GLASS), ...beam([-6, 0, 5], [-17, 0, 6], 0.9, SLATE2), face([[-17, 0, 4], [-15, 0, 4], [-18, 0, 10], [-20, 0, 10]], SLATE2), ...beam([-13, -1, 8], [13, 1, 8], 0.5, BLACK), ...beam([1, -13, 8.2], [-1, 13, 8.2], 0.5, BLACK)];
const vls = (x: number, z: number, rows: number, cols: number): Part[] => Array.from({ length: rows * cols }, (_, i) => mark(box(x + (i % cols) * 3.4, x + (i % cols) * 3.4 + 2.6, -rows * 1.7 + Math.floor(i / cols) * 3.4, -rows * 1.7 + Math.floor(i / cols) * 3.4 + 2.6), z, BLACK));
const panel = (x: number, y: number, z: number): Part => face([[x, y - 3, z], [x, y + 3, z], [x, y + 5, z + 4], [x, y + 3, z + 8], [x, y - 3, z + 8], [x, y - 5, z + 4]], '#b9c3c8', 2);
const ship3: Part[] = [
  ...hull(78, 11, 12, HULL),
  ...on(1, rails(-30, 50, 11.2, 12), mount(52, 12), slab(30, 45, -7, 7, 12, 1.5, DECK), vls(31.5, 13.6, 3, 4), mark(box(-76, -52, -9, 9), 12.2, DECK), mark(box(-70, -58, -0.5, 0.5), 12.4, CREAM), mark(round(-64, 0, 7, 16), 12.3, DECK)),
  // faceted deckhouse carrying the fixed radar faces
  ...on(2, poly([[-4, -9], [20, -9], [27, -4], [27, 4], [20, 9], [-4, 9]], 12, 13, SLATE, { s: 0.88 }), slab(-24, -6, -8, 8, 12, 7, SLATE), poly(box(-50, -34, -8, 8), 12, 11, SLATE, { s: 0.92 })),
  ...on(3, panel(26, 2.4, 14), windows(25.6, -4, 4, 22.2), poly(box(4, 20, -7, 7), 25, 5, SLATE, { s: 0.82 }), windows(19, -5, 5, 26.4), stack(-13, 19, 9, SLATE2), stack(-28, 12, 13, SLATE2), slab(-22, -18, -6, -2, 19, 3, DECK), vls(-33, 12.4, 2, 2), face([[-34.2, -6, 12], [-34.2, 6, 12], [-34.2, 6, 20], [-34.2, -6, 20]], DARK)),
  ...on(4, lattice(7, 30, 24), drum(-44, 0, 3, 23, 3, WHITE, 0.9, 10), drum(-44, 0, 2, 26, 4, WHITE, 0.4, 10), drum(22, 0, 2.5, 30, 3, WHITE, 0.7, 8)),
  ...on(5, move(heli, { x: -63, y: 0, z: 12.6, s: 0.75 })),
];

/** A tiny parked fighter for a carrier deck or an apron. */
const deckJet: Part[] = [
  poly([[10, -5], [-12, -30], [-22, -30], [-18, -5], [-18, 5], [-22, 30], [-12, 30], [10, 5]], 2, 3, '#d5dbde'),
  poly([[-30, -5], [-40, -17], [-46, -17], [-42, -5], [-42, 5], [-46, 17], [-40, 17], [-30, 5]], 2, 3, '#d5dbde'),
  ...on(1, poly([[-42, -6], [22, -6], [46, -1], [46, 1], [22, 6], [-42, 6]], 3, 5, STEEL), slab(10, 24, -3, 3, 8, 3, BLACK)),
  ...on(2, fin(-40, -22, -5, 8, 14, 10, -4, STEEL), fin(-40, -22, 5, 8, 14, 10, 4, STEEL)),
];
export const parked = (x: number, y: number, z: number, a: number, s = 0.22): Part[] => move(deckJet, { x, y, z, s, a, bias: 3000 }).map((p) => ({ ...p, noShadow: true }));
const carrier: Part[] = [
  ...hull(82, 13, 14, HULL),
  // flight deck, with the angled landing deck running out to port (−y)
  ...on(1, poly([[-84, -15], [-46, -17], [-30, -30], [34, -30], [46, -18], [82, -10], [84, 9], [-20, 19], [-60, 19], [-84, 14]], 14, 4, DECK)),
  ...on(2, mark([[-82, -1], [30, -27], [32, -24], [-80, 4]], 18.1, '#5c6266'), mark([[-80, 1.2], [30, -25.4], [30.4, -24.6], [-79.6, 2.2]], 18.2, CREAM), mark([[-82, -3], [28, -29], [28.3, -28], [-81.7, -2]], 18.2, CREAM), mark([[-81, 5.6], [33, -22], [33.3, -21], [-80.7, 6.6]], 18.2, CREAM),
    [-62, -55, -48].map((x) => mark([[x, -9.5], [x + 1, -9.7], [x + 7, 11], [x + 6, 11.2]], 18.3, BLACK)),
    // four catapults: two on the bow, two on the angle
    [[34, -4, 78, -6], [34, 5, 78, 3], [-6, -15, 30, -25], [-2, -9, 34, -19]].map(([x0, y0, x1, y1]) => mark([[x0, y0 - 0.6], [x1, y1 - 0.6], [x1, y1 + 0.6], [x0, y0 + 0.6]], 18.4, CREAM)),
    // deck-edge lifts
    [[18, 9, 34, 15], [-4, 12, 12, 18], [-56, 11, -40, 18], [-40, -29, -26, -23]].map(([x0, y0, x1, y1]) => [mark(box(x0, x1, y0, y1), 18.3, '#878e93'), mark(box(x0 + 1, x0 + 2, y0 + 1, y1 - 1), 18.4, GOLD), mark(box(x1 - 2, x1 - 1, y0 + 1, y1 - 1), 18.4, GOLD)]).flat()),
  // island on the starboard side, aft of midships
  ...on(9, slab(-34, -14, 9, 17, 18, 8, STEEL), slab(-31, -17, 10, 16, 26, 7, STEEL), windows(-16.8, 10.5, 15.5, 29), face([[-30, 16.2, 28.5], [-19, 16.2, 28.5], [-19, 16.2, 31], [-30, 16.2, 31]], BLACK), slab(-29, -20, 11, 15, 33, 4, SLATE), ...beam([-25, 13, 37], [-25, 13, 54], 0.8, DARK), slab(-26, -24, 8, 18, 47, 1, DARK), drum(-25, 13, 3, 54, 2, WHITE, 0.6, 8), face([[-40, 13, 18], [-37, 13, 18], [-37, 13, 30], [-40, 13, 30]], DARK), drum(-39, 13, 3.6, 30, 1.5, DARK, 1, 10)),
  // air wing: on the bow, along the deck edge and on the catapults
  ...parked(58, -5, 18, 0), ...parked(64, 4, 18, 0), ...parked(8, -19, 18, -0.27), ...parked(46, 10, 18, -2.2), ...parked(30, 12, 18, -2.2), ...parked(-52, 13, 18, -1.6), ...parked(-65, 12, 18, -1.6), ...parked(-77, 9, 18, -1.6),
  ...move(heli, { x: -2, y: 7, z: 16, s: 0.6, bias: 2400 }).map((p) => ({ ...p, noShadow: true })),
];

/* ---- fires -------------------------------------------------------------- */

const wheel = (x: number, y: number, r: number): Part[] => [face(Array.from({ length: 12 }, (_, i): V => [x + Math.cos(i * 0.524) * r, y, r + Math.sin(i * 0.524) * r]), BLACK), face(Array.from({ length: 12 }, (_, i): V => [x + Math.cos(i * 0.524) * r, y - 3, r + Math.sin(i * 0.524) * r]), TRACK, -2), face(Array.from({ length: 8 }, (_, i): V => [x + Math.cos(i * 0.785) * r * 0.45, y + 0.2, r + Math.sin(i * 0.785) * r * 0.45]), '#8a8172', 2)];
const gunTowed: Part[] = [
  ...on(0, beam([-2, -7, 6], [-42, -18, 1.5], 1.8, OLIVE2), slab(-47, -41, -22, -15, 0, 4, DARK), wheel(0, -11, 7.5)),
  ...on(1, beam([-2, 7, 6], [-42, 18, 1.5], 1.8, OLIVE2), slab(-47, -41, 15, 22, 0, 4, DARK)),
  ...on(2, slab(-6, 8, -7, 7, 6, 7, OLIVE), slab(-14, -6, -4, 4, 10, 6, OLIVE2)),
  // recoil cylinder under a long elevated barrel
  ...on(3, beam([-8, 0, 16], [46, 0, 33], 1.7, OLIVE2), beam([0, 0, 13], [22, 0, 20], 1.4, DARK), beam([46, 0, 33], [54, 0, 35.5], 2.4, DARK)),
  ...on(4, face([[9, -12, 8], [9, -4, 8], [9, -4, 24], [9, -12, 22]], OLIVE), face([[9, 4, 8], [9, 12, 8], [9, 12, 22], [9, 4, 24]], OLIVE)),
  ...on(5, wheel(0, 13, 7.5), [0, 1, 2].map((i) => slab(-30 + i * 7, -25 + i * 7, 26, 34, 0, 4, SAND2))),
];
const gunSp: Part[] = [
  ...running(14, 34, 6, SAND2),
  ...on(2, poly([[-32, -13], [22, -13], [36, -8], [36, 8], [22, 13], [-32, 13]], 7, 8, SAND, { s: 0.96 })),
  ...on(3, grille(12, 24, 9, 15.2), slab(30, 33, 8, 11, 13, 3, CREAM), hatch(27, -6, 15, SAND2), beam([28, 0, 15], [34, 0, 27], 0.9, DARK)),
  ...on(4, poly([[-32, -13], [0, -13], [7, -9], [7, 9], [0, 13], [-32, 13]], 15, 14, SAND, { s: 0.9 })),
  ...on(5, slab(4, 11, -5, 5, 18, 8, SAND2), beam([8, 0, 22], [56, 0, 33], 1.8, SAND2), beam([29, 0, 26.8], [36, 0, 28.4], 2.8, SAND2), beam([56, 0, 33], [63, 0, 34.6], 2.8, DARK), face([[-26, 12.6, 17], [-16, 12.6, 17], [-16, 12.6, 26], [-26, 12.6, 26]], SAND2)),
  ...on(6, hatch(-10, -5, 29, SAND2), hatch(-22, 5, 29, SAND2), slab(-30, -29.4, -9, -8.4, 29, 14, BLACK), beam([-10, -5, 33], [4, -5, 33], 0.7, BLACK)),
];
const canister = (y: number): Part[] => [...beam([-42, y, 20], [20, y, 34], 4.2, OLIVE), ...[-30, -10, 8].flatMap((x) => beam([x, y, 20 + (x + 42) * 0.226], [x + 2, y, 20.45 + (x + 42) * 0.226], 4.8, DARK)), ...beam([20, y, 34], [23, y, 34.7], 3.4, CREAM)];
const missileTruck: Part[] = [
  ...on(0, [-34, -18, 14, 30].map((x) => wheel(x, -10, 7)).flat()),
  ...on(1, slab(-42, 46, -9, 9, 7, 5, SLATE2), slab(-46, -41, -14, -8, 0, 3, DARK), slab(-46, -41, 8, 14, 0, 3, DARK), slab(2, 8, -14, -8, 0, 3, DARK), slab(2, 8, 8, 14, 0, 3, DARK)),
  ...on(2, canister(-5)),
  ...on(3, canister(5), beam([-6, 0, 12], [-2, 0, 27], 1.4, DARK)),
  ...on(4, poly([[28, -11], [46, -11], [48, -8], [48, 8], [46, 11], [28, 11]], 12, 14, SLATE, { s: 0.9 }), windows(47.4, -7.5, 7.5, 19), face([[32, 11, 18], [42, 11, 18], [42, 11, 23], [32, 11, 23]], BLACK, 3), slab(30, 34, -8, 8, 26, 2, DARK)),
  ...on(5, [-34, -18, 14, 30].map((x) => wheel(x, 12, 7)).flat()),
];

export const FAMILIES: { name: string; models: { gen: string; name: string; parts: Part[] }[] }[] = [
  { name: 'Armour', models: [{ gen: 'Gen I', name: 'Cast-turret tank', parts: tank1 }, { gen: 'Gen III', name: 'Main battle tank', parts: tank3 }, { gen: 'Gen V', name: 'Unmanned-turret tank', parts: tank5 }] },
  { name: 'Aircraft', models: [{ gen: 'Gen III', name: 'Swept-wing fighter', parts: jet3 }, { gen: 'Gen IV', name: 'Multirole fighter', parts: jet4 }, { gen: 'Gen V', name: 'Stealth fighter', parts: jet5 }] },
  { name: 'Warships', models: [{ gen: 'Old', name: 'Gun destroyer', parts: ship1 }, { gen: 'Modern', name: 'Missile destroyer', parts: ship3 }, { gen: 'Capital', name: 'Aircraft carrier', parts: carrier }] },
  { name: 'Fires', models: [{ gen: 'Gen I', name: 'Towed howitzer', parts: gunTowed }, { gen: 'Gen III', name: 'Self-propelled gun', parts: gunSp }, { gen: 'Gen IV', name: 'Missile launcher', parts: missileTruck }] },
];
