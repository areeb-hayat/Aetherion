/** Minimap (M): the world as cut paper in its owners' colours, enemy ground in red, our idle units in gold, and a
 *  frame where the camera is looking. Click or drag to look somewhere else; the zoom stays as it is. */
import { useEffect, useRef } from 'react';
import { useNav } from '@/store/nav';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { idleUnits } from '@/store/idle';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { equalEarth } from '@/map/data/sphere';
import { GRAIN } from '@/features/theatre/PaperMaterialSystem';
import { GLOBE } from '@/config/gameConfig';
import { z } from '@/config/tokens';

const W = 240, PAD = 4, RES = 2, CHUNK = 2500;
const SEA = '#a8cad6', INK = '#1f1a14', ENEMY = '#b91c1c', GOLD = '#e8b800';

export function Minimap() {
  const on = useNav((s) => s.minimap);
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  const loaded = useWorldStore((s) => s.provinces.size);
  useUnitStore((s) => s.rev);
  const cv = useRef<HTMLCanvasElement>(null);
  const eye = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef({ x0: -2.7, y0: -1.35, k: (W - 2 * PAD) / 5.4, h: 124 });
  const shapes = useRef(new Map<number, Path2D>());

  useEffect(() => {
    const c = cv.current; if (!c || !on) return;
    const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return; // drawn on the processor: the map owns the graphics card
    const provs = [...useWorldStore.getState().provinces.values()].filter((p) => p.centroid && !p.isSea);
    if (!provs.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of provs) { x0 = Math.min(x0, p.centroid[0]); x1 = Math.max(x1, p.centroid[0]); y0 = Math.min(y0, p.centroid[1]); y1 = Math.max(y1, p.centroid[1]); }
    const k = (W - 2 * PAD) / (x1 - x0 || 1), h = Math.round((y1 - y0) * k) + 2 * PAD;
    box.current = { x0, y0, k, h };
    c.height = h * RES; c.style.height = `${h}px`;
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
      else paint();
    };
    const paint = () => {
      const me = playerActor() ?? '', cache = shapes.current;
      g.setTransform(RES, 0, 0, RES, 0, 0);
      g.fillStyle = SEA; g.fillRect(0, 0, W, h);
      g.lineJoin = 'round';
      // one path per colour: a few hundred draws, not one per province (25k of those took Chrome's graphics down)
      const land = new Path2D(), byColour = new Map<string, Path2D>(), loose: [number, number, string][] = [];
      for (const p of provs) {
        const s = cache.get(p.id);
        const colour = mapEnemies(controllerOf(p.id), me) ? ENEMY : p.color || '#ccc';
        if (!s) { loose.push([...at(p.centroid[0], p.centroid[1]), colour]); continue; }
        let group = byColour.get(colour);
        if (!group) byColour.set(colour, (group = new Path2D()));
        group.addPath(s); land.addPath(s);
      }
      // the sheet's hard shadow, then its ink edge, then the colours over both (inner edges vanish under them)
      g.save(); g.translate(1.5, 1.5); g.fillStyle = 'rgba(31,26,20,.35)'; g.fill(land); g.restore();
      g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(land);
      g.lineWidth = 0.35;
      for (const [colour, path] of byColour) { g.fillStyle = colour; g.strokeStyle = colour; g.fill(path); g.stroke(path); }
      for (const [x, y, colour] of loose) { g.fillStyle = colour; g.fillRect(x - 1, y - 1, 2.4, 2.4); }
      const all = useWorldStore.getState().provinces;
      g.fillStyle = GOLD; g.strokeStyle = INK; g.lineWidth = 0.8;
      for (const u of idleUnits(useUnitStore.getState().units, me)) {
        const cen = all.get(u.location)?.centroid; if (!cen) continue;
        const [x, y] = at(cen[0], cen[1]);
        g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 3, y); g.lineTo(x, y + 3); g.lineTo(x - 3, y); g.closePath(); g.fill(); g.stroke();
      }
    };
    cut(0);
    return () => window.clearTimeout(timer);
  }, [on, day, loaded]);

  // the frame of what the camera sees, moved with the map without re-rendering
  useEffect(() => {
    if (!on) return;
    const draw = () => {
      const v = mapControl.view(), el = eye.current; if (!v || !el) return;
      const frame = (d: string) => { for (const p of el.children) p.setAttribute('d', d); };
      const b = box.current, tall = mapControl.altitude() * Math.tan((GLOBE.fov * Math.PI) / 360);
      const wide = (tall * window.innerWidth) / window.innerHeight / Math.max(0.3, Math.cos(v.lat));
      if (wide > 1.2) { frame(''); return; } // the whole side of the globe: no frame to draw
      const lng = ((((v.lng + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
      const at = (a: number, t: number) => { const [x, y] = equalEarth(a, Math.max(-1.45, Math.min(1.45, t))); return `${(PAD + (x - b.x0) * b.k).toFixed(1)} ${(b.h - PAD - (y - b.y0) * b.k).toFixed(1)}`; };
      const w = Math.max(wide, 0.05), t = Math.max(tall, 0.035); // never smaller than can be seen
      frame(`M${at(lng - w, v.lat + t)}L${at(lng + w, v.lat + t)}L${at(lng + w, v.lat - t)}L${at(lng - w, v.lat - t)}Z`);
    };
    draw();
    return onMapFrame(draw);
  }, [on]);

  if (!on) return null;
  const go = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), b = box.current;
    mapControl.focus(b.x0 + (e.clientX - r.left - PAD) / b.k, b.y0 + (b.h - PAD - (e.clientY - r.top)) / b.k, 'keep');
  };
  return (
    <div data-hud data-testid="minimap" title="Minimap (M): click or drag to look there" className="pointer-events-auto absolute bottom-16 left-3 border-th border-th-ink bg-th-panel p-1 shadow-th-card" style={{ zIndex: z.hud }}>
      <div className="relative cursor-pointer touch-none border-th border-th-ink"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); go(e); }}
        onPointerMove={(e) => { if (e.buttons & 1) go(e); }}>
        <canvas ref={cv} width={W * RES} height={124 * RES} className="block" style={{ width: W }} />
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: `url("${GRAIN}")` }} />
        <svg ref={svg} className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden">
          <g ref={eye} fill="none"><path stroke={INK} strokeWidth={3.5} /><path stroke="#fff" strokeWidth={1.2} /></g>
        </svg>
      </div>
    </div>
  );
}
