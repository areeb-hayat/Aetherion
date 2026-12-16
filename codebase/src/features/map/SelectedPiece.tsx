/** The selected province as a lifted piece of cut paper: a hard offset shadow and
 *  a thick ink outline on its exact edge (the bright face is the fill shader).
 *  Moves its own nodes every frame, no React renders. */
import { useEffect, useRef } from 'react';
import { z } from '@/config/tokens';
import { mapControl } from '@/map/mapControl';
import { useUIStore } from '@/store/uiStore';

const INK = '#17120d';

export function SelectedPiece() {
  const pid = useUIStore((s) => s.selectedProvinceId);
  const cut = useRef<SVGPathElement>(null);
  const shadow = useRef<SVGPathElement>(null);
  const line = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (pid === null || pid === undefined) return;
    let id = 0, loops: [number, number][][] = [];
    const q = { x: 0, y: 0 };
    const tick = () => {
      id = requestAnimationFrame(tick);
      if (!loops.length) loops = mapControl.outline(pid);
      let d = '';
      for (const loop of loops) {
        let run = '';
        for (const [x, y] of loop) {
          if (!mapControl.project(x, y, q)) { run = ''; break; } // partly over the horizon: leave it out
          run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        }
        if (run) d += `${run}Z`;
      }
      if (line.current?.getAttribute('d') === d) return;
      for (const el of [cut, shadow, line]) el.current?.setAttribute('d', d);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [pid]);
  if (pid === null || pid === undefined) return null;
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
