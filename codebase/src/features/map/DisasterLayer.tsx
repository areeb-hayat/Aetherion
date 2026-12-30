/**
 * Disasters over the land and the sea (docs/SPEC_DOMINATION.md 14C.2), as cut paper in motion: water over the river's zones, a turning storm, cracked land, fire and smoke, snow, shaking ground, ash. One canvas between the
 * map and its signs; it only runs while something of it is in sight, and stands still for whoever wants less movement.
 */
import { useEffect, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import type { DisasterKind } from '@/config/disasters';
import { z } from '@/config/tokens';
import { mapControl } from '@/map/mapControl';
import { zonesOf } from '@/sim/zones';
import { landsOf, useDisasters, type Disaster } from '@/store/disasterState';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { zonePath } from './ZonePaint';

type C = CanvasRenderingContext2D;
const INK = '#231d18', still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a: number, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const at = (c: readonly number[]) => { const q = { x: 0, y: 0 }; return mapControl.project(c[0], c[1], q) ? q : null; };
/** Six arms of paper that turn round an eye: the storm. White over grey over ink, so it reads on land and on water. */
function swirl(c: C, x: number, y: number, r: number, t: number) {
  for (const [k, fill, turn] of [[1.04, INK, 0], [1, '#8d9ba3', 0], [0.8, '#c3cdd1', 0.35], [0.56, '#eef1f0', 0.75]] as const) {
    c.beginPath(); const n = 6; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - t * (0.7 + turn * 0.5) + turn, R = r * k; const p = (ang: number, d: number) => [x + Math.cos(ang) * d, y + Math.sin(ang) * d * 0.82] as const; if (!i) c.moveTo(...p(a, R * 0.62)); c.quadraticCurveTo(...p(a + 0.18, R * 0.92), ...p(a - 0.34, R)); c.quadraticCurveTo(...p(a + 0.5, R * 1.02), ...p(a + Math.PI / 3, R * 0.62)); }
    c.closePath(); c.fillStyle = fill; c.globalAlpha = k > 1 ? 0.9 : 0.92; c.fill();
  }
  c.globalAlpha = 1; c.beginPath(); c.ellipse(x, y, r * 0.13, r * 0.107, 0, 0, 7); c.fillStyle = '#4e6d79'; c.fill(); c.lineWidth = Math.max(1, r * 0.02); c.strokeStyle = INK; c.stroke();
}
/** A cloud of three discs with a shadow under it. */
function cloud(c: C, x: number, y: number, s: number, fill: string, edge = INK) {
  const disc = (dx: number, dy: number, col: string, more = 0) => { c.fillStyle = col; c.beginPath(); for (const [a, b, q] of [[-0.62, 0.1, 0.42], [0, -0.14, 0.58], [0.6, 0.12, 0.44]]) { c.moveTo(x + dx + (a + q) * s, y + dy + b * s); c.arc(x + dx + a * s, y + dy + b * s, q * s + more, 0, 7); } c.rect(x + dx - 0.7 * s - more, y + dy, 1.4 * s + more * 2, 0.53 * s + more); c.fill(); };
  disc(s * 0.06, s * 0.09, edge, 1.5); disc(0, 0, edge, 1.5); disc(0, 0, fill);
}
const rain = (c: C, x: number, y: number, s: number, t: number, col: string, slant = 0.25) => { c.strokeStyle = col; c.lineWidth = Math.max(1, s * 0.07); c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 9; i++) { const f = (t * 1.3 + rnd(i, 3)) % 1, px = x + (i / 8 - 0.5) * 1.5 * s, py = y + s * (0.62 + f * 1.1), l = s * 0.24 * (f < 0.85 ? 1 : (1 - f) / 0.15); c.moveTo(px - slant * f * s, py); c.lineTo(px - slant * f * s - slant * l, py + l); } c.stroke(); };

interface Seen { d: Disaster; area: Path2D | null; box: [number, number, number, number]; mid: { x: number; y: number } | null; zones: { x: number; y: number; r: number }[] }
/** Draws one in the light of its kind. `u`: the pixels a hundredth of the map is wide here; `near`: how close we are, so that what stands there stays in sight. */
function draw(c: C, s: Seen, t: number, u: number, near: number) {
  const { d, area, box: [x0, y0, x1, y1], mid } = s, k = d.kind, w = x1 - x0, h = y1 - y0, soft = 1 - 0.45 * near, seed = d.pid;
  const inside = (go: () => void) => { if (!area) return; c.save(); c.clip(area, 'evenodd'); go(); c.restore(); }, wash = (col: string, a: number) => { if (area) { c.globalAlpha = a; c.fillStyle = col; c.fill(area, 'evenodd'); c.globalAlpha = 1; } }, edge = (col: string, wide = 1.5) => { if (area) { c.strokeStyle = col; c.lineWidth = wide; c.stroke(area); } };
  const big = Math.max(w, h), step = Math.max(9, Math.min(26, big / 9));
  if (k === 'flood') {
    wash('#4f8296', 0.78 * soft); inside(() => { for (let r = 0, y = y0 - step; y < y1 + step && r < 60; y += step * 0.8, r++) { c.beginPath(); const run = t * step * (r % 2 ? 0.9 : -0.7) + rnd(r, seed) * 40; c.moveTo(x0 - 40, y); for (let x = x0 - 40; x < x1 + 40; x += step) c.quadraticCurveTo(x + step / 2 + (run % step), y - step * 0.32, x + step + (run % step), y); c.strokeStyle = r % 3 ? '#8fb7c2' : '#d3e2e2'; c.lineWidth = 1.6; c.globalAlpha = 0.8 * soft; c.stroke(); } c.globalAlpha = 1; }); edge(INK, 1.4);
    if (mid) { const q = Math.max(9, Math.min(34, u * 2.2)); rain(c, mid.x, mid.y - q * 1.6, q, t, '#2f5666'); cloud(c, mid.x + Math.sin(t * 0.4) * q * 0.2, mid.y - q * 1.6, q, '#aab6ba'); }
  } else if (k === 'drought') {
    wash('#c4873a', 0.4 + 0.3 * soft); inside(() => { c.strokeStyle = '#4f3012'; c.lineWidth = 1.4; c.globalAlpha = 0.85; c.beginPath(); const n = Math.max(12, Math.min(28, big / 14)); for (let i = 0; x0 + i * n < x1 + n && i < 70; i++) for (let j = 0; y0 + j * n < y1 + n && j < 70; j++) { const p = (a: number, b: number) => [x0 + (a + rnd(a, b + seed) * 0.7) * n, y0 + (b + rnd(b, a - seed) * 0.7) * n] as const, m = p(i, j); if (rnd(i + 7, j) < 0.82) { c.moveTo(...m); c.lineTo(...p(i + 1, j)); } if (rnd(i, j + 7) < 0.82) { c.moveTo(...m); c.lineTo(...p(i, j + 1)); } } c.stroke(); c.globalAlpha = 1; }); edge('#4f3012', 1.8);
    if (mid) { const q = Math.max(8, Math.min(26, u * 1.6)), y = mid.y - q * 1.4; c.save(); c.translate(mid.x, y); c.rotate(t * 0.12); c.fillStyle = INK; for (let i = 0; i < 10; i++) { c.rotate(Math.PI / 5); c.beginPath(); c.moveTo(-q * 0.2, -q * 0.75); c.lineTo(0, -q * 1.32); c.lineTo(q * 0.2, -q * 0.75); c.fill(); } c.beginPath(); c.arc(0, 0, q * 0.68, 0, 7); c.fillStyle = '#e2a02e'; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); c.restore(); }
  } else if (k === 'wildfire') {
    wash('#3a2a20', 0.6 * soft); edge('#d9661f', 2.2); for (const [i, q] of s.zones.entries()) for (let j = 0; j < 4; j++) { const r = Math.max(6, Math.min(22, q.r * 0.34)), x = q.x + (rnd(i, j) - 0.5) * q.r * 1.3, y = q.y + (rnd(j, i + 5) - 0.5) * q.r, f = 0.82 + 0.28 * Math.sin(t * 6 + i * 2 + j * 1.7), flame = (m: number, col: string) => { c.beginPath(); c.moveTo(x - r * 0.42 * m, y); c.quadraticCurveTo(x - r * 0.5 * m, y - r * 0.6 * m, x + Math.sin(t * 5 + j) * r * 0.16, y - r * 1.35 * m * f); c.quadraticCurveTo(x + r * 0.55 * m, y - r * 0.55 * m, x + r * 0.42 * m, y); c.closePath(); c.fillStyle = col; c.fill(); }; if (j < 2) for (let e = 0; e < 3; e++) { const a = (t * 0.22 + e / 3 + rnd(i, j)) % 1; c.globalAlpha = (1 - a) * 0.5; c.fillStyle = '#4a443f'; c.beginPath(); c.arc(x + a * r * 2.4, y - r * (1 + a * 3.2), r * (0.35 + a * 0.75), 0, 7); c.fill(); } c.globalAlpha = 1; flame(1.18, INK); flame(1, '#d9661f'); flame(0.55, '#f0b53a'); }
  } else if (k === 'blizzard') {
    wash('#eef3f4', 0.55 * soft); inside(() => { c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.globalAlpha = 0.95; c.beginPath(); const n = Math.min(160, Math.max(24, (w * h) / 900)); for (let i = 0; i < n; i++) { const f = (rnd(i, 1) + t * (0.35 + rnd(i, 2) * 0.3)) % 1, x = x0 - 30 + ((rnd(i, 4) + f * 0.6) % 1) * (w + 60), y = y0 + f * h; c.moveTo(x, y); c.lineTo(x + 7, y + 4.5); } c.stroke(); c.strokeStyle = '#7f9099'; c.lineWidth = 0.8; c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1; }); if (mid) cloud(c, mid.x + Math.sin(t * 0.5) * 6, mid.y - Math.max(12, u * 2.4), Math.max(9, Math.min(30, u * 2)), '#dfe5e6');
  } else if (k === 'quake') {
    const sh = Math.sin(t * 34) * Math.max(0, 1 - ((t * 0.4) % 1) * 3) * 2; c.save(); c.translate(sh, 0); wash('#a5705a', 0.42 * soft); inside(() => { if (!mid) return; for (const [wide, col] of [[4.5, INK], [2, '#e6d3b4']] as const) { c.strokeStyle = col; c.lineWidth = wide; c.beginPath(); for (let a = 0; a < 6; a++) { let x = mid.x, y = mid.y, g = (a / 6) * Math.PI * 2 + rnd(a, seed); c.moveTo(x, y); for (let j = 0; j < 7; j++) { g += (rnd(a, j + seed) - 0.5) * 1.3; x += Math.cos(g) * big * 0.09; y += Math.sin(g) * big * 0.08; c.lineTo(x, y); } } c.stroke(); } }); edge('#7a3e2a', 1.4); c.restore();
    if (mid) for (let i = 0; i < 3; i++) { const a = (t * 0.3 + i / 3) % 1; c.globalAlpha = (1 - a) * 0.8; c.strokeStyle = INK; c.lineWidth = 2.2; c.beginPath(); c.ellipse(mid.x, mid.y, 6 + a * Math.max(24, u * 6), (6 + a * Math.max(24, u * 6)) * 0.8, 0, 0, 7); c.stroke(); } c.globalAlpha = 1;
  } else if (k === 'slide') {
    wash('#6d533a', 0.62 * soft); for (const [i, q] of s.zones.entries()) for (let j = 0; j < 7; j++) { const f = (t * 0.25 + rnd(i, j)) % 1, r = Math.max(2.5, q.r * (0.06 + rnd(j, i) * 0.08)), x = q.x + (rnd(j, 9) - 0.5) * q.r + f * q.r * 0.3, y = q.y - q.r * 0.7 + f * q.r * 1.4; c.fillStyle = INK; c.fillRect(x - r - 1, y - r - 1, r * 2 + 3, r * 2 + 3); c.fillStyle = j % 2 ? '#a08a6e' : '#c2ae8e'; c.fillRect(x - r, y - r, r * 2, r * 2); } edge(INK, 1.4);
  } else if (k === 'volcano') {
    wash('#5a5450', 0.58 * soft); edge('#c4441c', 2); if (mid) { const q = Math.max(9, Math.min(32, u * 2)); for (let i = 0; i < 6; i++) { const a = (t * 0.14 + i / 6) % 1; c.globalAlpha = (1 - a) * 0.9; cloud(c, mid.x + a * q * 2.6, mid.y - q * (1 + a * 3.6), q * (0.45 + a * 1.1), i % 2 ? '#6f6863' : '#8c847d'); } c.globalAlpha = 1; for (const [m, col] of [[1.12, INK], [1, '#6b5346']] as const) { c.beginPath(); c.moveTo(mid.x - q * 1.2 * m, mid.y + q * 0.6 * m); c.lineTo(mid.x - q * 0.34 * m, mid.y - q * 0.8 * m); c.lineTo(mid.x + q * 0.34 * m, mid.y - q * 0.8 * m); c.lineTo(mid.x + q * 1.2 * m, mid.y + q * 0.6 * m); c.closePath(); c.fillStyle = col; c.fill(); } c.fillStyle = Math.sin(t * 4) > 0 ? '#e8702a' : '#d4541e'; c.beginPath(); c.moveTo(mid.x - q * 0.34, mid.y - q * 0.8); c.lineTo(mid.x + q * 0.34, mid.y - q * 0.8); c.lineTo(mid.x + q * 0.16, mid.y - q * 0.1); c.lineTo(mid.x - q * 0.05, mid.y + q * 0.3); c.closePath(); c.fill(); }
  } else if (k === 'fever') {
    wash('#8f9a45', 0.34 * soft); for (const q of s.zones) for (let i = 0; i < 3; i++) { const a = (t * 0.22 + i / 3) % 1; c.globalAlpha = (1 - a) * 0.75; c.strokeStyle = '#4f5a1e'; c.lineWidth = 2; c.beginPath(); c.arc(q.x, q.y, Math.max(8, q.r) * (0.3 + a), 0, 7); c.stroke(); } c.globalAlpha = 1; edge('#4f5a1e', 1.2);
  }
}
const WHOLE: ReadonlySet<DisasterKind> = new Set(['drought', 'blizzard']);
function look(d: Disaster): Seen | null {
  const w = useWorldStore.getState().provinces, c = w.get(d.pid)?.centroid; if (!c) return null; const mid = at(c); let path = ''; const zones: Seen['zones'] = [], box: Seen['box'] = [1e9, 1e9, -1e9, -1e9];
  if (d.struck && d.kind !== 'storm') for (const [i, pid] of landsOf(d).entries()) for (const x of zonesOf(pid)) { if (!WHOLE.has(d.kind) && (i || !d.zones.includes(x.id))) continue; path += zonePath(x.id); const q = at(x.c), e = q && at([x.c[0] + x.r, x.c[1]]); if (q && e) { const r = Math.hypot(e.x - q.x, e.y - q.y); if (d.zones.includes(x.id)) zones.push({ x: q.x, y: q.y, r }); box[0] = Math.min(box[0], q.x - r * 2.4); box[1] = Math.min(box[1], q.y - r * 2.4); box[2] = Math.max(box[2], q.x + r * 2.4); box[3] = Math.max(box[3], q.y + r * 2.4); } }
  return { d, area: path ? new Path2D(path) : null, box, mid: zones.length && !WHOLE.has(d.kind) ? { x: zones.reduce((t, q) => t + q.x, 0) / zones.length, y: zones.reduce((t, q) => t + q.y, 0) / zones.length } : mid, zones };
}

export function DisasterLayer() {
  const el = useRef<HTMLCanvasElement>(null), some = useDisasters((s) => s.list.some((d) => !d.over));
  useEffect(() => {
    const cv = el.current, c = cv?.getContext('2d'); if (!some || !cv || !c) return;
    let raf = 0, last = 0, sig = '', seen: Seen[] = [], u = 1, blank = true; const calm = still();
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame); if (document.hidden) return;
      const list = useDisasters.getState().list.filter((d) => !d.over), alt = mapControl.altitude(), a = at([0, 0]), firsts = list.map((d) => { const p = useWorldStore.getState().provinces.get(d.pid)?.centroid, q = p && at(p); return q ? `${d.id}${q.x.toFixed(1)},${q.y.toFixed(1)}` : ''; }).join(), now = `${alt.toFixed(5)}|${a?.x.toFixed(1)}|${firsts}|${cv.clientWidth}x${cv.clientHeight}`, moved = now !== sig;
      if (!moved && (calm || ms - last < 41)) return; last = ms; const W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (moved) { sig = now; seen = list.map(look).filter((x): x is Seen => !!x); const p = seen[0]?.d.pid, q = p !== undefined ? useWorldStore.getState().provinces.get(p)?.centroid : null, m = q && at(q), n = q && at([q[0] + 0.01, q[1]]); if (m && n) u = Math.hypot(n.x - m.x, n.y - m.y); }
      const near = Math.max(0, Math.min(1, (DRAWINGS.zones - alt) / DRAWINGS.zones)), t = calm ? 0.4 : ms / 1000, hours = useSimStore.getState().gameHours; if (!blank) c.clearRect(0, 0, W, H); blank = true;
      for (const s of seen) {
        const { d } = s; if (d.kind !== 'storm') { if (!d.struck || (s.box[2] < 0 && s.box[0] < 0) || s.box[0] > W || s.box[1] > H || s.box[3] < 0) continue; blank = false; draw(c, s, t, u, near); continue; }
        // a storm travels: from the sea to the coast before it strikes, then inland from place to place, and dies out
        const w = useWorldStore.getState().provinces, way = [d.sea, ...landsOf(d).map((p) => w.get(p)?.centroid)].filter(Boolean) as number[][], f = d.struck ? 1 + Math.min(1, Math.max(0, (hours - d.from) / Math.max(1, d.until - d.from))) * Math.max(0, way.length - 2) : Math.max(0, Math.min(1, 1 - (d.from - hours) / 168)) * (d.sea ? 0.8 : 0), i = Math.min(way.length - 1, Math.floor(f)), j = Math.min(way.length - 1, i + 1), g = f - i, q = at([way[i][0] + (way[j][0] - way[i][0]) * g, way[i][1] + (way[j][1] - way[i][1]) * g]);
        if (!q) continue; const fade = d.struck ? 1 - 0.45 * Math.min(1, (hours - d.from) / Math.max(1, d.until - d.from)) : 1, r = Math.max(16, u * (d.big ? 4.6 : 3.4)) * fade; if (q.x < -r || q.y < -r || q.x > W + r || q.y > H + r) continue; blank = false; c.save(); c.globalAlpha = 1; swirl(c, q.x, q.y, r, t); c.restore();
      }
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); c.clearRect(0, 0, cv.width, cv.height); };
  }, [some]);
  return some ? <canvas ref={el} aria-hidden data-testid="disasters" className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} /> : null;
}
