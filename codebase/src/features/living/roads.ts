/**
 * Roads and railways: a thin layer tied to the zones, along their borders or straight through, that uses up none of them. Ways that share a
 * stretch become one; where three or more roads meet a junction is made; where a road meets rails, a level crossing; over water, a bridge.
 */
import * as THREE from 'three';
import { COMMON, type Shared } from './glsl';
import { groundY, NET, zoneAt, type XZ } from './land';
import { WATER_Y } from './look';

/** 'dirt': not finished yet. */
export type WayKind = 'road' | 'rail' | 'canal' | 'dirt';
export interface Way { kind: WayKind; pts: XZ[]; /** A highway. */ wide?: boolean }
const key = (p: XZ) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`, dist = (a: XZ, b: XZ) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nearest = (p: XZ) => { let b = 0; NET.pts.forEach((q, i) => { if (dist(q as XZ, p) < dist(NET.pts[b] as XZ, p)) b = i; }); return b; };
let links = new Map<number, [number, number][]>(), linked: unknown = null;
/** Which corner leads to which, for the piece of land in use. Going over water, or up a step, counts as a longer way. */
const link = () => { if (linked === NET) return; linked = NET; links = new Map(); for (const [a, b, wet] of NET.ways) { const p = NET.pts[a] as XZ, q = NET.pts[b] as XZ, l = dist(p, q) * (wet ? 40 : 1) + Math.abs(groundY(...p) - groundY(...q)) * 9; (links.get(a) ?? links.set(a, []).get(a)!).push([b, l]); (links.get(b) ?? links.set(b, []).get(b)!).push([a, l]); } };
/** The shortest way along zone borders, by way of every point given. `raw` points are taken as they are (through a zone, or over the river). */
export function along(...stops: (XZ | { raw: XZ })[]): XZ[] {
  link(); const out: XZ[] = [], add = (p: XZ) => { if (!out.length || dist(out[out.length - 1], p) > 0.3) out.push(p); }; let last: number | null = null;
  for (const s of stops) { if ('raw' in s) { add(s.raw); last = null; continue; } const to = nearest(s); if (last === null) { add(NET.pts[to] as XZ); last = to; continue; }
    const far = new Map<number, number>([[last, 0]]), from = new Map<number, number>(), open = new Set([last]); while (open.size) { let n = -1; for (const o of open) if (n < 0 || far.get(o)! < far.get(n)!) n = o; open.delete(n); if (n === to) break; for (const [m, l] of links.get(n) ?? []) { const d = far.get(n)! + l; if (d < (far.get(m) ?? 1e9)) { far.set(m, d); from.set(m, n); open.add(m); } } }
    const back: number[] = []; for (let n: number | undefined = to; n !== undefined; n = from.get(n)) back.push(n); back.reverse().forEach((n) => add(NET.pts[n] as XZ)); last = to; }
  return out;
}
/** A line with its corners made round enough to drive, as points a fixed step apart. */
function bend(p: XZ[], r: number, step = 0.35): XZ[] {
  const l: XZ[] = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1], b = p[i], c = p[i + 1], u = dist(a, b), v = dist(b, c), k = Math.min(r, u * 0.48, v * 0.48), s: XZ = [b[0] + ((a[0] - b[0]) * k) / u, b[1] + ((a[1] - b[1]) * k) / u], e: XZ = [b[0] + ((c[0] - b[0]) * k) / v, b[1] + ((c[1] - b[1]) * k) / v]; for (let j = 0; j <= 10; j++) { const t = j / 10, q = 1 - t; l.push([q * q * s[0] + 2 * q * t * b[0] + t * t * e[0], q * q * s[1] + 2 * q * t * b[1] + t * t * e[1]]); } } l.push(p[p.length - 1]);
  const out: XZ[] = [l[0]]; let left = step; for (let i = 1; i < l.length; i++) { let a = l[i - 1]; const b = l[i]; let d = dist(a, b); while (d >= left) { a = [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d]; out.push(a); d -= left; left = step; } left -= d; } if (dist(out[out.length - 1], p[p.length - 1]) > 0.05) out.push(p[p.length - 1]); return out;
}
export interface Spot { x: number; y: number; z: number; heading: number; pitch: number }
/** A way as something to move along. */
export class Path {
  readonly run: number[] = [0]; readonly length: number;
  constructor(readonly p: XZ[], readonly y: number[]) { for (let i = 1; i < p.length; i++) this.run.push(this.run[i - 1] + dist(p[i - 1], p[i])); this.length = this.run[this.run.length - 1]; }
  at(d: number, side = 0): Spot {
    const s = Math.max(0, Math.min(this.length - 1e-3, d)); let lo = 0, hi = this.run.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.run[m] <= s) lo = m; else hi = m; }
    const k = (s - this.run[lo]) / (this.run[hi] - this.run[lo] || 1), a = this.p[lo], b = this.p[hi], h0 = this.dir(lo), h1 = this.dir(hi); let dh = h1 - h0; if (dh > Math.PI) dh -= Math.PI * 2; if (dh < -Math.PI) dh += Math.PI * 2; const heading = h0 + dh * k, i0 = Math.max(0, lo - 2), i1 = Math.min(this.y.length - 1, hi + 2);
    return { x: a[0] + (b[0] - a[0]) * k + Math.cos(heading) * side, z: a[1] + (b[1] - a[1]) * k + Math.sin(heading) * side, y: this.y[lo] + (this.y[hi] - this.y[lo]) * k, heading, pitch: Math.atan2(this.y[i1] - this.y[i0], this.run[i1] - this.run[i0] || 1) };
  }
  private dir(i: number) { const a = this.p[Math.max(0, i - 1)], b = this.p[Math.min(this.p.length - 1, i + 1)]; return Math.atan2(b[0] - a[0], -(b[1] - a[1])); }
  /** The distance along it nearest to a point. */
  near(q: XZ) { let b = 0; this.p.forEach((p, i) => { if (dist(p, q) < dist(this.p[b], q)) b = i; }); return this.run[b]; }
}
export interface Placed { x: number; y: number; z: number; heading: number }
export interface Network { mesh: THREE.Mesh; paths: Path[]; bridges: (Placed & { kind: WayKind; pitch: number })[]; crossings: Placed[]; junctions: (Placed & { arms: number })[] }

const LIFT = 0.07, HALF = { road: 0.52, rail: 0.36 }, BROAD = 0.82, TURN = { road: 2.4, rail: 6, canal: 3, dirt: 2.4 };
export function makeRoads(ways: Way[], shared: Shared): Network {
  const pin: { p: XZ; y: number }[] = [], top = (x: number, z: number, r: number) => { let m = -9; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) m = Math.max(m, zoneAt(x + a, z + b)?.y ?? -9); return m; };
  /** The height of a way: over the highest sheet beside it, climbing gently, level over water. */
  const heights = (p: XZ[]) => { let y = p.map(([x, z]) => top(x, z, 0.75)); for (let i = 0; i < y.length; i++) if (y[i] < -5) { let a = i, b = i; while (a > 0 && y[a] < -5) a--; while (b < y.length - 1 && y[b] < -5) b++; y[i] = Math.max(y[a], y[b], 0); } const wet = p.map(([x, z]) => !zoneAt(x, z)); y = y.map((_, i) => Math.max(...y.slice(Math.max(0, i - 5), i + 6))); wet.forEach((w, i) => { if (w) for (let j = Math.max(0, i - 7); j < Math.min(y.length, i + 8); j++) y[j] = Math.max(y[j], y[i]); }); for (let n = 0; n < 5; n++) y = y.map((_, i) => { const s = y.slice(Math.max(0, i - 4), i + 5); return s.reduce((a, b) => a + b, 0) / s.length; }); return y.map((v, i) => { for (const q of pin) { const d = dist(q.p, p[i]); if (d < 5) { const k = d < 1.2 ? 1 : 1 - (d - 1.2) / 3.8; v += (q.y - v) * k * k * (3 - 2 * k); } } return v + LIFT; }); };
  // one net for each kind: shared stretches once, parted where three or more meet
  const net = (kind: WayKind) => { const at = new Map<string, XZ>(), near = new Map<string, Set<string>>(); for (const w of ways) if (w.kind === kind) w.pts.forEach((p, i) => { const k = key(p); at.set(k, p); if (!near.has(k)) near.set(k, new Set()); if (i) { const b = key(w.pts[i - 1]); if (b !== k) { near.get(k)!.add(b); near.get(b)!.add(k); } } }); const chains: XZ[][] = [], used = new Set<string>(), node = (k: string) => near.get(k)!.size !== 2; for (const k of near.keys()) if (node(k)) for (const n of near.get(k)!) { if (used.has(`${k}|${n}`)) continue; const c = [k, n]; while (!node(c[c.length - 1])) { const a = c[c.length - 1], q = [...near.get(a)!].find((m) => m !== c[c.length - 2])!; c.push(q); } for (let i = 1; i < c.length; i++) { used.add(`${c[i - 1]}|${c[i]}`); used.add(`${c[i]}|${c[i - 1]}`); } chains.push(c.map((m) => at.get(m)!)); } return { chains, nodes: [...near].filter(([, s]) => s.size > 2).map(([k]) => at.get(k)!) }; };
  const road = net('road'), rail = net('rail'); for (const n of road.nodes) pin.push({ p: n, y: Math.max(0, top(n[0], n[1], 1)) }); for (const n of rail.nodes) pin.push({ p: n, y: Math.max(0, top(n[0], n[1], 1)) });
  const lines = { road: road.chains.map((c) => bend(c, TURN.road)), rail: rail.chains.map((c) => bend(c, TURN.rail)) }, crossings: Placed[] = [];
  // a stretch is a highway where every way over it is one
  const big = new Set<string>(); for (const w of ways) if (w.wide) for (let i = 1; i < w.pts.length; i++) big.add([key(w.pts[i - 1]), key(w.pts[i])].sort().join()); const halves = road.chains.map((c) => (big.size && c.slice(1).every((p, i) => big.has([key(c[i]), key(p)].sort().join())) ? BROAD : HALF.road));
  for (const a of lines.road) for (const b of lines.rail) for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) { const p = a[i - 1], q = a[i], r = b[j - 1], s = b[j]; if (Math.abs(p[0] - r[0]) > 1 || Math.abs(p[1] - r[1]) > 1) continue; const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]); if (Math.abs(d) < 1e-6) continue; const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d, u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d; if (t < 0 || t >= 1 || u < 0 || u >= 1) continue; const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, y = Math.max(0, top(x, z, 1)); pin.push({ p: [x, z], y }); crossings.push({ x, y: y + LIFT, z, heading: Math.atan2(q[0] - p[0], -(q[1] - p[1])) }); }

  const pos: number[] = [], nor: number[] = [], uv: number[] = [], info: number[] = [], idx: number[] = [], bridges: Network['bridges'] = [];
  const strip = (path: Path, prof: [number, number][], kind: number, ends: [boolean, boolean], half: number) => { const rows = path.p.length, cols = (prof.length - 1) * 2, o = pos.length / 3; for (let i = 0; i < rows; i++) { const s = path.at(path.run[i]), nx = Math.cos(s.heading), nz = Math.sin(s.heading), spot: XZ = [path.p[i][0], path.p[i][1]], j = Math.min(ends[0] ? path.run[i] : 99, ends[1] ? path.length - path.run[i] : 99), c = Math.min(99, ...crossings.map((q) => dist([q.x, q.z], spot))); for (let k = 0; k < prof.length - 1; k++) { const a = prof[k], b = prof[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ax = -(b[1] - a[1]) / l, up = (b[0] - a[0]) / l; for (const q of [a, b]) { pos.push(s.x + nx * q[0], s.y + q[1], s.z + nz * q[0]); nor.push(nx * ax, up, nz * ax); uv.push(q[0], path.run[i]); info.push(kind, j, c, half); } } if (i) for (let k = 0; k < cols; k += 2) { const a = o + (i - 1) * cols + k, b = o + i * cols + k; idx.push(a, a + 1, b, a + 1, b + 1, b); } } };
  const span = (path: Path, kind: WayKind) => { for (let i = 1; i < path.p.length; i++) if (!zoneAt(...path.p[i])) { let j = i; while (j < path.p.length - 1 && !zoneAt(...path.p[j])) j++; const m = path.at((path.run[i] + path.run[j]) / 2); if (m.y > WATER_Y && j - i > 2) bridges.push({ x: m.x, y: m.y, z: m.z, heading: m.heading, pitch: m.pitch, kind }); i = j + 3; } };
  const isNode = (l: XZ[], p: XZ) => l.some((n) => dist(n, p) < 0.2);
  for (const [n, l] of lines.road.entries()) { const w = halves[n], p = new Path(l, heights(l)), c = road.chains[n]; strip(p, [[-w - 0.55, -0.85], [-w - 0.13, -0.045], [-w, 0], [w, 0], [w + 0.13, -0.045], [w + 0.55, -0.85]], 0, [isNode(road.nodes, c[0]), isNode(road.nodes, c[c.length - 1])], w); span(p, 'road'); }
  for (const l of lines.rail) { const w = HALF.rail, p = new Path(l, heights(l)); strip(p, [[-w - 0.55, -0.85], [-w - 0.1, -0.09], [-w + 0.05, 0.012], [w - 0.05, 0.012], [w + 0.1, -0.09], [w + 0.55, -0.85]], 1, [false, false], w); for (const s of [-0.15, 0.15]) strip(p, [[s - 0.022, 0.01], [s - 0.016, 0.075], [s + 0.016, 0.075], [s + 0.022, 0.01]], 2, [false, false], w); span(p, 'rail'); }
  for (const l of net('canal').chains.map((c) => bend(c, TURN.canal))) strip(new Path(l, heights(l)), [[-1.15, -0.85], [-0.92, 0.12], [-0.72, 0.12], [-0.66, 0.02], [0.66, 0.02], [0.72, 0.12], [0.92, 0.12], [1.15, -0.85]], 4, [false, false], 0.66);
  for (const l of net('dirt').chains.map((c) => bend(c, TURN.dirt))) strip(new Path(l, heights(l)), [[-1.1, -0.85], [-0.6, -0.03], [0.6, -0.03], [1.1, -0.85]], 5, [false, false], 0.6);
  // junctions: the arms flow into one another
  const junctions: Network['junctions'] = road.nodes.map((n) => { const y = pin.find((q) => q.p === n)!.y + LIFT + 0.004, arms: { a: number; l: XZ; r: XZ }[] = [], R = 1.75; for (const [ln, l] of lines.road.entries()) for (const [p, d] of [[l, 1], [[...l].reverse(), 1]] as const) if (d && dist(p[0], n) < 0.25) { let i = 0; while (i < p.length - 2 && dist(p[i], n) < R) i++; const q = p[i], b = p[i + 1], h = Math.atan2(b[0] - q[0], -(b[1] - q[1])), c = Math.cos(h) * halves[ln], s = Math.sin(h) * halves[ln]; arms.push({ a: Math.atan2(q[1] - n[1], q[0] - n[0]), l: [q[0] - c, q[1] - s], r: [q[0] + c, q[1] + s] }); } arms.sort((a, b) => a.a - b.a);
    const ring: XZ[] = []; arms.forEach((a, i) => { const b = arms[(i + 1) % arms.length]; ring.push(a.l, a.r); let gap = b.a - a.a; if (gap <= 0) gap += Math.PI * 2; const mid: XZ = [n[0] + Math.cos(a.a + gap / 2) * 0.5, n[1] + Math.sin(a.a + gap / 2) * 0.5]; for (let j = 1; j < 8; j++) { const t = j / 8, q = 1 - t; ring.push([q * q * a.r[0] + 2 * q * t * mid[0] + t * t * b.l[0], q * q * a.r[1] + 2 * q * t * mid[1] + t * t * b.l[1]]); } });
    const o = pos.length / 3; pos.push(n[0], y, n[1]); nor.push(0, 1, 0); uv.push(0, 0); info.push(3, 0, 99, 0.5); ring.forEach((p) => { pos.push(p[0], y, p[1]); nor.push(0, 1, 0); uv.push(1, 0); info.push(3, 0, 99, 0.5); }); ring.forEach((_, i) => idx.push(o, o + 1 + i, o + 1 + ((i + 1) % ring.length))); return { x: n[0], y, z: n[1], heading: 0, arms: arms.length }; });

  const g = new THREE.BufferGeometry(), f = (n: string, v: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k)); f('position', pos, 3); f('normal', nor, 3); f('aWay', uv, 2); f('aInfo', info, 4); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared }, vertexShader: 'attribute vec2 aWay; attribute vec4 aInfo; varying vec3 vP,vN; varying vec2 vW,vL; varying vec4 vI; void main(){ vP=(modelMatrix*vec4(position,1.0)).xyz; vL=position.xz; vN=mat3(modelMatrix)*normal; vW=aWay; vI=aInfo; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); gl_Position.z-=0.00006*gl_Position.w; }', fragmentShader: /* glsl */ `${COMMON}
    layout(location=0) out vec4 oCol; layout(location=1) out vec4 oNor; varying vec3 vP,vN; varying vec2 vW,vL; varying vec4 vI;
    void main(){ int k=int(vI.x+0.5); vec3 N=normalize(vN), c; if(N.y<0.0) N=-N; float px=length(fwidth(vP.xz)), rough=0.9, metal=0.0, x=abs(vW.x), fine=1.0-smoothstep(0.03,0.14,px); vec4 S=sheet(vL,px); vec2 sl=vec2(0); float seam=noise(vL*1.3);
      vec3 bank=mix(vec3(0.42,0.33,0.215),vec3(0.31,0.245,0.165),uDetail*0.8)*(0.86+0.28*seam);
      if(k==0){ float w=vI.w; vec3 tar=mix(vec3(0.150,0.140,0.128),vec3(0.082,0.079,0.076),uDetail*0.75); tar*=0.9+0.22*noise(vL*4.0); tar=mix(tar,tar*0.72,smoothstep(0.10,0.0,abs(x-w*0.5))*0.6*uDetail); float two=step(0.7,w); float line=1.0-smoothstep(0.018+px*0.5,0.034+px*0.8,x), dash=step(0.42,fract(vW.y/1.5)); float edge=1.0-smoothstep(0.014+px*0.4,0.028+px*0.7,abs(x-w+0.075)); float clear=smoothstep(1.75,1.95,vI.y)*smoothstep(0.75,0.95,vI.z), stop=smoothstep(0.05,0.03,abs(vI.z-0.95))*step(vW.x,0.0)*step(x,w-0.08); vec3 white=vec3(0.80,0.77,0.68); c=mix(tar,white,max(two>0.5?(1.0-smoothstep(0.02+px*0.5,0.036+px*0.8,abs(x-w*0.5)))*dash:line*dash,edge*0.75)*clear*0.85*(1.0-smoothstep(0.10,0.35,px))); c=mix(c,white,stop*0.7); c=mix(c,bank*0.95,two*(1.0-smoothstep(0.05,0.07+px,x))); float off=smoothstep(w-0.01,w+0.03,x); c=mix(c,bank,off); }
      else if(k==1){ float w=vI.w, t=abs(fract(vW.y/0.22)-0.5)*2.0, sleeper=(1.0-smoothstep(0.50,0.60,t))*(1.0-smoothstep(0.265,0.285,x))*fine; vec3 stone=mix(vec3(0.35,0.31,0.26),vec3(0.27,0.25,0.225),uDetail)*(0.72+0.55*hash(floor(vL*22.0))*fine+0.28*(1.0-fine)); c=mix(stone,mix(vec3(0.24,0.165,0.10),vec3(0.32,0.29,0.25),uDetail*0.6)*(0.8+0.4*hash(vec2(floor(vW.y/0.22),1.0))),sleeper); c=mix(c,c*0.6,(1.0-fine)*(1.0-smoothstep(0.24,0.30,x))*0.5); c=mix(c,bank,smoothstep(w-0.02,w+0.12,x)); float plank=1.0-smoothstep(0.50,0.54,vI.z); c=mix(c,vec3(0.21,0.20,0.185),plank*step(x,w)); }
      else if(k==2){ c=vec3(0.36,0.33,0.30); metal=1.0; rough=0.3; }
      else if(k==4){ float in0=1.0-smoothstep(0.62,0.66,x); vec3 stone=vec3(0.50,0.45,0.36)*(0.8+0.3*hash(vec2(floor(vW.y/0.55),step(0.0,vW.x)))*fine); vec3 deep=mix(vec3(0.07,0.165,0.205),vec3(0.115,0.225,0.26),noise(vec2(vW.x*3.0,vW.y*0.8-uRun*0.25))); c=mix(stone,deep,in0); rough=mix(0.9,0.25,in0); c=mix(c,bank,smoothstep(0.93,1.0,x)); }
      else if(k==5){ c=mix(bank*1.12,bank*0.8,smoothstep(0.10,0.0,abs(x-0.27))*0.7)*(0.8+0.4*noise(vL*3.0)); }
      else { c=mix(vec3(0.150,0.140,0.128),vec3(0.082,0.079,0.076),uDetail*0.75)*(0.9+0.22*noise(vL*4.0)); }
      c*=1.0+S.r*uGrain*0.14; N=normalize(N+vec3(S.g,0,S.b)*uRelief*0.35); float s=sunlight(vP,normalize(vN)); oCol=vec4(lit(c,N,vP,rough,metal,s),1.0); oNor=vec4(normalize((viewMatrix*vec4(N,0.0)).xyz)*0.5+0.5,0.2); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.shadow = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float vZ; void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); vZ=gl_Position.z*0.5+0.5; }', fragmentShader: 'varying float vZ; void main(){ gl_FragColor=vec4(vZ,0,0,1); }' });
  // each way as it is driven, from its first point to its last
  const paths = ways.map((w) => { const l = bend(w.pts, TURN[w.kind]); return new Path(l, heights(l)); });
  return { mesh, paths, bridges, crossings, junctions };
}
