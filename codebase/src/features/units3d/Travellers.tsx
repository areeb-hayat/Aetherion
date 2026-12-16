/** Our units on the move: each drawn as its own vehicle, travelling its current
 *  leg by the clock along the road where there is one, down the river where the
 *  march goes by barge, across country otherwise. The route still ahead is a
 *  trail of paper stitches ending in a flag. */
import { useEffect, useReducer } from 'react';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { legHours } from '@/sim/movement';
import { legHoursAtSea } from '@/sim/naval';
import { allReaches, riverLift } from '@/sim/reaches';
import { domainOfType } from '@/sim/units';
import { mapControl } from '@/map/mapControl';
import { useEconomyStore } from '@/store/economyStore';
import { useRoadStore } from '@/store/roadStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { z } from '@/config/tokens';
import { assetByCode } from './catalog';
import { IsoParts } from './iso';
import { move } from './models';
import { offset, type NetKind } from './Network';
import { adjacency, along, EIGHTH, linkPath, turnOf, type Pt } from './routes';
import { BARGE } from './vehicles';

const CODE: Partial<Record<UnitType, string>> = {
  INFANTRY: 'INF-01', MECHANISED: 'VEH-01', ARMOURED: 'ARM-02', ARTILLERY: 'FIR-02', AIRBORNE: 'INF-03', SPECIAL_FORCES: 'INF-02',
  SAM_LONG: 'ADA-03', SAM_SHORT: 'ADA-02', BALLISTIC: 'ADA-04', CRUISE: 'ADA-05', RECON_TEAM: 'INF-02',
  CARRIER: 'NAV-03', DESTROYER: 'NAV-02', FRIGATE: 'NAV-05', SUBMARINE: 'SUB-01',
};

/** The stretch of river between two towns, if a march between them goes by water. */
function riverLeg(a: [number, number], b: [number, number]): [number, number][] | null {
  let best: [number, number][] | null = null, near = Infinity;
  for (const r of allReaches()) {
    let i = 0, j = 0, di = Infinity, dj = Infinity;
    for (let k = 0; k < r.pts.length; k += 2) {
      const da = Math.hypot(r.pts[k] - a[0], r.pts[k + 1] - a[1]), db = Math.hypot(r.pts[k] - b[0], r.pts[k + 1] - b[1]);
      if (da < di) { di = da; i = k; }
      if (db < dj) { dj = db; j = k; }
    }
    if (di + dj >= near || i === j) continue;
    near = di + dj;
    best = [];
    for (let k = i; ; k += i < j ? 2 : -2) {
      best.push([r.pts[k], r.pts[k + 1]]);
      if (k === j) break;
    }
  }
  return best;
}

export function Travellers() {
  const [, frame] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let id = 0, last = 0;
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      if (now - last < 40) return;
      last = now;
      frame();
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  const me = useSessionStore.getState().playerNation;
  const moving = useUnitStore.getState().units.filter((u) => u.nation === me && (u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL'));
  if (!moving.length) return null;
  const { provinces } = useWorldStore.getState();
  const gameHours = useSimStore.getState().gameHours;
  const selected = useUnitMarkerStore.getState().selectedUnit;
  const built = useEconomyStore.getState().built;
  const roads = Object.entries(useRoadStore.getState().links).map(([key, l]) => {
    const [a, b] = key.split('|').map(Number);
    return { a, b, kind: (l.tier === 2 ? 'highway' : 'road') as NetKind };
  });
  const near = new Map((['road', 'highway'] as const).map((k) => [k, adjacency(roads.filter((l) => l.kind === k))]));
  const screen = (at: [number, number]) => {
    const out = { x: 0, y: 0 };
    return mapControl.project(at[0], at[1], out) ? out : null;
  };
  const node = (pid: number) => { const c = provinces.get(pid)?.centroid; return c ? screen(c) : null; };

  const drawn = new Map<string, ReturnType<typeof move>>();
  const items = moving.flatMap((u) => {
    const order = u.order!;
    if (order.kind !== 'MOVE' && order.kind !== 'SAIL') return [];
    const [a, b] = order.path;
    const from = node(a), to = node(b);
    if (!from || !to) return [];
    const total = order.kind === 'SAIL' ? legHoursAtSea(u, a, b) : legHours(u.type, a, b, (pid) => built[pid]?.infrastructure ?? 0);
    const t = Math.max(0, Math.min(1, 1 - (order.legEnd - gameHours) / Math.max(1, total)));
    const road = roads.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    const water = order.kind === 'MOVE' && riverLift(a, b) > 1;
    let path: Pt[] | null = null;
    if (water) {
      const pts = riverLeg(provinces.get(a)!.centroid, provinces.get(b)!.centroid)?.map(screen).filter((p): p is Pt => !!p);
      if (pts && pts.length > 1) path = [from, ...pts, to];
    }
    if (!path && road && order.kind === 'MOVE') path = linkPath(a, b, near.get(road.kind as 'road' | 'highway')!, offset(node, road.kind));
    path ??= [from, to];
    const at = along(path, t);
    if (at.x < -60 || at.y < -60 || at.x > window.innerWidth + 60 || at.y > window.innerHeight + 60) return [];
    const code = water ? 'barge' : CODE[u.type] ?? 'VEH-05';
    const key = `trav-${code}-${turnOf(at.dx, at.dy)}`;
    if (!drawn.has(key)) drawn.set(key, move(water ? BARGE : assetByCode.get(code)!.parts, { a: turnOf(at.dx, at.dy) * EIGHTH }));
    const rest = order.path.slice(2).map(node).filter((p): p is Pt => !!p);
    const ahead = along(path, t);
    const trail = [ahead, ...path.slice(1).filter((_, i) => (i + 1) / (path!.length - 1) > t), ...rest];
    return [{ u, at, key, trail, end: rest[rest.length - 1] ?? to }];
  });

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapLabels + 1 }}>
      <defs>{[...drawn].map(([key, parts]) => <g key={key} id={key}><IsoParts parts={parts} /></g>)}</defs>
      {items.map(({ u, at, key, trail, end }) => {
        const d = trail.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
        const on = u.id === selected;
        return (
          <g key={u.id}>
            <g fill="none" strokeLinecap="round" opacity={on ? 1 : 0.7}>
              <path d={d} stroke="#231d18" strokeWidth={5} strokeDasharray="6 8" />
              <path d={d} stroke="#f3ead2" strokeWidth={2.4} strokeDasharray="6 8">
                <animate attributeName="stroke-dashoffset" from="14" to="0" dur="1s" repeatCount="indefinite" />
              </path>
            </g>
            <path d={`M${end.x} ${end.y}v-18l12 4l-12 5`} fill="#e3b23c" stroke="#231d18" strokeWidth={1.6} strokeLinejoin="round" />
            <g
              className="pointer-events-auto cursor-pointer"
              onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)}
              role="button"
              aria-label={`${UNIT_TYPES[u.type].label}, ${domainOfType(u.type) === 'naval' ? 'under way' : 'marching'}`}
            >
              {/* a cut-paper counter under the vehicle: readable on any ground */}
              <ellipse cx={at.x + 1.5} cy={at.y + 6} rx={24} ry={12} fill="#231d18" fillOpacity={0.35} />
              <ellipse cx={at.x} cy={at.y + 3} rx={24} ry={12} fill={on ? '#e3b23c' : '#f3ead2'} stroke="#231d18" strokeWidth={1.6} />
              <use href={`#${key}`} transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) scale(0.62)`} />
              <path d={`M${at.x - 11} ${at.y - 31}h22v13h-22z`} fill="#3f6ea5" stroke="#231d18" strokeWidth={1.6} />
              <text x={at.x} y={at.y - 21} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fff">{UNIT_TYPES[u.type].icon}</text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
