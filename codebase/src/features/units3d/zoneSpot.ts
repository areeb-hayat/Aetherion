/** Where a drawing stands in a zone (the point farthest from its edges) and how
 *  big it may be there. Sizes grow gently with zoom and stop, so nothing turns huge
 *  close up and nothing turns microscopic in a small zone. */
import { ringsOfZone, type Zone } from '@/sim/zones';

export interface Spot { at: [number, number]; r: number }
const cache = new WeakMap<Zone, Spot>();

export function spotOf(zone: Zone): Spot {
  let out = cache.get(zone);
  if (out) return out;
  const rings = ringsOfZone(zone);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of rings) for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, l[i + 1]); y1 = Math.max(y1, l[i + 1]); }
  out = { at: zone.c, r: 0 };
  for (let gx = 1; gx < 12; gx++) for (let gy = 1; gy < 12; gy++) {
    const x = x0 + ((x1 - x0) * gx) / 12, y = y0 + ((y1 - y0) * gy) / 12;
    let odd = false, near = Infinity;
    for (const l of rings) for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) {
      const ax = l[j], ay = l[j + 1], bx = l[i] - ax, by = l[i + 1] - ay;
      if ((l[i + 1] > y) !== (ay > y) && x < ((ax - l[i]) * (y - l[i + 1])) / (ay - l[i + 1]) + l[i]) odd = !odd;
      const t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1)));
      near = Math.min(near, Math.hypot(x - ax - bx * t, y - ay - by * t));
    }
    if (odd && near > out.r) out = { at: [x, y], r: near };
  }
  if (!out.r) out = { at: zone.c, r: zone.r };
  cache.set(zone, out);
  return out;
}

/** Widths in screen pixels. `rad` is the clear radius around the spot. */
export const DRAW = { dev: 150, city: 210, cityLeast: 80, unit: 100, unitLeast: 42, least: 30, chip: 20, beside: 40 };
/** What fits: inside the circle, growing as its square root once there is room. */
export const widthFor = (rad: number, most: number): number => Math.min(most, 1.8 * rad, 13 * Math.sqrt(rad));
