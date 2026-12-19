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
import { clickUnit } from '@/features/units/orderMove';
import { useEffect, useRef, useState } from 'react';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useLayers } from './layers';
import { counterAlpha, mergeRadius } from '@/store/lod';
import { unitName } from '@/sim/units';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { publishFronts } from '@/store/landWar';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { z } from '@/config/tokens';
import { StandeeSvg, type Side } from '@/features/paper/paper';
import { UnitIcon } from '@/ui/kit/UnitIcon';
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
  useEffect(() => onMapFrame(() => {
    const provinces = useWorldStore.getState().provinces;
    const p = { x: 0, y: 0 };
    const alpha = String(counterAlpha(mapControl.altitude(), useLayers.getState().worldUnits));
    for (const [key, { el }] of els.current) {
      const c = provinces.get(Math.floor(key / 3))?.centroid;
      if (!c || !mapControl.project(c[0], c[1], p)) { el.style.visibility = 'hidden'; continue; }
      // moved by transform (the compositor), never by left/top: no layout while the map is dragged
      el.style.visibility = ''; el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-100%)`;
      el.style.opacity = el.dataset.picked ? '1' : alpha;
      const l = lines.current.get(key);
      if (l) { l.el.setAttribute('x1', String(p.x)); l.el.setAttribute('y1', String(p.y)); l.el.setAttribute('x2', String(p.x + l.dx)); l.el.setAttribute('y2', String(p.y + l.dy)); }
    }
  }), []);
  const [hover, setHover] = useState<string | number | null>(null);
  const designs = useFlagStore((s) => s.designs);
  const assigned = useFlagStore((s) => s.insignia);
  // our marching and sailing units are drawn on their way (Travellers), not parked where they set out
  const units = useUnitStore((s) => s.units);
  const afoot = new Set(units.filter((u) => u.nation === player && (u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL')).map((u) => u.id));
  // zoomed in, units are drawn on the ground (WorksLayer) instead of as tokens
  const standing = useStanding((s) => s.ids);
  for (const id of standing) afoot.add(id);
  const clear = markers.map((m) => (m.unitIds.some((id) => afoot.has(id)) ? { ...m, unitIds: m.unitIds.filter((id) => !afoot.has(id)), to: undefined } : m)).filter((m) => m.side === 'held' || m.unitIds.length > 0);
  // counters that would sit on top of each other (zoomed out) merge into one with the count; the picked one stays apart
  const still: typeof clear = [];
  for (const m of clear) {
    const into = m.side === 'held' || (!!selected && m.unitIds.includes(selected)) ? undefined : still.find((o) => o.side === m.side && !(!!selected && o.unitIds.includes(selected)) && Math.hypot(o.x - m.x, o.y - m.y) < mergeRadius(mapControl.altitude()));
    if (into) { into.unitIds = [...into.unitIds, ...m.unitIds]; into.label = `${into.unitIds.length} units`; into.to = undefined; }
    else still.push({ ...m });
  }
  if (markers.length === 0) return null;
  // Nothing of ours is ever drawn over a HUD panel (it covered the statecraft and
  // province text at 1280x720); the picked unit is the one exception, and the
  // order bar still tells you where it is.
  const panels = typeof document === 'undefined' ? [] : Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect());
  const underPanel = (x: number, y: number) => panels.some((r) => x >= r.left - 16 && x <= r.right + 16 && y >= r.top - 16 && y <= r.bottom + 16);
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapTheatres }} aria-hidden>
        {still.filter((m) => m.to).map((m) => (
          <line key={m.key} ref={(el) => { if (el) lines.current.set(m.key, { el, dx: m.to!.x - m.x, dy: m.to!.y - m.y }); else lines.current.delete(m.key); }} x1={m.x} y1={m.y} x2={m.to!.x} y2={m.to!.y} stroke="var(--th-ink)" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres }}>
        {still.filter((m) => (!!selected && m.unitIds.includes(selected)) || (countersOn && !underPanel(m.x, m.y))).map((m) => {
          const on = !!selected && m.unitIds.includes(selected);
          // A unit with an insignia always flies it: the selected unit's if it is in this stack, else the first assigned.
          const badgeUnit = (on && selected && assigned[selected] ? selected : m.unitIds.find((id) => assigned[id])) ?? null;
          const badge = badgeUnit ? designs.find((d) => d.name === assigned[badgeUnit]) : undefined;
          const side: Side = m.side === 'enemy' ? 'enemy' : m.side === 'held' ? 'held' : 'own';
          return (
            <button
              key={m.key}
              data-mapmark=""
              data-unitcounter={m.side === 'own' ? '' : undefined}
              data-picked={on ? '1' : undefined}
              onClick={() => m.side === 'own' && clickUnit(m.unitIds)}
              onPointerEnter={() => setHover(m.key)}
              onPointerLeave={() => setHover((h) => (h === m.key ? null : h))}
              className="pointer-events-auto absolute left-0 top-0 whitespace-nowrap p-0 font-mono text-th-micro leading-tight text-th-ink"
              style={{ transform: `translate3d(${m.x}px,${m.y}px,0) translate(-50%,-100%)`, willChange: 'transform' }}
              ref={(el) => { if (el) els.current.set(m.key, { el, dx: 0, dy: 0 }); else els.current.delete(m.key); }}
              title={m.label}
            >
              {badge && <FlagSvg design={badge} frame={false} className="pointer-events-none absolute -top-9 left-1/2 h-7 w-7 -translate-x-1/2 border-2 border-th-ink bg-th-panel" />}
              <StandeeSvg glyph={m.icon} side={side} count={m.unitIds.length} picked={on} scale={0.8} />
              {/* The name shows on hover or when picked; otherwise the standee alone, so a crowded front stays readable. */}
              {(on || hover === m.key) && <span className="absolute left-1/2 top-full max-w-[9rem] -translate-x-1/2 truncate border-th border-th-ink bg-th-panel px-1 shadow-th-card">{m.label}</span>}
              {/* several units in one place: the picked stack shows each as a small icon to click, so any one can be picked without cycling */}
              {on && m.side === 'own' && m.unitIds.length > 1 && (
                <span className="absolute left-1/2 top-full z-10 mt-5 flex max-w-[16rem] -translate-x-1/2 flex-wrap justify-center gap-0.5 border-th border-th-ink bg-th-panel p-0.5" data-testid="stack-strip">
                  {m.unitIds.slice(0, 12).map((id) => {
                    const u = units.find((x) => x.id === id);
                    return u && <span key={id} role="button" tabIndex={0} title={unitName(u)} onClick={(e) => { e.stopPropagation(); useUnitMarkerStore.getState().selectUnit(id); }} className={`grid h-6 w-7 cursor-pointer place-items-center border-th border-th-ink ${id === selected ? 'bg-th-action text-th-onAction' : 'bg-th-header text-th-ink'}`}><UnitIcon glyph={UNIT_TYPES[u.type].icon} size={14} /></span>;
                  })}
                  {m.unitIds.length > 12 && <span className="px-1 text-th-micro">+{m.unitIds.length - 12}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
