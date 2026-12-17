/** Sizing a city cluster to its zone. Every tier shares one scale, taken from
 *  the room the largest cluster needs, so a village looks small beside a city. */
import { outline, project, type Part, type V } from './iso';
import { CITY_TIERS } from './cities';

export interface Box { left: number; right: number; top: number; bottom: number }

const boxOf = (parts: Part[]): Box => {
  const pts = parts.flatMap((p): V[] => ('face' in p ? p.face : [...outline(p).low, ...outline(p).high])).map(project);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};
export const CITY_BOX = new Map(CITY_TIERS.map((t) => [t.code, boxOf(t.parts)]));
const all = [...CITY_BOX.values()];
const HALF_W = Math.max(...all.map((b) => b.right - b.left)) / 2;
const HALF_H = Math.max(...all.map((b) => b.bottom - b.top)) / 2;

/** Smaller than this a cluster is mud: wait for more zoom. Larger than this it swamps the map. */
export const CITY_MIN = 0.12, CITY_MAX = 1.1;
/** A tiny urban zone does not shrink its city below this share of the map's drawing scale. */
export const CITY_FLOOR = 0.5;
/** Every province shows its city, even where the ground is narrower than this (a river delta, an islet). */
export const CITY_LEAST = 0.25;

/** `want`, or less until the cluster's box is on the province's own ground. */
export function onGround(x: number, y: number, box: Box, want: number, inside: (x: number, y: number) => boolean): number {
  const hw = (box.right - box.left) / 2, hh = (box.bottom - box.top) / 2;
  const at = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  for (let s = want; s >= CITY_MIN; s *= 0.85) if (at.every(([i, j]) => inside(x + i * hw * s, y + j * hh * s))) return s;
  return 0;
}

/** The largest scale at which the biggest cluster, centred on (x, y), stays
 *  inside the zone's screen outline. */
export function cityScale(x: number, y: number, loops: number[][]): number {
  let k = CITY_MAX / 0.94;
  for (const l of loops) for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) {
    for (let t = 0; t < 1; t += 0.125) {
      const dx = Math.abs(l[j] + (l[i] - l[j]) * t - x), dy = Math.abs(l[j + 1] + (l[i + 1] - l[j + 1]) * t - y);
      k = Math.min(k, Math.max(dx / HALF_W, dy / HALF_H));
    }
  }
  // a little air inside the border
  return k * 0.94;
}
