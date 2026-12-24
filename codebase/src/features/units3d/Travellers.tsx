/** Our units on the move: each drawn as its own vehicle, travelling its current
 *  leg by the clock along the road where there is one, down the river where the
 *  march goes by barge, across country otherwise. The route still ahead is a
 *  trail of paper stitches ending in a flag. */
import { turnWord } from '@/lib/turnText';
import { flushSync } from 'react-dom';
import { onMapFrame } from '@/map/mapControl';
import { useEffect, useReducer, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { UNIT_TYPES } from '@/config/units';
import { legHours } from '@/sim/movement';
import { legHoursAtSea } from '@/sim/naval';
import { riverLift } from '@/sim/reaches';
import { domainOfType, unitName } from '@/sim/units';
import { mapControl } from '@/map/mapControl';
import { useEconomyStore } from '@/store/economyStore';
import { useRoadStore } from '@/store/roadStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useStanding } from './standing';
import { Standee, modelOfUnit } from '@/features/paper/paper';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { z } from '@/config/tokens';
import { offset, type NetKind } from './Network';
import { zonePath } from './zonePaths';
import { zoneById } from '@/sim/zones';
import { homeZone, zoneRoute } from './zoneRoute';
import { along, linkPath, type Pt } from './routes';
import { riverWay } from './water';
import { stood as stoodOn, useShown } from '@/features/living/shown';

const plans = new Map<string, number[] | null>();
/** Route finding is not free: one answer per unit, start and target. */
const etas = new Map<string, number>();
function routeFor(id: string, from: number, to: number): number[] | null {
  const k = `${id}|${from}|${to}`;
  if (!plans.has(k)) {
    const r = useUnitStore.getState().routeTo(id, to)?.route;
    plans.set(k, r?.path ?? null);
    if (r) etas.set(k, r.hours / 24);
  }
  return plans.get(k)!;
}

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
  // the march that would be ordered: the picked unit, to the province picked on the map
  const picked = useUnitStore.getState().units.find((u) => u.id === useUnitMarkerStore.getState().selectedUnit);
  const dest = useUIStore.getState().selectedProvinceId;
  const plan = picked && picked.nation === me && !moving.includes(picked) && dest !== null && dest !== picked.location && domainOfType(picked.type) === 'land'
    ? routeFor(picked.id, picked.location, dest) : null;
  if (!moving.length && !plan && !hops.size) return null;
  const { provinces } = useWorldStore.getState();
  const gameHours = useSimStore.getState().gameHours;
  const selected = useUnitMarkerStore.getState().selectedUnit;
  const built = useEconomyStore.getState().built;
  const roads = Object.entries(useRoadStore.getState().links).map(([key, l]) => {
    const [a, b] = key.split('|').map(Number);
    return { a, b, kind: (l.tier === 2 ? 'highway' : 'road') as NetKind };
  });
  const screen = (at: [number, number]) => {
    const out = { x: 0, y: 0 };
    return mapControl.project(at[0], at[1], out) ? out : null;
  };
  const node = (pid: number) => { const c = provinces.get(pid)?.centroid; return c ? screen(c) : null; };

  const items = moving.flatMap((u) => {
    const order = u.order!;
    if (order.kind !== 'MOVE' && order.kind !== 'SAIL') return [];
    const [a, b] = order.path;
    const from = node(a), to = node(b);
    if (!from || !to) return [];
    const total = order.kind === 'SAIL' ? legHoursAtSea(u, a, b) : legHours(u.type, a, b, (pid) => built[pid]?.infrastructure ?? 0, u.model);
    const t = Math.max(0, Math.min(1, 1 - (order.legEnd - gameHours) / Math.max(1, total)));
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
    const rest = order.path.slice(2).map(node).filter((p): p is Pt => !!p);
    const ahead = along(path, t);
    const trail = [ahead, ...path.slice(1).filter((_, i) => (i + 1) / (path!.length - 1) > t), ...rest];
    return [{ u, at, trail, end: rest[rest.length - 1] ?? to }];
  });

  // the same way it would march: along the road or river where there is one
  const ahead = (plan ?? []).slice(1).flatMap((b, i) => {
    const a = plan![i];
    const road = roads.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    const za = homeZone(a), zb = homeZone(b);
    const run = riverLift(a, b) > 1 ? riverWay(provinces.get(a)!.centroid, provinces.get(b)!.centroid) : (za && zb && zoneRoute(za, zb)) || (road ? zonePath(a, b) : null);
    const pts = [provinces.get(a)!.centroid, ...(run ?? []), provinces.get(b)!.centroid];
    return (i ? pts.slice(1) : pts).map(screen).filter((p): p is Pt => !!p);
  });
  const planned = ahead.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapLabels + 1 }}>
      {planned && (
        <g fill="none">
          <path d={planned} stroke="#231d18" strokeWidth={4} opacity={0.55} strokeLinecap="round" strokeLinejoin="round" />
          <path d={planned} stroke="#f2b705" strokeWidth={2} strokeDasharray="7 5" strokeLinecap="round" strokeLinejoin="round" />
          {ahead.length > 1 && <circle cx={ahead[ahead.length - 1].x} cy={ahead[ahead.length - 1].y} r={4} fill="#f2b705" stroke="#231d18" strokeWidth={1.2} />}
          {ahead.length > 1 && picked && (() => {
            const d = etas.get(`${picked.id}|${picked.location}|${dest}`);
            const e = ahead[ahead.length - 1];
            return d === undefined ? null : <text x={e.x + 8} y={e.y - 8} fontSize={11} fontWeight={700} fill="#231d18" stroke="#fff6dc" strokeWidth={3} paintOrder="stroke">{turnWord(d)}</text>;
          })()}
        </g>
      )}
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
      {items.map(({ u, at, trail, end }) => {
        const d = trail.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
        const on = u.id === selected;
        return (
          <g key={u.id}>
            {/* the way ahead: one thin line, no crawling dashes, ending in a small head */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={on ? 1 : 0.8}>
              <path d={d} stroke="#231d18" strokeWidth={on ? 4 : 3} opacity={0.55} />
              <path d={d} stroke={on ? '#f2b705' : '#f3ead2'} strokeWidth={on ? 2 : 1.4} />
            </g>
            <circle cx={end.x} cy={end.y} r={3.2} fill={on ? '#f2b705' : '#f3ead2'} stroke="#231d18" strokeWidth={1.2} />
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
