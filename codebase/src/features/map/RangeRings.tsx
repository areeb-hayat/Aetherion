/** How far the picked unit can reach: the provinces inside its radius, the
 *  circle itself, and the targets we know about in there. Combat radius for
 *  squadrons, range for missile batteries, cover for air defences, and the
 *  neighbouring ground for artillery. */
import { useEffect, useMemo, useReducer } from 'react';
import { MISSILE_RANGE_KM, RADIUS_KM, SAM_RANGE_KM } from '@/config/air';
import { z } from '@/config/tokens';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { mapControl } from '@/map/mapControl';
import { distanceKm } from '@/sim/movement';
import { capitalProvinceOf } from '@/sim/territory';
import { seenBy } from '@/store/landWar';
import { useSessionStore } from '@/store/sessionStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { mapEnemies, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const INK = '#1c1917', PAPER = '#f4ecd8', RED = '#c2452f', GOLD = '#e0a93c';
/** Past this many provinces the circle alone says it. */
const MAX_SHADED = 700;
/** A gun brigade reaches the ground next to it. */
const ARTILLERY_KM = 60;

function reachOf(type: UnitType) {
  const found = ([[RADIUS_KM, 'combat radius'], [MISSILE_RANGE_KM, 'missile range'], [SAM_RANGE_KM, 'air defence cover']] as const)
    .map(([table, what]) => ({ km: table[type], what })).find((r) => r.km !== undefined);
  if (found) return { km: found.km!, what: found.what };
  return type === 'ARTILLERY' ? { km: ARTILLERY_KM, what: 'gun range' } : null;
}

export function RangeRings() {
  const selected = useUnitMarkerStore((s) => s.selectedUnit);
  const [, frame] = useReducer((n: number) => n + 1, 0);
  const u = useUnitStore((s) => s.units).find((x) => x.id === selected);
  const reach = u ? reachOf(u.type) : null;

  const inside = useMemo(() => {
    if (!u || !reach) return [];
    const out: number[] = [];
    for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.id !== u.location && distanceKm(u.location, p.id) <= reach.km) out.push(p.id);
    return out;
  }, [u?.location, u?.type]);

  // the camera moves under it
  useEffect(() => {
    if (!reach) return;
    let id = 0, last = 0;
    const loop = (now: number) => { if (now - last > 50) { last = now; frame(); } id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [!!reach]);

  if (!u || !reach) return null;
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

  // Targets: only what we know. Units our intelligence sees; capitals are public.
  const me = useSessionStore.getState().playerNation ?? '';
  const seen = seenBy(me);
  const reachable = new Set(inside);
  const targets = new Map<number, string>();
  const nations = new Set<string>();
  for (const pid of inside) { const n = provinces.get(pid)?.nationId; if (n && n !== me) nations.add(n); }
  for (const n of nations) { const cap = capitalProvinceOf(n); if (cap != null && reachable.has(cap)) targets.set(cap, 'CAPITAL'); }
  for (const e of useUnitStore.getState().units) {
    if (e.nation !== me && mapEnemies(me, e.nation) && reachable.has(e.location) && seen?.has(e.id)) targets.set(e.location, UNIT_TYPES[e.type].label.toUpperCase());
  }

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full font-sans" style={{ zIndex: z.mapTheatres }}>
      <path d={shade} fill={GOLD} fillOpacity={0.22} stroke={INK} strokeOpacity={0.35} strokeWidth={1} />
      <path d={mapControl.circle(home[0], home[1], reach.km)} fill="none" stroke={PAPER} strokeWidth={4.5} opacity={0.85} />
      <path d={mapControl.circle(home[0], home[1], reach.km)} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="8 6" />
      {[...targets].map(([pid, what]) => {
        const p = screen(pid);
        return p && (
          <g key={pid} transform={`translate(${p.x} ${p.y})`} className="pointer-events-auto cursor-pointer" onClick={() => useUIStore.getState().select(pid)}>
            <title>{`${what} in ${provinces.get(pid)?.name}: click to target`}</title>
            <rect x={-9} y={-9} width={18} height={18} fill={what === 'CAPITAL' ? PAPER : RED} stroke={INK} strokeWidth={2} />
            <path d="M0-6V6M-6 0H6" stroke={what === 'CAPITAL' ? INK : PAPER} strokeWidth={2} />
          </g>
        );
      })}
      <g transform={`translate(${at.x} ${at.y + 26})`}>
        <rect x={-105} width={210} height={19} fill={PAPER} stroke={INK} strokeWidth={2} />
        <text y={13.5} textAnchor="middle" fontSize={11} fontWeight={800} fill={INK}>{reach.km} km {reach.what} · {targets.size} known targets</text>
      </g>
    </svg>
  );
}
