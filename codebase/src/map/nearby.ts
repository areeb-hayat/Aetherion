/** The places on land near a point of the flat map, without going through all twenty-five thousand of them. */
import { useWorldStore } from '@/store/worldStore';
import { equalEarth } from '@/map/data/sphere';
import { mapControl } from '@/map/mapControl';
import type { Province } from '@/types';

const CELL = 0.1; // map units
let buckets = new Map<string, Province[]>(), size = -1;
function all() {
  const { provinces } = useWorldStore.getState();
  if (size === provinces.size) return buckets;
  buckets = new Map(); size = provinces.size;
  for (const p of provinces.values()) { if (p.isSea || !p.centroid) continue; const k = `${Math.floor(p.centroid[0] / CELL)}|${Math.floor(p.centroid[1] / CELL)}`; (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(p); }
  return buckets;
}
/** The middle of the screen on the flat map, and how far from it the window reaches (map units). */
export function windowOnMap(): { x: number; y: number; reach: number } | null {
  const v = mapControl.view(); if (!v) return null;
  const [x, y] = equalEarth(v.lng, Math.max(-1.45, Math.min(1.45, v.lat))), tall = mapControl.altitude() * 0.3443, wide = (tall * window.innerWidth) / Math.max(1, window.innerHeight);
  return { x, y, reach: Math.hypot(wide, tall) * 1.35 + 0.01 };
}
export function* placesNear(x: number, y: number, reach: number): Generator<Province> {
  const b = all();
  for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) for (let j = Math.floor((y - reach) / CELL); j <= Math.floor((y + reach) / CELL); j++) { const l = b.get(`${i}|${j}`); if (l) yield* l; }
}
/** The place nearest a point (by its middle), or null. */
export function placeAt(x: number, y: number, within = 0.06): Province | null {
  let best: Province | null = null, d = within ** 2;
  for (const p of placesNear(x, y, within)) { const q = (p.centroid[0] - x) ** 2 + (p.centroid[1] - y) ** 2; if (q < d) { d = q; best = p; } }
  return best;
}
