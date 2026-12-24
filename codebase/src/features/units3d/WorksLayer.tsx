/** Developments and resource sites, each on its own building zone (P-042), seen
 *  when zoomed in. Food is always worked; fuel and ores show once the province
 *  has industry or infrastructure to work them. A unit standing on one covers it,
 *  with a tag that brings it back. The zone edges show while the build menu is open. */
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { UNIT_TYPES } from '@/config/units';
import { domainOfType, unitName } from '@/sim/units';
import { PlaceArt, Standee, colourOf, modelOfUnit, INK as PAPER_INK, type Side, type Stage } from '@/features/paper/paper';
import { mapArt, theme } from '@/config/tokens';
import { useZoneSelect } from './zoneSelect';
import { useUIStore } from '@/store/uiStore';
import { layerOf, useLayers } from '@/features/map/layers';
import { anchorsOf, pinned, type Anchor } from '@/features/map/anchor';
import { onMapFrame } from '@/map/mapControl';
import { baseZones } from '@/store/baseZones';
import { depositsOf, depositOn } from '@/store/deposits';
import { RawArt } from '@/features/paper/RawIcon';
import { openBase } from '@/store/basePanel';
const BASE_ART = { ACADEMY: 'Barracks', AIR_BASE: 'Airfield', NAVAL_YARD: 'Naval base' } as const;
import { controllerOf } from '@/store/unitStore';
import { useStanding } from './standing';
import { clickUnit } from '@/features/units/orderMove';
import { openWork } from '@/features/map/WorkMenu';
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { create } from 'zustand';
import { developmentsAt, freeZone, useBuildingStore, type DevelopmentView } from '@/store/buildings';
import { useUnitStore } from '@/store/unitStore';
import { useSessionStore } from '@/store/sessionStore';
import { ringsOfZone, zoneById, zonesOf, type Zone, isLake } from '@/sim/zones';
import { LAKES } from '@/config/zones';
import { zonePath } from './zonePaths';
import { resourceById, resourceColor } from '@/config/resources';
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
import { Network, type NetKind, type NetLink } from './Network';
import { WATERSIDE, type Seat } from './water';
import { MORE } from './more';
import { CIVIC } from './civic';
import { allowed, BUILDING_BY_CODE } from '@/config/buildings';
import { WORK } from './works';
import { coverOf, shieldOnZone } from '@/store/shields';
import { useLit } from '@/store/lit';
import { workBoxes } from '@/store/warMap';
import { placesNear, windowOnMap } from '@/map/nearby';
import { CITY_TIERS } from './cities';
import { DRAW, spotOf, widthFor, type Spot } from './zoneSpot';
import { DRAWINGS } from '@/config/mapArt';

const MAX = 160;
/** Drawn this far beyond the screen edge (px), so a drag shows ground that is already there. */
const MARGIN = 160;
/** While the camera moves the scene is rebuilt at most this often (ms); the drawing is pinned to the ground in between. */
const MOVING_EVERY = 220;
/** `matrix(a b c d e f)` as SVG writes it → CSS (commas). */
const cssMatrix = (m: string) => m.replace(/matrix\(([^)]*)\)/, (_, a: string) => `matrix(${a.trim().split(/\s+/).join(',')})`);
/** Developments that are part of the city itself: no drawing of their own. */
const CITY_KINDS = ['City district', 'City skyline'];
/** A zone whose circle is smaller than this on screen (px) is too small to draw in. */
const TINY = 4;
/** The district whose zone edges are showing (the build menu sets it). */
/** `reasons` marks which zones may be picked (null) and why the others may not;
 *  `pick` makes the zone numbers clickable. */
export const useZoneOutline = create<{ pid: number | null; reasons?: Record<number, string | null>; pick?: (zone: number) => void }>()(() => ({ pid: null }));
/** Strategic places keep their full drawing at any size; the rest become small icons in a small zone. */
const KEEP_FULL = new Set(['Port', 'Naval base', 'Airfield', 'Fortification', 'Dam', 'River port']);
const EXTRA = new Set([...MORE, ...CIVIC].map((a) => a.name));
/** What a sprite kind ("Name|stage|turn", "CITY|tier|state", "UNIT|...") draws as: cut paper, cached. */
/** What a sprite kind ("Name|stage|turn", "CITY|tier|state") draws as. */
const hashOf = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
function drawingOf(kind: string, key: string): { name: string; stage: Stage; tier: number; seed: number } {
  const [name, stage = '', turn = ''] = kind.split('|');
  // damage shows on the town; the tier says how big it is
  if (name === 'CITY') return { name, tier: Math.max(0, CITY_TIERS.findIndex((t) => t.code === stage)), seed: hashOf(key), stage: turn === 'X' ? 'X' : turn === 'R' ? 'R' : '' };
  return { name, tier: 0, seed: 1, stage: (['1', '2', 'X', 'R'].includes(stage) ? stage : '') as Stage };
}
/** The wash a development's own zone gets: its own colour, faint. */
const washOf = (kind: string): string => (kind.startsWith('CITY|') ? mapArt.town.stone : kind.startsWith('RAW|') ? resourceColor(kind.slice(4)) : colourOf(kind.split('|')[0]));
const SLOT_SITE: Record<string, string> = { industry: 'Industry', port: 'Port', airfield: 'Airfield', fortification: 'Fortification', special: 'City district', infrastructure: 'Rail hub' };

/** Where the second, third... thing on a zone stands, in clear radii from its middle. */
const BESIDE = [[0.62, 0.42], [-0.62, 0.42], [0.62, -0.42], [-0.62, -0.42]] as const;
/** Models are drawn about this wide at scale 1. */
const WIDTH = 100;

interface Site { kind: string; zone: Zone | null }

const stageOf = (d: DevelopmentView) => (d.state === 'pillaged' ? '|X' : d.state === 'repairing' ? '|R' : d.state === 'building' ? (d.progress < 0.4 ? '|1' : '|2') : '');
/** Low tiers of these are not worth a drawing of their own. */
const SHOW_FROM: Record<string, number> = { Industry: 2, 'Rail hub': 3 };
// drawn from the catalogue's nearest picture (features/paper/paper PlaceArt)
const drawable = (name: string) => WORK.has(name) || EXTRA.has(name) || name === 'Ammunition factory' || name === 'Rare metals mine';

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
    const free = zone ?? (zonesOf(p.id).length ? zonesOf(p.id).filter((z) => !taken.has(z.id)).find((z) => (isLake(z) ? LAKES.builds.includes(name) : allowed(name, z.t))) ?? null : null);
    if (!drawable(name) || (zonesOf(p.id).length ? !free : !allowed(name, terrain))) return;
    if (free) taken.add(free.id);
    const look = free && isLake(free) ? LAKES.looks[name] : undefined; // a rig stands on the water, not a field
    out.push({ kind: look && drawable(look) ? kind.replace(name, look) : kind, zone: free });
  };
  const devs = developmentsAt(p.id);
  for (const d of devs) if (d.zone !== null) taken.add(d.zone);
  // what is being built comes first, at the stage it has reached
  for (const j of useEconomyStore.getState().projects.filter((q) => q.provinceId === p.id)) {
    const name = SLOT_SITE[j.slotId];
    if (name && !CITY_KINDS.includes(name)) add(`${name}|${(now - j.startedAt) / (j.completesAt - j.startedAt) < 0.4 ? 1 : 2}`, devs.find((d) => d.kind === name)?.zone != null ? zoneById(devs.find((d) => d.kind === name)!.zone!) ?? null : freeZone(name, p.id).zone);
  }
  // a military base being built shows on its zone, like any development, at the stage it has reached
  const bu = useUnitStore.getState();
  if (bu.building[p.id] !== undefined) {
    const kind = bu.makes[p.id] ?? 'ACADEMY';
    const zone = (bu.baseAt[p.id] !== undefined ? zoneById(bu.baseAt[p.id]) : undefined) ?? zonesOf(p.id).find((z) => !taken.has(z.id)) ?? null;
    add(`${BASE_ART[kind]}|${bu.building[p.id] - now > 14 * 24 ? 1 : 2}`, zone);
  }
  // air defence and bunkers share their zone: the building there is drawn first, they stand small beside it
  for (const d of [...devs].sort((a, b) => Number(!!a.level) - Number(!!b.level))) {
    if (CITY_KINDS.includes(d.kind) && d.state !== 'building') continue; // the province's one cluster shows these
    if (d.hiddenBy || (d.code === null && d.state === 'intact' && (slotTier(lv, d.kind) < (SHOW_FROM[d.kind] ?? 1) || out.some((s) => s.kind.startsWith(d.kind))))) continue;
    add(`${d.kind}${stageOf(d)}`, d.zone === null ? null : zoneById(d.zone) ?? null);
  }
  if (useRiverPorts.getState().built[p.id] || naturalTier(p.id)) add('River port', zoneById(useRiverPorts.getState().built[p.id]?.zone ?? -1) ?? zonesOf(p.id).find((z) => z.g.includes('river') && !taken.has(z.id)) ?? null);
  // the military bases, each on its own zone (click it to recruit); an airfield already drawn there is not drawn twice
  for (const b of baseZones(p.id)) if (!out.some((s) => s.zone?.id === b.zone)) { taken.delete(b.zone); add(BASE_ART[b.kind], zoneById(b.zone) ?? null); }
  // raw resources lie on their own zones, and show there until something stands on them
  for (const d of depositsOf(p.id)) if (!taken.has(d.zone) && !out.some((s) => s.zone?.id === d.zone)) out.push({ kind: `RAW|${d.res}`, zone: zoneById(d.zone) ?? null });
  return out;
}

const slotTier = (lv: ReturnType<ReturnType<typeof useEconomyStore.getState>['levels']>, kind: string): number => {
  const slot = Object.entries(SLOT_SITE).find(([, v]) => v === kind)?.[0];
  return slot ? lv[slot as keyof typeof lv] : 0;
};

interface ZoneHit { pid: number; id: number; loops: number[][]; tint?: string }
/** A soft wash on each zone by what it is, so the ground reads as ground (forest, desert, wetland, town) and not as blank paper. */
const TINT: Record<string, string> = {
  FOREST: '#5f8a4a', TAIGA: '#5f8a4a', RAINFOREST: '#3f7a4a', MANGROVE: '#4a8a6a', GRASSLAND: '#9bb85a', STEPPE: '#b9b36a', SAVANNA: '#c4b25a',
  DESERT: '#e0c27a', MOUNTAINS: '#8f8a84', ALPINE: '#b8c4cc', HIGHLANDS: '#9c9a78', HILLS: '#a39b6a', TUNDRA: '#b8c0b0', POLAR: '#e6eef2', WETLAND: '#6fa08e', SWAMP: '#5f8a7a',
};
const tintOf = (zn: Zone) => (isLake(zn) ? undefined : zn.g.includes('urban') ? '#b8aea0' : TINT[zn.t]);
/** The zones drawn right now, in screen pixels: what a click can land on. */
export const zonesOnScreen: ZoneHit[] = [];
/** Hovering a shield site lights the provinces inside its radius (the rest of the map goes grey, as when a unit is picked). */
let shieldLit: string | null = null;
/** The provinces a hovered shield site covers: their zones are washed gold on the map. */
const useShieldCover = create<{ cover: ReadonlySet<number> | null }>(() => ({ cover: null }));
function lightShield(e: PointerEvent) {
  const mk = useUnitMarkerStore.getState();
  const hit = e.target instanceof HTMLCanvasElement && !mk.selectedUnit && !mk.group.length ? zonesOnScreen.find((h) => h.loops.some((l) => inLoop(l, e.clientX, e.clientY))) : undefined;
  const site = hit ? shieldOnZone(hit.pid, hit.id) : undefined;
  if (!site) { if (shieldLit) { shieldLit = null; useShieldCover.setState({ cover: null }); useLit.setState((s) => ({ ok: null, rev: s.rev + 1 })); } return; }
  if (shieldLit === site.id) return;
  shieldLit = site.id;
  const cover = new Set(coverOf(site.pid, site.km));
  useShieldCover.setState({ cover });
  useLit.setState((s) => ({ ok: cover, rev: s.rev + 1 }));
}
const pathOf = (h: ZoneHit) => h.loops.map((l) => (l.length < 6 ? '' : `M${l.map((v) => v.toFixed(1)).join(' ')}Z`)).join('');
const inLoop = (l: number[], x: number, y: number) => {
  let odd = false;
  for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) if ((l[i + 1] > y) !== (l[j + 1] > y) && x < ((l[j] - l[i]) * (y - l[i + 1])) / (l[j + 1] - l[i + 1]) + l[i]) odd = !odd;
  return odd;
};

/** The largest a drawing gets, as a share of its model. */
const SIZE = 2;

interface Sprite { chip?: boolean; key: string; kind: string; x: number; y: number; s: number; zid?: number; unit?: { ids: string[]; side: string; under?: string; glyph: string; model?: string; strength: number; label: string } }

/** Sample links for judging the drawing: a tree of neighbours, one kind per branch. */
function sample(pids: number[]): NetLink[] {
  const kinds: NetKind[] = ['road', 'highway', 'rail', 'canal'];
  return [...new Set(pids)].slice(0, 14).flatMap((a, i) => Array.from(neighbours(a)).filter((b) => !useWorldStore.getState().provinces.get(b)?.isSea).slice(0, 2).map((b) => ({ a, b, kind: kinds[Math.floor(i / 2) % 4] })));
}

export function WorksLayer() {
  const [, frame] = useReducer((n: number) => n + 1, 0);
  const shown = useRef<{ sig: string; sprites: Sprite[]; scale: number; fade: number; ground: string; anchors: Anchor[] }>({ sig: '', sprites: [], scale: 0, fade: 0, ground: '', anchors: [] });
  // everything drawn here rides the map between redraws
  // The whole svg is moved with a CSS transform on its own compositor layer (willChange): a drag costs one matrix, not a repaint of
  // every path. The scene is redrawn only a few times a second while the camera moves (see tick below).
  const pin = useRef<SVGSVGElement>(null);
  const repin = () => { if (pin.current) pin.current.style.transform = cssMatrix(pinned(shown.current.anchors)); };
  useEffect(() => onMapFrame(repin), []);
  useLayoutEffect(() => { repin(); });
  const built = useEconomyStore((s) => s.built);
  const projects = useEconomyStore((s) => s.projects);
  const ports = useRiverPorts((s) => s.built);
  const links = useRoadStore((s) => s.links);
  const view = useLayers();
  const canals = useRoadStore((s) => s.canals);
  const laying = useRoadStore((s) => s.projects);
  // construction and damage move on with the calendar
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  const cache = useRef(new Map<number, Site[]>());
  const sites_ = useBuildingStore((s) => s.sites);
  const hurt = useBuildingStore((s) => s.hurt);
  const units = useUnitStore((s) => s.rev);
  const { pid: outline, reasons, pick } = useZoneOutline();
  const seats = useRef(new Map<string, Seat | null>());
  const [over, setOver] = useState<number | null>(null);
  const selected = useUnitMarkerStore((s) => s.selectedUnit);
  const peek = useRef(new Set<string>()); // places where the player asked to see the building, not the unit
  const [chosen, setChosen] = useState<number | null>(null);
  const shieldCover = useShieldCover((s) => s.cover);
  const zonePicked = useZoneSelect((s) => s.zone);
  // with a province card open, only a zone of that province is lit: the click may have meant
  // something else there (a river, the other end of a road)
  const card = useUIStore((s) => s.selectedProvinceId);
  const zoneSel = useZoneSelect((s) => (card != null && s.pid !== card ? null : zonePicked));
  // a click on the map (not a drag) picks the zone under it
  useEffect(() => {
    let at: [number, number] | null = null;
    const down = (e: PointerEvent) => { at = e.target instanceof HTMLCanvasElement ? [e.clientX, e.clientY] : null; };
    const up = (e: PointerEvent) => {
      if (!at || Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 5) return;
      const hit = zonesOnScreen.find((h) => h.loops.some((l) => inLoop(l, e.clientX, e.clientY)));
      useZoneSelect.setState({ pid: hit?.pid ?? null, zone: hit?.id ?? null });
      if (!hit || useUIStore.getState().pick) return;
      // while a zone is being asked for, a click on the zone itself is the answer (the numbers work too)
      const asked = useZoneOutline.getState();
      if (asked.pick) { if (asked.pid === hit.pid) { useZoneSelect.setState({ pid: hit.pid, zone: hit.id }); asked.pick(hit.id); } return; }
      const marks = useUnitMarkerStore.getState();
      const me = useSessionStore.getState().playerNation;
      // a unit or group already picked: this click is its order (the zone it names), not a question about what is built here
      if (marks.selectedUnit || marks.group.length) return;
      // our own troops stand on this ground: the click picks it (the unit), and only that (the next click is their order)
      const here = useUnitStore.getState().units.filter((u) => u.nation === me && u.strength > 0 && u.location === hit.pid && u.zone === hit.id && u.order?.kind !== 'MOVE' && u.order?.kind !== 'SAIL');
      if (here.length) return clickUnit(here.map((u) => u.id));
      // ...and what is built there answers the click
      const base = baseZones(hit.pid).find((b) => b.zone === hit.id && b.nation === me && controllerOf(hit.pid) === me);
      // our base with nobody standing on it: the click recruits there (after the map's own click has picked the province)
      if (base) setTimeout(() => openBase(hit.pid, base.kind), 0);
      else openWork(hit.pid, hit.id, e.clientX, e.clientY);
    };
    window.addEventListener('pointermove', lightShield, true);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    return () => { window.removeEventListener('pointermove', lightShield, true); window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up, true); };
  }, []);
  useEffect(() => { setOver(null); setChosen(null); document.body.classList.toggle('picking', !!pick); document.body.classList.toggle('zoning', outline !== null); }, [outline, pick]);

  useEffect(() => { cache.current.clear(); seats.current.clear(); shown.current.sig = ''; }, [built, projects, ports, links, day, sites_, hurt, units]);
  useEffect(() => {
    let id = 0, last = 0, rebuilt = -1e9;
    const p = { x: 0, y: 0 };
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      if (now - last < 66) return;
      last = now;
      const { provinces } = useWorldStore.getState();
      // only look again once the camera has moved (the points are projected even when over the horizon)
      const sig = [[0, 0], [0.5, 0.3]].map(([x, y]) => (mapControl.project(x, y, p), `${p.x.toFixed(0)},${p.y.toFixed(0)}`)).join() + window.innerWidth + provinces.size + useUnitMarkerStore.getState().markers.map((m) => m.unitIds.join()).join(';') + useStanding.getState().hopping.join();
      if (sig === shown.current.sig) return;
      // a moving camera changes the signature every frame: rebuild a few times a second, not fifteen (the rest rides the pinned matrix)
      if (shown.current.sig && now - rebuilt < MOVING_EVERY) return;
      rebuilt = now;
      const w = window.innerWidth, h = window.innerHeight;
      // nothing is built over the HUD
      const alt = mapControl.altitude(), close = alt < DRAWINGS.far;
      const panels = close ? Array.from(document.querySelectorAll('[data-hud], header, button:not([data-mapmark]), select')).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0) : [];
      const covered = (sx: number, sy: number, half: number) => panels.some((r) => sx + half > r.left && sx - half < r.right && sy + half * 0.6 > r.top && sy - half * 0.6 < r.bottom);
      const onScreen: { prov: Province; x: number; y: number }[] = [];
      // by camera altitude, not by how many provinces are in view; far out nothing is looked at at all
      const win = close ? windowOnMap() : null;
      if (win) for (const prov of placesNear(win.x, win.y, win.reach)) {
        if (!mapControl.project(prov.centroid[0], prov.centroid[1], p)) continue;
        if (p.x > -MARGIN && p.x < w + MARGIN && p.y > -MARGIN && p.y < h + MARGIN) onScreen.push({ prov, x: p.x, y: p.y });
      }
      // drawing size is read off the crowding: the area of screen each province gets
      const room = onScreen.length ? Math.sqrt((w * h) / onScreen.length) : 0;
      const scale = onScreen.length && close ? Math.min(SIZE, Math.max(0.3, room / 190)) : 0;
      const sprites: Sprite[] = [], fade = Math.max(0, Math.min(1, (DRAWINGS.far - alt) / (DRAWINGS.far - DRAWINGS.full)));
      const standing: string[] = []; // brigades drawn on the ground: their plates step aside, and come back as soon as the drawings go
      if (scale) {
        const q = { x: 0, y: 0 };
        /** A spot and its clear radius, in screen pixels. */
        const radius = (spot: Spot) => {
          if (!mapControl.project(spot.at[0], spot.at[1], p) || !mapControl.project(spot.at[0] + spot.r, spot.at[1], q)) return null;
          return { x: p.x, y: p.y, r: Math.hypot(q.x - p.x, q.y - p.y) };
        };
        const placed: { x: number; y: number; r: number }[] = [];
        onScreen.sort((a, b) => b.prov.data.population - a.prov.data.population);
        for (const { prov, x, y } of onScreen) {
          if (sprites.length >= MAX) break;
          let sites = cache.current.get(prov.id);
          if (!sites) cache.current.set(prov.id, (sites = sitesOf(prov)));
          const onZone = new Map<number, number>();
          for (const { kind, zone } of sites) {
            const [name, stage = ''] = kind.split('|');
            const nth = zone ? onZone.get(zone.id) ?? 0 : 0;
            if (zone) onZone.set(zone.id, nth + 1);
            if (name === 'CITY') {
              if (!zone) continue;
              const spot = spotOf(zone), rad = radius(spot);
              if (rad === null) continue;
              // one scale for every tier: a village stays small beside a city (its cards are fewer and lower)
              const sc = Math.max(DRAW.cityLeast, widthFor(rad.r * 1.5, DRAW.city)) / WIDTH;
              sprites.push({ key: `${prov.id}-CITY`, kind, x: rad.x, y: rad.y, s: sc, zid: zone.id });
              placed.push({ x: rad.x, y: rad.y, r: (sc * WIDTH) / 2 });
              continue;
            }
            if (name === 'RAW') {
              const rad = zone ? radius(spotOf(zone)) : null;
              if (!rad || rad.r < TINY || covered(rad.x, rad.y, 14) || placed.some((o) => Math.hypot(o.x - rad.x, o.y - rad.y) < o.r + 14)) continue;
              sprites.push({ key: `${prov.id}-RAW-${zone!.id}`, kind, x: rad.x, y: rad.y, s: rad.r > 34 ? 1.25 : 0.9, zid: zone!.id });
              placed.push({ x: rad.x, y: rad.y, r: 14 });
              continue;
            }
            const at = `${prov.id}-${name}-${zone?.id ?? ''}`;
            // where it stands and how wide it may be there
            let px = x, py = y, wide = Math.min(DRAW.dev, scale * 60), zoneR = Infinity;
            if (zone) {
              const rad = radius(spotOf(zone));
              if (rad === null || rad.r < TINY) continue;
              px = rad.x; py = rad.y; zoneR = rad.r;
              wide = widthFor(rad.r, DRAW.dev);
              if (nth) { // the second and later things on a zone: small marks round the first
                const [dx, dy] = BESIDE[(nth - 1) % BESIDE.length];
                px += dx * rad.r; py += dy * rad.r; wide = Math.min(DRAW.beside, rad.r * 0.7);
              }
            }
            let drawn = kind;
            // waterside things stand on the map's own shore or river bank
            if (WATERSIDE[name]) {
              let seat = seats.current.get(at);
              if (!seat) seats.current.set(at, (seat = WATERSIDE[name](prov, zone)));
              if (seat && mapControl.project(seat.at[0], seat.at[1], p)) {
                px = p.x; py = p.y;
                drawn = kind;
              } else if (!zone) continue;
            }
            // never on top of one another: shrink to the room left, then a small mark, then nothing
            const room = Math.min(Infinity, ...placed.map((o) => Math.hypot(o.x - px, o.y - py) - o.r));
            wide = Math.min(wide, room * 2.2);
            const chip = nth > 0 || wide < DRAW.least || (zoneR < DRAWINGS.iconPx && !stage && !KEEP_FULL.has(name));
            if ((chip && room < DRAW.chip / 2) || sprites.length >= MAX || covered(px, py, chip ? DRAW.chip / 2 : wide / 2)) continue;
            sprites.push({ key: at, kind: drawn, x: px, y: py, s: nth ? Math.max(DRAW.least, wide) / WIDTH : chip ? DRAW.least / WIDTH : wide / WIDTH, chip, zid: zone?.id });
            placed.push({ x: px, y: py, r: (chip ? DRAW.chip : wide * 0.85) / 2 });
          }
        }
        // rigs and wind farms stand in the middle of their sea cell
        for (const [pidS, list] of Object.entries(useBuildingStore.getState().sites)) {
          const prov = provinces.get(Number(pidS));
          if (!prov?.isSea || !mapControl.project(prov.centroid![0], prov.centroid![1], p) || p.x < -40 || p.x > w + 40 || p.y < -40 || p.y > h + 40) continue;
          list.forEach((site, i) => {
            const wide = Math.max(DRAW.least, Math.min(DRAW.dev, scale * 60));
            const px = p.x + (i - (list.length - 1) / 2) * wide, py = p.y;
            const def = BUILDING_BY_CODE.get(site.code)!;
            if (!covered(px, py, wide / 2)) sprites.push({ key: site.id, kind: `${def.name}|${useSimStore.getState().gameHours < site.doneAt ? '2' : ''}`, x: px, y: py, s: wide / WIDTH });
          });
        }
        // our forces and the enemy's we see, at the size of the developments: on their
        // zone if they hold one, and hiding whatever is built where they stand
        const all = useUnitStore.getState().units;
        const stand = new Map<string, { units: typeof all; pid: number; zone: number | null; side: string }>();
        const byId = new Map(all.map((u) => [u.id, u]));
        if (fade >= 0.6) for (const m of useUnitMarkerStore.getState().markers) for (const u of m.unitIds.map((id) => byId.get(id)!).filter(Boolean)) {
          // every arm stands somewhere, so every arm can be clicked: aircraft at their air base, ships in their yard or at sea
          const dom = domainOfType(u.type);
          if (u.carrier || u.type.endsWith('SAT') || u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL' || useStanding.getState().hopping.includes(u.id)) continue;
          const home = dom === 'land' ? u.zone ?? null : (dom === 'naval' ? undefined : u.zone) ?? baseZones(u.location).find((b) => b.kind === (dom === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE'))?.zone ?? null;
          const k = `${u.location}-${home ?? ''}-${m.side}${dom === 'land' ? '' : `-${dom}`}`;
          (stand.get(k) ?? stand.set(k, { units: [], pid: u.location, zone: home, side: m.side }).get(k)!).units.push(u);
        }
        const claimed = new Set<Sprite>(); // one group answers for a building: a second one would take it away again
        // whoever holds a zone comes first: the building there is theirs to cover
        for (const [key, g] of [...stand].sort(([, a], [, b]) => Number(a.zone === null) - Number(b.zone === null))) {
          const c = provinces.get(g.pid)?.centroid;
          const zone = zonesOf(g.pid).find((z) => z.id === g.zone);
          const at = zone?.c ?? c;
          if (!at || !mapControl.project(at[0], at[1], p)) continue;
          let px = p.x, py = p.y, s = Math.max(DRAW.unitLeast, Math.min(DRAW.unit, scale * 50)) / WIDTH;
          if (zone) {
            const rad = radius(spotOf(zone));
            if (rad) { px = rad.x; py = rad.y; s = Math.max(DRAW.unitLeast, widthFor(rad.r, DRAW.unit)) / WIDTH; }
          }
          // the enemy stands beside ours when they share the ground
          if (g.side === 'enemy' && stand.has(`${g.pid}-${g.zone ?? ''}-own`)) px += WIDTH * s * 0.6;
          if (px < -40 || px > w + 40 || py < -40 || py > h + 40 || covered(px, py, 10)) continue;
          // a unit on a zone hides everything built on that zone, so only the unit is seen; off any zone it hides what it stands on
          // aircraft and ships stand beside their base, which stays in sight
          const ashore = domainOfType(g.units[0].type) === 'land';
          if (!ashore) py += WIDTH * s * 0.45;
          const here = ashore && zone ? sprites.filter((o) => !o.unit && o.zid === zone.id && !claimed.has(o)) : [];
          let near = WIDTH * s * 0.55;
          if (ashore && !zone) for (const o of sprites) { const d = o.unit || claimed.has(o) ? Infinity : Math.hypot(o.x - px, o.y - py); if (d < near * 1.6) { near = d; here[0] = o; } }
          const under = here[0];
          if (under) { px = under.x; py = under.y; s = Math.max(DRAW.unitLeast / WIDTH, Math.min(DRAW.unit / WIDTH, under.s)); }
          // two groups on neighbouring ground stand side by side, not on top of each other
          while (sprites.some((o) => o.unit && Math.hypot(o.x - px, o.y - py) < WIDTH * s * 0.7)) px += WIDTH * s * 0.7;
          const show = peek.current.has(key);
          for (const o of here) {
            claimed.add(o);
            if (!show) sprites.splice(sprites.indexOf(o), 1);
          }
          // one token per zone: the strongest kind there stands for the group, the count beside it
          const top = g.units.reduce((a, b) => (UNIT_TYPES[b.type].weight > UNIT_TYPES[a.type].weight ? b : a));
          sprites.push({ key, kind: `UNIT|${top.type}`, x: px, y: py + (under && show ? WIDTH * s * 0.5 : 0), s, unit: { ids: g.units.map((u) => u.id), side: g.side, glyph: UNIT_TYPES[top.type].icon, model: modelOfUnit(top), strength: g.units.reduce((a, u) => a + u.strength, 0) / g.units.length, label: g.units.length > 1 ? `${g.units.length} units` : unitName(top), under: under?.kind.startsWith('CITY|') ? 'The city' : under?.kind.split('|')[0] } });
        }
        standing.push(...sprites.flatMap((o) => o.unit?.ids ?? []));
        sprites.sort((a, b) => a.y - b.y);
        workBoxes.length = 0;
        for (const o of sprites) { const half = o.kind.startsWith('RAW|') ? 15 : o.chip ? 16 : (WIDTH * o.s) / 2, up = o.unit ? half * 0.9 : half; workBoxes.push({ l: o.x - half, r: o.x + half, t: o.y - up, b: o.y + (o.unit ? half * 0.5 : half * 0.5) + (o.kind.startsWith('RAW|') && o.s > 1 ? 18 : 0) }); }
      }
      if (standing.join() !== useStanding.getState().ids.join() || scale !== useStanding.getState().scale) useStanding.setState({ ids: standing, scale });
      // zoomed in, the ground shows its zones: thin borders, and a click picks one
      const ground: ZoneHit[] = [];
      if (scale && alt < DRAWINGS.zones) for (const { prov } of onScreen) for (const zn of zonesOf(prov.id)) {
        const loops = ringsOfZone(zn).map((ring) => {
          const out: number[] = [];
          for (let i = 0; i < ring.length; i += 2) if (mapControl.project(ring[i], ring[i + 1], p)) out.push(p.x, p.y);
          return out;
        });
        ground.push({ pid: prov.id, id: zn.id, loops, tint: tintOf(zn) });
      }
      zonesOnScreen.length = 0;
      zonesOnScreen.push(...ground);
      shown.current = { sig, sprites, scale, fade, ground: ground.map(pathOf).join(''), anchors: anchorsOf(onScreen.map((o) => o.prov.centroid!)) };
      frame();
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  const { sprites, scale, fade, ground } = shown.current;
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
  // the ground a development stands on is washed in what it is for (field gold, water blue, ore grey), like a patch of cut paper
  const washes = scale ? sprites.flatMap((s) => {
    const h = s.zid === undefined || s.chip || s.unit ? undefined : zonesOnScreen.find((z) => z.id === s.zid);
    return h ? [{ id: `${s.key}`, d: pathOf(h), c: washOf(s.kind) }] : [];
  }) : [];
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
    <svg ref={pin} className="pointer-events-none absolute" aria-hidden
      style={{ zIndex: z.globe, left: -MARGIN, top: -MARGIN, width: window.innerWidth + 2 * MARGIN, height: window.innerHeight + 2 * MARGIN, transformOrigin: `${MARGIN}px ${MARGIN}px`, willChange: 'transform' }}
      viewBox={`${-MARGIN} ${-MARGIN} ${window.innerWidth + 2 * MARGIN} ${window.innerHeight + 2 * MARGIN}`}>
      <g>
      {edges && (
        <g strokeLinejoin="miter" fill="none">
          <pattern id="shut" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="7" fill="#231d18" opacity="0.45" /></pattern>
          {pick && shapes.map((s) => reasons?.[s.id] && <path key={s.id} d={s.d} fill="url(#shut)" />)}
          {picked && <path d={picked} fill="#d9a23b" fillOpacity={0.5} stroke="#231d18" strokeWidth={3.5} />}
          {hovered && <path d={hovered} fill="#fff6dc" fillOpacity={0.45} stroke="#231d18" strokeWidth={2.5} strokeDasharray="6 4" />}
          <path d={edges} stroke="#231d18" strokeWidth={1.1} />
        </g>
      )}
      {scale > 0 && washes.map((w) => <path key={`w${w.id}`} d={w.d} fill={w.c} fillOpacity={0.3 * fade} stroke={PAPER_INK} strokeOpacity={0.6 * fade} strokeWidth={1} strokeLinejoin="miter" />)}
      {view.zones && scale > 0 && zonesOnScreen.map((h) => h.tint && <path key={`t${h.id}`} d={pathOf(h)} fill={h.tint} fillOpacity={0.2 * fade} />)}
      {view.zones && ground && <path d={ground} fill="none" stroke="#231d18" strokeWidth={0.8} opacity={0.55 * fade} />}
      {shieldCover && zonesOnScreen.filter((h) => shieldCover.has(h.pid)).map((h) => <path key={`s${h.id}`} data-testid="shield-cover" d={pathOf(h)} fill="#d9a23b" fillOpacity={0.3} stroke="#231d18" strokeOpacity={0.45} strokeWidth={1} />)}
      {zonesOnScreen.filter((h) => h.id === zoneSel).map((h) => <path key={h.id} d={pathOf(h)} fill="#f6f0e1" fillOpacity={0.35} stroke="#231d18" strokeWidth={3} />)}
      <g opacity={scale ? fade : 0}>
      <Network links={view.links ? net : []} node={node} scale={(scale || 0.6) / 0.6} />
      {/* a road, rail or canal being laid shows now, dashed, and fills in as the days pass (it used to appear only when finished) */}
      {view.links && scale > 0 && laying.map((pr) => {
        const out = { x: 0, y: 0 };
        const run = zonePath(pr.a, pr.b)?.map(([x, y]) => (mapControl.project(x, y, out) ? { x: out.x, y: out.y } : null));
        const pts = run && run.every(Boolean) ? (run as { x: number; y: number }[]) : [pr.a, pr.b].map((pid) => node(pid)).filter(Boolean) as { x: number; y: number }[];
        if (pts.length < 2) return null;
        const d = pts.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('');
        const done = Math.max(0, Math.min(1, (day * 24 - pr.startedAt) / Math.max(1, pr.completesAt - pr.startedAt)));
        return (
          <g key={pr.key} fill="none" data-testid="link-under-construction">
            <path d={d} stroke="#231d18" strokeWidth={6} strokeDasharray="10 8" strokeLinecap="butt" />
            <path d={d} stroke={pr.tier === 3 ? '#8c8c8c' : pr.tier === 4 ? '#7fb8d4' : '#f2b705'} strokeWidth={3.4} strokeDasharray="10 8" strokeLinecap="butt" pathLength={1} strokeDashoffset={0} />
            <path d={d} stroke="#fff6dc" strokeWidth={1.6} pathLength={1} strokeDasharray={`${done} 1`} />
          </g>
        );
      })}
      {sprites.map((s) => {
        const place = `translate(${s.x} ${s.y}) scale(${s.s})`;
        if (s.kind.startsWith('RAW|')) {
          if (!view.resources) return null;
          // the province being built in marks its own beside the zone numbers
          if (outline !== null && s.key.startsWith(`${outline}-`)) return null;
          const res = s.kind.slice(4);
          return (
            <g key={s.key} transform={`translate(${s.x} ${s.y}) scale(${s.s})`} data-testid="raw">
              <rect x={-11} y={-11} width={26} height={26} fill={PAPER_INK} opacity={0.2} />
              <rect x={-13} y={-13} width={26} height={26} fill={theme.day.panel} stroke={PAPER_INK} strokeWidth={1.5} />
              <g transform="translate(-10 -10) scale(0.84)" color={PAPER_INK}><RawArt res={res} /></g>
              {s.s > 1 && <text y={25} textAnchor="middle" fontSize={9} fontWeight={700} fill={PAPER_INK} stroke={theme.day.panel} strokeWidth={3} paintOrder="stroke">{resourceById.get(res)?.name}</text>}
            </g>
          );
        }
        // switched off under "Show": gone. Too small a zone to hold a drawing: a small paper chip says it is there
        const layer = s.unit ? null : layerOf(s.kind.split('|')[0]);
        if (layer && !view[layer]) return null;
        if (layer && s.chip) return (
          <g key={s.key} transform={`translate(${s.x} ${s.y})`}>
            <title>{s.kind.startsWith('CITY|') ? 'City' : s.kind.split('|')[0]}</title>
            {/* the same icon, small: a zone too small for the full drawing, or a kind switched to icons under "Show" */}
            <g className="paper-art" transform="translate(0 9)"><PlaceArt name={s.kind.startsWith('CITY|') ? 'City skyline' : s.kind.split('|')[0]} size={38} /></g>
          </g>
        );
        if (!s.unit) {
          const d = drawingOf(s.kind, s.key);
          return <g key={s.key} transform={place} className="paper-art"><PlaceArt name={d.name} stage={d.stage} tier={d.tier} seed={d.seed} /></g>;
        }
        const { ids, side, under, glyph, model, strength, label } = s.unit;
        const on = !!selected && ids.includes(selected);
        const k = Math.max(1, Math.min(1.4, (WIDTH * s.s) / 52)), up = 40 * k;
        return (
          <g key={s.key} transform={`translate(${s.x} ${s.y})`} style={{ pointerEvents: 'auto', cursor: 'var(--cur-point)' }} className="paper-art"
            onClick={(e) => { if (side === 'own') clickUnit(ids, e.ctrlKey || e.metaKey || e.shiftKey); }}>
            <g transform={`translate(0 ${17 * k}) scale(${k})`}><Standee glyph={glyph} model={model} side={side as Side} strip={useWorldStore.getState().nations.get(useUnitStore.getState().units.find((u) => u.id === ids[0])?.nation ?? '')?.color} count={ids.length} strength={strength} picked={on} label={on ? label : undefined} /></g>
            {under && (
              <g transform={`translate(${-(28 * k + 10)} ${-up * 0.5})`} onClick={(e) => { e.stopPropagation(); if (!peek.current.delete(s.key)) peek.current.add(s.key); shown.current.sig = ''; }}>
                <title>{peek.current.has(s.key) ? `Hide ${under}` : `${under} is here: show it`}</title>
                <rect x={-6} y={-6} width={18} height={18} fill={PAPER_INK} opacity={0.2} />
                <rect x={-9} y={-9} width={18} height={18} fill={peek.current.has(s.key) ? theme.day.action : theme.day.panel} stroke={PAPER_INK} strokeWidth={1.5} />
                <path d="M-5 5V-1L0 -6L5 -1V5Z" fill={PAPER_INK} />
              </g>
            )}
          </g>
        );
      })}
      </g>
      {/* building here: everything but this province's zones falls into shade */}
      {edges && <path data-testid="build-shade" d={`M${-MARGIN} ${-MARGIN}H${window.innerWidth + MARGIN}V${window.innerHeight + MARGIN}H${-MARGIN}Z${edges}`} fill={PAPER_INK} fillOpacity={0.62} fillRule="evenodd" />}
      {/* on top, so a building never covers its zone's number */}
      {marks.map((m) => {
        const why = reasons?.[m.id];
        return (
          <g key={m.id} transform={`translate(${m.x} ${m.y})`} style={pick ? { pointerEvents: 'auto', cursor: why ? 'var(--cur-no)' : 'var(--cur-point)' } : undefined}
            onMouseEnter={() => setOver(m.id)} onMouseLeave={() => setOver(null)} onClick={() => { if (!why) setChosen(m.id); pick?.(m.id); }}>
            <title>{why ?? `Zone ${m.n}`}</title>
            {(() => {
              const d = depositOn(outline!, m.id);
              return d && (
                <g transform="translate(0 -23)">
                  <rect x={-13} y={-13} width={26} height={26} fill={theme.day.action} stroke={PAPER_INK} strokeWidth={1.5} />
                  <g transform="translate(-10 -10) scale(0.84)"><RawArt res={d.res} /></g>
                  <text y={-17} textAnchor="middle" fontSize={10} fontWeight={700} fill={PAPER_INK} stroke={theme.day.panel} strokeWidth={3} paintOrder="stroke">{resourceById.get(d.res)?.name}</text>
                </g>
              );
            })()}
            <rect x={-9} y={-9} width={18} height={18} fill={m.id === chosen ? '#231d18' : why ? '#d8d2c4' : '#fff6dc'} stroke="#231d18" strokeWidth={m.id === over ? 3 : 1.5} />
            <text textAnchor="middle" y={4} fontSize={11} fontWeight={700} fill={m.id === chosen ? '#fff6dc' : '#231d18'}>{m.n}</text>
          </g>
        );
      })}
      </g>
    </svg>
  );
}
