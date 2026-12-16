/** How far the picked unit can reach: the provinces inside its radius, the
 *  circle itself, and the targets we know about in there. Combat radius for
 *  squadrons, range for missile batteries, cover for air defences, and the
 *  neighbouring ground for artillery. */
import { useEffect, useMemo, useReducer } from 'react';
import { z } from '@/config/tokens';
import { mapControl } from '@/map/mapControl';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { reach, targets, type Target } from '@/store/reach';
import { useWorldStore } from '@/store/worldStore';

const INK = '#1c1917', PAPER = '#f4ecd8', RED = '#c2452f', GOLD = '#e0a93c';
/** Past this many provinces the circle alone says it. */
const MAX_SHADED = 700;
export function RangeRings() {
  const selected = useUnitMarkerStore((s) => s.selectedUnit);
  const [, frame] = useReducer((n: number) => n + 1, 0);
  const u = useUnitStore((s) => s.units).find((x) => x.id === selected);
  const rev = useUnitStore((s) => s.rev);
  const [r, known] = useMemo(() => { const got = u ? reach(u.id) : null; return [got, got && u ? targets(u.id, got) : []] as const; }, [u?.id, u?.location, rev]);
  const inside = r?.provinces ?? [];

  // the camera moves under it
  useEffect(() => {
    if (!r) return;
    let id = 0, last = 0;
    const loop = (now: number) => { if (now - last > 50) { last = now; frame(); } id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [!!r]);

  if (!u || !r) return null;
  const provinces = useWorldStore.getState().provinces;
  const screen = (pid: number) => {
    const c = provinces.get(pid)?.centroid;
    const p = { x: 0, y: 0 };
    return c && mapControl.project(c[0], c[1], p) ? p : null;
  };
  const home = provinces.get(u.location)?.centroid;
  const at = screen(u.location);
  if (!home || !at) return null;

  let shade = '';
  if (inside.length <= MAX_SHADED) {
    const p = { x: 0, y: 0 };
    for (const pid of inside) for (const ring of mapControl.outline(pid)) {
      let d = '';
      for (let i = 0; i < ring.length; i++) {
        if (!mapControl.project(ring[i][0], ring[i][1], p)) { d = ''; break; }
        d += `${i ? 'L' : 'M'}${p.x.toFixed(0)} ${p.y.toFixed(0)}`;
      }
      if (d) shade += `${d}Z`;
    }
  }

  // One marker a province: the most valuable thing we know of there.
  const marks = new Map<number, Target[]>();
  for (const t of known) marks.set(t.pid, [...(marks.get(t.pid) ?? []), t]);
  const says = (list: Target[]) => list.map((t) => `${t.label}${t.forecast ? ` (${Math.round(t.forecast.targetLoss * 100)}% damage, ${Math.round(t.forecast.lostAircraft)} aircraft lost, ${t.forecast.defences} defences)` : ''}`).join('; ');

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full font-sans" style={{ zIndex: z.mapTheatres }}>
      <path d={shade} fill={GOLD} fillOpacity={0.22} stroke={INK} strokeOpacity={0.35} strokeWidth={1} />
      <path d={mapControl.circle(home[0], home[1], r.extendedKm)} fill="none" stroke={PAPER} strokeWidth={4.5} opacity={0.85} />
      <path d={mapControl.circle(home[0], home[1], r.extendedKm)} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="8 6" />
      {[...marks].map(([pid, list]) => {
        const capital = list[0].kind === 'capital';
        const p = screen(pid);
        return p && (
          <g key={pid} transform={`translate(${p.x} ${p.y})`} className="pointer-events-auto cursor-pointer" onClick={() => useUIStore.getState().select(pid)}>
            <title>{`${provinces.get(pid)?.name}: ${says(list)}. Click to target.`}</title>
            <rect x={-9} y={-9} width={18} height={18} fill={capital ? PAPER : RED} stroke={INK} strokeWidth={2} />
            <path d="M0-6V6M-6 0H6" stroke={capital ? INK : PAPER} strokeWidth={2} />
          </g>
        );
      })}
      <g transform={`translate(${at.x} ${at.y + 26})`}>
        <rect x={-(r.why.length * 3.4 + 55)} width={r.why.length * 6.8 + 110} height={19} fill={PAPER} stroke={INK} strokeWidth={2} />
        <text y={13.5} textAnchor="middle" fontSize={11} fontWeight={800} fill={INK}>{r.why} · {known.length} known targets</text>
      </g>
    </svg>
  );
}
