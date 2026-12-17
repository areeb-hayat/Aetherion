/**
 * CITY CLUSTERS — the urban centre, sized by how many people live there.
 * Buildings only (no ground plate, trees or vehicles). Ten tiers: count and
 * height rise with population, so a remote island never gets skyscrapers.
 */
import { outline, type Part, type P } from './iso';
import { box } from './models';

const CREAM = '#efe3c2', SAND = '#d9c08c', WHITE = '#f4f0e4', STONE = '#c9c2b2', SLATE = '#8695a0', GLASS = '#5c86a8', STEEL = '#a7b2b8';
const ROOF = '#b5482f', ROOF2 = '#8a5a3c', ROOF3 = '#5f6f7a', WINDOW = '#3f5568';

/** Every part of one building sorts together by where the building stands. */
function together(cx: number, cy: number, parts: Part[]): Part[] {
  return parts.map((p, i) => {
    const v = 'face' in p ? p.face : outline(p).low.map(([x, y]) => [x, y, p.z + p.h / 2] as const);
    const own = v.reduce((a, [x, y, z]) => a + x + y + z * 1.3, 0) / v.length;
    return { ...p, bias: cx + cy + i * 0.001 - own };
  });
}
const sheet = (pts: [number, number, number][], c: string): Part => ({ face: pts, c });
/** Window bands on the two walls we see. */
function windows(x0: number, x1: number, y0: number, y1: number, z0: number, h: number, floor: number, c = WINDOW): Part[] {
  const out: Part[] = [];
  for (let z = z0 + floor * 0.45; z + floor * 0.35 < z0 + h; z += floor) {
    const t = z + floor * 0.35;
    out.push(sheet([[x0 + 1.6, y1, z], [x1 - 1.6, y1, z], [x1 - 1.6, y1, t], [x0 + 1.6, y1, t]], c));
    out.push(sheet([[x1, y0 + 1.6, z], [x1, y1 - 1.6, z], [x1, y1 - 1.6, t], [x1, y0 + 1.6, t]], c));
  }
  return out;
}
/** A house with a pitched roof; `turn` runs the ridge the other way. */
function house(x: number, y: number, w = 14, d = 11, h = 8, roof = ROOF, turn = false, wall = CREAM): Part[] {
  const [a, b] = turn ? [d, w] : [w, d];
  const x0 = x - a / 2, x1 = x + a / 2, y0 = y - b / 2, y1 = y + b / 2;
  const top: Part = { pts: box(x0 - 1, x1 + 1, y0 - 1, y1 + 1), z: h, h: 6, c: roof, high: (turn ? [[x - 0.4, y0 - 1], [x + 0.4, y0 - 1], [x + 0.4, y1 + 1], [x - 0.4, y1 + 1]] : [[x0 - 1, y - 0.4], [x1 + 1, y - 0.4], [x1 + 1, y + 0.4], [x0 - 1, y + 0.4]]) as P[] };
  return together(x, y, [{ pts: box(x0, x1, y0, y1), z: 0, h, c: wall }, sheet([[x - 2, y1, 0], [x + 1.5, y1, 0], [x + 1.5, y1, 5], [x - 2, y1, 5]], ROOF2), top]);
}
/** A flat-roofed block with a parapet. */
function block(x: number, y: number, w: number, d: number, h: number, c = SAND, cap = STONE): Part[] {
  const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2;
  return together(x, y, [{ pts: box(x0, x1, y0, y1), z: 0, h, c }, ...windows(x0, x1, y0, y1, 0, h, 8), { pts: box(x0 - 0.8, x1 + 0.8, y0 - 0.8, y1 + 0.8), z: h, h: 2, c: cap }]);
}
/** A tower in setbacks: each step narrower than the one under it. */
function tower(x: number, y: number, w: number, h: number, c = GLASS, steps = 1, spire = 0): Part[] {
  const parts: Part[] = [];
  let z = 0, s = w;
  for (let i = 0; i < steps; i++) {
    const hh = steps === 1 ? h : h * [0.55, 0.3, 0.15][i] * (steps === 2 ? 1.18 : 1);
    const x0 = x - s / 2, x1 = x + s / 2, y0 = y - s / 2, y1 = y + s / 2;
    parts.push({ pts: box(x0, x1, y0, y1), z, h: hh, c }, ...windows(x0, x1, y0, y1, z, hh, 7, c === GLASS ? '#cfe0ea' : WINDOW), { pts: box(x0, x1, y0, y1), z: z + hh, h: 1.6, c: WHITE });
    z += hh + 1.6; s *= 0.68;
  }
  if (spire) parts.push({ pts: box(x - 0.9, x + 0.9, y - 0.9, y + 0.9), z, h: spire, c: ROOF3 });
  return together(x, y, parts);
}

export interface CityTier { code: string; name: string; upTo: number; parts: Part[] }

/** `upTo` is the province population this tier covers. */
export const CITY_TIERS: CityTier[] = [
  { code: 'CTY-01', name: 'Outpost', upTo: 10_000, parts: [...house(-8, -2), ...house(10, 8, 11, 10, 7, ROOF2)] },
  { code: 'CTY-02', name: 'Hamlet', upTo: 30_000, parts: [...house(-12, -10), ...house(10, -8, 12, 10, 8, ROOF2, true), ...house(-6, 12, 12, 10, 7), ...house(16, 12, 10, 9, 7, ROOF3)] },
  { code: 'CTY-03', name: 'Village', upTo: 80_000, parts: [...block(-4, -18, 16, 12, 16, CREAM, ROOF2), ...house(-24, -4), ...house(18, -14, 13, 11, 8, ROOF2, true), ...house(-12, 12, 13, 11, 8, ROOF3), ...house(10, 8), ...house(28, 8, 11, 10, 7, ROOF2)] },
  { code: 'CTY-04', name: 'Town', upTo: 200_000, parts: [...block(-18, -20, 15, 14, 22), ...block(4, -22, 18, 13, 18, CREAM), ...house(26, -14, 13, 11, 9, ROOF, true), ...house(-28, 4), ...block(-6, -2, 14, 14, 26, WHITE), ...house(16, 6, 14, 11, 9, ROOF2), ...house(-18, 22, 13, 11, 8, ROOF3), ...house(4, 24), ...house(30, 20, 11, 10, 8, ROOF2)] },
  { code: 'CTY-05', name: 'Large town', upTo: 500_000, parts: [...block(-22, -22, 15, 15, 32), ...block(0, -26, 16, 14, 40, CREAM), ...block(22, -20, 15, 15, 28, SLATE), ...block(-30, 2, 14, 14, 22, CREAM), ...block(-8, -2, 16, 15, 30, WHITE), ...block(16, 4, 17, 13, 20), ...house(-22, 24, 14, 11, 9), ...house(0, 24, 14, 11, 9, ROOF2), ...house(24, 24, 13, 11, 9, ROOF3)] },
  { code: 'CTY-06', name: 'Small city', upTo: 1_000_000, parts: [...block(-24, -20, 15, 15, 34), ...tower(-2, -24, 15, 62, STEEL), ...block(22, -20, 16, 15, 38, CREAM), ...block(-28, 4, 15, 14, 26, SLATE), ...block(-6, 0, 15, 15, 34, WHITE), ...block(18, 4, 16, 14, 28), ...block(-18, 24, 16, 12, 16, CREAM, ROOF2), ...block(8, 26, 18, 12, 18, SAND, ROOF3), ...house(30, 24, 12, 10, 9)] },
  { code: 'CTY-07', name: 'City', upTo: 2_000_000, parts: [...tower(-24, -22, 16, 56, GLASS), ...tower(0, -26, 17, 84, STEEL, 2), ...block(24, -22, 16, 16, 44, CREAM), ...block(-30, 2, 15, 15, 32), ...tower(-6, 0, 15, 52, SLATE), ...block(18, 2, 16, 16, 36, WHITE), ...block(-20, 24, 16, 13, 22, SLATE), ...block(4, 26, 17, 13, 18, CREAM, ROOF2), ...block(28, 24, 13, 13, 24)] },
  { code: 'CTY-08', name: 'Big city', upTo: 5_000_000, parts: [...tower(-26, -24, 16, 78, STEEL, 2), ...tower(-2, -28, 18, 108, GLASS, 2, 10), ...tower(24, -22, 16, 70, SLATE), ...tower(-30, 2, 15, 48, CREAM), ...tower(-6, -2, 16, 74, GLASS), ...tower(20, 2, 15, 56, STEEL), ...block(-22, 24, 17, 14, 30), ...block(2, 26, 17, 13, 36, WHITE), ...block(26, 24, 15, 14, 24, CREAM)] },
  { code: 'CTY-09', name: 'Metropolis', upTo: 10_000_000, parts: [...tower(-28, -26, 16, 100, GLASS, 2), ...tower(-4, -30, 19, 138, STEEL, 3, 14), ...tower(22, -26, 17, 112, GLASS, 2, 8), ...tower(-32, 0, 15, 66, SLATE), ...tower(-8, -4, 17, 92, GLASS, 2), ...tower(18, -2, 16, 78, CREAM), ...tower(36, 6, 12, 52, STEEL), ...block(-24, 24, 17, 15, 40, WHITE), ...tower(0, 26, 15, 46, SLATE), ...block(24, 26, 17, 14, 32)] },
  { code: 'CTY-10', name: 'Megacity', upTo: Infinity, parts: [...tower(-34, -26, 15, 112, SLATE, 2), ...tower(-12, -34, 17, 146, GLASS, 3, 12), ...tower(12, -32, 20, 182, STEEL, 3, 24), ...tower(36, -22, 15, 118, GLASS, 2, 8), ...tower(-34, 2, 15, 84, GLASS), ...tower(-12, -6, 17, 124, STEEL, 2, 10), ...tower(14, -4, 18, 134, GLASS, 3, 10), ...tower(38, 6, 13, 76, CREAM), ...tower(-26, 24, 15, 64, STEEL), ...tower(-4, 22, 16, 82, SLATE, 2), ...tower(20, 24, 16, 70, GLASS), ...block(42, 28, 13, 13, 36, WHITE)] },
];

export const cityTier = (population: number): CityTier => CITY_TIERS.find((t) => population <= t.upTo) ?? CITY_TIERS[CITY_TIERS.length - 1];
