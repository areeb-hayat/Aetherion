/**
 * The picked place: its outline in brass with a dark edge, drawn in the same frame as the ground under it. A stretch of river is
 * a line, so it is outlined round its water.
 */
import { useEffect, useRef } from 'react';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { waterZone } from '@/sim/waterZones';
import { ringsOfZone, zonesOf } from '@/sim/zones';
import { ON_MAP, MAP_LIGHT } from '@/config/mapLook';
import { useSettingsStore } from '@/store/settingsStore';
import { z } from '@/config/tokens';

/** The zone of a province that each side of its outline belongs to: near by the zones stand at their own heights, and the line goes along their tops. */
function sidesOf(pid: number, loop: [number, number][]): (number | undefined)[] {
  const zones = zonesOf(pid).map((zn) => ({ id: zn.id, rings: ringsOfZone(zn) }));
  return loop.map(([ax, ay], i) => {
    const [bx, by] = loop[(i + 1) % loop.length], mx = (ax + bx) / 2, my = (ay + by) / 2;
    let best: number | undefined, least = Infinity;
    for (const zn of zones) for (const r of zn.rings) for (let k = 0, n = r.length; k < n; k += 2) {
      const x = r[k], y = r[k + 1], dx = r[(k + 2) % n] - x, dy = r[(k + 3) % n] - y, t = Math.max(0, Math.min(1, ((mx - x) * dx + (my - y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x + dx * t - mx, y + dy * t - my);
      if (d < least) { least = d; best = zn.id; }
    }
    return best;
  });
}

export function SelectedPiece() {
  const pid = useUIStore((s) => s.selectedProvinceId);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const river = pid === null || pid === undefined ? undefined : waterZone(pid);
  useEffect(() => {
    if (pid === null || pid === undefined) return;
    let loops: [number, number][][] = [], sides: (number | undefined)[][] = [], last = '';
    const q = { x: 0, y: 0 };
    const tick = () => {
      if (!loops.length) { loops = river ? river.strips.map((s) => s.pts.reduce<[number, number][]>((out, v, i) => (i % 2 ? out : [...out, [v, s.pts[i + 1]]]), [])) : mapControl.outline(pid); sides = river ? [] : loops.map((l) => sidesOf(pid, l)); }
      let d = '';
      loops.forEach((loop, n) => {
        let run = '';
        for (let i = 0; i < loop.length; i++) {
          const [x, y] = loop[i], side = sides[n]?.[i], before = sides[n]?.[(i || loop.length) - 1];
          if (!mapControl.project(x, y, q, before)) { run = ''; break; } // partly over the horizon: leave it out
          run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
          if (side !== before && mapControl.project(x, y, q, side)) run += `L${q.x.toFixed(1)} ${q.y.toFixed(1)}`; // up or down the step between two zones
        }
        if (run) d += river ? run : `${run}Z`;
      });
      if (last === d) return;
      last = d; for (const el of paths.current) el?.setAttribute('d', d);
    };
    tick();
    return onMapFrame(tick); // in the same frame as the ground
  }, [pid, river]);
  if (pid === null || pid === undefined) return null;
  // Open sea: its outline would run over the land; the wash on the water (under the coast) marks it.
  if (!river && useWorldStore.getState().provinces.get(pid)?.isSea) return null;
  const strokes: [string, number][] = river ? [[ON_MAP.edge, 13], [ON_MAP.picked, 10], [MAP_LIGHT[useSettingsStore.getState().light].river, 5]] : [[ON_MAP.edge, 5.5], [ON_MAP.picked, 2.8]];
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden fill="none" strokeLinejoin="round" strokeLinecap="round">
      {strokes.map(([stroke, w], i) => <path key={i} ref={(el) => { paths.current[i] = el; }} stroke={stroke} strokeWidth={w} />)}
    </svg>
  );
}
