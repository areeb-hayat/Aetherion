/**
 * UNIT MARKERS — the player's forces on the map (WAR_MODEL slice 2).
 *
 * Bare on purpose (the frontend will be redesigned): a glyph and a name per
 * province where units stand, a thin line to where a marching unit is headed,
 * and an order bar for the picked unit. The renderer projects; this paints.
 *
 * Giving an order: click a marker to pick a unit (again to cycle through a
 * stack), click a province on the map, then "March".
 */
import { useEffect, useMemo, useState } from 'react';
import { useSessionStore } from '@/store/sessionStore';
import { publishFronts } from '@/store/landWar';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { unitName, domainOfType } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { RADIUS_KM, MISSILE_RANGE_KM, MISSION_LABEL, TARGET_LABEL, type StrikeTarget } from '@/config/air';
import { forecastStrike } from '@/store/airWar';
import { reach, targets } from '@/store/reach';
import { z } from '@/config/tokens';
import { UnitToken, StackBadge } from '@/ui/kit';
import { FlagSvg } from '@/features/flags/FlagSvg';
import { CommanderBadge } from '@/features/theatre/CommanderBadge';
import { isInsignia, useFlagStore, useInsignia } from '@/features/flags/flagStore';
import { zonesOf } from '@/sim/zones';
import { mapControl } from '@/map/mapControl';
import { useZoneOutline } from '@/features/units3d/WorksLayer';
import { useStanding } from '@/features/units3d/standing';
import { playerActor } from '@/store/diplomacyStore';

export function UnitMarkers() {
  const markers = useUnitMarkerStore((s) => s.markers);
  // A campaign saved before units existed raises its order of battle on load.
  const player = useSessionStore((s) => s.playerNation);
  useEffect(() => {
    if (player) useUnitStore.getState().ensureOrbat(player);
    publishFronts();
  }, [player]);
  const selected = useUnitMarkerStore((s) => s.selectedUnit);
  const [hover, setHover] = useState<string | number | null>(null);
  const designs = useFlagStore((s) => s.designs);
  const assigned = useFlagStore((s) => s.insignia);
  // our marching and sailing units are drawn on their way (Travellers), not parked where they set out
  const units = useUnitStore((s) => s.units);
  const afoot = new Set(units.filter((u) => u.nation === player && (u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL')).map((u) => u.id));
  // zoomed in, units are drawn on the ground (WorksLayer) instead of as tokens
  const standing = useStanding((s) => s.ids);
  for (const id of standing) afoot.add(id);
  const still = markers.map((m) => (m.unitIds.some((id) => afoot.has(id)) ? { ...m, unitIds: m.unitIds.filter((id) => !afoot.has(id)), to: undefined } : m)).filter((m) => m.side === 'held' || m.unitIds.length > 0);
  const pick = (ids: string[]) => {
    const i = selected ? ids.indexOf(selected) : -1;
    useUnitMarkerStore.getState().selectUnit(ids[(i + 1) % ids.length]);
  };
  if (markers.length === 0) return <UnitOrderBar />;
  // Nothing of ours is ever drawn over a HUD panel (it covered the statecraft and
  // province text at 1280x720); the picked unit is the one exception, and the
  // order bar still tells you where it is.
  const panels = typeof document === 'undefined' ? [] : Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect());
  const underPanel = (x: number, y: number) => panels.some((r) => x >= r.left - 16 && x <= r.right + 16 && y >= r.top - 16 && y <= r.bottom + 16);
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapTheatres }} aria-hidden>
        {still.filter((m) => m.to).map((m) => (
          <line key={m.key} x1={m.x} y1={m.y} x2={m.to!.x} y2={m.to!.y} stroke="var(--th-ink)" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres }}>
        {still.filter((m) => (!!selected && m.unitIds.includes(selected)) || !underPanel(m.x, m.y)).map((m) => {
          const on = !!selected && m.unitIds.includes(selected);
          // A unit with an insignia always flies it: the selected unit's if it is in this stack, else the first assigned.
          const badgeUnit = (on && selected && assigned[selected] ? selected : m.unitIds.find((id) => assigned[id])) ?? null;
          const badge = badgeUnit ? designs.find((d) => d.name === assigned[badgeUnit]) : undefined;
          const relation = m.side === 'enemy' ? 'hostile' : m.side === 'held' ? 'neutral' : 'friendly';
          return (
            <button
              key={m.key}
              onClick={() => m.side === 'own' && pick(m.unitIds)}
              onPointerEnter={() => setHover(m.key)}
              onPointerLeave={() => setHover((h) => (h === m.key ? null : h))}
              className={`pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-th-chip border-th border-th-ink bg-th-panel py-px pl-px pr-1 font-mono text-th-micro leading-tight text-th-ink ${on ? 'shadow-th-card' : ''}`}
              style={{ left: m.x, top: m.y }}
              title={m.label}
            >
              {badge && <FlagSvg design={badge} frame={false} className="pointer-events-none absolute -top-8 left-1/2 h-7 w-7 -translate-x-1/2 border-2 border-th-ink bg-th-panel" />}
              <UnitToken relation={relation} glyph={m.icon} />
              {m.unitIds.length > 1 && <StackBadge count={m.unitIds.length} relation={relation} />}
              {/* The name shows on hover or when picked; otherwise the token alone, so a crowded front stays readable. */}
              {(on || hover === m.key) && <span className="max-w-[9rem] truncate">{m.label}</span>}
            </button>
          );
        })}
      </div>
      <UnitOrderBar />
    </>
  );
}

/** The picked unit's orders: where it is, where it is going, and a march to
 *  the province selected on the map. */
/** How far it reaches and how much we know of in there. */
function ReachLine({ unitId }: { unitId: string }) {
  const rev = useUnitStore((x) => x.rev);
  const says = useMemo(() => { const r = reach(unitId); return r && `Reach ${r.why} · ${targets(unitId, r).length} known targets`; }, [unitId, rev]);
  return says ? <div className="text-th-muted">{says}</div> : null;
}

function UnitOrderBar() {
  const selected = useUnitMarkerStore((s) => s.selectedUnit);
  const [landMsg, setLandMsg] = useState<string | null>(null);
  useUnitStore((s) => s.rev);
  const dest = useUIStore((s) => s.selectedProvinceId);
  const gameHours = useSimStore((s) => s.gameHours);
  const store = useUnitStore.getState();
  const u = store.units.find((x) => x.id === selected);
  const insignia = useInsignia(u?.id);
  const badges = useFlagStore((s) => s.designs).filter(isInsignia);
  const provinces = useWorldStore.getState().provinces;
  const plan = useMemo(
    () => (u && dest !== null && dest !== u.location && domainOfType(u.type) === 'land' ? store.routeTo(u.id, dest) : null),
    // Recomputed when the unit, its place or the target changes.
    [u?.id, u?.location, dest, store],
  );
  if (!u) return null;
  const name = (pid: number) => provinces.get(pid)?.name ?? '?';
  const moving = u.order?.kind === 'MOVE' ? u.order : null;
  return (
    <div className="pointer-events-auto absolute bottom-24 left-1/2 -translate-x-1/2 rounded-th border-th border-th-ink bg-th-panel px-2 py-1 font-sans text-th-label text-th-ink shadow-th-card" style={{ zIndex: z.hud }}>
      <span className="mr-1 font-mono text-th-ink">{UNIT_TYPES[u.type].icon}</span>
      <b>{unitName(u)}</b> · {name(u.location)} · {Math.round(u.strength * 100)}% strength
      {u.supply !== undefined && u.supply < 1 && <> · {u.supply <= 0 ? `cut off ${u.cutDays ?? 0}d` : `supply ${Math.round(u.supply * 100)}%`}</>}
      {moving && <> · marching to {name(moving.path[moving.path.length - 1])}, {Math.max(0, Math.ceil((moving.arrive - gameHours) / 24))} days</>}
      {plan?.route && (
        <button className="ml-2 text-th-ink" onClick={() => store.move(u.id, dest!)}>
          March to {name(dest!)} ({Math.max(1, Math.ceil(plan.route.hours / 24))} days, {plan.route.path.length - 1} provinces)
        </button>
      )}
      {plan?.reason && <span className="ml-2 text-th-muted">{plan.reason}</span>}
      <ReachLine unitId={u.id} />
      {domainOfType(u.type) === 'land' && dest !== null && dest !== u.location && !provinces.get(dest)?.isSea && (
        <button className="ml-2 text-th-war" onClick={() => { const r = store.land(u.id, dest); setLandMsg(r.reason ?? `landing in ${r.days?.toFixed(1)} days`); }}>
          Land at {name(dest)}
        </button>
      )}
      {landMsg && <span className="ml-2 text-th-muted">{landMsg}</span>}
      {u.order?.kind === 'LANDING' && <span className="ml-2 text-th-ink">at sea for {name(u.order.dest)}</span>}
      {(RADIUS_KM[u.type] !== undefined || MISSILE_RANGE_KM[u.type] !== undefined) && <AirOrders unitId={u.id} dest={dest} />}
      {domainOfType(u.type) === 'naval' && <SeaOrders unitId={u.id} dest={dest} />}
      {moving && <button className="ml-2 text-th-muted" onClick={() => store.halt(u.id)}>Halt</button>}
      {!moving && domainOfType(u.type) === 'land' && <ZoneOrders key={u.id} unitId={u.id} />}
      <span className="ml-2 inline-block align-middle"><CommanderBadge unitId={u.id} /></span>
      <span className="ml-2 inline-flex items-center gap-1 align-middle">
        {insignia && <FlagSvg design={insignia} frame={false} className="h-5 w-5 border-2 border-th-ink" />}
        <select
          aria-label="Insignia"
          value={insignia?.name ?? ''}
          onChange={(e) => { if (e.target.value === '__make') useUIStore.getState().setFrontOverlay({ flagMakerOpen: true }); else useFlagStore.getState().assign(u.id, e.target.value || null); }}
          className="border-2 border-th-ink bg-th-panel px-1 text-th-label text-th-ink"
        >
          <option value="">No insignia</option>
          {badges.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
          <option value="__make">Design new…</option>
        </select>
      </span>
      <button className="ml-2 text-th-muted" onClick={() => useUnitMarkerStore.getState().selectUnit(null)}>✕</button>
    </div>
  );
}

/** Stand a land unit on one zone of its province: it hides what is built there. */
function ZoneOrders({ unitId }: { unitId: string }) {
  const [open, setOpen] = useState(false);
  useUnitStore((s) => s.rev);
  const u = useUnitStore.getState().units.find((x) => x.id === unitId);
  const zones = u && u.nation === playerActor() ? zonesOf(u.location) : [];
  const stand = (zone: number | null) => { useUnitStore.getState().placeOnZone(unitId, zone); setOpen(false); };
  useEffect(() => {
    if (!open || !u) return;
    useZoneOutline.setState({ pid: u.location, reasons: Object.fromEntries(zones.map((z) => [z.id, null])), pick: stand });
    return () => useZoneOutline.setState({ pid: null, reasons: undefined, pick: undefined });
  });
  if (!u || !zones.length) return null;
  const on = zones.findIndex((z) => z.id === u.zone);
  return (
    <span className="ml-2">
      <button className="text-th-ink underline" aria-expanded={open} onClick={() => { if (!open) { const c = useWorldStore.getState().provinces.get(u.location)?.centroid; if (c) mapControl.focus(c[0], c[1]); } setOpen((v) => !v); }}>
        {open ? 'Cancel' : on >= 0 ? `On zone ${on + 1}: move` : 'Stand on a zone'}
      </button>
      {open && <span className="ml-1">click a number on the map</span>}
      {on >= 0 && !open && <button className="ml-2 text-th-ink underline" onClick={() => stand(null)}>Leave zone</button>}
    </span>
  );
}

/** A squadron's orders (slice 5, bare): its mission, and — with a province
 *  selected — patrol, escort, or strike one of three targets, each strike
 *  with today's forecast. */
function AirOrders({ unitId, dest }: { unitId: string; dest: number | null }) {
  useUnitStore((s) => s.rev);
  const store = useUnitStore.getState();
  const u = store.units.find((x) => x.id === unitId);
  const [msg, setMsg] = useState<string | null>(null);
  if (!u) return null;
  const provinces = useWorldStore.getState().provinces;
  const mission = u.order?.kind === 'MISSION' ? u.order : null;
  const strikes: StrikeTarget[] = ['UNITS', 'AIRBASE', 'AIR_DEFENCE', 'SHIPS', 'POWER', 'RAIL', 'PORT'];
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
      {mission && (
        <span className="text-th-ink">
          {MISSION_LABEL[mission.mission]}{mission.strike ? ` on ${TARGET_LABEL[mission.strike]}` : ''} · {provinces.get(mission.target)?.name}
          <button className="ml-1 text-th-muted" onClick={() => store.ground(u.id)}>call off</button>
        </span>
      )}
      {MISSILE_RANGE_KM[u.type] !== undefined && <span className="text-th-muted">{Math.floor(u.salvos ?? 10)} salvos</span>}
      {dest !== null && (
        <>
          {RADIUS_KM[u.type] !== undefined && <button className="text-th-ink" onClick={() => setMsg(store.fly(u.id, 'PATROL', dest).reason ?? null)}>Patrol {provinces.get(dest)?.name}</button>}
          {RADIUS_KM[u.type] !== undefined && <button className="text-th-ink" onClick={() => setMsg(store.fly(u.id, 'ESCORT', dest).reason ?? null)}>Escort strikes there</button>}
          {strikes.map((k) => {
            const f = forecastStrike([u.id], [], dest, k);
            return (
              <button key={k} className="text-th-war" onClick={() => setMsg(store.fly(u.id, 'STRIKE', dest, k).reason ?? null)}
                title={f ? `${f.interceptors} interceptors, ${f.sams} SAM batteries in range, ${f.targets} targets` : ''}>
                Strike {TARGET_LABEL[k]}{f ? ` (~${f.lostAircraft.toFixed(1)} aircraft lost, ${Math.round(f.targetLoss * 100)}% hit)` : ''}
              </button>
            );
          })}
        </>
      )}
      {msg && <span className="text-th-muted">{msg}</span>}
    </div>
  );
}

/** A ship's orders (slice 7c, bare): sail to the selected sea cell, or make
 *  for one of our naval yards. */
function SeaOrders({ unitId, dest }: { unitId: string; dest: number | null }) {
  useUnitStore((s) => s.rev);
  const store = useUnitStore.getState();
  const u = store.units.find((x) => x.id === unitId);
  const [msg, setMsg] = useState<string | null>(null);
  if (!u) return null;
  const provinces = useWorldStore.getState().provinces;
  const sailing = u.order?.kind === 'SAIL' ? u.order : null;
  const yards = store.installations.filter((i) => i.nation === u.nation && i.kind === 'NAVAL_YARD');
  const home = yards.sort((a, b) => a.province - b.province)[0];
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
      {sailing && <span className="text-th-ink">under way to {provinces.get(sailing.path[sailing.path.length - 1])?.name ?? 'sea'}</span>}
      {dest !== null && (
        <button className="text-th-ink" onClick={() => { const r = store.sail(u.id, dest); setMsg(r.reason ?? (r.days !== undefined ? `${r.days.toFixed(1)} days` : null)); }}>
          Sail to {provinces.get(dest)?.name ?? 'there'}
        </button>
      )}
      {home && <button className="text-th-muted" onClick={() => setMsg(store.sail(u.id, home.province).reason ?? null)}>Return to {provinces.get(home.province)?.name}</button>}
      {msg && <span className="text-th-muted">{msg}</span>}
    </div>
  );
}
