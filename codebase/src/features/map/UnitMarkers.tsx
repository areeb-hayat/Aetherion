/**
 * UNIT MARKERS — the player's forces on the map (WAR_MODEL slice 2).
 *
 * Bare on purpose (the frontend will be redesigned): a glyph and a name per
 * province where units stand, a thin line to where a marching unit is headed,
 * and an order bar for the picked unit. The renderer projects; this paints.
 *
 * Click a marker to pick a unit (again to cycle through a stack); its orders
 * are on the card at the right (features/units/UnitCard).
 */
import { useUIStore } from '@/store/uiStore';
import { clickUnit, selectAllOfType } from '@/features/units/orderMove';
import { useEffect, useRef, useState } from 'react';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useLayers } from './layers';
import { counterAlpha, tierOf } from '@/store/lod';

/** Merge cell size in degrees per zoom tier (centroids are in radians: converted where used). */
const CELL_DEG = { far: 3, mid: 1.4, near: 0.6 } as const;
/** A counter shrinks as the world does: the farther out, the smaller. */
const COUNTER_SCALE = { far: 0.62, mid: 0.8, near: 1.05 } as const;
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { publishFronts } from '@/store/landWar';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { z } from '@/config/tokens';
import { StandeeSvg, modelOfUnit, type Side } from '@/features/paper/paper';
import { UNIT_TYPES } from '@/config/units';
import { FlagSvg } from '@/features/flags/FlagSvg';
import { useFlagStore } from '@/features/flags/flagStore';
import { useStanding } from '@/features/units3d/standing';

export function UnitMarkers() {
  const markers = useUnitMarkerStore((s) => s.markers);
  // A campaign saved before units existed raises its order of battle on load.
  const player = useSessionStore((s) => s.playerNation);
  useEffect(() => {
    if (player) useUnitStore.getState().ensureOrbat(player);
    publishFronts();
  }, [player]);
  const selected = useUnitMarkerStore((s) => s.selectedUnit);
  const countersOn = useLayers((s) => s.counters);
  // Counters ride the ground: every map frame each is put where its province is NOW (the renderer publishes markers only a few times a
  // second, so drawn from those alone they trailed the map while it was dragged). Positions are set on the element, never through React.
  const els = useRef(new Map<number, { el: HTMLElement; dx: number; dy: number }>());
  const lines = useRef(new Map<number, { el: SVGLineElement; dx: number; dy: number }>());
  /** Put one counter (and its order line) where its ground is NOW. Also used when an element is (re)attached, so a React re-render never flashes a stale spot. */
  const placeOne = useRef((key: number, el: HTMLElement) => {
    const provinces = useWorldStore.getState().provinces;
    const p = { x: 0, y: 0 };
    const cs = at.current.get(key), c = cs && cs.length > 1 ? ([cs.reduce((t, q) => t + q[0], 0) / cs.length, cs.reduce((t, q) => t + q[1], 0) / cs.length] as [number, number]) : provinces.get(Math.floor(key / 3))?.centroid;
    if (!c || !mapControl.project(c[0], c[1], p)) { el.style.visibility = 'hidden'; return; }
    // the standee's feet on its ground point, moved by transform (the compositor), never by left/top: no layout while the map moves
    el.style.visibility = ''; el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-100%)`;
    { const a = el.dataset.picked || el.dataset.moving ? 1 : counterAlpha(mapControl.altitude()); el.style.opacity = String(a); el.style.pointerEvents = a < 0.05 ? 'none' : ''; }
    const l = lines.current.get(key);
    if (l) { l.el.setAttribute('x1', String(p.x)); l.el.setAttribute('y1', String(p.y)); l.el.setAttribute('x2', String(p.x + l.dx)); l.el.setAttribute('y2', String(p.y + l.dy)); }
  });
  useEffect(() => onMapFrame(() => { for (const [key, { el }] of els.current) placeOne.current(key, el); }), []);
  const [hover, setHover] = useState<string | number | null>(null);
  // merging follows the zoom TIER (three steps), not the pixel distance of the moment: so counters never hop between groups while the camera moves
  const [tier, setTier] = useState(() => tierOf(mapControl.altitude()));
  useEffect(() => onMapFrame(() => { const t = tierOf(mapControl.altitude()); setTier((o) => (o === t ? o : t)); }), []);
  const at = useRef(new Map<number, [number, number][]>());
  const designs = useFlagStore((s) => s.designs);
  const assigned = useFlagStore((s) => s.insignia);
  // our marching and sailing units are drawn on their way (Travellers), not parked where they set out
  const units = useUnitStore((s) => s.units);
  // the drawing each stack wears: the model of its strongest unit (the one whose type gave the marker its glyph)
  const byId = new Map(units.map((u) => [u.id, u]));
  const modelOf = (ids: string[], icon: string) => { for (const id of ids) { const u = byId.get(id); if (u && UNIT_TYPES[u.type].icon === icon) return modelOfUnit(u); } return undefined; };
  const afoot = new Set(units.filter((u) => u.nation === player && (u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL')).map((u) => u.id));
  // zoomed in, units are drawn on the ground (WorksLayer) instead of as tokens
  const standing = useStanding((s) => s.ids);
  for (const id of standing) afoot.add(id);
  const clear = markers.map((m) => (m.unitIds.some((id) => afoot.has(id)) ? { ...m, unitIds: m.unitIds.filter((id) => !afoot.has(id)), to: undefined } : m)).filter((m) => m.side === 'held' || m.unitIds.length > 0);
  // counters that would sit on top of each other (zoomed out) merge into one with the count; the picked one stays apart
  const still: typeof clear = [];
  const cell = (CELL_DEG[tier] * Math.PI) / 180, cellOf = new Map<string, (typeof clear)[number]>();
  const provs = useWorldStore.getState().provinces;
  at.current.clear();
  for (const m of clear) {
    const c = provs.get(Math.floor(m.key / 3))?.centroid;
    const apart = m.side === 'held' || !c || (!!selected && m.unitIds.includes(selected));
    const k = apart ? '' : `${m.side}|${Math.floor(c![0] / cell)}|${Math.floor(c![1] / cell)}`;
    const into = k ? cellOf.get(k) : undefined;
    if (into) { into.unitIds = [...into.unitIds, ...m.unitIds]; into.label = `${into.unitIds.length} units`; into.to = undefined; at.current.get(into.key)!.push(c!); }
    else { const n = { ...m }; still.push(n); if (k) cellOf.set(k, n); if (c) at.current.set(n.key, [c]); }
  }
  if (markers.length === 0) return null;
  // Nothing of ours is ever drawn over a HUD panel (it covered the statecraft and
  // province text at 1280x720); the picked unit is the one exception, and the
  // order bar still tells you where it is.
  const panels = typeof document === 'undefined' ? [] : Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect());
  const underPanel = (x: number, y: number) => panels.some((r) => x >= r.left - 16 && x <= r.right + 16 && y >= r.top - 16 && y <= r.bottom + 16);
  // Groups are merged from every stack on our side of the globe (the renderer no longer trims them to the screen), so a group
  // keeps its members and its spot while the map is panned; only now are the ones off screen dropped.
  const vw = typeof window === 'undefined' ? 0 : window.innerWidth, vh = typeof window === 'undefined' ? 0 : window.innerHeight;
  const sp = { x: 0, y: 0 };
  const seen = (m: (typeof still)[number]) => {
    const cs = at.current.get(m.key), c = cs && cs.length > 1 ? [cs.reduce((t, q) => t + q[0], 0) / cs.length, cs.reduce((t, q) => t + q[1], 0) / cs.length] : provs.get(Math.floor(m.key / 3))?.centroid;
    if (!c || !mapControl.project(c[0], c[1], sp)) return null;
    return sp.x > -80 && sp.x < vw + 80 && sp.y > -80 && sp.y < vh + 80 ? { x: sp.x, y: sp.y } : null;
  };
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapTheatres }} aria-hidden>
        {still.filter((m) => m.to).map((m) => (
          <line key={m.key} ref={(el) => { if (el) lines.current.set(m.key, { el, dx: m.to!.x - m.x, dy: m.to!.y - m.y }); else lines.current.delete(m.key); }} x1={m.x} y1={m.y} x2={m.to!.x} y2={m.to!.y} stroke="var(--th-ink)" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres }}>
        {still.filter((m) => { const s = seen(m); return !!s && ((!!selected && m.unitIds.includes(selected)) || (countersOn && !underPanel(s.x, s.y))); }).map((m) => {
          const on = !!selected && m.unitIds.includes(selected);
          // A unit with an insignia always flies it: the selected unit's if it is in this stack, else the first assigned.
          const badgeUnit = (on && selected && assigned[selected] ? selected : m.unitIds.find((id) => assigned[id])) ?? null;
          const badge = badgeUnit ? designs.find((d) => d.name === assigned[badgeUnit]) : undefined;
          const side: Side = m.side === 'enemy' ? 'enemy' : m.side === 'held' ? 'held' : 'own';
          return (
            <button
              key={m.key}
              data-mapmark=""
              data-plain=""
              data-unitcounter={m.side === 'own' ? '' : undefined}
              data-picked={on ? '1' : undefined}
              data-moving={m.to ? '1' : undefined}
              onClick={(e) => (m.side === 'own' ? clickUnit(m.unitIds, e.ctrlKey || e.metaKey) : useUIStore.getState().select(Math.floor(m.key / 3)))} // theirs: the ground it stands on, so a picked unit attacks it
              onDoubleClick={() => m.side === 'own' && selectAllOfType(m.unitIds[0])}
              onPointerEnter={() => setHover(m.key)}
              onPointerLeave={() => setHover((h) => (h === m.key ? null : h))}
              className="map-mark pointer-events-auto absolute left-0 top-0 whitespace-nowrap p-0 font-mono text-th-micro leading-tight text-th-ink"
              style={{ willChange: 'transform' }}
              ref={(el) => { if (el) { els.current.set(m.key, { el, dx: 0, dy: 0 }); placeOne.current(m.key, el); } else els.current.delete(m.key); }}
              title={m.label}
            >
              {badge && <FlagSvg design={badge} frame={false} className="pointer-events-none absolute -top-9 left-1/2 h-7 w-7 -translate-x-1/2 border-2 border-th-ink bg-th-panel" />}
              <StandeeSvg glyph={m.icon} model={modelOf(m.unitIds, m.icon)} detail={tier === 'near'} side={side} count={m.unitIds.length} picked={on} scale={COUNTER_SCALE[tier]} />
              {/* The name shows on hover or when picked; otherwise the standee alone, so a crowded front stays readable. */}
              {(on || hover === m.key) && <span className="absolute left-1/2 top-full max-w-[9rem] -translate-x-1/2 truncate border-th border-th-ink bg-th-panel px-1 shadow-th-card">{m.label}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}
