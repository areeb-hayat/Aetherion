/** Developments and resource sites, built from the same card shapes as units.
 *  Footprint about 90 x 70. */
import type { Part, V } from './iso';
import { box, round } from './models';

const GOLD = '#d9a93f', GREEN = '#7d9a52', DARKGREEN = '#55753f', WATER = '#6f9bb5', EARTH = '#a5855c', CREAM = '#e9dfc4', RED = '#b5482f', STEEL = '#8b969c', DARK = '#57524a', GLASS = '#7fa6bd', CONCRETE = '#bdb6a6', WOOD = '#8a6440', COAL = '#47423d', YELLOW = '#e3b93c';

const slab = (x0: number, x1: number, y0: number, y1: number, z: number, h: number, c: string, bias = 0): Part => ({ pts: box(x0, x1, y0, y1), z, h, c, bias });
const tank = (x: number, y: number, r: number, h: number, c = CREAM): Part[] => [{ pts: round(x, y, r, 12), z: 0, h, c }, { pts: round(x, y, r, 12), z: h, h: r * 0.35, c, top: { s: 0.35 } }];
/** A house with a gable roof. */
const house = (x: number, y: number, w: number, d: number, h: number, wall: string, roof: string): Part[] => [
  slab(x, x + w, y, y + d, 0, h, wall),
  { face: [[x, y, h], [x + w, y, h], [x + w, y + d / 2, h + d * 0.45], [x, y + d / 2, h + d * 0.45]], c: roof, bias: 2 },
  { face: [[x, y + d, h], [x + w, y + d, h], [x + w, y + d / 2, h + d * 0.45], [x, y + d / 2, h + d * 0.45]], c: roof, bias: 4 },
  { face: [[x + w, y, h], [x + w, y + d, h], [x + w, y + d / 2, h + d * 0.45]], c: wall, bias: 5 },
  { face: [[x + w / 2 - 2, y + d + 0.2, 0], [x + w / 2 + 2, y + d + 0.2, 0], [x + w / 2 + 2, y + d + 0.2, h * 0.6], [x + w / 2 - 2, y + d + 0.2, h * 0.6]], c: DARK, bias: 6 },
];
/** Striped ground: crop rows, paddies, plantation lines. */
const field = (a: string, b: string, x0 = -44, x1 = 44, y0 = -32, y1 = 32, n = 8): Part[] =>
  Array.from({ length: n }, (_, i): Part => ({ face: [[x0, y0 + (i * (y1 - y0)) / n, 0.5], [x1, y0 + (i * (y1 - y0)) / n, 0.5], [x1, y0 + ((i + 1) * (y1 - y0)) / n, 0.5], [x0, y0 + ((i + 1) * (y1 - y0)) / n, 0.5]], c: i % 2 ? b : a, bias: -60 }));
/** A lattice tower: four legs drawn as sheets and cross braces. */
const derrick = (x: number, y: number, h: number, c = DARK): Part[] => [
  ...[[-9, -9], [9, -9], [-9, 9], [9, 9]].map(([dx, dy]): Part => ({ face: [[x + dx - 1.2, y + dy, 0], [x + dx + 1.2, y + dy, 0], [x + dx * 0.25 + 0.8, y + dy * 0.25, h], [x + dx * 0.25 - 0.8, y + dy * 0.25, h]], c, bias: dy })),
  ...[0.3, 0.6].map((k): Part => { const r = 9 * (1 - 0.75 * k); return slab(x - r, x + r, y - r, y + r, h * k, 1.5, c, 2); }),
  slab(x - 3, x + 3, y - 3, y + 3, h, 4, RED, 20),
];
const tree = (x: number, y: number, s = 1, c = DARKGREEN): Part[] => [slab(x - 1, x + 1, y - 1, y + 1, 0, 5 * s, WOOD), { pts: round(x, y, 6 * s, 6), z: 4 * s, h: 11 * s, c, top: { s: 0.12 } }];
const trees = (spots: [number, number][], c?: string) => spots.flatMap(([x, y], i) => tree(x, y, 0.8 + (i % 3) * 0.18, c));
const chimney = (x: number, y: number, h: number): Part[] => [{ pts: round(x, y, 3.6, 8), z: 0, h, c: CREAM }, { pts: round(x, y, 3.9, 8), z: h - 7, h: 4, c: RED, bias: 6 }];
const heap = (x: number, y: number, r: number, c: string): Part => ({ pts: round(x, y, r, 7), z: 0, h: r * 0.8, c, top: { s: 0.12 } });
const truck = (x: number, y: number, c = YELLOW): Part[] => [slab(x, x + 13, y, y + 8, 3, 6, c), slab(x + 14, x + 20, y, y + 8, 3, 8, CREAM), ...[x + 3, x + 16].map((w): Part => ({ pts: round(w, y + 8, 2.6), z: 0, h: 3.5, c: DARK, bias: 8 }))];

const oil: Part[] = [...derrick(-20, -8, 52), ...tank(24, -18, 11, 14), ...tank(30, 8, 8, 11),
  slab(-6, 22, 12, 18, 0, 3, DARK), { face: [[6, 15, 3], [10, 15, 3], [8, 15, 18]], c: RED, bias: 8 }, { face: [[-8, 15, 14], [20, 15, 20], [20, 15, 23], [-8, 15, 17]], c: DARK, bias: 10 }, slab(18, 25, 13, 17, 13, 11, RED, 12), slab(-20, 24, -1, 1, 1, 2, STEEL)];
const gas: Part[] = [...tank(-18, -10, 13, 20, STEEL), ...tank(12, -14, 13, 20, STEEL), ...derrick(30, 12, 30), slab(-30, 30, 8, 11, 3, 3, YELLOW, 4), slab(-18, -15, -2, 10, 3, 3, YELLOW), slab(12, 15, -6, 10, 3, 3, YELLOW), ...house(-32, 16, 18, 14, 9, CREAM, RED)];
const mine = (ore: string): Part[] => [...derrick(-18, -12, 40, WOOD), ...house(-2, -26, 26, 18, 11, CREAM, DARK), heap(24, 10, 16, ore), heap(4, 18, 10, ore), slab(-30, 8, 4, 8, 6, 2, DARK), ...truck(-34, 18)];
const farm = (a: string, b: string): Part[] => [...field(a, b), ...house(-38, -28, 22, 16, 11, RED, CREAM), ...tank(-8, -22, 6, 20, STEEL), ...tank(5, -22, 6, 16, STEEL), ...truck(8, 12, RED)];
const paddy: Part[] = [...field(WATER, '#8fb07a', -44, 44, -32, 32, 10), ...[-22, 0, 22].map((x): Part => ({ face: [[x, -32, 1], [x + 2, -32, 1], [x + 2, 32, 1], [x, 32, 1]], c: EARTH, bias: -55 })), ...house(-36, -28, 20, 15, 9, CREAM, WOOD), ...trees([[30, -22], [38, -14]])];
const ranch: Part[] = [...field(GREEN, '#8aa75c'), ...house(-36, -28, 24, 18, 12, RED, DARK), ...[-40, -28, -16, -4, 8, 20, 32, 42].map((x) => slab(x, x + 1.5, 28, 29.5, 0, 7, WOOD)), slab(-40, 43, 28, 29, 4, 1.5, WOOD, 2), ...[[-8, -4], [14, 8], [28, -12], [-22, 12], [4, 20]].flatMap(([x, y], i): Part[] => [slab(x, x + 10, y, y + 6, 4, 6, i % 2 ? CREAM : WOOD), slab(x + 9, x + 13, y + 1, y + 5, 7, 5, i % 2 ? DARK : WOOD, 3), slab(x + 1, x + 2.5, y + 4, y + 5.5, 0, 4, DARK), slab(x + 8, x + 9.5, y + 4, y + 5.5, 0, 4, DARK)])];
const fishing: Part[] = [{ face: [[-44, -6, 0.5], [44, -6, 0.5], [44, 34, 0.5], [-44, 34, 0.5]], c: WATER, bias: -60 }, ...house(-30, -30, 24, 17, 10, CREAM, RED), slab(-8, -2, -12, 26, 1, 3, WOOD),
  ...[[6, 2], [16, 18]].flatMap(([x, y]): Part[] => [{ pts: [[x, y], [x + 18, y], [x + 25, y + 5], [x + 18, y + 10], [x, y + 10]], z: 1, h: 5, c: RED, top: { s: 1.06 } }, slab(x + 4, x + 12, y + 2, y + 8, 6, 5, CREAM, 3), slab(x + 15, x + 16, y + 4, y + 5, 6, 14, DARK, 8)])];
const timber: Part[] = [...trees([[-38, -26], [-26, -30], [-12, -24], [-34, -12], [-20, -10], [34, -28], [40, -10]]), ...house(-2, -20, 28, 19, 11, WOOD, DARK), ...[0, 1, 2].flatMap((i): Part[] => [slab(-30, -2, 8 + i * 7, 13 + i * 7, 0, 5, EARTH), slab(-27, -5, 10 + i * 7, 14 + i * 7, 5, 5, WOOD, 4)]), ...truck(12, 16)];

const factory: Part[] = [slab(-36, 20, -18, 18, 0, 18, CONCRETE), ...[-36, -22, -8, 6].flatMap((x): Part[] => [{ face: [[x, -18, 18], [x + 14, -18, 18], [x + 14, 18, 18], [x, 18, 18]], c: DARK, bias: 1 }, { face: [[x, -18, 30], [x, 18, 30], [x + 14, 18, 18], [x + 14, -18, 18]], c: RED, bias: 6 }, { face: [[x, -18, 18], [x, 18, 18], [x, 18, 30], [x, -18, 30]], c: GLASS, bias: 4 }, { face: [[x, 18, 18], [x + 14, 18, 18], [x, 18, 30]], c: CONCRETE, bias: 8 }]), ...chimney(30, -14, 46), ...chimney(34, 2, 38), ...tank(34, 20, 7, 10), ...truck(-22, 24)];
const railway: Part[] = [...[-9, 7].map((y): Part => slab(-48, 48, y, y + 2, 1, 1.5, DARK, -40)), ...Array.from({ length: 14 }, (_, i) => slab(-47 + i * 7, -44 + i * 7, -11, 11, 0, 1, WOOD, -50)), slab(-40, -14, -7, 7, 4, 12, RED), slab(-12, 14, -7, 7, 4, 11, STEEL), slab(16, 36, -7, 7, 4, 10, DARK), slab(16, 25, -7, 7, 14, 7, DARK, 4), { pts: round(32, 0, 3), z: 14, h: 8, c: DARK, bias: 6 }, ...house(-30, -34, 30, 16, 9, CREAM, RED), slab(10, 12, -26, -24, 0, 22, DARK), slab(6, 16, -26, -24, 22, 4, RED, 6)];
const fort: Part[] = [slab(-36, 36, -30, -24, 0, 12, CONCRETE), slab(-36, -30, -24, 24, 0, 12, CONCRETE), slab(30, 36, -24, 24, 0, 12, CONCRETE), slab(-36, -8, 24, 30, 0, 12, CONCRETE), slab(8, 36, 24, 30, 0, 12, CONCRETE), ...[[-36, -30], [30, -30], [-36, 24], [30, 24]].flatMap(([x, y]): Part[] => [slab(x - 3, x + 9, y - 3, y + 9, 0, 18, STEEL, 2), slab(x, x + 6, y, y + 6, 18, 4, DARK, 6)]), { pts: round(-4, -4, 15, 8), z: 0, h: 11, c: CONCRETE, top: { s: 0.65 } }, slab(4, 26, -5, -3, 7, 2.5, DARK, 10), slab(16, 17, 10, 11, 0, 26, DARK, 8), { face: [[17, 10.5, 26], [30, 10.5, 24], [17, 10.5, 18]], c: RED, bias: 12 }];
const port: Part[] = [{ face: [[-46, 2, 0.5], [46, 2, 0.5], [46, 36, 0.5], [-46, 36, 0.5]], c: WATER, bias: -60 }, slab(-46, 46, -30, 2, 0, 4, CONCRETE, -40), ...[[-40, RED], [-26, GOLD], [-12, STEEL], [-33, GREEN]].map(([x, c], i): Part => slab(x as number, (x as number) + 12, -24 + (i === 3 ? 10 : 0), -16 + (i === 3 ? 10 : 0), 4, 7, c as string)), ...[[4, -8], [18, -8], [4, 0], [18, 0]].map(([x, y]) => slab(x, x + 2, y, y + 2, 4, 30, YELLOW, 4)), slab(2, 22, -10, 4, 34, 4, YELLOW, 8), slab(9, 13, -6, 24, 38, 3, YELLOW, 12), slab(10, 12, 18, 20, 24, 14, DARK, 14), { pts: [[-30, 14], [14, 14], [28, 22], [14, 30], [-30, 30]], z: 1, h: 8, c: DARK, bias: -10, top: { s: 1.05 } }, slab(-28, -18, 17, 27, 9, 12, CREAM, 6), ...[-12, 0].map((x) => slab(x, x + 10, 18, 26, 9, 6, RED, 4))];
const airfield: Part[] = [{ face: [[-50, 6, 0.5], [50, 6, 0.5], [50, 24, 0.5], [-50, 24, 0.5]], c: DARK, bias: -60 }, ...Array.from({ length: 6 }, (_, i): Part => ({ face: [[-44 + i * 16, 14, 1], [-36 + i * 16, 14, 1], [-36 + i * 16, 16, 1], [-44 + i * 16, 16, 1]], c: CREAM, bias: -55 })), ...[-42, -16].flatMap((x): Part[] => [slab(x, x + 22, -28, -8, 0, 9, STEEL), { pts: box(x, x + 22, -28, -8), z: 9, h: 8, c: STEEL, top: { s: 1, sy: 0.35 }, bias: 4 }, { face: [[x + 4, -7.8, 0], [x + 18, -7.8, 0], [x + 18, -7.8, 9], [x + 4, -7.8, 9]], c: DARK, bias: 8 }]), slab(22, 30, -24, -16, 0, 30, CREAM), slab(19, 33, -27, -13, 30, 8, GLASS, 6), slab(18, 34, -28, -12, 38, 2, DARK, 9), { face: [[-4, 2, 3], [8, -1, 3], [8, 5, 3]], c: CREAM, bias: 12 }, slab(-6, 14, 1, 3, 1, 3, CREAM, 10)];
const city: Part[] = [...([[-30, -20, 14, 34, GLASS], [-10, -26, 16, 50, STEEL], [14, -18, 13, 40, GLASS], [-28, 4, 16, 22, CREAM], [2, 2, 14, 28, CONCRETE], [26, 6, 14, 18, CREAM]] as const).flatMap(([x, y, w, h, c]): Part[] => [slab(x, x + w, y, y + w, 0, h, c), ...Array.from({ length: Math.floor(h / 9) }, (_, i): Part => ({ face: [[x + 2, y + w + 0.2, 4 + i * 9] as V, [x + w - 2, y + w + 0.2, 4 + i * 9], [x + w - 2, y + w + 0.2, 8 + i * 9], [x + 2, y + w + 0.2, 8 + i * 9]], c: DARK, bias: 3 })), slab(x + 3, x + w - 3, y + 3, y + w - 3, h, 3, DARK, 6)]), ...trees([[-40, 24], [-4, 26], [36, 26]])];

const m = (gen: string, name: string, parts: Part[]) => ({ gen, name, parts });
export const WORKS = [
  { name: 'Energy', models: [m('Fuel', 'Oil field', oil), m('Fuel', 'Gas works', gas), m('Fuel', 'Coal mine', mine(COAL))] },
  { name: 'Land', models: [m('Food', 'Wheat farm', farm(GOLD, '#c4922f')), m('Food', 'Rice paddies', paddy), m('Food', 'Ranch', ranch)] },
  { name: 'Harvest', models: [m('Food', 'Fishing harbour', fishing), m('Cash crop', 'Plantation', farm(GREEN, DARKGREEN)), m('Industry', 'Sawmill', timber)] },
  { name: 'Ores', models: [m('Metal', 'Iron mine', mine(RED)), m('Precious', 'Gold mine', mine(GOLD)), m('Strategic', 'Uranium mine', mine(YELLOW))] },
  { name: 'Works', models: [m('Economy', 'Industry', factory), m('Economy', 'Rail hub', railway), m('Military', 'Fortification', fort)] },
  { name: 'Hubs', models: [m('Trade', 'Port', port), m('Military', 'Airfield', airfield), m('Special', 'City district', city)] },
];
export const WORK = new Map(WORKS.flatMap((f) => f.models).map((x) => [x.name, x.parts]));
