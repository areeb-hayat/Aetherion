/** The world as a small painting: every province in its owner's colour, ours in ochre. For the end of a campaign, the film and the picture to send. */
import { MAP_LIGHT } from '@/config/mapLook';
import { mapControl } from '@/map/mapControl';
import { useSettingsStore } from '@/store/settingsStore';
import { useWorldStore } from '@/store/worldStore';
import type { Province } from '@/types';

export const OURS = '#dc9f2f', NOBODY = '#8a8a80', STEP = 2500;
/** A colour made quieter, so that ours is the one that is seen. */
const quiet = (hex: string): string => { const v = parseInt(hex.slice(1), 16), mix = (a: number, b: number) => Math.round(a * 0.58 + b * 0.42); return `rgb(${mix((v >> 16) & 255, 226)},${mix((v >> 8) & 255, 215)},${mix(v & 255, 190)})`; };
export interface WorldPainter { sea: () => void; land: (pid: number, owner: string, colour?: string) => void; all: (owner: (pid: number) => string, done?: () => void) => () => void; near: (pid: number) => [number, number] | null }
/** Paints into a box of the canvas, in its own units. `me`: whose land stands out; none, and every country has its full colour. */
export function worldPainter(g: CanvasRenderingContext2D, W: number, H: number, me: string | null, X = 0, Y = 0, pad = 6): WorldPainter {
  const { provinces, nations } = useWorldStore.getState(), all = [...provinces.values()].filter((p) => !p.isSea && p.centroid);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const { centroid: [x, y] } of all) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0)), ox = X + (W - (x1 - x0) * k) / 2, oy = Y + H - (H - (y1 - y0) * k) / 2, colours = new Map<string, string>();
  const at = (x: number, y: number): [number, number] => [ox + (x - x0) * k, oy - (y - y0) * k];
  const of = (n: string) => { let c = colours.get(n); if (!c) { const own = nations.get(n)?.color; colours.set(n, (c = n === me ? OURS : !own ? NOBODY : me ? quiet(own) : own)); } return c; };
  const draw = (p: Province, c: string) => { g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 0.3; g.beginPath(); for (const loop of mapControl.outline(p.id)) { loop.forEach(([x, y], i) => { const [px, py] = at(x, y); if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); } g.fill(); g.stroke(); };
  return {
    sea: () => { g.fillStyle = MAP_LIGHT[useSettingsStore.getState().light].sea; g.fillRect(X, Y, W, H); },
    land: (pid, owner, colour) => { const p = provinces.get(pid); if (p) draw(p, colour ?? of(owner)); },
    all: (owner, done) => {
      let timer = 0;
      const paint = (from: number) => { for (const p of all.slice(from, from + STEP)) draw(p, of(owner(p.id))); if (from + STEP < all.length) timer = window.setTimeout(() => paint(from + STEP), 0); else done?.(); };
      paint(0); return () => window.clearTimeout(timer);
    },
    near: (pid) => { const c = provinces.get(pid)?.centroid; return c ? at(c[0], c[1]) : null; },
  };
}
