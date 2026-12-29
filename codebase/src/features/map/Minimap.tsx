/** Minimap (M): the world as cut paper in its owners' colours, enemy ground in red, our idle units in gold, and a frame where the
 *  camera is looking. It zooms with the map, so up close it shows the region round us with the countries named, a little world in the
 *  corner and the country under the middle of the screen written below. Click or drag to look somewhere else. */
import { hasNoGovernment } from '@/sim/sovereignty';
import { useEffect, useRef, useState } from 'react';
import { useNav } from '@/store/nav';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { useTurns } from '@/store/turns';
import { playerActor } from '@/store/diplomacyStore';
import { idleUnits } from '@/store/idle';
import { useCoverShown } from '@/store/coverShown';
import { ringsOfZone, zoneById } from '@/sim/zones';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { equalEarth } from '@/map/data/sphere';
import { placeAt } from '@/map/nearby';
import { GLOBE } from '@/config/gameConfig';
import { MAP_LIGHT, STEPS } from '@/config/mapLook';
import { theme } from '@/config/tokens';
import { useSettingsStore } from '@/store/settingsStore';
import { hexToRgb, landPaint, mixRgb, rgbToHex } from '@/lib/color';

const W = 288, PAD = 4, RES = 2, CHUNK = 2500;
const SHEET = 10; // the whole world is painted once at this many pixels a minimap unit, and cut from for each zoom
const MAX_ZOOM = 10;

interface Crop { x: number; y: number; zoom: number }
interface Name { name: string; x: number; y: number; size: number }
const ENEMY = '#b5402f';
/** What it is drawn with, by day and by night. */
const inks = () => { const l = useSettingsStore.getState().light, M = MAP_LIGHT[l]; return { SEA: M.sea, INK: M.ink, PAPER: M.nameEdge, WORD: M.name, GOLD: M.picked, frame: theme[l].ink, fill: M.fill }; };

/** The land in the same colours as the big map; the owner's colour lies over it, as along the borders there. */
const mix = (a: string, b: string, t: number) => rgbToHex(mixRgb(hexToRgb(a), hexToRgb(b), t));
const ground = (terrain: string) => { const l = useSettingsStore.getState().light, c = (STEPS.kinds as Record<string, string>)[terrain] ?? STEPS.kinds.GRASSLAND; return mix('#000000', c, MAP_LIGHT[l].level); };

export function Minimap() {
  const on = useNav((s) => s.minimap), light = useSettingsStore((s) => s.light);
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  const running = useTurns((s) => s.running);
  const loaded = useWorldStore((s) => s.provinces.size);
  useUnitStore((s) => s.rev);
  const cv = useRef<HTMLCanvasElement>(null);
  const eye = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef({ x0: -2.7, y0: -1.35, k: (W - 2 * PAD) / 5.4, h: 149 });
  const shapes = useRef(new Map<number, Path2D>());
  const sheet = useRef<HTMLCanvasElement | null>(null);
  const idle = useRef<[number, number][]>([]);
  const names = useRef<Name[]>([]);
  const crop = useRef<Crop>({ x: 0, y: 0, zoom: 1 });
  const held = useRef(false); // while the pointer is down on the minimap its window stays put
  const redraw = useRef(() => {});
  const painted = useRef(new Map<number, string>()); // the colour each province has on the sheet, so only what changed hands is painted again
  const refresh = useRef(() => {});
  const [where, setWhere] = useState('');

  useEffect(() => {
    if (!on) return;
    const c = (sheet.current ??= document.createElement('canvas'));
    const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return; // drawn on the processor: the map owns the graphics card
    const provs = [...useWorldStore.getState().provinces.values()].filter((p) => p.centroid && !p.isSea);
    if (!provs.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of provs) { x0 = Math.min(x0, p.centroid[0]); x1 = Math.max(x1, p.centroid[0]); y0 = Math.min(y0, p.centroid[1]); y1 = Math.max(y1, p.centroid[1]); }
    const k = (W - 2 * PAD) / (x1 - x0 || 1), h = Math.round((y1 - y0) * k) + 2 * PAD;
    box.current = { x0, y0, k, h };
    c.width = W * SHEET; c.height = h * SHEET; painted.current.clear();
    if (cv.current) { cv.current.height = h * RES; cv.current.style.height = `${h}px`; }
    svg.current?.setAttribute('viewBox', `0 0 ${W} ${h}`);
    const at = (x: number, y: number): [number, number] => [PAD + (x - x0) * k, h - PAD - (y - y0) * k];
    let timer = 0;
    // the province shapes are cut once (a few thousand a step, so the screen never stalls), then only recoloured
    const cut = (from: number) => {
      const cache = shapes.current;
      for (const p of provs.slice(from, from + CHUNK)) {
        if (cache.has(p.id)) continue;
        const loops = mapControl.outline(p.id);
        if (!loops.length) continue;
        const path = new Path2D();
        for (const loop of loops) { loop.forEach(([x, y], i) => { const [px, py] = at(x, y); if (i) path.lineTo(px, py); else path.moveTo(px, py); }); path.closePath(); }
        cache.set(p.id, path);
      }
      if (from + CHUNK < provs.length) timer = window.setTimeout(() => cut(from + CHUNK), 0);
      // the map may not have its shapes yet just after a reload: try again rather than leave a blank sheet
      else if (cache.size < provs.length / 2) timer = window.setTimeout(() => cut(0), 500);
      else paint();
    };
    const colourOf = (p: (typeof provs)[number], me: string) => { const own = landPaint(p.color || '#cccccc', inks().fill), land = ground(p.data.terrain); return mapEnemies(controllerOf(p.id), me) ? mix(land, ENEMY, 0.72) : mix(land, own, controllerOf(p.id) === me ? 0.74 : 0.5); };
    const paint = () => {
      const me = playerActor() ?? '', cache = shapes.current, { SEA, INK } = inks();
      g.setTransform(SHEET, 0, 0, SHEET, 0, 0);
      g.fillStyle = SEA; g.fillRect(0, 0, W, h);
      g.lineJoin = 'round';
      // one path per colour: a few hundred draws, not one per province (25k of those took Chrome's graphics down)
      const land = new Path2D(), byColour = new Map<string, Path2D>(), loose: [number, number, string][] = [];
      for (const p of provs) {
        const s = cache.get(p.id);
        const colour = colourOf(p, me);
        painted.current.set(p.id, colour);
        if (!s) { loose.push([...at(p.centroid[0], p.centroid[1]), colour]); continue; }
        let group = byColour.get(colour);
        if (!group) byColour.set(colour, (group = new Path2D()));
        group.addPath(s); land.addPath(s);
      }
      // the sheet's hard shadow, then its ink edge, then the colours over both (inner edges vanish under them)
      g.save(); g.translate(0.8, 0.8); g.fillStyle = 'rgba(10,15,20,.4)'; g.fill(land); g.restore();
      g.strokeStyle = INK; g.lineWidth = 0.45; g.stroke(land);
      g.lineWidth = 0.12;
      for (const [colour, path] of byColour) { g.fillStyle = colour; g.strokeStyle = colour; g.fill(path); g.stroke(path); }
      for (const [x, y, colour] of loose) { g.fillStyle = colour; g.fillRect(x - 1, y - 1, 2.4, 2.4); }
      note();
    };
    // what lies over the sheet: our idle units and the countries' names
    const note = () => {
      const me = playerActor() ?? '';
      const all = useWorldStore.getState().provinces;
      idle.current = [];
      for (const u of idleUnits(useUnitStore.getState().units, me)) {
        const cen = all.get(u.location)?.centroid;
        if (cen) idle.current.push(at(cen[0], cen[1]));
      }
      // where each country's name goes: the middle of its land, the larger countries first
      const sum = new Map<string, [number, number, number]>();
      for (const p of provs) {
        const s = sum.get(p.nationId) ?? [0, 0, 0];
        const [x, y] = at(p.centroid[0], p.centroid[1]);
        sum.set(p.nationId, [s[0] + x, s[1] + y, s[2] + 1]);
      }
      const nations = useWorldStore.getState().nations;
      names.current = [...sum].flatMap(([id, [x, y, n]]) => { const name = nations.get(id)?.name; return name && !hasNoGovernment(id) ? [{ name, x: x / n, y: y / n, size: n }] : []; }).sort((p, q) => q.size - p.size);
      redraw.current();
    };
    // Painting the whole world takes most of a second, so it is done once; after that only the provinces that changed colour are.
    refresh.current = () => {
      if (!painted.current.size) return; // the first painting is still to come, and will hold today's colours
      const me = playerActor() ?? '', changed = provs.filter((p) => painted.current.get(p.id) !== colourOf(p, me));
      if (changed.length > 2000) { paint(); return; }
      g.setTransform(SHEET, 0, 0, SHEET, 0, 0); g.lineWidth = 0.12;
      for (const p of changed) {
        const colour = colourOf(p, me), s = shapes.current.get(p.id);
        painted.current.set(p.id, colour); g.fillStyle = colour; g.strokeStyle = colour;
        if (s) { g.fill(s); g.stroke(s); } else { const [x, y] = at(p.centroid[0], p.centroid[1]); g.fillRect(x - 1, y - 1, 2.4, 2.4); }
      }
      note();
    };
    cut(0);
    return () => { window.clearTimeout(timer); refresh.current = () => {}; };
  }, [on, loaded, light]);

  // the sheet keeps up with the world once a turn is over, never while it runs
  useEffect(() => { if (on && !running) refresh.current(); }, [on, running, day]);

  // the window on the sheet and the frame of what the camera sees, moved with the map without re-rendering
  useEffect(() => {
    if (!on) return;
    let last = '';
    const draw = (force = false) => {
      const v = mapControl.view(), el = eye.current, c = cv.current, world = sheet.current;
      if (!v || !el || !c || !world || !world.width) return;
      const alt = mapControl.altitude();
      const sig = `${v.lng.toFixed(4)},${v.lat.toFixed(4)},${alt.toFixed(4)},${window.innerWidth}`;
      if (!force && sig === last) return;
      last = sig;
      const g = c.getContext('2d'); if (!g) return;
      const b = box.current, { INK, GOLD, PAPER, WORD } = inks();
      const lng = ((((v.lng + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
      const at = (a: number, t: number): [number, number] => { const [x, y] = equalEarth(a, Math.max(-1.45, Math.min(1.45, t))); return [PAD + (x - b.x0) * b.k, b.h - PAD - (y - b.y0) * b.k]; };
      const tall = alt * Math.tan((GLOBE.fov * Math.PI) / 360);
      const wide = (tall * window.innerWidth) / window.innerHeight / Math.max(0.3, Math.cos(v.lat));
      const [cx, cy] = at(lng, v.lat);
      // zoom so what the screen shows is about a third of the minimap; stepped, so it does not breathe while the map is panned
      const seen = Math.abs(at(lng, v.lat + tall)[1] - at(lng, v.lat - tall)[1]) || 1;
      const zoom = held.current ? crop.current.zoom : wide > 1.2 ? 1 : Math.min(MAX_ZOOM, Math.max(1, 1.25 ** Math.round(Math.log((0.3 * b.h) / seen) / Math.log(1.25))));
      if (!held.current) crop.current = { zoom, x: Math.max(0, Math.min(W - W / zoom, cx - W / (2 * zoom))), y: Math.max(0, Math.min(b.h - b.h / zoom, cy - b.h / (2 * zoom))) };
      const win = crop.current;
      const on2 = (x: number, y: number): [number, number] => [(x - win.x) * win.zoom, (y - win.y) * win.zoom];
      g.setTransform(RES, 0, 0, RES, 0, 0);
      g.drawImage(world, win.x * SHEET, win.y * SHEET, (W / win.zoom) * SHEET, (b.h / win.zoom) * SHEET, 0, 0, W, b.h);
      // what an air defence covers, zone by zone; covered already is fainter
      const cover = useCoverShown.getState().now;
      if (cover) {
        for (const [zones, how] of [[cover.had, 0.5], [cover.fresh, 1]] as const) {
          const path = new Path2D();
          for (const id of zones) { const zn = zoneById(id); for (const r of zn ? ringsOfZone(zn) : []) { for (let i = 0; i < r.length; i += 2) { const [x, y] = on2(PAD + (r[i] - b.x0) * b.k, b.h - PAD - (r[i + 1] - b.y0) * b.k); if (i) path.lineTo(x, y); else path.moveTo(x, y); } path.closePath(); } }
          g.globalAlpha = how; g.fillStyle = GOLD; g.fill(path); g.globalAlpha = 1;
        }
      }
      g.fillStyle = GOLD; g.strokeStyle = INK; g.lineWidth = 0.8;
      for (const [ix, iy] of idle.current) {
        const [x, y] = on2(ix, iy);
        g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 3, y); g.lineTo(x, y + 3); g.lineTo(x - 3, y); g.closePath(); g.fill(); g.stroke();
      }
      const inset = win.zoom > 1.5, iw = 58, ih = (iw * b.h) / W;
      if (inset) {
        // the countries round us, by name
        g.font = '700 12px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 2.5; g.strokeStyle = PAPER; g.fillStyle = WORD;
        const used: [number, number, number, number][] = [[0, 0, iw + 2, ih + 2]];
        for (const n of names.current) {
          if (used.length > 10) break;
          const [x, y] = on2(n.x, n.y), half = g.measureText(n.name).width / 2;
          if (x - half < 1 || x + half > W - 1 || y < 6 || y > b.h - 6) continue;
          if (used.some(([l, t, r, btm]) => x + half > l && x - half < r && y + 6 > t && y - 6 < btm)) continue;
          used.push([x - half, y - 6, x + half, y + 6]);
          g.strokeText(n.name, x, y); g.fillText(n.name, x, y);
        }
        // and the whole world in the corner, with where we are on it
        g.drawImage(world, 0, 0, world.width, world.height, 0, 0, iw, ih);
        g.lineWidth = 1; g.strokeStyle = INK; g.strokeRect(0.5, 0.5, iw, ih);
        g.fillStyle = ENEMY; g.strokeStyle = '#fff'; g.beginPath(); g.arc((cx / W) * iw, (cy / b.h) * ih, 2.8, 0, 2 * Math.PI); g.fill(); g.stroke();
      }
      const frame = (d: string) => { for (const p of el.children) p.setAttribute('d', d); };
      if (wide > 1.2) frame(''); // the whole side of the globe: no frame to draw
      else {
        const w = Math.max(wide, 0.05 / win.zoom), t = Math.max(tall, 0.035 / win.zoom); // never smaller than can be seen
        const pt = (a: number, lat: number) => { const [x, y] = on2(...at(a, lat)); return `${x.toFixed(1)} ${y.toFixed(1)}`; };
        frame(`M${pt(lng - w, v.lat + t)}L${pt(lng + w, v.lat + t)}L${pt(lng + w, v.lat - t)}L${pt(lng - w, v.lat - t)}Z`);
      }
      // the country under the middle of the screen
      const ex = b.x0 + (cx - PAD) / b.k, ey = b.y0 + (b.h - PAD - cy) / b.k;
      const near = placeAt(ex, ey);
      setWhere(near ? useWorldStore.getState().nations.get(near.nationId)?.name ?? '' : 'Open sea');
    };
    redraw.current = () => draw(true);
    draw(true);
    let at = 0, later = 0;
    const off = onMapFrame(() => { const now = performance.now(); if (now - at < 125) { later ||= window.setTimeout(() => { later = 0; at = performance.now(); draw(); }, 125); return; } at = now; draw(); });
    const lit = useCoverShown.subscribe(() => draw(true));
    return () => { off(); lit(); window.clearTimeout(later); };
  }, [on]);

  if (!on) return null;
  const go = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), b = box.current;
    const win = crop.current, x = win.x + (e.clientX - r.left) / win.zoom, y = win.y + (e.clientY - r.top) / win.zoom;
    mapControl.focus(b.x0 + (x - PAD) / b.k, b.y0 + (b.h - PAD - y) / b.k, 'keep');
  };
  return (
    <div data-testid="minimap" title="Click to look there" className="relative overflow-hidden bg-th-panel">
      <div className="relative cursor-pointer touch-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); held.current = true; go(e); }}
        onPointerUp={() => { held.current = false; redraw.current(); }}
        onPointerCancel={() => { held.current = false; }}
        onPointerMove={(e) => { if (e.buttons & 1) go(e); }}>
        <canvas ref={cv} width={W * RES} height={149 * RES} className="block" style={{ width: W }} />
        <svg ref={svg} className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden">
          <g ref={eye} fill="none"><path stroke="var(--th-panel)" strokeWidth={4} /><path stroke="var(--th-ink)" strokeWidth={2} /></g>
        </svg>
      </div>
      <p className="pointer-events-none absolute bottom-0 left-0 max-w-full truncate border-r-th border-t-th border-th-line bg-th-panel px-2 py-1 text-th-micro font-semibold" data-testid="minimap-where">{where}</p>
    </div>
  );
}
