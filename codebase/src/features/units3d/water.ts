/** Where a waterside thing stands: on the map's own river or coast, facing it.
 *  All points are Equal-Earth units, the map's own. */
import { mapControl } from '@/map/mapControl';
import { nearestSea } from '@/sim/geography';
import { reachById, reachesAt } from '@/sim/reaches';
import { useWorldStore } from '@/store/worldStore';
import type { Province } from '@/types';

/** `at` is on the water's edge; `toward` is a unit vector from the drawing's land side to its water side. */
export interface Seat { at: [number, number]; toward: [number, number] }

const unit = (x: number, y: number): [number, number] => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/** The point of the province's biggest river nearest its middle, and the way across it. */
export function riverSeat(p: Province): Seat | null {
  const reach = reachesAt(p.id).map((id) => reachById(id)!).sort((a, b) => b.importance - a.importance)[0];
  if (!reach || reach.pts.length < 4) return null;
  const [cx, cy] = p.centroid;
  let best = 0, near = Infinity;
  for (let i = 0; i < reach.pts.length; i += 2) {
    const d = Math.hypot(reach.pts[i] - cx, reach.pts[i + 1] - cy);
    if (d < near) { near = d; best = i; }
  }
  const a = Math.max(0, best - 2), b = Math.min(reach.pts.length - 2, best + 2);
  const [nx, ny] = unit(-(reach.pts[b + 1] - reach.pts[a + 1]), reach.pts[b] - reach.pts[a]);
  const at: [number, number] = [reach.pts[best], reach.pts[best + 1]];
  // point away from the province's middle: the land side stays ours
  const sign = (at[0] - cx) * nx + (at[1] - cy) * ny >= 0 ? 1 : -1;
  return { at, toward: [nx * sign, ny * sign] };
}

/** The province's shore nearest open sea, and the way out from it. */
export function coastSeat(p: Province): Seat | null {
  const sea = nearestSea(p);
  const to = sea == null ? undefined : useWorldStore.getState().provinces.get(sea)?.centroid;
  if (!to) return null;
  let at: [number, number] | null = null, out: [number, number] = [0, 0], near = Infinity;
  for (const loop of mapControl.outline(p.id)) {
    for (let i = 0; i < loop.length; i++) {
      const d = Math.hypot(loop[i][0] - to[0], loop[i][1] - to[1]);
      if (d >= near) continue;
      near = d;
      at = loop[i];
      // square to the shore here, on the seaward side
      const prev = loop[(i + loop.length - 2) % loop.length], next = loop[(i + 2) % loop.length];
      const [nx, ny] = unit(-(next[1] - prev[1]), next[0] - prev[0]);
      const sign = (to[0] - loop[i][0]) * nx + (to[1] - loop[i][1]) * ny >= 0 ? 1 : -1;
      out = [nx * sign, ny * sign];
    }
  }
  return at && { at, toward: out };
}

/** Drawings that belong on water, and which water. */
export const WATERSIDE: Record<string, (p: Province) => Seat | null> = {
  Port: (p) => coastSeat(p) ?? riverSeat(p),
  'Naval yard': (p) => coastSeat(p),
  'Fishing harbour': (p) => coastSeat(p) ?? riverSeat(p),
  'River port': riverSeat,
  Dam: riverSeat,
};

/** The turn, on screen, that points a drawing's water side (+y) along `toward`.
 *  Quantised so the map only ever draws a handful of turns of each thing. */
export function turnFor({ at, toward }: Seat): number {
  const a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
  if (!mapControl.project(at[0], at[1], a) || !mapControl.project(at[0] + toward[0] * 0.002, at[1] + toward[1] * 0.002, b)) return 0;
  const sx = b.x - a.x, sy = b.y - a.y;
  // undo the isometric projection to find that direction on the model's ground
  const heading = Math.atan2(sy - sx / 1.732, sx / 1.732 + sy);
  return Math.round((heading - Math.PI / 2) / (Math.PI / 8));
}
export const TURN = Math.PI / 8;
