/**
 * A person of the game (CharacterRenderer) as a relief of paper: every flat shape becomes a sheet with a thickness, laid over the ones below
 * it and bent over the form of a head, a chest, an arm, so that the one light of the map falls on it. The figure breathes, looks about and blinks.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import * as THREE from 'three';
import { CharacterRenderer } from './Figure';
import type { ExpressionId, Personality, PoseId } from '@/features/theatre/types';
import { COMMON, type Shared } from '@/features/living/glsl';
import { lin } from '@/features/living/look';

/** Where the portrait stands: far off the map, turned so that the sun of the map comes from the upper left. */
export const PORTRAIT = { x: 2000, z: 0, yaw: -1.4, size: 0.026 };
type P2 = [number, number];
type Part = 'neck' | 'torso' | 'head' | 'arm' | 'prop' | 'hand';
interface Sheet { pts: P2[]; colour: THREE.Color; part: Part; blink: number; metal: boolean; skin: boolean; lift: number; /** Thickness: small sheets are thin. */ th: number }
const CELL = 5;
const area = (l: P2[]) => { let a = 0; l.forEach((p, i) => { const q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; }); return Math.abs(a) / 2; };
/** Scissors go round a blunt corner and turn at a sharp one. */
const soften = (l: P2[]): P2[] => l.length > 13 || area(l) < 60 ? l : l.flatMap((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]), cos = (u[0] * v[0] + u[1] * v[1]) / (lu * lv || 1); if (cos > -0.30 || lu < 3 || lv < 3) return [p]; const k = Math.min(lu, lv) * 0.46, A = [p[0] + (u[0] / lu) * k, p[1] + (u[1] / lu) * k], B = [p[0] + (v[0] / lv) * k, p[1] + (v[1] / lv) * k]; return [0, 0.25, 0.5, 0.75, 1].map((t) => [A[0] * (1 - t) ** 2 + p[0] * 2 * t * (1 - t) + B[0] * t * t, A[1] * (1 - t) ** 2 + p[1] * 2 * t * (1 - t) + B[1] * t * t] as P2); });

const inside = (l: P2[], x: number, y: number) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [d, e] = l[j]; if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
/** Cut a shape with a convex one. */
const cut = (l: P2[], by: P2[]) => { let area = 0; by.forEach((a, i) => { const b = by[(i + 1) % by.length]; area += a[0] * b[1] - b[0] * a[1]; }); const s = Math.sign(area) || 1; let out = l; by.forEach((a, i) => { const b = by[(i + 1) % by.length], side = (p: P2) => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), src = out; out = []; src.forEach((p, k) => { const q = src[(k + 1) % src.length], u = side(p), v = side(q); if (u >= 0) out.push(p); if (u >= 0 !== v >= 0) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); }); return out; };

/** Draw the figure the way the game does, out of sight, and read its shapes back. */
function read(person: Personality, pose: PoseId, expression?: ExpressionId): Sheet[] {
  const box = document.createElement('div'); Object.assign(box.style, { position: 'fixed', left: '0', top: '0', width: '480px', height: '480px', opacity: '0', pointerEvents: 'none' }); document.body.append(box); const root = createRoot(box); flushSync(() => root.render(createElement(CharacterRenderer, { person, pose, expression, style: { width: 480, height: 480, animation: 'none' } })));
  box.querySelectorAll<SVGElement>('*').forEach((e) => { e.style.animation = 'none'; }); const svg = box.querySelector('svg')!, body = svg.querySelector('.pt-body')!, kids = [...body.children], out: Sheet[] = [], head = svg.querySelector('.pt-head'), skin: THREE.Color[] = []; let limbs = 0; const parts = new Map<Element, Part>();
  kids.forEach((k, i) => { const after = head ? kids.indexOf(head) : 3; parts.set(k, i < 2 ? 'neck' : i < after ? 'torso' : k === head ? 'head' : limbs++ < 2 ? 'arm' : i >= kids.length - 2 ? 'hand' : 'prop'); });
  const all = [...svg.querySelectorAll<SVGGeometryElement>('polygon,rect,path')].filter((e) => !e.closest('clipPath')); skin.push(lin(all[0].getAttribute('fill')!), lin(all[1].getAttribute('fill')!)); const like = (c: THREE.Color) => skin.some((s) => Math.hypot(s.r - c.r, s.g - c.g, s.b - c.b) < 0.02);
  const near = (e: Element, name: string): string | null => { for (let n: Element | null = e; n && n !== svg; n = n.parentElement) { const v = n.getAttribute(name); if (v) return v; } return null; };
  for (const e of all) {
    const top = kids.find((k) => k.contains(e))!, part = parts.get(top)!, m = e.getCTM()!, map = (x: number, y: number): P2 => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x - 40, p.y]; }, fill = near(e, 'fill') ?? '#000', stroke = near(e, 'stroke'), op = Number(near(e, 'opacity') ?? 1); if (fill === '#000') continue;
    let rings: P2[][] = []; if (e instanceof SVGRectElement) { const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(e.getAttribute(k))); rings = [[map(x, y), map(x + w, y), map(x + w, y + h), map(x, y + h)]]; } else if (e instanceof SVGPolygonElement) rings = [[...e.points].map((p) => map(p.x, p.y))]; else rings = (e.getAttribute('d') ?? '').split('M').filter(Boolean).map((s) => [...s.matchAll(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map((q) => map(Number(q[1]), Number(q[2]))));
    const add = (raw: P2[], hex: string) => { const pts = soften(raw), colour = lin(hex), size = area(pts), th = part === 'head' ? (size < 90 ? 0.45 : size < 420 ? 0.8 : size < 1500 ? 1.3 : 2.2) : size < 300 ? 1.2 : 2.3; { const g = colour.r * 0.3 + colour.g * 0.59 + colour.b * 0.11; colour.lerp(new THREE.Color(g, g, g), like(lin(hex)) || part === 'head' ? 0.16 : 0.24); } if (op < 1) colour.lerp(skin[0], 1 - op); const blink = e.closest('.pt-blink') ? 152 : 0, hsl = { h: 0, s: 0, l: 0 }; colour.getHSL(hsl); out.push({ pts, colour, part, blink, metal: hsl.h > 0.09 && hsl.h < 0.15 && hsl.s > 0.45 && hsl.l > 0.25 && !like(colour) && part !== 'prop', skin: like(colour) || part === 'head' && colour.r > colour.b * 1.35 && size < 3000 && !lin('#d8ac48').equals(colour), lift: 0, th }); };
    if (fill !== 'none') { const clip = e.closest('[clip-path]'), id = clip?.getAttribute('clip-path')?.match(/#([^)]+)/)?.[1], by = id ? document.getElementById(id)?.querySelector('polygon') : null; for (const r of rings) { let p = r; if (by) p = cut(r, [...by.points].map((q) => map(q.x, q.y))); if (p.length > 2) add(p, fill); } }
    if (stroke && stroke !== 'none') { const w = Number(near(e, 'stroke-width') ?? 1) / 2; for (const r of rings) { const l = e instanceof SVGPolygonElement ? [...r, r[0]] : r; for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = ((b[0] - a[0]) / d) * w, y = ((b[1] - a[1]) / d) * w; add([[a[0] - y - x * 0.6, a[1] + x - y * 0.6], [b[0] - y + x * 0.6, b[1] + x + y * 0.6], [b[0] + y + x * 0.6, b[1] - x + y * 0.6], [a[0] + y - x * 0.6, a[1] - x - y * 0.6]], stroke); } } }
  }
  root.unmount(); box.remove();
  // every sheet lies on the highest one below it
  out.forEach((s, i) => { let h = 0; const at: P2[] = [...s.pts, [s.pts.reduce((a, p) => a + p[0], 0) / s.pts.length, s.pts.reduce((a, p) => a + p[1], 0) / s.pts.length]]; for (let j = 0; j < i; j++) { const o = out[j]; if (o.part !== s.part) continue; if (at.some(([x, y]) => inside(o.pts, x, y)) || o.pts.some(([x, y]) => inside(s.pts, x, y))) h = Math.max(h, o.lift + o.th * 1.08); } s.lift = Math.min(h, 22); }); return out;
}

/** The form the sheets are bent over, in the units of the drawing. */
const hill = (x: number, y: number, cx: number, cy: number, w: number, h: number) => Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2)), dome = (u: number) => Math.sqrt(Math.max(0, 1 - u));
const chest = (x: number, y: number) => 50 * dome(((x - 200) / 172) ** 2) * (0.35 + 0.65 * THREE.MathUtils.smoothstep(y, 250, 350)) + 5 * (hill(x, y, 150, 350, 45, 50) + hill(x, y, 250, 350, 45, 50));
const FORM: Record<Part, (x: number, y: number) => number> = {
  neck: (x, y) => 6 + 24 * dome(((x - 200) / 40) ** 2) - 10 * THREE.MathUtils.smoothstep(y, 200, 262) * 0, torso: chest,
  head: (x, y) => { const up = THREE.MathUtils.smoothstep(158 - y, 0, 70), face = 72 * dome(((x - 200) / (98 + 46 * up)) ** 2 + ((y - 158) / (y < 158 ? 215 : 128)) ** 2); return 8 + face + 13 * hill(x, y, 201, 184, 9, 19) + 7 * hill(x, y, 201, 160, 6, 26) + 5 * hill(x, y, 200, 214, 26, 15) + 6 * hill(x, y, 200, 246, 18, 13) + 5 * (hill(x, y, 158, 180, 17, 14) + hill(x, y, 242, 180, 17, 14)) - 7 * (hill(x, y, 176, 153, 16, 8) + hill(x, y, 224, 153, 16, 8)) + 5 * hill(x, y, 200, 131, 46, 8); },
  arm: (x, y) => 20 + chest(x, y) * 0.95, prop: (x, y) => 40 + chest(x, y) * 0.7, hand: (x, y) => 46 + chest(x, y) * 0.8,
};

export function makePerson(shared: Shared, person: Personality, pose: PoseId, expression?: ExpressionId) {
  const pos: number[] = [], slope: number[] = [], col: number[] = [], info: number[] = [], extra: number[] = [];
  read(person, pose, expression).forEach((s, n) => {
    const f = FORM[s.part], xs = s.pts.map((p) => p[0]), ys = s.pts.map((p) => p[1]), z0 = s.lift, THICK = s.th, e = 1.5, part = s.part === 'head' ? 1 : s.part === 'arm' || s.part === 'hand' || s.part === 'prop' ? 2 : 0, id = (n * 0.37) % 1;
    const v = (x: number, y: number, z: number, wall: P2 | null) => { pos.push(x, y, z0 + z); slope.push((f(x + e, y) - f(x - e, y)) / (2 * e), (f(x, y + e) - f(x, y - e)) / (2 * e), f(x, y)); col.push(s.colour.r, s.colour.g, s.colour.b, s.metal ? 1 : s.skin ? 2 : 0); info.push(part, s.blink, id, wall ? 1 : 0); extra.push(wall?.[0] ?? 0, wall?.[1] ?? 0); };
    for (let gx = Math.floor(Math.min(...xs) / CELL) * CELL; gx < Math.max(...xs); gx += CELL) for (let gy = Math.floor(Math.min(...ys) / CELL) * CELL; gy < Math.max(...ys); gy += CELL) { const p = cut(s.pts, [[gx, gy], [gx + CELL, gy], [gx + CELL, gy + CELL], [gx, gy + CELL]]); if (p.length < 3) continue; const q = p.map(([x, y]) => new THREE.Vector2(x, y)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(q, [])) for (const i of [a, b, c]) v(p[i][0], p[i][1], THICK, null); }
    s.pts.forEach((a, i) => { const b = s.pts[(i + 1) % s.pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(l / CELL)); if (l < 0.01) return; let w: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; if (inside(s.pts, (a[0] + b[0]) / 2 + w[0] * 0.4, (a[1] + b[1]) / 2 + w[1] * 0.4)) w = [-w[0], -w[1]]; for (let j = 0; j < k; j++) { const p = a.map((o, d) => o + ((b[d] - o) * j) / k) as P2, q = a.map((o, d) => o + ((b[d] - o) * (j + 1)) / k) as P2; v(...p, THICK, w); v(...q, THICK, w); v(...q, 0, w); v(...p, THICK, w); v(...q, 0, w); v(...p, 0, w); } });
  });
  // what stands round it: a wall of card, a panel, a strip, and the desk
  const flat = (x0: number, y0: number, x1: number, y1: number, z: number, deep: number, hex: string) => { const c = lin(hex), quad = (l: [number, number, number][], w: P2 | null) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...l[i]); slope.push(0, 0, 0); col.push(c.r, c.g, c.b, 0); info.push(3, 0, 0.11 + z * 0.013, w ? 1 : 0); extra.push(w?.[0] ?? 0, w?.[1] ?? 0); } }; quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], null); quad([[x0, y0, z], [x1, y0, z], [x1, y0, z - deep], [x0, y0, z - deep]], [0, -1]); quad([[x0, y1, z], [x1, y1, z], [x1, y1, z - deep], [x0, y1, z - deep]], [0, 1]); quad([[x0, y0, z], [x0, y1, z], [x0, y1, z - deep], [x0, y0, z - deep]], [-1, 0]); quad([[x1, y0, z], [x1, y1, z], [x1, y1, z - deep], [x1, y0, z - deep]], [1, 0]); };
  flat(-900, -600, 1300, 900, -60, 4, '#b9ad92'); flat(20, 18, 380, 900, -44, 12, '#5d6a63'); flat(36, 34, 364, 900, -36, 6, '#7d877a'); flat(-900, 300, 20, 312, -52, 6, '#c08f3c'); flat(380, 300, 1300, 312, -52, 6, '#c08f3c'); flat(-900, 462, 1300, 900, 92, 120, '#6a4e38');
  const g = new THREE.BufferGeometry(), at = (k: string, l: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(l, n)); at('position', pos, 3); at('aSlope', slope, 3); at('aCol', col, 4); at('aInfo', info, 4); at('aWall', extra, 2);
  const VERT = /* glsl */ `attribute vec3 aSlope; attribute vec4 aCol, aInfo; attribute vec2 aWall; uniform float uForm, uTime, uMotion; varying vec3 vP, vN; varying vec2 vQ; varying vec4 vCol; varying vec4 vI;
    void place(){ vec3 p=position; vec2 sl=aSlope.xy*uForm; p.z+=aSlope.z*uForm*step(aInfo.x,2.5); float t=uTime*uMotion; if(aInfo.y>0.5){ float b=mod(t+0.7,4.1); float k=smoothstep(0.0,0.07,b)*smoothstep(0.24,0.12,b); p.y=mix(p.y,aInfo.y+3.0,k*0.92); }
      vec3 n=aInfo.w>0.5?vec3(aWall.x,aWall.y,0.0):normalize(vec3(-sl,1.0)); float br=sin(t*1.35);
      if(aInfo.x<0.5||(aInfo.x>1.5&&aInfo.x<2.5)){ float w=smoothstep(480.0,280.0,p.y); p.y-=br*1.5*w; p.z+=br*1.6*w; }
      if(aInfo.x>0.5&&aInfo.x<1.5){ float yaw=0.13*sin(t*0.47)+0.07*sin(t*1.13+1.0), nod=0.035*sin(t*0.71+2.0); p-=vec3(200.0,252.0,18.0); float c=cos(yaw), s=sin(yaw); p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); c=cos(nod); s=sin(nod); p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c); n=vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c); p+=vec3(200.0,252.0-br*1.5,18.0); }
      vec3 q=vec3(p.x-200.0,470.0-p.y,p.z)*${PORTRAIT.size}; n.y=-n.y; float a=${PORTRAIT.yaw.toFixed(3)}, C=cos(a), S=sin(a); vP=vec3(q.x*C+q.z*S+${PORTRAIT.x.toFixed(1)},q.y,-q.x*S+q.z*C+${PORTRAIT.z.toFixed(1)}); vN=vec3(n.x*C+n.z*S,n.y,-n.x*S+n.z*C); vQ=position.xy; vCol=aCol; vI=aInfo; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`;
  const uniforms = { ...shared, uForm: { value: 1 } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms, vertexShader: `${VERT} void main(){ place(); }`, fragmentShader: /* glsl */ `${COMMON} layout(location=0) out vec4 oCol; layout(location=1) out vec4 oNor; varying vec3 vP,vN; varying vec2 vQ; varying vec4 vCol,vI;
    void main(){ vec3 N=normalize(vN), c=vCol.rgb; float px=length(fwidth(vQ)), wall=step(0.5,vI.w), m=vCol.a; bool metal=m>0.5&&m<1.5, skin=m>1.5; vec4 S=sheet(vQ*0.0085+vI.z*7.0,px*0.0085); vec3 T=normalize(cross(vec3(0,1,0),N)+1e-4), B=cross(N,T);
      float fine=1.0-smoothstep(0.35,1.1,px); c*=1.0+S.r*uGrain*(skin?0.10:0.17); c*=1.0+S.a*0.05*uGrain; c=mix(c,vec3(dot(c,vec3(0.3,0.59,0.11))),skin?0.10:0.20); vec2 sl=S.gb*uRelief*(skin?0.30:0.5);
      if(!skin&&!metal&&wall<0.5&&vI.x<2.5){ float w1=sin(vQ.x*2.6+vQ.y*2.6), w2=sin(vQ.x*2.6-vQ.y*2.6); c*=1.0+(w1*w2)*0.07*uDetail*fine; sl+=vec2(w1,w2)*0.07*uDetail*fine; c*=mix(1.0,0.86+0.28*fbm(vQ*0.035+vI.z*9.0),uDetail*0.6); }
      if(skin){ c*=mix(vec3(1.0),vec3(1.05,0.985,0.96)*(0.93+0.14*fbm(vQ*0.09)),uDetail); }
      c=mix(c,c*1.22+0.05,wall*uCut*0.9); N=normalize(N+T*sl.x+B*sl.y); float s=sunlight(vP,normalize(vN)); float wrap=skin?0.10*uDetail:0.0; vec3 o=lit(c,N,vP,metal?0.3:skin?0.62:0.88,metal?0.85:0.0,s); o+=c*vec3(1.0,0.45,0.30)*uSunCol*wrap*(1.0-s*clamp(dot(N,uSun),0.0,1.0))*0.5;
      oCol=vec4(o,1.0); oNor=vec4(normalize((viewMatrix*vec4(N,0.0)).xyz)*0.5+0.5,0.62+0.36*vI.z); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.shadow = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms, vertexShader: `${VERT} varying float vZ; void main(){ place(); vZ=gl_Position.z*0.5+0.5; }`, fragmentShader: 'precision highp float; layout(location=0) out vec4 o; varying float vZ; void main(){ o=vec4(vZ,0,0,1); }' });
  return { mesh, set: (form: number) => { uniforms.uForm.value = form; } };
}
