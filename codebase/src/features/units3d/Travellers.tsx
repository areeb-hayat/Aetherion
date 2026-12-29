/** Our units on the move: each drawn as its own vehicle, travelling its current
 *  leg by the clock along the road where there is one, down the river where the
 *  march goes by barge, across country otherwise. The way ahead is
 *  drawn with every other way on the map (features/war/OrderWays). */
import { flushSync } from 'react-dom';
import { onMapFrame } from '@/map/mapControl';
import { useEffect, useReducer, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { UNIT_TYPES } from '@/config/units';
import { legHoursAtSea } from '@/sim/naval';
import { riverLift } from '@/sim/reaches';
import { domainOfType, unitName } from '@/sim/units';
import { mapControl } from '@/map/mapControl';
import { useRoadStore } from '@/store/roadStore';
import { useSessionStore } from '@/store/sessionStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useStanding } from './standing';
import { Standee, modelOfUnit } from '@/features/paper/paper';
import { marchHours, useUnitStore } from '@/store/unitStore';
import { standsAt } from '@/store/marchWays';
import { useWorldStore } from '@/store/worldStore';
import { z } from '@/config/tokens';
import { offset, type NetKind } from './Network';
import { zonePath } from './zonePaths';
import { zoneById } from '@/sim/zones';
import { homeZone, zoneRoute } from './zoneRoute';
import { along, linkPath, type Pt } from './routes';
import { riverWay } from './water';
import { stood as stoodOn, useShown } from '@/features/living/shown';

/** Units redeployed to another zone of their province walk there, zone by zone. */
const stood = new Map<string, number | undefined>();
const hops = new Map<string, { path: [number, number][]; from: number; took: number }>();
const STEP_MS = 600;
function watchHops(now: number) {
  let changed = false;
  for (const u of useUnitStore.getState().units) {
    const was = stood.get(u.id);
    if (stood.has(u.id) && was !== u.zone && u.order?.kind !== 'MOVE' && domainOfType(u.type) === 'land') {
      const a = (was !== undefined ? zoneById(was) : undefined) ?? homeZone(u.location), b = (u.zone !== undefined ? zoneById(u.zone) : undefined) ?? homeZone(u.location);
      const path = a && b && a.id !== b.id ? zoneRoute(a, b) : null;
      if (path && path.length > 1) { hops.set(u.id, { path, from: now, took: Math.min(2400, STEP_MS * (path.length - 1)) }); changed = true; }
    }
    stood.set(u.id, u.zone);
  }
  for (const [id, h] of hops) if (now - h.from >= h.took) { hops.delete(id); changed = true; }
  if (changed) useStanding.setState({ hopping: [...hops.keys()] });
}

export function Travellers() {
  const [, frame] = useReducer((n: number) => n + 1, 0), shown = useRef(false); // farther out they are plates on their way (features/war/WarMap)
  useEffect(() => {
    let id = 0, last = 0;
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      if (now - last < 40 || mapControl.altitude() > DRAWINGS.far) { if (shown.current) { shown.current = false; frame(); } return; }
      shown.current = true;
      last = now;
      watchHops(now);
      frame();
    };
    id = requestAnimationFrame(tick);
    // and in the same frame as the ground whenever the map draws
    const off = onMapFrame(() => { if (shown.current) flushSync(frame); });
    return () => { off(); cancelAnimationFrame(id); };
  }, []);

  if (mapControl.altitude() > DRAWINGS.far) return null;
  const alive = useShown.getState(); // the living map drives the machines itself; here only the way ahead is drawn
  if (alive.on && !alive.near) return null;
  const me = useSessionStore.getState().playerNation;
  const standing = useStanding.getState().scale;
  const size = standing ? Math.min(0.75, 0.45 + standing * 0.15) : 0.38; // small from far off, or a column covers the country
  const moving = useUnitStore.getState().units.filter((u) => u.nation === me && (u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL'));
  if (!moving.length && !hops.size) return null;
  const { provinces } = useWorldStore.getState();
  const selected = useUnitMarkerStore.getState().selectedUnit;
  const roads = Object.entries(useRoadStore.getState().links).map(([key, l]) => {
    const [a, b] = key.split('|').map(Number);
    return { a, b, kind: (l.tier === 2 ? 'highway' : 'road') as NetKind };
  });
  const screen = (at: [number, number]) => {
    const out = { x: 0, y: 0 };
    return mapControl.project(at[0], at[1], out) ? out : null;
  };
  const node = (pid: number) => { const c = provinces.get(pid)?.centroid; return c ? screen(c) : null; };

  // the way ahead of each is drawn with the other ways (features/war/OrderWays); here only the machine on it
  const items = (alive.on ? [] : moving).flatMap((u) => {
    const order = u.order!;
    if (order.kind !== 'MOVE' && order.kind !== 'SAIL') return [];
    const [a, b] = order.path;
    const from = node(a), to = node(b);
    if (!from || !to) return [];
    const total = order.kind === 'SAIL' ? legHoursAtSea(u, a, b) : marchHours(u, [a, b]);
    const t = Math.max(0, Math.min(1, 1 - (order.legEnd - standsAt(u)) / Math.max(1, total)));
    const road = roads.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    const water = order.kind === 'MOVE' && riverLift(a, b) > 1;
    let path: Pt[] | null = null;
    // over land it goes zone by zone, from the ground it stands on
    const last = u.zone ?? stoodOn.get(u.id), za = (order.kind === 'MOVE' && last !== undefined && zoneById(last)?.p === a ? zoneById(last) : undefined) ?? homeZone(a), zb = homeZone(b);
    if (order.kind === 'MOVE' && !water && za && zb) {
      const run = zoneRoute(za, zb)?.map(screen).filter((p): p is Pt => !!p);
      if (run && run.length > 1) path = run;
    }
    if (water) {
      const pts = riverWay(provinces.get(a)!.centroid, provinces.get(b)!.centroid)?.map(screen).filter((p): p is Pt => !!p);
      if (pts && pts.length > 1) path = [from, ...pts, to];
    }
    if (!path && road && order.kind === 'MOVE') { // no zone file: along the road
      const run = zonePath(a, b)?.map(screen).filter((p): p is Pt => !!p);
      // from where the unit stands, onto the road, and off it again: no jump at either end
      path = run && run.length > 1 ? [from, ...run, to] : linkPath(a, b, offset(node, road.kind));
    }
    path ??= [from, to];
    const at = along(path, t);
    if (at.x < -60 || at.y < -60 || at.x > window.innerWidth + 60 || at.y > window.innerHeight + 60) return [];
    return [{ u, at }];
  });

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapLabels + 1 }}>
      {[...hops].map(([id, h]) => {
        const u = useUnitStore.getState().units.find((x) => x.id === id);
        const pts = h.path.map(screen).filter((p): p is Pt => !!p);
        if (!u || pts.length < 2) return null;
        const at = along(pts, Math.min(1, (performance.now() - h.from) / h.took));
        return (
          <g key={id}>
            <path d={pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')} fill="none" stroke="#f3ead2" strokeWidth={2.4} strokeDasharray="6 8" />
            {!alive.on && <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) scale(${(size * 1.5).toFixed(2)})`} className="paper-art"><Standee glyph={UNIT_TYPES[u.type].icon} model={modelOfUnit(u)} side="own" /></g>}
          </g>
        );
      })}
      {items.map(({ u, at }) => {
        const on = u.id === selected;
        return (
          <g key={u.id}>
            {!alive.on && <g
              className="map-mark pointer-events-auto cursor-pointer"
              onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)}
              role="button"
              aria-label={`${UNIT_TYPES[u.type].label}, ${domainOfType(u.type) === 'naval' ? 'under way' : 'marching'}`}
            >
              {/* zoomed in: the paper standee at the size of the developments, standing on the line; zoomed out: just a small counter on the line, never a drawing */}
              <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) scale(${(standing ? Math.max(0.8, size * 1.5) : 0.55).toFixed(2)})`} className="paper-art"><Standee glyph={UNIT_TYPES[u.type].icon} model={modelOfUnit(u)} side="own" picked={on} strength={standing ? u.strength : undefined} label={on ? unitName(u) : undefined} /></g>
            </g>}
          </g>
        );
      })}
    </svg>
  );
}
