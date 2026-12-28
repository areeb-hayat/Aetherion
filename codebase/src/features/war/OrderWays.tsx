/**
 * The ways of everything on the move, laid over the map from zone to zone: a strong line with a dark edge and an arrowhead, whole for the ground covered this turn, stitched for the turns
 * after it, and at its end a small paper tag with the turns it takes and how many go. Red is an attack, amber a march, by land, sea or air. A click on a way picks who takes it.
 */
import { mapControl } from '@/map/mapControl';
import { overMap } from '@/map/Pinned';
import { LOD } from '@/config/mapArt';
import { WAR } from '@/config/mapLook';
import { font } from '@/config/tokens';
import { markBoxes, orderWays, type OrderWay, type Place } from '@/store/warMap';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';

type Pt = { x: number; y: number };
export interface DrawnWay { w: OrderWay; now: string; later: string; pegs: Pt[]; end: Pt | null; /** The size of its tag. */ size: [number, number]; /** Where its tag lies: beside the place when a marker stands on it. */ block: Pt | null; /** Which way the last stretch looks, in degrees. */ turn: number; wide: number }

/** What is in sight of them, in dots of the screen; and some of their places, to hold the drawing to the ground. */
/** Where its tag may stand, by half its own size beside the arrowhead: `[across, down, px across, px down]`. */
const STEPS: readonly (readonly [number, number, number, number])[] = [[0, 0, 0, 25], [0, 0, 0, -25], [1, 0, 16, 0], [-1, 0, -16, 0], [1, 0, 10, 22], [-1, 0, -10, 22], [1, 0, 10, -22], [-1, 0, -10, -22], [0, 0, 0, 46], [0, 0, 0, -46], [1, 0, 34, 0], [-1, 0, -34, 0], [1, 0, 24, 44], [-1, 0, -24, 44], [0, 0, 0, 66], [0, 0, 0, -66]];
export function drawWays(w: number, h: number): { list: DrawnWay[]; places: Place[] } {
  const list: DrawnWay[] = [], laid: Pt[] = [], places: Place[] = [], far = mapControl.altitude() > LOD.mid, seen = (p: Pt) => p.x > -200 && p.x < w + 200 && p.y > -200 && p.y < h + 200;
  for (const o of orderWays()) {
    const pegs: Pt[] = []; let last: [Pt, Pt] | null = null;
    const line = (runs: readonly Place[][]): string => {
      let d = '';
      for (const run of runs) {
        const pts: Pt[] = [];
        run.forEach((q, i) => {
          const p = { x: 0, y: 0 }; if (!mapControl.project(q[0], q[1], p)) return;
          const was = pts[pts.length - 1]; if (was && Math.hypot(p.x - was.x, p.y - was.y) < 5) { if (i === run.length - 1 && pts.length > 1) pts[pts.length - 1] = p; return; }
          pts.push(p);
        });
        if (pts.length < 2 || !pts.some(seen)) continue;
        if (places.length < 24) places.push(run[0], run[run.length - 1]);
        d += pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
        for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) > 20) pegs.push(pts[i]);
        last = [pts[pts.length - 2], pts[pts.length - 1]];
      }
      return d;
    };
    const now = line(o.now), later = line(o.later); if (!now && !later) continue;
    const e = { x: 0, y: 0 }, end = mapControl.project(o.end[0], o.end[1], e) && seen(e) ? e : null, l = last as [Pt, Pt] | null;
    // beside the markers, never under one of them
    const size: [number, number] = [Math.round(tagText(o).length * 7 + 14), 20], hw = size[0] / 2 + 2, hh = size[1] / 2 + 2;
    const free = end && o.own && o.how !== 'fire' ? STEPS.map(([a, d, x, y]) => [a * hw + x, d * hh + y] as const).find(([x, y]) => { const l = end.x + x, t = end.y + y; return !markBoxes.some((b) => l + hw > b.l && l - hw < b.r && t + hh > b.t && t - hh < b.b) && !laid.some((q) => Math.abs(q.x - l) < hw * 2 && Math.abs(q.y - t) < hh * 2); }) : undefined;
    const block = end && free ? { x: end.x + free[0], y: end.y + free[1] } : null; if (block) laid.push(block);
    if (free && block) markBoxes.push({ l: block.x - hw, r: block.x + hw, t: block.y - hh, b: block.y + hh }); // the names of towns keep off it too
    list.push({ w: o, now, later, pegs: far ? [] : pegs, end, block, size, turn: l ? (Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x) * 180) / Math.PI : 0, wide: (far ? 2.6 : 3.6) + Math.min(1.6, Math.log2(o.ids.length) * 0.4) });
  }
  return { list, places };
}

const hue = (o: OrderWay) => (o.ally ? WAR.way.ally : !o.own ? WAR.way.foe : WAR.way[o.how]), edge = (o: OrderWay) => (o.own || o.ally ? WAR.ink : WAR.foeEdge);
/** "2 turns", and how many go when it is more than one. */
export const tagText = (o: Pick<OrderWay, 'ids' | 'turns'>): string => `${o.ids.length > 1 ? `${o.ids.length} units, ` : ''}${o.turns} turn${o.turns === 1 ? '' : 's'}`;
function pick(o: OrderWay) {
  const m = useUnitMarkerStore.getState(); useUIStore.setState({ pick: null, selectedProvinceId: null });
  if (o.ids.length > 1) m.setGroup(o.ids); else m.selectUnit(o.ids[0]);
}

export function OrderWays({ list }: { list: readonly DrawnWay[] }) {
  const far = mapControl.altitude() > LOD.mid, stitch = far ? '7 5' : '11 7';
  return (
    <g fill="none" strokeLinecap="butt" strokeLinejoin="round" onWheel={overMap}>
      {/* the dark edge of all of them lies under every thread, so that ways meet cleanly */}
      {list.map((d) => <g key={`u${d.w.key}`} stroke={edge(d.w)} strokeWidth={d.wide + 3}>{d.later && <path d={d.later} strokeOpacity={0.55} />}{d.now && <path d={d.now} strokeOpacity={0.9} />}</g>)}
      {list.map((d) => (
        <g key={d.w.key} data-testid="order-way" stroke={hue(d.w)} strokeWidth={d.wide}>
          {d.later && <path d={d.later} strokeDasharray={stitch} />}
          {d.now && <path d={d.now} strokeDasharray={d.w.how === 'fire' ? '3 4' : undefined} />}
          {d.w.own && <path d={d.now + d.later} stroke="transparent" strokeWidth={10} style={{ pointerEvents: 'stroke', cursor: 'pointer' }} onClick={() => pick(d.w)}><title>{d.w.says}</title></path>}
        </g>
      ))}
      {list.map((d) => <g key={`p${d.w.key}`} fill={hue(d.w)} stroke={WAR.ink} strokeWidth={1.2}>{d.pegs.map((p, i) => <rect key={i} x={p.x - 2.6} y={p.y - 2.6} width={5.2} height={5.2} />)}</g>)}
      {list.map((d) => d.end && <End key={`e${d.w.key}`} d={d} at={d.end} far={far} />)}
    </g>
  );
}

const Head = ({ d, place, far }: { d: DrawnWay; place: string; far: boolean }) => <path transform={`${place} rotate(${d.turn.toFixed(0)}) scale(${far ? 0.8 : 1})`} d="M5 0L-13-9L-13 9Z" fill={hue(d.w)} stroke={edge(d.w)} strokeWidth={1.8} strokeLinejoin="miter" />;
/** Where it goes: an arrowhead, and for ours the tag with the turns it takes; for a strike the cross it is aimed at. */
function End({ d, at, far }: { d: DrawnWay; at: Pt; far: boolean }) {
  const place = `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`, o = d.w;
  if (!o.own) return <Head d={d} place={place} far={far} />;
  if (o.how === 'fire') return <g transform={place} stroke={WAR.ink}><path d="M-9 0h5M4 0h5M0-9v5M0 4v5" strokeWidth={3.4} /><path d="M-9 0h5M4 0h5M0-9v5M0 4v5" stroke={hue(o)} strokeWidth={1.8} /></g>;
  const b = d.block, [w, h] = d.size, off = !!b && Math.hypot(b.x - at.x, b.y - at.y) > 30;
  return (
    <>
    {b && off && <path d={`M${at.x.toFixed(1)} ${at.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`} stroke={WAR.ink} strokeWidth={1.6} />}
    <Head d={d} place={place} far={far} />
    {b && <g transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`} style={{ pointerEvents: 'fill', cursor: 'pointer' }} onClick={() => pick(o)} data-testid="way-tag">
      <title>{o.says}</title>
      <rect x={-w / 2 + 2} y={-h / 2 + 2} width={w} height={h} fill={WAR.ink} opacity={0.5} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={WAR.light} stroke={WAR.ink} strokeWidth={1.5} />
      {/* an attack also shows its odds, as a strip of their colour */}
      {o.odds && <rect x={-w / 2 + 0.75} y={h / 2 - 4} width={w - 1.5} height={3.2} fill={WAR.odds[o.odds]} />}
      <text y={o.odds ? 3 : 4.3} textAnchor="middle" fontFamily={font.sans} fontSize={12.5} fontWeight={700} fill={WAR.ink}>{tagText(o)}</text>
    </g>}
    </>
  );
}
