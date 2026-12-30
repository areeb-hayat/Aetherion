/** Lay some land in view, clear of the paper that lies over the map: beside it (`left` half free) or below it. */
import { mapControl } from '@/map/mapControl';
import { spherifyPoint } from '@/map/data/sphere';
import { useWorldStore } from '@/store/worldStore';

export function frameLand(pids: readonly number[], free: 'left' | 'below'): void {
  const P = useWorldStore.getState().provinces, at = pids.map((p) => P.get(p)?.centroid).filter((c) => !!c).map((c) => { const v = spherifyPoint(c![0], c![1], 1); return [Math.atan2(v[0], v[2]), Math.asin(v[1])]; });
  if (!at.length) return; const mid = (k: number) => (Math.min(...at.map((a) => a[k])) + Math.max(...at.map((a) => a[k]))) / 2, x = mid(0), y = mid(1), wide = Math.max(free === 'left' ? 0.06 : 0.1, ...at.map((a) => Math.hypot((a[0] - x) * Math.cos(y), a[1] - y)));
  const high = Math.min(1.6, wide * 2.6), down = free === 'below'; mapControl.setView({ lng: down ? x : x + (high * 0.36) / Math.max(0.3, Math.cos(y)), lat: down ? y + high * 0.12 : y, dist: 1 + high });
}
