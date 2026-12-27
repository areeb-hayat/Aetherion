/**
 * A march or a sailing of ours is made the moment it is ordered; so that it is seen, the unit walks its way over the zones on the map for a
 * moment. Only the picture: in the campaign it is already where it goes. Whoever draws units asks `walkAt` first.
 */
import { create } from 'zustand';
import { cutAt, wayOf, type Spot } from '@/store/marchWays';
import { onWalk } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

interface Walk { pts: Spot[]; /** The length walked at each point. */ run: number[]; from: number; ms: number }
const walks = new Map<string, Walk>();
/** Changes whenever somebody sets out or arrives, and while anybody walks. */
export const useWalks = create<{ n: number; going: number }>(() => ({ n: 0, going: 0 }));
const TIME = { least: 700, most: 3000, each: 260 };
const calm = (): boolean => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

function tick(): void {
  const t = performance.now();
  for (const [id, w] of walks) if (t >= w.from + w.ms) walks.delete(id);
  useWalks.setState((s) => ({ n: s.n + 1, going: walks.size }));
  if (walks.size) requestAnimationFrame(tick);
}
/** Show a unit walking these points. */
export function walk(id: string, pts: readonly Spot[]): void {
  if (calm() || typeof requestAnimationFrame === 'undefined' || pts.length < 2) return;
  const run = [0]; for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.min(0.05, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])));
  if (run[run.length - 1] <= 0) return;
  const idle = !walks.size;
  walks.set(id, { pts: [...pts], run, from: performance.now(), ms: Math.max(TIME.least, Math.min(TIME.most, TIME.each * pts.length)) });
  if (idle) requestAnimationFrame(tick);
}
/** How far along its walk a unit is, 0 to 1, slowing down at both ends; null when it is not walking. */
export function walkOf(id: string): { pts: readonly Spot[]; done: number } | null {
  const w = walks.get(id); if (!w) return null;
  const t = Math.max(0, Math.min(1, (performance.now() - w.from) / w.ms)); if (t >= 1) return null;
  return { pts: w.pts, done: t * t * (3 - 2 * t) };
}
/** Where a unit is seen while it walks. */
export function walkAt(id: string): Spot | null {
  if (!walks.size) return null;
  const go = walkOf(id), w = walks.get(id); if (!go || !w) return null;
  const at = go.done * w.run[w.run.length - 1]; let i = 1; while (i < w.run.length - 1 && w.run[i] < at) i++;
  const a = w.pts[i - 1], b = w.pts[i], k = (at - w.run[i - 1]) / Math.max(1e-9, w.run[i] - w.run[i - 1]);
  return Math.abs(a[0] - b[0]) > 3 ? b : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

onWalk((before, order, hours, after) => {
  if (calm()) return;
  const way = wayOf({ ...before, order }); if (!way) return;
  const [gone] = cutAt(way, way.at[0] + hours), pts = gone.length ? [...gone] : [way.pts[0]];
  const end = wayOf(after)?.pts[0] ?? (after.order ? undefined : useWorldStore.getState().provinces.get(after.location)?.isSea ? undefined : way.pts[way.pts.length - 1]);
  const last = pts[pts.length - 1];
  if (end && Math.hypot(end[0] - last[0], end[1] - last[1]) > 1e-6) pts.push(end);
  walk(after.id, pts);
});
