import { hexToRgb } from '@/lib/color';
import { useWorldStore } from '@/store/worldStore';

/** The colours of two countries for one bar; where they are too alike to tell apart, ours stays and theirs turns to the red of an enemy. */
export function colorsOf(us: string, them: string): [string, string] {
  const n = useWorldStore.getState().nations, a = n.get(us)?.color ?? '#2f5f95', b = n.get(them)?.color ?? '#a8342b', x = hexToRgb(a), y = hexToRgb(b);
  return [a, Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b) < 0.35 ? (x.r > 0.59 && x.g < 0.43 ? '#3a3f46' : '#a8342b') : b];
}
