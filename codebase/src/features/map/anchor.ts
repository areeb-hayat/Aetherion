/** Pins a drawn SVG group to the ground between redraws: three map points are
 *  remembered with where they were on screen, and every map frame the group is
 *  moved by the transform that takes them to where they are now. */
import { mapControl } from '@/map/mapControl';

export interface Anchor { x: number; y: number; sx: number; sy: number }

/** Three corners of a wide triangle, out of the points that are on screen. */
export function anchorsOf(points: readonly (readonly [number, number])[]): Anchor[] {
  const on = points.flatMap(([x, y]) => {
    const p = { x: 0, y: 0 };
    return mapControl.project(x, y, p) ? [{ x, y, sx: p.x, sy: p.y }] : [];
  });
  if (on.length < 3) return on;
  const far = (from: Anchor[]) => on.reduce((m, a) => {
    const d = (b: Anchor) => (from.length === 1
      ? Math.hypot(b.sx - from[0].sx, b.sy - from[0].sy)
      : Math.abs((from[1].sx - from[0].sx) * (b.sy - from[0].sy) - (from[1].sy - from[0].sy) * (b.sx - from[0].sx)));
    return d(a) > d(m) ? a : m;
  });
  const a = far([on[0]]), b = far([a]), c = far([a, b]);
  return [a, b, c];
}

/** The SVG matrix from the anchors' old places to their places now. */
export function pinned(anchors: readonly Anchor[]): string {
  if (!anchors.length) return '';
  const p = { x: 0, y: 0 };
  const now = anchors.map((a) => (mapControl.project(a.x, a.y, p) ? [p.x, p.y] : null));
  if (now.some((n) => !n)) return '';
  const [a, b, c] = anchors, [na, nb, nc] = now as number[][];
  if (!c) return `matrix(1 0 0 1 ${na[0] - a.sx} ${na[1] - a.sy})`;
  const ux = b.sx - a.sx, uy = b.sy - a.sy, vx = c.sx - a.sx, vy = c.sy - a.sy, det = ux * vy - uy * vx;
  if (Math.abs(det) < 1) return `matrix(1 0 0 1 ${na[0] - a.sx} ${na[1] - a.sy})`;
  const Ux = nb[0] - na[0], Uy = nb[1] - na[1], Vx = nc[0] - na[0], Vy = nc[1] - na[1];
  const m11 = (Ux * vy - Vx * uy) / det, m12 = (Vx * ux - Ux * vx) / det;
  const m21 = (Uy * vy - Vy * uy) / det, m22 = (Vy * ux - Uy * vx) / det;
  return `matrix(${m11} ${m21} ${m12} ${m22} ${na[0] - m11 * a.sx - m12 * a.sy} ${na[1] - m21 * a.sx - m22 * a.sy})`;
}
