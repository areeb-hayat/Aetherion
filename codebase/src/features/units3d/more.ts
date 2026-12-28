/** More developments, installations and the drawn terrain set. */
import { BARGE, TRAIN } from './vehicles';
import type { Part, V } from './iso';
import { beam, box, round } from './models';
import { SITES } from './sites';

const GOLD = '#e3bd62', GREEN = '#9dbb7a', DARKGREEN = '#739a68', CREAM = '#efe6cd', RED = '#cb6c52', STEEL = '#a7b2b8', DARK = '#6d675f', GLASS = '#9fc3d8', CONCRETE = '#d2ccbd', WOOD = '#a98560', YELLOW = '#ecc55a', WHITE = '#f6f2e8', ROCK = '#bdb6ad', SNOW = '#fbfaf6', SAND = '#ead9a8';

const slab = (x0: number, x1: number, y0: number, y1: number, z: number, h: number, c: string, bias = 0): Part => ({ pts: box(x0, x1, y0, y1), z, h, c, bias });
const drum = (x: number, y: number, r: number, z: number, h: number, c: string, top = 1, bias = 0, n = 8): Part => ({ pts: round(x, y, r, n), z, h, c, top: { s: top }, bias });
const flat = (pts: [number, number][], c: string, z = 0.5, bias = -60): Part => ({ face: pts.map(([x, y]) => [x, y, z] as V), c, bias });
const strip = (x0: number, x1: number, y0: number, y1: number, c: string, z = 0.6, bias = -55) => flat([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c, z, bias);
const hut = (x: number, y: number, w: number, d: number, h: number, wall = CREAM, roof = RED): Part[] => [slab(x, x + w, y, y + d, 0, h, wall), { pts: box(x - 1, x + w + 1, y - 1, y + d + 1), z: h, h: d * 0.35, c: roof, top: { s: 0.92, sy: 0.12 }, bias: 4 }];

const road: Part[] = [strip(-48, 48, -9, 9, DARK), ...Array.from({ length: 6 }, (_, i) => strip(-42 + i * 16, -34 + i * 16, -1, 1, CREAM, 0.8, -50)), slab(-20, -8, -7, -1, 2, 6, YELLOW), slab(10, 20, 1, 7, 2, 6, STEEL)];
const highway: Part[] = [strip(-48, 48, -18, -3, DARK), strip(-48, 48, 3, 18, DARK), strip(-48, 48, -2, 2, GREEN, 0.7, -52), ...Array.from({ length: 6 }, (_, i) => [strip(-42 + i * 16, -34 + i * 16, -11, -10, CREAM, 0.8, -50), strip(-42 + i * 16, -34 + i * 16, 10, 11, CREAM, 0.8, -50)]).flat(), slab(-26, -12, -15, -8, 2, 8, RED), slab(14, 28, 7, 14, 2, 8, CREAM)];
const bridge: Part[] = [strip(-48, -20, -8, 8, DARK), strip(20, 48, -8, 8, DARK), ...[-12, 8].map((x) => slab(x, x + 5, -6, 6, 0, 14, CONCRETE)), slab(-44, 44, -8, 8, 14, 3, STEEL, 6), ...[-30, -12, 8, 26].map((x) => slab(x, x + 2, -8, -6, 17, 10, DARK, 8)), slab(-30, 28, -8, -6.5, 26, 2, DARK, 12)];
const tunnel: Part[] = [drum(12, -4, 30, 0, 14, ROCK, 0.8, -10, 9), drum(14, -6, 22, 14, 12, ROCK, 0.6, -4, 9), drum(16, -8, 12, 26, 12, SNOW, 0.2, 2, 9), strip(-48, -14, -6, 10, DARK), { face: [[-15, -6, 0], [-15, 10, 0], [-15, 8, 12], [-15, -4, 12]], c: DARK, bias: 20 }];
const riverPort: Part[] = [slab(-44, 30, -26, 2, 0, 4, WOOD, -40), ...hut(-38, -22, 20, 14, 10), ...hut(-12, -22, 16, 14, 8, CREAM, DARK), slab(14, 17, -6, -3, 4, 24, YELLOW, 4), slab(12, 19, -6, 18, 28, 3, YELLOW, 10), { pts: [[-22, 10], [18, 10], [28, 17], [18, 24], [-22, 24]], z: 1, h: 6, c: DARK, bias: -5 }, slab(-16, -4, 13, 21, 7, 6, RED, 4), slab(0, 12, 13, 21, 7, 6, GOLD, 4)];
const coalPlant: Part[] = [slab(-34, 6, -14, 16, 0, 20, CONCRETE), drum(22, -16, 14, 0, 30, CREAM, 0.7), drum(22, -16, 9.8, 30, 4, DARK, 1, 6), drum(28, 14, 11, 0, 24, CREAM, 0.7), drum(-24, -22, 4, 0, 48, CREAM, 1, 2), drum(-24, -22, 4.3, 40, 4, RED, 1, 8), drum(-10, 26, 12, 0, 8, DARK, 0.1)];
const nuclear: Part[] = [drum(-20, -10, 17, 0, 40, CREAM, 0.68), drum(-20, -10, 11.6, 40, 4, WHITE, 1.1, 6), drum(18, -16, 17, 0, 40, CREAM, 0.68), drum(18, -16, 11.6, 40, 4, WHITE, 1.1, 6), drum(16, 16, 13, 0, 14, CONCRETE, 1, 2), drum(16, 16, 13, 14, 9, CONCRETE, 0.35, 4), slab(-30, -6, 14, 28, 0, 11, STEEL)];
const solar: Part[] = [...Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c): Part => { const x = -40 + c * 20, y = -30 + r * 17; return { face: [[x, y, 9], [x + 16, y, 9], [x + 16, y + 10, 2], [x, y + 10, 2]], c: '#6f93b8', bias: 0 }; })).flat(), ...hut(32, 24, 14, 10, 7)];
const wind: Part[] = ([[-26, -14], [6, -22], [24, 10], [-12, 18]] as const).flatMap(([x, y]): Part[] => [drum(x, y, 2.4, 0, 40, WHITE, 0.6, 0, 8), { face: [[x, y + 2, 40], [x - 2, y + 2, 58], [x + 2, y + 2, 58]], c: WHITE, bias: 12 }, { face: [[x, y + 2, 40], [x + 16, y + 2, 33], [x + 14, y + 2, 30]], c: WHITE, bias: 12 }, { face: [[x, y + 2, 40], [x - 16, y + 2, 34], [x - 13, y + 2, 31]], c: WHITE, bias: 12 }, drum(x, y + 2, 2.6, 38, 4, RED, 1, 16, 8)]);
/** A drilling platform on four legs: deck, derrick, crane and flare. */
const rig: Part[] = [...([[-22, -16], [18, -16], [-22, 12], [18, 12]] as const).map(([x, y]) => drum(x, y, 3.4, 0, 18, YELLOW, 0.9, 0, 8)), slab(-30, 28, -22, 20, 18, 5, STEEL, 10), slab(-26, -6, -18, 0, 23, 11, CREAM, 14), slab(2, 24, 4, 16, 23, 7, RED, 14), drum(10, -8, 7, 23, 34, DARK, 0.15, 16, 4), drum(10, -8, 1.6, 57, 6, RED, 1, 20, 6), ...beam([24, -18, 23], [44, -30, 36], 1.6, DARK), { face: [[44, -30, 36], [48, -32, 44], [50, -30, 35]], c: GOLD, bias: 30 }];
/** Turbines standing in the water, each on its yellow footing. */
const seaWind: Part[] = ([[-26, -14], [10, -20], [22, 14], [-14, 16]] as const).flatMap(([x, y]): Part[] => [drum(x, y, 6, 0, 5, YELLOW, 0.9, -6, 8), drum(x, y, 2.4, 5, 36, WHITE, 0.6, 0, 8), { face: [[x, y + 2, 40], [x - 2, y + 2, 58], [x + 2, y + 2, 58]], c: WHITE, bias: 12 }, { face: [[x, y + 2, 40], [x + 16, y + 2, 33], [x + 14, y + 2, 30]], c: WHITE, bias: 12 }, { face: [[x, y + 2, 40], [x - 16, y + 2, 34], [x - 13, y + 2, 31]], c: WHITE, bias: 12 }, drum(x, y + 2, 2.6, 38, 4, RED, 1, 16, 8)]);
const dam: Part[] = [{ pts: box(-42, 42, -6, 6), z: 0, h: 24, c: CONCRETE, top: { s: 1, sy: 0.5 } }, ...[-26, -8, 10].map((x): Part => ({ face: [[x, 6.2, 4], [x + 12, 6.2, 4], [x + 12, 4, 18], [x, 4, 18]], c: WHITE, bias: 16 })), ...hut(24, 12, 16, 12, 9, CREAM, DARK)];
const refinery: Part[] = [...[[-32, -18], [-32, 8], [-12, -24]].map(([x, y]) => [drum(x, y, 10, 0, 13, CREAM), drum(x, y, 10, 13, 3, CREAM, 0.35, 3)]).flat(), ...[6, 16, 26].map((x, i) => drum(x, -10, 3.6, 0, 40 - i * 8, STEEL, 1, 2, 8)), slab(-4, 34, 6, 9, 6, 2, YELLOW, 4), slab(-4, 34, 14, 17, 10, 2, RED, 6), drum(34, -22, 2, 0, 46, DARK, 1, 8, 6), { face: [[34, -22, 46], [38, -22, 54], [34, -22, 60], [31, -22, 53]], c: YELLOW, bias: 24 }];
const hospital: Part[] = [slab(-30, 24, -20, 8, 0, 22, WHITE), slab(-10, 6, 8, 22, 0, 12, WHITE, 4), slab(-6, 2, -12, 0, 22, 2, WHITE, 6), strip(-4.2, 0.2, -12, 0, RED, 24.6, 40), strip(-8, 4, -8.2, -3.8, RED, 24.8, 42), ...[-24, -14, 8, 16].map((x): Part => ({ face: [[x, 8.2, 6], [x + 5, 8.2, 6], [x + 5, 8.2, 16], [x, 8.2, 16]], c: GLASS, bias: 6 })), slab(28, 40, 12, 20, 3, 8, WHITE), slab(32, 36, 12, 20, 11, 2, RED, 4)];
const university: Part[] = [strip(-42, 42, -30, 30, GREEN, 0.2, -70), slab(-30, 30, -24, -8, 0, 18, CREAM), ...[-24, -12, 0, 12, 24].map((x) => drum(x, -4, 2.2, 0, 16, WHITE, 1, 6, 8)), { pts: box(-32, 32, -26, -1), z: 18, h: 9, c: RED, top: { s: 0.96, sy: 0.15 }, bias: 10 }, drum(0, -16, 9, 26, 8, WHITE, 1, 14), drum(0, -16, 9, 34, 8, '#8fb0a0', 0.2, 16), ...[-34, 30].map((x) => drum(x, 18, 6, 0, 14, DARKGREEN, 0.2, 2, 6))];
const refugees: Part[] = [strip(-42, 42, -30, 30, SAND), ...[[-32, -22], [-10, -22], [12, -22], [-32, 0], [-10, 0], [12, 0], [-10, 18]].map(([x, y]): Part => ({ pts: box(x, x + 16, y, y + 11), z: 0, h: 9, c: WHITE, top: { s: 0.96, sy: 0.08 } })), drum(32, 18, 6, 0, 12, STEEL)];

/** Elevation as contour layers: an irregular outline that shrinks and drifts as it climbs. */
const rise = (x: number, y: number, r: number, n: number, seed: number): Part[] => Array.from({ length: n }, (_, i): Part => {
  const k = 1 - (i * 0.8) / n;
  const pts = Array.from({ length: 16 }, (_, j): [number, number] => {
    const a = (j / 16) * Math.PI * 2;
    const wob = 1 + 0.2 * Math.sin(2 * a + seed) + 0.12 * Math.sin(3 * a + seed * 2.3 + i * 0.5);
    return [x + i * 1.4 + Math.cos(a) * r * k * wob * 1.25, y - i + Math.sin(a) * r * k * wob * 0.85];
  });
  return { pts, z: i * 4.5, h: 4.5, c: '#e7d6a6', bias: i * 40 };
});

export const MORE: { code: string; group: string; name: string; parts: Part[] }[] = [
  ...([['TRN-01', 'Road', road], ['TRN-02', 'Highway', highway], ['TRN-03', 'Bridge', bridge], ['TRN-04', 'Tunnel', tunnel], ['TRN-05', 'River port', riverPort], ['TRN-06', 'Supply depot', SITES.depot], ['TRN-07', 'Freight train', TRAIN], ['TRN-08', 'River barge', BARGE]] as const).map(([code, name, parts]) => ({ code, group: 'Transport', name, parts })),
  ...([['PWR-01', 'Coal power station', coalPlant], ['PWR-07', 'Gas power station', coalPlant], ['PWR-02', 'Nuclear power station', nuclear], ['PWR-03', 'Solar farm', solar], ['PWR-04', 'Wind farm', wind], ['PWR-05', 'Dam', dam], ['PWR-06', 'Refinery', refinery], ['SEA-01', 'Offshore rig', rig], ['SEA-02', 'Offshore wind farm', seaWind]] as const).map(([code, name, parts]) => ({ code, group: 'Power and fuel', name, parts })),
  ...([['MIL-01', 'Barracks', SITES.barracks], ['MIL-02', 'Naval base', SITES.navalYard], ['MIL-03', 'Missile silo', SITES.silo], ['MIL-04', 'Air defence site', SITES.sam], ['MIL-07', 'Shield site', SITES.sam], ['MIL-08', 'Large shield site', SITES.sam], ['MIL-09', 'Trenches', SITES.fort], ['MIL-10', 'Bunkers', SITES.fort], ['MIL-11', 'Deep bunkers', SITES.fort], ['MIL-05', 'Radar station', SITES.radar]] as const).map(([code, name, parts]) => ({ code, group: 'Military sites', name, parts })),
  ...([['IND-01', 'Steelworks', coalPlant], ['IND-02', 'Smelter', refinery], ['IND-03', 'Electronics plant', SITES.depot], ['IND-04', 'Explosives works', refinery], ['IND-05', 'Missile factory', SITES.depot], ['IND-06', 'Aircraft factory', SITES.depot], ['IND-07', 'Naval shipyard', SITES.depot], ['IND-08', 'Tank and gun factory', SITES.depot]] as const).map(([code, name, parts]) => ({ code, group: 'Industry', name, parts })),
  ...([['CIV-01', 'Hospital', hospital], ['CIV-02', 'University', university], ['CIV-03', 'Refugee camp', refugees]] as const).map(([code, name, parts]) => ({ code, group: 'Society', name, parts })),
  ...([['TER-02', 'Hills', [...rise(-24, -6, 30, 3, 1), ...rise(26, 14, 22, 2, 4)]], ['TER-03', 'Highlands', rise(0, 0, 44, 4, 2)], ['TER-04', 'Mountains', [...rise(-10, -4, 40, 7, 3), ...rise(28, 16, 22, 4, 5)]], ['TER-05', 'Alpine peaks', [...rise(-4, 0, 42, 9, 6), ...rise(30, -14, 18, 5, 7)]]] as [string, string, Part[]][])
    .map(([code, name, parts]) => ({ code, group: 'Terrain (elevation only)', name, parts })),
];
