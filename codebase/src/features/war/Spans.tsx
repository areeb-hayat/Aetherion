/** The tunnels, bridges and causeways armies cross the water by (config/crossings), drawn from shore to shore; one that is down is drawn broken. */
import { CROSSINGS } from '@/config/crossings';
import { LOD } from '@/config/mapArt';
import { WAR } from '@/config/mapLook';
import { mapControl } from '@/map/mapControl';
import { crossingState } from '@/store/ways';
import type { Place } from '@/store/warMap';

type P2 = [number, number];
const ends = new Map<string, [P2, P2]>();
/** The two points where its shores lie nearest each other. */
function shoresOf(id: string, a: number, b: number): [P2, P2] | null {
  const had = ends.get(id); if (had) return had;
  const A = mapControl.outline(a).flat(), B = mapControl.outline(b).flat();
  if (!A.length || !B.length) return null;
  let best: [P2, P2] = [A[0], B[0]], d = Infinity;
  for (const p of A) for (const q of B) { const e = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (e < d) { d = e; best = [p, q]; } }
  // a little way in over each shore, so that it is seen to join them
  const long = Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]) || 1e-6, more = Math.max(0.12, 0.0006 / long), dx = (best[1][0] - best[0][0]) * more, dy = (best[1][1] - best[0][1]) * more;
  const out: [P2, P2] = [[best[0][0] - dx, best[0][1] - dy], [best[1][0] + dx, best[1][1] + dy]];
  ends.set(id, out);
  return out;
}

export interface DrawnSpan { id: string; name: string; d: string; up: boolean; cap: string }
export function drawSpans(w: number, h: number): { list: DrawnSpan[]; places: Place[] } {
  const list: DrawnSpan[] = [], places: Place[] = [];
  if (mapControl.altitude() > LOD.mid) return { list, places };
  const p = { x: 0, y: 0 };
  for (const c of CROSSINGS) {
    const e = shoresOf(c.id, c.a, c.b); if (!e || !mapControl.project(e[0][0], e[0][1], p)) continue;
    const x0 = p.x, y0 = p.y; if (!mapControl.project(e[1][0], e[1][1], p)) continue;
    const x1 = p.x, y1 = p.y; if (Math.max(x0, x1) < -50 || Math.min(x0, x1) > w + 50 || Math.max(y0, y1) < -50 || Math.min(y0, y1) > h + 50) continue;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / l) * 4, ny = ((x1 - x0) / l) * 4, state = crossingState(c), up = state === 'stands', at = (t: number) => `${(x0 + (x1 - x0) * t).toFixed(1)} ${(y0 + (y1 - y0) * t).toFixed(1)}`;
    list.push({ id: c.id, name: `${c.name[0].toUpperCase()}${c.name.slice(1)}${up ? '' : ', down'}`, up, d: up ? `M${at(0)}L${at(1)}` : `M${at(0)}L${at(0.36)}M${at(0.64)}L${at(1)}`,
      cap: [[x0, y0], [x1, y1]].map(([x, y]) => `M${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}L${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`).join('') });
    places.push(e[0], e[1]);
  }
  return { list, places };
}

export const Spans = ({ list }: { list: readonly DrawnSpan[] }) => (
  <g fill="none" strokeLinecap="butt" data-testid="spans">
    {list.map((s) => (
      <g key={s.id}>
        <path d={s.d} stroke={WAR.ink} strokeWidth={6} /><path d={s.cap} stroke={WAR.ink} strokeWidth={3} />
        <path d={s.d} stroke={s.up ? WAR.light : WAR.trouble} strokeWidth={2.4} />
        <path d={s.d} stroke="transparent" strokeWidth={12} style={{ pointerEvents: 'stroke' }}><title>{s.name}</title></path>
      </g>
    ))}
  </g>
);
