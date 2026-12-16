/** Developments and resource sites standing on their provinces, seen when
 *  zoomed in. Food is always worked; fuel and ores show once the province has
 *  industry or infrastructure to work them; built slots show their building. */
import { useEffect, useReducer, useRef } from 'react';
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
import { IsoParts, type Part } from './iso';
import { MORE } from './more';
import { allowed } from './rules';
import { building, clearing } from './stages';
import { WORK } from './works';

const BY_RESOURCE: Record<string, string> = {
  oil: 'Oil field', gas: 'Gas works', coal: 'Coal mine', uranium: 'Uranium mine', wheat: 'Wheat farm', maize: 'Wheat farm', rice: 'Rice paddies',
  livestock: 'Ranch', fish: 'Fishing harbour', timber: 'Sawmill', iron: 'Iron mine', gold: 'Gold mine', gems: 'Gold mine',
};
const MAX = 36;
/** Nothing is drawn until fewer provinces than this fill the screen; full strength at NEAR. */
const FAR = 110, NEAR = 70;
const EXTRA = new Map(MORE.map((a) => [a.name, a.parts]));
const modelOf = (kind: string): Part[] => {
  const [name, stage] = kind.split('|');
  const done = WORK.get(name) ?? EXTRA.get(name)!;
  return stage === '1' ? clearing() : stage === '2' ? building(done) : done;
};
const SLOT_SITE: Record<string, string> = { industry: 'Industry', port: 'Port', airfield: 'Airfield', fortification: 'Fortification', special: 'City district', infrastructure: 'Rail hub' };

/** Models are drawn about this wide at scale 1. */
const WIDTH = 100;

function sitesOf(p: Province): string[] {
  const lv = useEconomyStore.getState().levels(p.id);
  const worked = lv.industry > 0 || lv.infrastructure > 1;
  const out: string[] = [];
  for (const { def } of sortedDeposits(p).slice(0, 2)) {
    const food = resourceById.get(def.id)?.category === 'AGRICULTURE';
    if (food) out.push(BY_RESOURCE[def.id] ?? 'Plantation');
    else if (worked) out.push(BY_RESOURCE[def.id] ?? 'Iron mine');
  }
  if (lv.industry > 1) out.push('Industry');
  if (lv.port > 0) out.push('Port');
  if (lv.airfield > 0) out.push('Airfield');
  if (lv.fortification > 0) out.push('Fortification');
  if (lv.special > 0) out.push('City district');
  if (lv.infrastructure > 2) out.push('Rail hub');
  if (useRiverPorts.getState().built[p.id]) out.unshift('River port');
  const terrain = groundOf(p.id).terrain;
  // what is being built comes first, at the stage it has reached
  const now = useSimStore.getState().gameHours;
  const going = useEconomyStore.getState().projects.filter((j) => j.provinceId === p.id).map((j) => `${SLOT_SITE[j.slotId]}|${(now - j.startedAt) / (j.completesAt - j.startedAt) < 0.4 ? 1 : 2}`);
  return [...going, ...[...new Set(out)].filter((k) => allowed(k, terrain) && !going.some((g) => g.startsWith(k)))].slice(0, 3);
}

interface Sprite { key: string; kind: string; x: number; y: number }

export function WorksLayer() {
  const [, frame] = useReducer((n: number) => n + 1, 0);
  const shown = useRef<{ sig: string; sprites: Sprite[]; scale: number; fade: number }>({ sig: '', sprites: [], scale: 0, fade: 0 });
  const built = useEconomyStore((s) => s.built);
  const projects = useEconomyStore((s) => s.projects);
  const ports = useRiverPorts((s) => s.built);
  const links = useRoadStore((s) => s.links);
  // construction moves a stage with the calendar
  const month = useSimStore((s) => Math.floor(s.gameHours / 720));
  const cache = useRef(new Map<number, string[]>());

  useEffect(() => { cache.current.clear(); shown.current.sig = ''; }, [built, projects, ports, links, month]);
  useEffect(() => {
    let id = 0, last = 0;
    const p = { x: 0, y: 0 };
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      if (now - last < 66) return;
      last = now;
      const { provinces } = useWorldStore.getState();
      // only look again once the camera has moved
      const sig = [[0, 0], [0.5, 0.3]].map(([x, y]) => (mapControl.project(x, y, p) ? `${p.x.toFixed(0)},${p.y.toFixed(0)}` : '-')).join() + window.innerWidth + provinces.size;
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
        const gap = WIDTH * scale * 0.82;
        onScreen.sort((a, b) => b.prov.data.population - a.prov.data.population);
        for (const { prov, x, y } of onScreen) {
          if (sprites.length >= MAX) break;
          let sites = cache.current.get(prov.id);
          if (!sites) cache.current.set(prov.id, (sites = sitesOf(prov)));
          sites.forEach((kind, i) => {
            const sx = x + [0, -0.85, 0.85][i] * gap, sy = y + [-0.45, 0.45, 0.45][i] * gap;
            if (sprites.length < MAX && !covered(sx, sy, gap * 0.6) && !sprites.some((o) => Math.abs(o.x - sx) < gap && Math.abs(o.y - sy) < gap * 0.7)) sprites.push({ key: `${prov.id}-${kind}`, kind, x: sx, y: sy });
          });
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
  const a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
  const roads = Object.entries(links).flatMap(([key, l]) => {
    const [p, q] = key.split('|').map((n) => provinces.get(Number(n))?.centroid);
    return p && q && mapControl.project(p[0], p[1], a) && mapControl.project(q[0], q[1], b) ? [{ key, d: `M${a.x} ${a.y}L${b.x} ${b.y}`, wide: l.tier === 2 }] : [];
  });
  if (!sprites.length && !roads.length) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapTheatres - 1 }} aria-hidden>
      {roads.map((r) => (
        <g key={r.key} fill="none" strokeLinecap="round">
          <path d={r.d} stroke="#231d18" strokeWidth={r.wide ? 8 : 5} />
          <path d={r.d} stroke="#efe6cd" strokeWidth={r.wide ? 5 : 2.5} />
          {r.wide && <path d={r.d} stroke="#231d18" strokeWidth={1} strokeDasharray="6 5" />}
        </g>
      ))}
      <g opacity={fade}>
      <defs>{[...new Set(sprites.map((s) => s.kind))].map((k) => <g key={k} id={`work-${k.replace(/[ |]/g, '-')}`}><IsoParts parts={modelOf(k)} /></g>)}</defs>
      {sprites.map((s) => <use key={s.key} href={`#work-${s.kind.replace(/[ |]/g, '-')}`} transform={`translate(${s.x} ${s.y}) scale(${scale})`} />)}
      </g>
    </svg>
  );
}
