/** More developments, installations and the drawn terrain set. */
import type { Part, V } from './iso';
import { box, round } from './models';

const GOLD = '#e3bd62', GREEN = '#9dbb7a', DARKGREEN = '#739a68', WATER = '#9cc3d6', EARTH = '#c3a77f', CREAM = '#efe6cd', RED = '#cb6c52', STEEL = '#a7b2b8', DARK = '#6d675f', GLASS = '#9fc3d8', CONCRETE = '#d2ccbd', WOOD = '#a98560', YELLOW = '#ecc55a', WHITE = '#f6f2e8', ROCK = '#bdb6ad', SNOW = '#fbfaf6', SAND = '#ead9a8';

const slab = (x0: number, x1: number, y0: number, y1: number, z: number, h: number, c: string, bias = 0): Part => ({ pts: box(x0, x1, y0, y1), z, h, c, bias });
const drum = (x: number, y: number, r: number, z: number, h: number, c: string, top = 1, bias = 0, n = 12): Part => ({ pts: round(x, y, r, n), z, h, c, top: { s: top }, bias });
const flat = (pts: [number, number][], c: string, z = 0.5, bias = -60): Part => ({ face: pts.map(([x, y]) => [x, y, z] as V), c, bias });
const strip = (x0: number, x1: number, y0: number, y1: number, c: string, z = 0.6, bias = -55) => flat([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c, z, bias);
const hut = (x: number, y: number, w: number, d: number, h: number, wall = CREAM, roof = RED): Part[] => [slab(x, x + w, y, y + d, 0, h, wall), { pts: box(x - 1, x + w + 1, y - 1, y + d + 1), z: h, h: d * 0.35, c: roof, top: { s: 0.92, sy: 0.12 }, bias: 4 }];

const road: Part[] = [strip(-48, 48, -9, 9, DARK), ...Array.from({ length: 6 }, (_, i) => strip(-42 + i * 16, -34 + i * 16, -1, 1, CREAM, 0.8, -50)), slab(-20, -8, -7, -1, 2, 6, YELLOW), slab(10, 20, 1, 7, 2, 6, STEEL)];
const highway: Part[] = [strip(-48, 48, -18, -3, DARK), strip(-48, 48, 3, 18, DARK), strip(-48, 48, -2, 2, GREEN, 0.7, -52), ...Array.from({ length: 6 }, (_, i) => [strip(-42 + i * 16, -34 + i * 16, -11, -10, CREAM, 0.8, -50), strip(-42 + i * 16, -34 + i * 16, 10, 11, CREAM, 0.8, -50)]).flat(), slab(-26, -12, -15, -8, 2, 8, RED), slab(14, 28, 7, 14, 2, 8, CREAM)];
const bridge: Part[] = [strip(-48, 48, -30, 30, EARTH, 0.3, -70), strip(-18, 18, -30, 30, WATER, 0.5, -65), ...[-12, 8].map((x) => slab(x, x + 5, -6, 6, 0, 14, CONCRETE)), slab(-44, 44, -8, 8, 14, 3, STEEL, 6), ...[-30, -12, 8, 26].map((x) => slab(x, x + 2, -8, -6, 17, 10, DARK, 8)), slab(-30, 28, -8, -6.5, 26, 2, DARK, 12)];
const tunnel: Part[] = [drum(12, -4, 30, 0, 14, ROCK, 0.8, -10, 9), drum(14, -6, 22, 14, 12, ROCK, 0.6, -4, 9), drum(16, -8, 12, 26, 12, SNOW, 0.2, 2, 9), strip(-48, -14, -6, 10, DARK), { face: [[-15, -6, 0], [-15, 10, 0], [-15, 8, 12], [-15, -4, 12]], c: DARK, bias: 20 }];
const riverPort: Part[] = [strip(-48, 48, 2, 34, WATER), slab(-44, 30, -26, 2, 0, 4, WOOD, -40), ...hut(-38, -22, 20, 14, 10), ...hut(-12, -22, 16, 14, 8, CREAM, DARK), slab(14, 17, -6, -3, 4, 24, YELLOW, 4), slab(12, 19, -6, 18, 28, 3, YELLOW, 10), { pts: [[-22, 10], [18, 10], [28, 17], [18, 24], [-22, 24]], z: 1, h: 6, c: DARK, bias: -5 }, slab(-16, -4, 13, 21, 7, 6, RED, 4), slab(0, 12, 13, 21, 7, 6, GOLD, 4)];
const depot: Part[] = [...[-38, -6].map((x): Part[] => [slab(x, x + 28, -24, -4, 0, 10, STEEL), { pts: box(x, x + 28, -24, -4), z: 10, h: 7, c: STEEL, top: { s: 1, sy: 0.2 }, bias: 4 }]).flat(), ...[[-30, 8], [-14, 8], [2, 8], [-30, 20], [-14, 20]].map(([x, y]) => slab(x, x + 12, y, y + 9, 0, 8, GREEN, 2)), slab(20, 34, 10, 20, 3, 7, DARK), slab(35, 41, 10, 20, 3, 9, GREEN, 3)];
const coalPlant: Part[] = [slab(-34, 6, -14, 16, 0, 20, CONCRETE), drum(22, -16, 14, 0, 30, CREAM, 0.7), drum(22, -16, 9.8, 30, 4, DARK, 1, 6), drum(28, 14, 11, 0, 24, CREAM, 0.7), drum(-24, -22, 4, 0, 48, CREAM, 1, 2), drum(-24, -22, 4.3, 40, 4, RED, 1, 8), drum(-10, 26, 12, 0, 8, DARK, 0.1)];
const nuclear: Part[] = [drum(-20, -10, 17, 0, 40, CREAM, 0.68), drum(-20, -10, 11.6, 40, 4, WHITE, 1.1, 6), drum(18, -16, 17, 0, 40, CREAM, 0.68), drum(18, -16, 11.6, 40, 4, WHITE, 1.1, 6), drum(16, 16, 13, 0, 14, CONCRETE, 1, 2), drum(16, 16, 13, 14, 9, CONCRETE, 0.35, 4), slab(-30, -6, 14, 28, 0, 11, STEEL)];
const solar: Part[] = [...Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c): Part => { const x = -40 + c * 20, y = -30 + r * 17; return { face: [[x, y, 9], [x + 16, y, 9], [x + 16, y + 10, 2], [x, y + 10, 2]], c: '#6f93b8', bias: 0 }; })).flat(), ...hut(32, 24, 14, 10, 7)];
const wind: Part[] = ([[-26, -14], [6, -22], [24, 10], [-12, 18]] as const).flatMap(([x, y]): Part[] => [drum(x, y, 2.4, 0, 40, WHITE, 0.6, 0, 8), { face: [[x, y + 2, 40], [x - 2, y + 2, 58], [x + 2, y + 2, 58]], c: WHITE, bias: 12 }, { face: [[x, y + 2, 40], [x + 16, y + 2, 33], [x + 14, y + 2, 30]], c: WHITE, bias: 12 }, { face: [[x, y + 2, 40], [x - 16, y + 2, 34], [x - 13, y + 2, 31]], c: WHITE, bias: 12 }, drum(x, y + 2, 2.6, 38, 4, RED, 1, 16, 8)]);
const dam: Part[] = [strip(-46, 46, -32, -4, WATER), strip(-8, 8, 6, 34, WATER), { pts: box(-42, 42, -6, 6), z: 0, h: 24, c: CONCRETE, top: { s: 1, sy: 0.5 } }, ...[-26, -8, 10].map((x): Part => ({ face: [[x, 6.2, 4], [x + 12, 6.2, 4], [x + 12, 4, 18], [x, 4, 18]], c: WHITE, bias: 16 })), ...hut(24, 12, 16, 12, 9, CREAM, DARK)];
const refinery: Part[] = [...[[-32, -18], [-32, 8], [-12, -24]].map(([x, y]) => [drum(x, y, 10, 0, 13, CREAM), drum(x, y, 10, 13, 3, CREAM, 0.35, 3)]).flat(), ...[6, 16, 26].map((x, i) => drum(x, -10, 3.6, 0, 40 - i * 8, STEEL, 1, 2, 8)), slab(-4, 34, 6, 9, 6, 2, YELLOW, 4), slab(-4, 34, 14, 17, 10, 2, RED, 6), drum(34, -22, 2, 0, 46, DARK, 1, 8, 6), { face: [[34, -22, 46], [38, -22, 54], [34, -22, 60], [31, -22, 53]], c: YELLOW, bias: 24 }];
const barracks: Part[] = [...[-28, -8, 12].map((y) => hut(-40, y, 34, 12, 9, CREAM, '#8a9a6a')).flat(), strip(2, 42, -30, 24, EARTH), ...[[10, -20], [20, -20], [30, -20], [10, -8], [20, -8], [30, -8]].map(([x, y]) => slab(x, x + 4, y, y + 4, 0, 9, '#8a9a6a')), slab(22, 23, 12, 13, 0, 34, DARK, 6), { face: [[23, 12.5, 34], [36, 12.5, 32], [23, 12.5, 24]], c: RED, bias: 14 }];
const navalYard: Part[] = [strip(-48, 48, -4, 36, WATER), slab(-48, 48, -32, -4, 0, 5, CONCRETE, -40), ...[-28, 6].map((x) => [slab(x, x + 4, -4, 26, 0, 8, CONCRETE, -20), slab(x + 22, x + 26, -4, 26, 0, 8, CONCRETE, -20)]).flat(), { pts: [[-22, 4], [-10, 4], [-8, 22], [-16, 30], [-24, 22]], z: 1, h: 8, c: STEEL }, slab(-19, -13, 8, 16, 9, 8, DARK, 4), ...hut(-40, -28, 26, 16, 12, STEEL, DARK), slab(20, 23, -22, -19, 5, 34, YELLOW, 4), slab(2, 40, -22, -19, 39, 3, YELLOW, 10)];
const silo: Part[] = [strip(-40, 40, -30, 30, EARTH), ...[[-18, -10], [16, 8]].map(([x, y]) => [drum(x, y, 14, 0, 4, CONCRETE, 0.9, -20), drum(x, y, 8, 4, 1, DARK, 1, -10), drum(x, y, 3.4, 5, 16, WHITE, 1, 0, 8), drum(x, y, 3.4, 21, 8, RED, 0.1, 4, 8)]).flat(), ...hut(18, -26, 16, 12, 8, CONCRETE, DARK)];
const sam: Part[] = [strip(-36, 36, -28, 28, EARTH), ...[[-18, -12], [-18, 14]].map(([x, y]): Part[] => [slab(x - 10, x + 10, y - 7, y + 7, 0, 7, '#8a9a6a'), { face: [[x - 8, y - 4, 10], [x + 12, y - 4, 24], [x + 12, y + 4, 24], [x - 8, y + 4, 10]], c: WHITE, bias: 10 }]).flat(), slab(14, 28, -6, 8, 0, 9, '#8a9a6a'), { face: [[21, -8, 12], [21, 10, 12], [15, 10, 30], [15, -8, 30]], c: STEEL, bias: 8 }];
const radar: Part[] = [drum(-4, 0, 15, 0, 10, CONCRETE, 0.8), drum(-4, 0, 4, 10, 16, STEEL, 1, 2), drum(-4, 0, 18, 26, 8, WHITE, 1.05, 6), drum(-4, 0, 19, 34, 12, WHITE, 0.45, 10), ...hut(18, 12, 18, 14, 9)];
const hospital: Part[] = [slab(-30, 24, -20, 8, 0, 22, WHITE), slab(-10, 6, 8, 22, 0, 12, WHITE, 4), slab(-6, 2, -12, 0, 22, 2, WHITE, 6), strip(-4.2, 0.2, -12, 0, RED, 24.6, 40), strip(-8, 4, -8.2, -3.8, RED, 24.8, 42), ...[-24, -14, 8, 16].map((x): Part => ({ face: [[x, 8.2, 6], [x + 5, 8.2, 6], [x + 5, 8.2, 16], [x, 8.2, 16]], c: GLASS, bias: 6 })), slab(28, 40, 12, 20, 3, 8, WHITE), slab(32, 36, 12, 20, 11, 2, RED, 4)];
const university: Part[] = [strip(-42, 42, -30, 30, GREEN, 0.2, -70), slab(-30, 30, -24, -8, 0, 18, CREAM), ...[-24, -12, 0, 12, 24].map((x) => drum(x, -4, 2.2, 0, 16, WHITE, 1, 6, 8)), { pts: box(-32, 32, -26, -1), z: 18, h: 9, c: RED, top: { s: 0.96, sy: 0.15 }, bias: 10 }, drum(0, -16, 9, 26, 8, WHITE, 1, 14), drum(0, -16, 9, 34, 8, '#8fb0a0', 0.2, 16), ...[-34, 30].map((x) => drum(x, 18, 6, 0, 14, DARKGREEN, 0.2, 2, 6))];
const refugees: Part[] = [strip(-42, 42, -30, 30, SAND), ...[[-32, -22], [-10, -22], [12, -22], [-32, 0], [-10, 0], [12, 0], [-10, 18]].map(([x, y]): Part => ({ pts: box(x, x + 16, y, y + 11), z: 0, h: 9, c: WHITE, top: { s: 0.96, sy: 0.08 } })), drum(32, 18, 6, 0, 12, STEEL)];

/** Stacked contour layers: the drawn terrain. */
const steps = (x: number, y: number, r: number, n: number, c: string, cap?: string): Part[] =>
  Array.from({ length: n }, (_, i): Part => ({ pts: round(x + i * 1.6, y - i * 1.2, r * (1 - (i * 0.82) / n), 11), z: i * 6, h: 6, c: cap && i >= n - 2 ? cap : c, bias: i * 9 }));
const pad = (c: string): Part => ({ pts: box(-46, 46, -36, 36), z: -6, h: 6, c, bias: -200 });
const cones = (spots: [number, number][], c: string, h = 13): Part[] => spots.map(([x, y]) => drum(x, y, 5.5, 0, h, c, 0.1, 0, 6));
const tufts = (spots: [number, number][], c: string): Part[] => spots.map(([x, y]): Part => ({ face: [[x - 4, y, 0], [x - 2, y, 6], [x, y, 1], [x + 2, y, 7], [x + 4, y, 0]], c, bias: 0 }));
const scatter: [number, number][] = [[-32, -22], [-14, -26], [8, -20], [28, -24], [-28, -2], [-4, 0], [20, -4], [36, 6], [-34, 20], [-12, 22], [12, 18], [28, 24]];
const PASTEL = '#e7d6a6';

export const MORE: { code: string; group: string; name: string; parts: Part[] }[] = [
  ...([['TRN-01', 'Road', road], ['TRN-02', 'Highway', highway], ['TRN-03', 'Bridge', bridge], ['TRN-04', 'Tunnel', tunnel], ['TRN-05', 'River port', riverPort], ['TRN-06', 'Supply depot', depot]] as const).map(([code, name, parts]) => ({ code, group: 'Transport', name, parts })),
  ...([['PWR-01', 'Coal power station', coalPlant], ['PWR-02', 'Nuclear power station', nuclear], ['PWR-03', 'Solar farm', solar], ['PWR-04', 'Wind farm', wind], ['PWR-05', 'Dam', dam], ['PWR-06', 'Refinery', refinery]] as const).map(([code, name, parts]) => ({ code, group: 'Power and fuel', name, parts })),
  ...([['MIL-01', 'Barracks', barracks], ['MIL-02', 'Naval yard', navalYard], ['MIL-03', 'Missile silo', silo], ['MIL-04', 'Air defence site', sam], ['MIL-05', 'Radar station', radar]] as const).map(([code, name, parts]) => ({ code, group: 'Military sites', name, parts })),
  ...([['CIV-01', 'Hospital', hospital], ['CIV-02', 'University', university], ['CIV-03', 'Refugee camp', refugees]] as const).map(([code, name, parts]) => ({ code, group: 'Society', name, parts })),
  ...([
    ['TER-01', 'Plain', [pad(PASTEL)]],
    ['TER-02', 'Hills', [pad(PASTEL), ...steps(-16, -4, 26, 3, PASTEL), ...steps(22, 10, 18, 2, PASTEL)]],
    ['TER-03', 'Highlands', [pad(PASTEL), ...steps(0, 0, 36, 4, PASTEL)]],
    ['TER-04', 'Mountains', [pad(PASTEL), ...steps(-8, -2, 32, 8, PASTEL), ...steps(24, 14, 18, 5, PASTEL)]],
    ['TER-05', 'Alpine peaks', [pad(PASTEL), ...steps(0, 0, 34, 10, PASTEL, SNOW)]],
    ['TER-06', 'Forest', [pad(PASTEL), ...cones(scatter, DARKGREEN)]],
    ['TER-07', 'Rainforest', [pad(PASTEL), ...scatter.map(([x, y]) => drum(x, y, 7, 0, 10, DARKGREEN, 0.55, 0, 8))]],
    ['TER-08', 'Grassland', [pad(PASTEL), ...tufts(scatter, GREEN)]],
    ['TER-09', 'Desert dunes', [pad(SAND), ...[[-18, -12], [14, 6], [-10, 20]].map(([x, y]): Part => ({ pts: [[x - 22, y], [x, y - 7], [x + 24, y], [x, y + 3]], z: 0, h: 6, c: SAND, top: { s: 0.5 } }))]],
    ['TER-10', 'Wetland', [pad(PASTEL), flat([[-30, -18], [6, -24], [18, -4], [-8, 6], [-34, -2]], WATER), flat([[0, 12], [30, 4], [38, 24], [8, 28]], WATER), ...tufts(scatter.slice(4, 9), DARKGREEN)]],
    ['TER-11', 'Polar ice', [pad(SNOW), ...steps(-12, -6, 20, 2, SNOW), ...steps(20, 12, 14, 2, SNOW)]],
    ['TER-12', 'River', [pad(PASTEL), flat([[-46, -10], [-14, -16], [10, 4], [46, -2], [46, 12], [6, 18], [-18, -2], [-46, 4]], WATER)]],
  ] as [string, string, Part[]][]).map(([code, name, parts]) => ({ code, group: 'Terrain', name, parts })),
];
