/** Each city cluster's drawn extent, to centre it and to scale every tier alike. */
import { outline, project, type Part, type V } from './iso';
import { CITY_TIERS } from './cities';

export interface Box { left: number; right: number; top: number; bottom: number }

const boxOf = (parts: Part[]): Box => {
  const pts = parts.flatMap((p): V[] => ('face' in p ? p.face : [...outline(p).low, ...outline(p).high])).map(project);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};
export const CITY_BOX = new Map(CITY_TIERS.map((t) => [t.code, boxOf(t.parts)]));
/** The widest cluster: every tier is scaled against it. */
export const CITY_WIDTH = Math.max(...[...CITY_BOX.values()].map((b) => b.right - b.left));
