/**
 * The ways of everything on the move, like thread laid over the map from zone to zone: whole for the ground covered this turn, stitched
 * for the turns after it, a peg in every zone passed, and at the end a paper block with the turns it takes. A click on a way picks who takes it.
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
export interface DrawnWay { w: OrderWay; now: string; later: string; pegs: Pt[]; end: Pt | null; /** Where its block lies: beside the place when a marker stands on it. */ block: Pt | null; /** Which way the last stretch looks, in degrees. */ turn: number; wide: number }

/** What is in sight of them, in dots of the screen; and some of their places, to hold the drawing to the ground. */
const STEPS: readonly (readonly [number, number])[] = [[0, 0], [0, -22], [22, 0], [-22, 0], [0, 24], [44, 0], [-44, 0], [44, -20], [-44, -20], [44, 22], [-44, 22], [0, -44], [0, 46], [62, 0], [-62, 0], [62, 30], [-62, 30], [0, 64], [0, -62]];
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
    const free = end && o.own && o.how !== 'fire' && !far ? STEPS.find(([x, y]) => { const l = end.x + x, t = end.y + y; return !markBoxes.some((b) => l + 12 > b.l && l - 12 < b.r && t + 11 > b.t && t - 11 < b.b) && !laid.some((q) => Math.abs(q.x - l) < 24 && Math.abs(q.y - t) < 22); }) : undefined;
    const block = end && free ? { x: end.x + free[0], y: end.y + free[1] } : end; if (block) laid.push(block);
    if (free && block) markBoxes.push({ l: block.x - 12, r: block.x + 12, t: block.y - 11, b: block.y + 11 }); // the names of towns keep off it too
    list.push({ w: o, now, later, pegs: far ? [] : pegs, end, block, turn: l ? (Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x) * 180) / Math.PI : 0, wide: (far ? 1.6 : 2.4) + Math.min(1.8, Math.log2(o.ids.length) * 0.5) });
  }
  return { list, places };
}

const hue = (o: OrderWay) => (o.ally ? WAR.way.ally : !o.own ? WAR.way.foe : o.odds ? WAR.odds[o.odds] : WAR.way[o.how]);
function pick(o: OrderWay) {
  const m = useUnitMarkerStore.getState(); useUIStore.setState({ pick: null, selectedProvinceId: null });
  if (o.ids.length > 1) m.setGroup(o.ids); else m.selectUnit(o.ids[0]);
}

export function OrderWays({ list }: { list: readonly DrawnWay[] }) {
  const far = mapControl.altitude() > LOD.mid, stitch = far ? '5 4' : '8 6';
  return (
    <g fill="none" strokeLinecap="butt" strokeLinejoin="round" onWheel={overMap}>
      {/* the dark edge of all of them lies under every thread, so that ways meet cleanly */}
      {list.map((d) => <g key={`u${d.w.key}`} stroke={WAR.ink} strokeWidth={d.wide + 2.6}>{d.later && <path d={d.later} strokeOpacity={0.55} />}{d.now && <path d={d.now} strokeOpacity={0.9} />}</g>)}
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

/** Where it goes: a block with the turns it takes; for an enemy only the point of an arrow, for a strike the ring it is aimed at. */
function End({ d, at, far }: { d: DrawnWay; at: Pt; far: boolean }) {
  const place = `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`, o = d.w;
  if (!o.own) return <path transform={`${place} rotate(${d.turn.toFixed(0)}) scale(${far ? 0.7 : 1})`} d="M2 0L-9-6.5L-6 0L-9 6.5Z" fill={hue(o)} stroke={WAR.ink} strokeWidth={1.4} strokeLinejoin="miter" />;
  if (o.how === 'fire') return <g transform={place} stroke={WAR.ink}><path d="M-9 0h5M4 0h5M0-9v5M0 4v5" strokeWidth={3.4} /><path d="M-9 0h5M4 0h5M0-9v5M0 4v5" stroke={hue(o)} strokeWidth={1.8} /></g>;
  if (far) return <rect transform={`${place} rotate(45)`} x={-3.6} y={-3.6} width={7.2} height={7.2} fill={hue(o)} stroke={WAR.ink} strokeWidth={1.3} />;
  const w = o.turns > 9 ? 24 : 18, b = d.block ?? at, off = Math.hypot(b.x - at.x, b.y - at.y) > 14;
  return (
    <>
    {off && <path d={`M${at.x.toFixed(1)} ${at.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`} stroke={WAR.ink} strokeWidth={1.6} />}
    <g transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`} style={{ pointerEvents: 'fill', cursor: 'pointer' }} onClick={() => pick(o)}>
      <title>{o.says}</title>
      <rect x={-w / 2 + 2} y={-7} width={w} height={18} fill={WAR.ink} opacity={0.6} />
      <rect x={-w / 2} y={-9} width={w} height={18} fill={o.how === 'attack' ? hue(o) : WAR.light} stroke={WAR.ink} strokeWidth={1.5} />
      <text y={4.6} textAnchor="middle" fontFamily={font.sans} fontSize={13} fontWeight={700} fill={WAR.ink}>{o.turns}</text>
    </g>
    </>
  );
}
