/** The selected province as a lifted piece of cut paper: a hard offset shadow and
 *  a thick ink outline on its exact edge (the bright face is the fill shader).
 *  Moves its own nodes every frame, no React renders. */
import { useEffect, useRef } from 'react';
import { z } from '@/config/tokens';
import { CONTOUR } from '@/config/mapArt';
import { waterZone } from '@/sim/waterZones';
import { useSettingsStore } from '@/store/settingsStore';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';

const INK = '#17120d';

export function SelectedPiece() {
  const pid = useUIStore((s) => s.selectedProvinceId);
  const cut = useRef<SVGPathElement>(null);
  const shadow = useRef<SVGPathElement>(null);
  const line = useRef<SVGPathElement>(null);
  const theme = useSettingsStore((s) => s.theme);
  // A river zone is a line, not a piece: the same ink and shadow, around the water, which stays blue.
  const river = pid === null || pid === undefined ? undefined : waterZone(pid);
  const water = useRef<SVGPathElement>(null);
  const edge = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (pid === null || pid === undefined) return;
    let loops: [number, number][][] = [];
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
      if (line.current?.getAttribute('d') === d) return;
      for (const el of [cut, shadow, line, edge, water]) el.current?.setAttribute('d', d);
    };
    tick();
    return onMapFrame(tick); // in the same frame as the ground
  }, [pid, river, theme]);
  if (pid === null || pid === undefined) return null;
  // Open sea: its outline would run over the land; the wash on the water (under the coast) marks it.
  if (!river && useWorldStore.getState().provinces.get(pid)?.isSea) return null;
  if (river) {
    const blue = CONTOUR.water[theme];
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path ref={shadow} stroke={INK} strokeOpacity={0.45} strokeWidth={13} transform="translate(5 6)" />
        <path ref={line} stroke={INK} strokeWidth={13} />
        <path ref={edge} stroke="#f2b705" strokeWidth={9} />
        <path ref={water} stroke={blue} strokeWidth={5} />
      </svg>
    );
  }
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden>
      <mask id="piece-off" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
        <rect width="100%" height="100%" fill="#fff" />
        <path ref={cut} fill="#000" />
      </mask>
      {/* the shadow falls only outside the piece */}
      <g mask="url(#piece-off)"><path ref={shadow} fill={INK} fillOpacity={0.55} transform="translate(8 10)" /></g>
      <path ref={line} fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="miter" />
    </svg>
  );
}
