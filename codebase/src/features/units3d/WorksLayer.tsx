/** Developments and resource sites, each on its own building zone (P-042), seen
 *  when zoomed in. Food is always worked; fuel and ores show once the province
 *  has industry or infrastructure to work them. A unit on a zone hides what is
 *  built there. The zone edges show while the build menu is open. */
import { useEffect, useReducer, useRef, useState } from 'react';
import { create } from 'zustand';
import { ZONE_DRAW } from '@/config/zones';
import { developmentsAt, freeZone, useBuildingStore, type DevelopmentView } from '@/store/buildings';
import { useUnitStore } from '@/store/unitStore';
import { ringsOfZone, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { zonePath } from './zonePaths';
import { resourceById, sortedDeposits } from '@/config/resources';
import { z } from '@/config/tokens';
import { mapControl } from '@/map/mapControl';
import { useEconomyStore } from '@/store/economyStore';
import { useWorldStore } from '@/store/worldStore';
import type { Province } from '@/types';
import { groundOf } from '@/sim/terrain';
import { useRiverPorts } from '@/store/riverPorts';
import { useRoadStore } from '@/store/roadStore';
import { useSimStore } from '@/store/simStore';
import { neighbours } from '@/sim/graph';
import { naturalTier } from '@/store/riverPorts';
import { IsoParts, type Part } from './iso';
import { move } from './models';
import { Network, type NetKind, type NetLink } from './Network';
import { TURN, turnFor, WATERSIDE, type Seat } from './water';
import { MORE } from './more';
import { CIVIC } from './civic';
import { allowed } from '@/config/buildings';
import { building, clearing, pillaged, repairing } from './stages';
import { WORK } from './works';

const BY_RESOURCE: Record<string, string> = {
  oil: 'Oil field', gas: 'Gas works', coal: 'Coal mine', uranium: 'Uranium mine', wheat: 'Wheat farm', maize: 'Wheat farm', rice: 'Rice paddies',
  livestock: 'Ranch', fish: 'Fishing harbour', timber: 'Sawmill', iron: 'Iron mine', gold: 'Gold mine', gems: 'Gold mine',
};
const MAX = 160;
/** A zone whose circle is smaller than this on screen (px) is too small to draw in. */
const TINY = 4;
/** The district whose zone edges are showing (the build menu sets it). */
/** `reasons` marks which zones may be picked (null) and why the others may not;
 *  `pick` makes the zone numbers clickable. */
export const useZoneOutline = create<{ pid: number | null; reasons?: Record<number, string | null>; pick?: (zone: number) => void }>()(() => ({ pid: null }));
/** Nothing is drawn until fewer provinces than this fill the screen; full strength at NEAR. */
const FAR = 110, NEAR = 70;
const EXTRA = new Map([...MORE, ...CIVIC].map((a) => [a.name, a.parts]));
const modelOf = (kind: string): Part[] => {
  const [name, stage, turn] = kind.split('|');
  const model = WORK.get(name) ?? EXTRA.get(name)!;
  // a waterside drawing is shifted so its quay sits on the shore, then turned to face the water
  const done = turn === undefined ? model : move(move(model, { y: name === 'Dam' ? 0 : -2 }), { a: Number(turn) * TURN });
  return stage === '1' ? clearing() : stage === '2' ? building(done) : stage === 'X' ? pillaged(done) : stage === 'R' ? repairing(done) : done;
};
const SLOT_SITE: Record<string, string> = { industry: 'Industry', port: 'Port', airfield: 'Airfield', fortification: 'Fortification', special: 'City district', infrastructure: 'Rail hub' };

/** Models are drawn about this wide at scale 1. */
const WIDTH = 100;

interface Site { kind: string; zone: Zone | null }

const stageOf = (d: DevelopmentView) => (d.state === 'pillaged' ? '|X' : d.state === 'repairing' ? '|R' : d.state === 'building' ? (d.progress < 0.4 ? '|1' : '|2') : '');
/** Low tiers of these are not worth a drawing of their own. */
const SHOW_FROM: Record<string, number> = { Industry: 2, 'Rail hub': 3 };
const drawable = (name: string) => WORK.has(name) || EXTRA.has(name);

/** What to draw in a province and on which zone: one thing per zone. */
function sitesOf(p: Province): Site[] {
  const lv = useEconomyStore.getState().levels(p.id);
  const now = useSimStore.getState().gameHours;
  const terrain = groundOf(p.id).terrain;
  const out: Site[] = [];
  const taken = new Set<number>();
  const add = (kind: string, zone: Zone | null) => {
    const name = kind.split('|')[0];
    // without a zone file the province is one place and the ground is the province's
    const free = zone ?? (zonesOf(p.id).length ? zonesOf(p.id).filter((z) => !taken.has(z.id)).find((z) => allowed(name, z.t)) ?? null : null);
    if (!drawable(name) || (zonesOf(p.id).length ? !free : !allowed(name, terrain))) return;
    if (free) taken.add(free.id);
    out.push({ kind, zone: free });
  };
  const devs = developmentsAt(p.id);
  for (const d of devs) if (d.zone !== null) taken.add(d.zone);
  // what is being built comes first, at the stage it has reached
  for (const j of useEconomyStore.getState().projects.filter((q) => q.provinceId === p.id)) {
    const name = SLOT_SITE[j.slotId];
    if (name) add(`${name}|${(now - j.startedAt) / (j.completesAt - j.startedAt) < 0.4 ? 1 : 2}`, devs.find((d) => d.kind === name)?.zone != null ? zoneById(devs.find((d) => d.kind === name)!.zone!) ?? null : freeZone(name, p.id).zone);
  }
  for (const d of devs) {
    if (d.hiddenBy || (d.code === null && d.state === 'intact' && (slotTier(lv, d.kind) < (SHOW_FROM[d.kind] ?? 1) || out.some((s) => s.kind.startsWith(d.kind))))) continue;
    add(`${d.kind}${stageOf(d)}`, d.zone === null ? null : zoneById(d.zone) ?? null);
  }
  if (useRiverPorts.getState().built[p.id] || naturalTier(p.id)) add('River port', zonesOf(p.id).find((z) => z.g.includes('river') && !taken.has(z.id)) ?? null);
  // the navy's yards, on the shore like any harbour
  if (useUnitStore.getState().installations.some((i) => i.province === p.id && i.kind === 'NAVAL_YARD')) add('Naval yard', zonesOf(p.id).find((z) => z.g.includes('coast') && !z.g.includes('urban') && !taken.has(z.id)) ?? null);
  const worked = lv.industry > 0 || lv.infrastructure > 1;
  for (const { def } of sortedDeposits(p).slice(0, 2)) {
    const food = resourceById.get(def.id)?.category === 'AGRICULTURE';
    const kind = food ? BY_RESOURCE[def.id] ?? 'Plantation' : worked ? BY_RESOURCE[def.id] ?? 'Iron mine' : null;
    if (kind && !out.some((s) => s.kind === kind)) add(kind, freeZone(kind, p.id).zone);
  }
  // every city stands on its own urban zone; the first is the province's centre
  out.unshift(...zonesOf(p.id).filter((zn) => zn.g.includes('urban')).map((zone) => ({ kind: 'City district', zone })));
  // a unit standing on a zone covers whatever is drawn there
  const under = new Set(useUnitStore.getState().units.filter((u) => u.location === p.id && u.strength > 0).map((u) => u.zone));
  return out.filter((s) => !s.zone || !under.has(s.zone.id));
}

const slotTier = (lv: ReturnType<ReturnType<typeof useEconomyStore.getState>['levels']>, kind: string): number => {
  const slot = Object.entries(SLOT_SITE).find(([, v]) => v === kind)?.[0];
  return slot ? lv[slot as keyof typeof lv] : 0;
};

interface Sprite { key: string; kind: string; x: number; y: number; s: number }

/** Sample links for judging the drawing: a tree of neighbours, one kind per branch. */
function sample(pids: number[]): NetLink[] {
  const kinds: NetKind[] = ['road', 'highway', 'rail', 'canal'];
  return [...new Set(pids)].slice(0, 14).flatMap((a, i) => Array.from(neighbours(a)).filter((b) => !useWorldStore.getState().provinces.get(b)?.isSea).slice(0, 2).map((b) => ({ a, b, kind: kinds[Math.floor(i / 2) % 4] })));
}

export function WorksLayer() {
  const [, frame] = useReducer((n: number) => n + 1, 0);
  const shown = useRef<{ sig: string; sprites: Sprite[]; scale: number; fade: number }>({ sig: '', sprites: [], scale: 0, fade: 0 });
  const built = useEconomyStore((s) => s.built);
  const projects = useEconomyStore((s) => s.projects);
  const ports = useRiverPorts((s) => s.built);
  const links = useRoadStore((s) => s.links);
  const canals = useRoadStore((s) => s.canals);
  // construction and damage move on with the calendar
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  const cache = useRef(new Map<number, Site[]>());
  const sites_ = useBuildingStore((s) => s.sites);
  const hurt = useBuildingStore((s) => s.hurt);
  const units = useUnitStore((s) => s.rev);
  const { pid: outline, reasons, pick } = useZoneOutline();
  const seats = useRef(new Map<string, Seat | null>());
  const [over, setOver] = useState<number | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => { setOver(null); setChosen(null); }, [outline]);

  useEffect(() => { cache.current.clear(); seats.current.clear(); shown.current.sig = ''; }, [built, projects, ports, links, day, sites_, hurt, units]);
  useEffect(() => {
    let id = 0, last = 0;
    const p = { x: 0, y: 0 };
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      if (now - last < 66) return;
      last = now;
      const { provinces } = useWorldStore.getState();
      // only look again once the camera has moved (the points are projected even when over the horizon)
      const sig = [[0, 0], [0.5, 0.3]].map(([x, y]) => (mapControl.project(x, y, p), `${p.x.toFixed(0)},${p.y.toFixed(0)}`)).join() + window.innerWidth + provinces.size;
      if (sig === shown.current.sig) return;
      const w = window.innerWidth, h = window.innerHeight;
      // nothing is built over the HUD
      const panels = Array.from(document.querySelectorAll('[data-hud], header, button, select')).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
      const covered = (sx: number, sy: number, half: number) => panels.some((r) => sx + half > r.left && sx - half < r.right && sy + half * 0.6 > r.top && sy - half * 0.6 < r.bottom);
      const onScreen: { prov: Province; x: number; y: number }[] = [];
      for (const prov of provinces.values()) {
        if (prov.isSea || !prov.centroid || !mapControl.project(prov.centroid[0], prov.centroid[1], p)) continue;
        if (p.x > -40 && p.x < w + 40 && p.y > -40 && p.y < h + 40) onScreen.push({ prov, x: p.x, y: p.y });
      }
      // zoom is read off the crowding: the area of screen each province gets
      const room = onScreen.length ? Math.sqrt((w * h) / onScreen.length) : 0;
      const scale = onScreen.length && onScreen.length < FAR ? Math.min(0.85, Math.max(0.38, room / 190)) : 0;
      const sprites: Sprite[] = [];
      if (scale) {
        const q = { x: 0, y: 0 };
        onScreen.sort((a, b) => b.prov.data.population - a.prov.data.population);
        for (const { prov, x, y } of onScreen) {
          if (sprites.length >= MAX) break;
          let sites = cache.current.get(prov.id);
          if (!sites) cache.current.set(prov.id, (sites = sitesOf(prov)));
          for (const { kind, zone } of sites) {
            const [name, stage = ''] = kind.split('|');
            const at = `${prov.id}-${name}-${zone?.id ?? ''}`;
            // size follows the zone's circle, clamped: small zones get small drawings
            let s = scale, px = x, py = y;
            if (zone) {
              const r = Math.min(ZONE_DRAW.maxRadius, Math.max(ZONE_DRAW.minRadius, zone.r)) * ZONE_DRAW.fill;
              if (!mapControl.project(zone.c[0], zone.c[1], p) || !mapControl.project(zone.c[0] + r, zone.c[1], q)) continue;
              const rad = Math.hypot(q.x - p.x, q.y - p.y);
              if (rad < TINY) continue;
              s = Math.min(0.85, (rad * 2) / WIDTH);
              px = p.x; py = p.y;
            }
            let drawn = kind;
            // waterside things stand on the map's own shore or river bank
            if (WATERSIDE[name]) {
              let seat = seats.current.get(at);
              if (!seat) seats.current.set(at, (seat = WATERSIDE[name](prov, zone)));
              if (seat && mapControl.project(seat.at[0], seat.at[1], p)) {
                px = p.x; py = p.y;
                drawn = `${name}|${stage}|${turnFor(seat) + (name === 'Dam' ? 4 : 0)}`;
              } else if (!zone) continue;
            }
            // a city's own zone keeps its city even under its name tag, its skyline on
            // the zone, the province's centre drawn largest
            if (zone?.g.includes('urban')) {
              const main = zonesOf(prov.id).find((z) => z.g.includes('urban'))?.id === zone.id;
              if (sprites.length < MAX) sprites.push({ key: at, kind: drawn, x: px, y: py, s: Math.min(1.3, s * (main ? 1.8 : 1.2)) });
            } else if (sprites.length < MAX && !covered(px, py, WIDTH * s * 0.5)) sprites.push({ key: at, kind: drawn, x: px, y: py, s });
          }
        }
        sprites.sort((a, b) => a.y - b.y);
      }
      shown.current = { sig, sprites, scale, fade: Math.min(1, (FAR - onScreen.length) / (FAR - NEAR)) };
      frame();
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  const { sprites, scale, fade } = shown.current;
  const provinces = useWorldStore.getState().provinces;
  // nothing of the built world shows until zoomed in
  const shapes = outline === null ? [] : zonesOf(outline).map((zn) => ({ id: zn.id, d: ringsOfZone(zn).map((ring) => {
    const q = { x: 0, y: 0 };
    let d = '';
    for (let i = 0; i < ring.length; i += 2) if (mapControl.project(ring[i], ring[i + 1], q)) d += `${d ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
    return d && `${d}Z`;
  }).join('') }));
  const edges = shapes.map((s) => s.d).join('');
  const hovered = shapes.find((s) => s.id === over)?.d, picked = shapes.find((s) => s.id === chosen)?.d;
  // numbered as in the lists that pick them
  const marks = outline === null ? [] : zonesOf(outline).flatMap((zn, i) => {
    const q = { x: 0, y: 0 };
    return mapControl.project(zn.c[0], zn.c[1], q) ? [{ id: zn.id, n: i + 1, x: q.x, y: q.y }] : [];
  });
  if (!scale && !edges) return null;
  const node = (pid: number) => {
    const c = provinces.get(pid)?.centroid, out = { x: 0, y: 0 };
    return c && mapControl.project(c[0], c[1], out) ? out : null;
  };
  const link = (key: string, kind: NetKind): NetLink => {
    const [a, b] = key.split('|').map(Number);
    const out = { x: 0, y: 0 };
    const run = zonePath(a, b)?.map(([x, y]) => (mapControl.project(x, y, out) ? { x: out.x, y: out.y } : null));
    return { a, b, kind, pts: run && run.every(Boolean) ? (run as { x: number; y: number }[]) : undefined };
  };
  const net: NetLink[] = !scale ? [] : [
    ...Object.entries(links).map(([key, l]) => link(key, l.tier === 3 ? 'rail' : l.tier === 2 ? 'highway' : 'road')),
    ...Object.keys(canals).map((key) => link(key, 'canal')),
  ];
  // dev: ?net lays a sample of every kind between what is on screen, to judge the joins
  if (import.meta.env.DEV && window.location.search.includes('net')) net.push(...sample(sprites.map((s) => parseInt(s.key, 10))));
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden>
      {edges && (
        <g strokeLinejoin="miter" fill="none">
          <pattern id="shut" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="7" fill="#231d18" opacity="0.45" /></pattern>
          {pick && shapes.map((s) => reasons?.[s.id] && <path key={s.id} d={s.d} fill="url(#shut)" />)}
          {picked && <path d={picked} fill="#f2b705" fillOpacity={0.5} stroke="#231d18" strokeWidth={3.5} />}
          {hovered && <path d={hovered} fill="#fff6dc" fillOpacity={0.45} stroke="#231d18" strokeWidth={2.5} strokeDasharray="6 4" />}
          <path d={edges} stroke="#231d18" strokeWidth={1.1} />
        </g>
      )}
      <g opacity={scale ? fade : 0}>
      <Network links={net} node={node} scale={(scale || 0.6) / 0.6} />
      <defs>{[...new Set(sprites.map((s) => s.kind))].map((k) => <g key={k} id={`work-${k.replace(/[ |]/g, '-')}`}><IsoParts parts={modelOf(k)} /></g>)}</defs>
      {sprites.map((s) => <use key={s.key} href={`#work-${s.kind.replace(/[ |]/g, '-')}`} transform={`translate(${s.x} ${s.y}) scale(${s.s})`} />)}
      </g>
      {/* on top, so a building never covers its zone's number */}
      {marks.map((m) => {
        const why = reasons?.[m.id];
        return (
          <g key={m.id} transform={`translate(${m.x} ${m.y})`} style={pick ? { pointerEvents: 'auto', cursor: why ? 'not-allowed' : 'pointer' } : undefined}
            onMouseEnter={() => setOver(m.id)} onMouseLeave={() => setOver(null)} onClick={() => { if (!why) setChosen(m.id); pick?.(m.id); }}>
            <title>{why ?? `Zone ${m.n}`}</title>
            <rect x={-9} y={-9} width={18} height={18} fill={m.id === chosen ? '#231d18' : why ? '#d8d2c4' : '#fff6dc'} stroke="#231d18" strokeWidth={m.id === over ? 3 : 1.5} />
            <text textAnchor="middle" y={4} fontSize={11} fontWeight={700} fill={m.id === chosen ? '#fff6dc' : '#231d18'}>{m.n}</text>
          </g>
        );
      })}
    </svg>
  );
}
