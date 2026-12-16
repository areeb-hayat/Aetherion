/** Battle and strike effects on the map, each clipped to its province (plus a
 *  small margin). Reads the strike feed and live state; draws nothing back. */
import { useEffect, useReducer, useRef } from 'react';
import { z } from '@/config/tokens';
import { mapControl } from '@/map/mapControl';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { DRAW } from './effects';
import { useFxStore, type Fx, type Mark } from './fxStore';
import { Scorch, Waste } from './shapes';
import { useFxFeed } from './useFxFeed';

const MARGIN = 6;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEAVES: Partial<Record<Fx['type'], Mark['kind']>> = { air: 'scorch', missile: 'scorch', artillery: 'scorch', drone: 'scorch', terror: 'scorch', nuclear: 'waste' };

/** A province on screen: its path, centre and half-size in px. null if hidden. */
function place(pid: number, w: number, h: number) {
  const p = { x: 0, y: 0 };
  let d = '', x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const loop of mapControl.outline(pid)) {
    for (let i = 0; i < loop.length; i++) {
      if (!mapControl.project(loop[i][0], loop[i][1], p)) return null;
      d += `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    d += 'Z';
  }
  if (!d || x1 < 0 || y1 < 0 || x0 > w || y0 > h) return null;
  return { d, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r: Math.max(16, Math.max(x1 - x0, y1 - y0) / 2) };
}

export function FxLayer() {
  useFxFeed();
  const live = useFxStore((s) => s.live);
  const marks = useFxStore((s) => s.marks);
  const [, frame] = useReducer((n: number) => n + 1, 0);
  const svg = useRef<SVGSVGElement>(null);

  // repaint every frame while there is anything to show (the camera moves too)
  const busy = live.length > 0 || marks.length > 0;
  useEffect(() => {
    if (!busy) return;
    let id = 0;
    const loop = () => {
      const now = performance.now();
      const st = useFxStore.getState();
      for (const fx of st.live) {
        if (fx.loop || now - fx.start < fx.length) continue;
        const kind = LEAVES[fx.type];
        if (kind && fx.outcome !== 'intercepted') {
          st.mark({ key: fx.key, pid: fx.pid, kind, seed: fx.seed, until: useSimStore.getState().gameHours + 24 * (kind === 'waste' ? 365 : 30) });
        }
        st.end(fx.key);
      }
      const hours = useSimStore.getState().gameHours;
      if (st.marks.some((m) => m.until < hours)) useFxStore.setState((s) => ({ marks: s.marks.filter((m) => m.until >= hours) }));
      frame();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [busy]);

  const nations = useWorldStore.getState().nations;
  const colour = (id: string) => nations.get(id)?.color ?? '#8d857a';
  const w = svg.current?.clientWidth || window.innerWidth;
  const h = svg.current?.clientHeight || window.innerHeight;
  const still = reduced();

  const clipped = (key: string, pid: number, body: (r: number) => JSX.Element) => {
    const at = place(pid, w, h);
    if (!at) return null;
    const id = `fx-${key.replace(/[^a-z0-9]/gi, '-')}`;
    return (
      <g key={key}>
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
          <path d={at.d} fill="#fff" stroke="#fff" strokeWidth={MARGIN * 2} strokeLinejoin="round" />
        </mask>
        <g mask={`url(#${id})`}>
          <g transform={`translate(${at.cx} ${at.cy}) scale(${at.r / 50})`}>{body(at.r)}</g>
        </g>
      </g>
    );
  };

  return (
    <svg ref={svg} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapTheatres }} aria-hidden>
      {marks.map((m) => clipped(`m-${m.kind}-${m.pid}`, m.pid, () => (m.kind === 'waste' ? <Waste seed={m.seed} /> : <Scorch x={0} y={8} r={17} seed={m.seed} />)))}
      {live.map((fx) => {
        const Draw = DRAW[fx.type];
        // reduced motion: one still frame of the aftermath
        const t = still ? 4.2 : fx.loop ? ((performance.now() - fx.start) / 1000) % 600 : (5 * (performance.now() - fx.start)) / fx.length;
        return clipped(fx.key, fx.pid, () => <Draw fx={fx} t={t} a={colour(fx.side)} b={colour(fx.against)} />);
      })}
    </svg>
  );
}
