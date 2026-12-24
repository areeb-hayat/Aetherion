/**
 * The picked place: its outline in brass with a dark edge, drawn in the same frame as the ground under it. A stretch of river is
 * a line, so it is outlined round its water.
 */
import { useEffect, useRef } from 'react';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { waterZone } from '@/sim/waterZones';
import { ON_MAP, MAP_LIGHT } from '@/config/mapLook';
import { useSettingsStore } from '@/store/settingsStore';
import { z } from '@/config/tokens';

export function SelectedPiece() {
  const pid = useUIStore((s) => s.selectedProvinceId);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const river = pid === null || pid === undefined ? undefined : waterZone(pid);
  useEffect(() => {
    if (pid === null || pid === undefined) return;
    let loops: [number, number][][] = [], last = '';
    const q = { x: 0, y: 0 };
    const tick = () => {
      if (!loops.length) loops = river ? river.strips.map((s) => s.pts.reduce<[number, number][]>((out, v, i) => (i % 2 ? out : [...out, [v, s.pts[i + 1]]]), [])) : mapControl.outline(pid);
      let d = '';
      for (const loop of loops) {
        let run = '';
        for (const [x, y] of loop) {
          if (!mapControl.project(x, y, q)) { run = ''; break; } // partly over the horizon: leave it out
          run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        }
        if (run) d += river ? run : `${run}Z`;
      }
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
