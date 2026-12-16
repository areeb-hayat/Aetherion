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
import { neighbours } from '@/sim/graph';
import { naturalTier } from '@/store/riverPorts';
import { IsoParts, type Part } from './iso';
import { move } from './models';
import { Network, type NetKind, type NetLink } from './Network';
import { TURN, turnFor, WATERSIDE, type Seat } from './water';
import { MORE } from './more';
import { allowed } from '@/config/buildings';
import { building, clearing, pillaged, repairing } from './stages';
import { isKnockedOut } from '@/sim/damageChannel';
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
  const [name, stage, turn] = kind.split('|');
  const model = WORK.get(name) ?? EXTRA.get(name)!;
  // a waterside drawing is shifted so its quay sits on the shore, then turned to face the water
  const done = turn === undefined ? model : move(move(model, { y: name === 'Dam' ? 0 : -2 }), { a: Number(turn) * TURN });
  return stage === '1' ? clearing() : stage === '2' ? building(done) : stage === 'X' ? pillaged(done) : stage === 'R' ? repairing(done) : done;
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
  if (useRiverPorts.getState().built[p.id] || naturalTier(p.id)) out.unshift('River port');
  const terrain = groundOf(p.id).terrain;
  // what is being built comes first, at the stage it has reached
  const now = useSimStore.getState().gameHours;
  const going = useEconomyStore.getState().projects.filter((j) => j.provinceId === p.id).map((j) => `${SLOT_SITE[j.slotId]}|${(now - j.startedAt) / (j.completesAt - j.startedAt) < 0.4 ? 1 : 2}`);
  // what a strike has knocked out stands pillaged until the sim mends it
  const hurt: Record<string, boolean> = { Port: isKnockedOut(p.id, 'PORT'), 'Rail hub': isKnockedOut(p.id, 'RAIL'), Industry: isKnockedOut(p.id, 'POWER') };
  for (let i = 0; i < out.length; i++) if (hurt[out[i]]) out[i] = `${out[i]}|X`;
  return [...going, ...[...new Set(out)].filter((k) => allowed(k.split('|')[0], terrain) && !going.some((g) => g.startsWith(k)))].slice(0, 3);
}

interface Sprite { key: string; kind: string; x: number; y: number }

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
  // construction and damage move on with the calendar
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  const cache = useRef(new Map<number, string[]>());
  const seats = useRef(new Map<string, Seat | null>());

  useEffect(() => { cache.current.clear(); seats.current.clear(); shown.current.sig = ''; }, [built, projects, ports, links, day]);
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
          // waterside things stand on the map's own shore or river bank, not in the middle of the province
          const inland: string[] = [];
          for (const site of sites) {
            const [name, stage = ''] = site.split('|');
            if (!WATERSIDE[name]) { inland.push(site); continue; }
            const at = `${prov.id}-${name}`;
            let seat = seats.current.get(at);
            if (seat === undefined) seats.current.set(at, (seat = WATERSIDE[name](prov)));
            if (!seat || !mapControl.project(seat.at[0], seat.at[1], p)) continue;
            const turn = turnFor(seat) + (name === 'Dam' ? 4 : 0);
            if (sprites.length < MAX && !covered(p.x, p.y, gap * 0.6)) sprites.push({ key: at, kind: `${name}|${stage}|${turn}`, x: p.x, y: p.y });
          }
          inland.forEach((kind, i) => {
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
  // nothing of the built world shows until zoomed in
  if (!scale) return null;
  const node = (pid: number) => {
    const c = provinces.get(pid)?.centroid, out = { x: 0, y: 0 };
    return c && mapControl.project(c[0], c[1], out) ? out : null;
  };
  const net: NetLink[] = Object.entries(links).map(([key, l]) => {
    const [a, b] = key.split('|').map(Number);
    return { a, b, kind: l.tier === 2 ? 'highway' : 'road' };
  });
  // dev: ?net lays a sample of every kind between what is on screen, to judge the joins
  if (import.meta.env.DEV && window.location.search.includes('net')) net.push(...sample(sprites.map((s) => parseInt(s.key, 10))));
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden>
      <g opacity={fade}>
      <Network links={net} node={node} scale={scale / 0.6} />
      <defs>{[...new Set(sprites.map((s) => s.kind))].map((k) => <g key={k} id={`work-${k.replace(/[ |]/g, '-')}`}><IsoParts parts={modelOf(k)} /></g>)}</defs>
      {sprites.map((s) => <use key={s.key} href={`#work-${s.kind.replace(/[ |]/g, '-')}`} transform={`translate(${s.x} ${s.y}) scale(${scale})`} />)}
      </g>
    </svg>
  );
}
