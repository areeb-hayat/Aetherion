/** The fronts of our army groups on the map: a heavy dark line with teeth that point at the enemy, and the group's name on a paper tag. A click on the tag picks the whole group. */
import { mapControl } from '@/map/mapControl';
import { WAR } from '@/config/mapLook';
import { AIMS } from '@/config/govern';
import { font } from '@/config/tokens';
import { frontLines, type FrontLine } from '@/store/frontDraw';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { markBoxes, type Place } from '@/store/warMap';

export interface DrawnFront { f: FrontLine; d: string; teeth: string; at: { x: number; y: number } | null; w: number }
export function drawFronts(w: number, h: number): { list: DrawnFront[]; places: Place[] } {
  const list: DrawnFront[] = [], places: Place[] = [];
  for (const f of frontLines()) {
    const pts = f.pts.flatMap((q) => { const p = { x: 0, y: 0 }; return mapControl.project(q[0], q[1], p) ? [p] : []; });
    if (!pts.some((p) => p.x > -100 && p.y > -100 && p.x < w + 100 && p.y < h + 100)) continue;
    // one zone alone still shows as a short line
    const run = pts.length > 1 ? pts : [{ x: pts[0].x - 14, y: pts[0].y }, { x: pts[0].x + 14, y: pts[0].y }], foe = { x: 0, y: 0 }, has = !!f.foe && mapControl.project(f.foe[0], f.foe[1], foe); let teeth = '', left = 12;
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.5) continue; const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
      const tx = (b.x - a.x) / l, ty = (b.y - a.y) / l, out = !has ? 0 : (foe.x - a.x) * nx + (foe.y - a.y) * ny > 0 ? 11 : -11;
      for (; left < l; left += 26) { const x = a.x + tx * left, y = a.y + ty * left; if (out) teeth += `M${(x - tx * 6).toFixed(1)} ${(y - ty * 6).toFixed(1)}L${(x + nx * out).toFixed(1)} ${(y + ny * out).toFixed(1)}L${(x + tx * 6).toFixed(1)} ${(y + ty * 6).toFixed(1)}Z`; } left -= l;
    }
    // its name lies beside the line, clear of the counters, as near its middle as it can
    const wide = Math.round((f.name.length + (f.aim ? AIMS[f.aim].label.length + 2 : 0)) * 7 + 20), mid = Math.floor(run.length / 2), free = (x: number, y: number) => x > wide / 2 && y > 150 && x < w - wide / 2 && y < h - 40 && !markBoxes.some((b) => x + wide / 2 > b.l && x - wide / 2 < b.r && y + 12 > b.t && y - 12 < b.b);
    const spot = run.map((p, i) => ({ p, i })).sort((a, b) => Math.abs(a.i - mid) - Math.abs(b.i - mid)).flatMap(({ p }) => [[0, 26], [0, -26], [wide / 2 + 14, 0], [-wide / 2 - 14, 0]].map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }))).find((q) => free(q.x, q.y)) ?? null;
    if (spot && !f.drawing) markBoxes.push({ l: spot.x - wide / 2, r: spot.x + wide / 2, t: spot.y - 12, b: spot.y + 12 });
    list.push({ f, d: run.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(''), teeth, at: spot, w: wide });
    places.push(f.pts[0], f.pts[f.pts.length - 1]);
  }
  return { list, places };
}
export function FrontLines({ list }: { list: readonly DrawnFront[] }) {
  return (
    <g fill="none" strokeLinejoin="round">
      {list.map(({ f, d, teeth, at, w }) => (
        <g key={f.name} data-testid="front-line">
          <path d={d + teeth} stroke={WAR.light} strokeWidth={9} strokeOpacity={0.85} /><path d={teeth} fill={WAR.ink} stroke={WAR.ink} strokeWidth={1.5} /><path d={d} stroke={WAR.ink} strokeWidth={5} />{f.drawing && <path d={d} stroke={WAR.way.march} strokeWidth={3} />}
          {!f.drawing && at && <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`} style={{ pointerEvents: 'fill', cursor: 'pointer' }} data-testid="front-tag" onClick={() => { useUIStore.setState({ pick: null, selectedProvinceId: null }); useUnitMarkerStore.getState().setGroup(f.ids); }}>
            <rect x={-w / 2 + 2} y={-9} width={w} height={22} fill={WAR.ink} opacity={0.5} /><rect x={-w / 2} y={-11} width={w} height={22} fill={WAR.light} stroke={WAR.ink} strokeWidth={1.5} />
            <text y={4.5} textAnchor="middle" fontFamily={font.sans} fontSize={12.5} fontWeight={700} fill={WAR.ink}>{f.name}{f.aim ? `: ${AIMS[f.aim].label.toLowerCase()}` : ''}</text>
          </g>}
        </g>
      ))}
    </g>
  );
}
