/** Battle and strike effects on the map, each clipped to its province (plus a
 *  small margin). Reads the strike feed and live state; draws nothing back. */
import { useEffect, useReducer, useRef } from 'react';
import { z } from '@/config/tokens';
import { ringsOfZone, zoneById } from '@/sim/zones';
import { mapControl } from '@/map/mapControl';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { DRAW, LOOK } from './effects';
import { useFxStore, type Fx, type Mark } from './fxStore';
import { INK, Marker, RED } from './shapes';
import { useFxFeed } from './useFxFeed';
import { useShown } from '@/features/living/shown';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Only a nuclear strike changes the ground for good. */
const LEAVES: Partial<Record<Fx['type'], Mark['kind']>> = { nuclear: 'waste' };

/** Where a province's centre is on screen; undefined beyond the horizon. */
function centre(pid: number): [number, number] | undefined {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  const p = { x: 0, y: 0 };
  return c && mapControl.project(c[0], c[1], p) ? [p.x, p.y] : undefined;
}

/** A province, or some zones, on screen: its path, centre and half-size in px. null if hidden. */
function place(pid: number, w: number, h: number, zones?: readonly number[]) {
  const p = { x: 0, y: 0 };
  let d = '', x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const rings = (zones ?? []).flatMap((id) => { const zone = zoneById(id); return zone ? ringsOfZone(zone) : []; });
  const loops: { n: number; at: (i: number) => readonly [number, number] }[] = rings.length ? rings.map((r) => ({ n: r.length / 2, at: (i) => [r[i * 2], r[i * 2 + 1]] })) : mapControl.outline(pid).map((l) => ({ n: l.length, at: (i) => [l[i][0], l[i][1]] }));
  for (const loop of loops) {
    for (let i = 0; i < loop.n; i++) {
      const [lx, ly] = loop.at(i);
      if (!mapControl.project(lx, ly, p)) return null;
      d += `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    d += 'Z';
  }
  if (!d || x1 < 0 || y1 < 0 || x0 > w || y0 > h) return null;
  return { d, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, y0, y1, r: Math.max(16, Math.max(x1 - x0, y1 - y0) / 2) };
}

export function FxLayer() {
  useFxFeed();
  // the living map plays strikes and fights on the ground itself; a coup has no place there, so it keeps its sign; whoever asked for less motion sees the still signs
  const living = useShown((s) => s.on), calm = reduced(), all = useFxStore((s) => s.live), live = living && !calm ? all.filter((f) => f.type === 'coup') : all;
  const kept = useFxStore((s) => s.marks), marks = living ? [] : kept;
  const [, frame] = useReducer((n: number) => n + 1, 0);
  const svg = useRef<SVGSVGElement>(null);

  // repaint every frame while there is anything to show (the camera moves too)
  const busy = all.length > 0 || kept.length > 0;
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
          st.mark({ key: fx.key, pid: fx.pid, zones: fx.zones, kind, seed: fx.seed, until: useSimStore.getState().gameHours + 24 * (kind === 'waste' ? 365 : 30) });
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

  const w = svg.current?.clientWidth || window.innerWidth;
  const h = svg.current?.clientHeight || window.innerHeight;
  const still = reduced();

  const waste = (pid: number, key: string, zones?: readonly number[]) => {
    const at = place(pid, w, h, zones);
    return at && (
      <g key={key}>
        <path d={at.d} fill={INK} opacity={0.38} />
        <path d={at.d} fill="url(#fx-hatch)" stroke={INK} strokeWidth={2.5} />
      </g>
    );
  };

  return (
    <svg ref={svg} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapTheatres }} aria-hidden>
      <defs>
        <pattern id="fx-hatch" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V9" stroke={INK} strokeWidth={2} opacity={0.55} />
        </pattern>
      </defs>
      {marks.map((m) => waste(m.pid, `m-${m.key}`, m.zones))}
      {live.map((fx, i) => {
        const at = place(fx.pid, w, h, fx.zones);
        if (!at) return null;
        const Draw = DRAW[fx.type];
        const look = LOOK[fx.type];
        // reduced motion: one still frame of the peak
        // a standing fight or rising is drawn as one still frame (no endless pulsing); a strike plays its few seconds once
        const t = still || fx.loop ? 2.8 : (5 * (performance.now() - fx.start)) / fx.length;
        // several events in one province: one outline, markers side by side
        const before = live.slice(0, i).filter((o) => o.pid === fx.pid && o.zones?.[0] === fx.zones?.[0]).length;
        const x = at.cx + before * 34;
        const small = at.r < 60;
        const src = fx.from !== undefined && fx.from !== fx.pid ? centre(fx.from) : undefined;
        return (
          <g key={fx.key}>
            {fx.type === 'nuclear' && t > 1.6 ? waste(fx.pid, 'w', fx.zones) : before === 0 && <path d={at.d} fill={RED} fillOpacity={look.tint} stroke={RED} strokeWidth={2.5} strokeLinejoin="round" />}
            {/* the path runs from the firing unit, so it is drawn even when the target is small */}
            {(!small || src) && (
              <>
                <Draw fx={fx} t={t} x={x} y={at.cy} k={Math.min(1.2, at.r / 220)} top={at.y0} bottom={at.y1} src={src} />
              </>
            )}
            {src && <rect x={src[0] - 5} y={src[1] - 5} width={2 * 5} height={2 * 5} fill={RED} stroke={INK} strokeWidth={2} />}
            <Marker x={x} y={at.cy} icon={look.icon} fill={look.fill} />
          </g>
        );
      })}
    </svg>
  );
}
