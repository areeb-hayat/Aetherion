/** The water of the world: one sheet for the sea under everything, the rivers and lakes of each piece of ground, and how far every drop is from land. */
import * as THREE from 'three';
import type { Shared } from '../glsl';
import { WATER_FRAG, WATER_VERT } from '../land';
import { STEP, WATER_Y } from '../look';
import { BEND, dot, RADIUS, type Frame, type Plot, type Stretch } from './earth';

/** Ground units from the shore to which the shelf and the surf reach. */
const SHELF = 9;
export class Sea {
  readonly sheet: THREE.Mesh; readonly material: THREE.ShaderMaterial; /** Every coast near us, drawn as the distance to it. */ readonly coasts = new THREE.Scene();
  private target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); private shore: THREE.ShaderMaterial; private quad = new THREE.PlaneGeometry(2, 2); private pat: THREE.BufferAttribute; private was = '';
  constructor(shared: Shared) {
    const own = { tShore: { value: this.target.texture }, uShore: { value: new THREE.Vector4(1, 1, 0, 0) }, uSea: { value: 1 }, uBend: { value: BEND }, uOwnPat: { value: 1 } };
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, defines: { WORLD: 1 }, uniforms: { ...shared, ...own }, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG });
    const n = 40, pos: number[] = [], idx: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push((i / n) * 2 - 1, 0, (j / n) * 2 - 1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const g = new THREE.BufferGeometry(), len = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRun', new THREE.BufferAttribute(new Float32Array(len * 2), 2)); g.setAttribute('aWide', new THREE.BufferAttribute(new Float32Array(len), 1)); this.pat = new THREE.BufferAttribute(new Float32Array(len * 2), 2); g.setAttribute('aPat', this.pat); g.setIndex(idx);
    this.sheet = new THREE.Mesh(g, this.material); this.sheet.frustumCulled = false;
    this.shore = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `in vec4 iSeg; in float iY; out vec2 vQ; out float vL; void main(){ vec2 d=iSeg.zw-iSeg.xy; float l=max(length(d),1e-4); d/=l; vec2 n=vec2(-d.y,d.x), q=vec2(position.x*(l*0.5+${SHELF}.0)+l*0.5,position.y*${SHELF}.0), p=iSeg.xy+d*q.x+n*q.y; vQ=q; vL=l; vec3 w=vec3(p.x,iY-dot(p,p)*${BEND.toFixed(8)},p.y); gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(w,1.0); }`,
      fragmentShader: 'precision highp float; in vec2 vQ; in float vL; out vec4 o; void main(){ o=vec4(length(vec2(vQ.x-clamp(vQ.x,0.0,vL),vQ.y)),0,0,1); }' });
  }
  size(w: number, h: number) { this.target.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); (this.material.uniforms.uShore.value as THREE.Vector4).set(w, h, 0, 0); }
  /** The sheet lies round the place we look at; its waves belong to the globe (a map that keeps every angle), so they stay when we move. */
  aim(f: Frame, reach: number) {
    const half = reach * 1.1, key = `${f.u.join()}|${half}`; this.sheet.position.y = WATER_Y - 0.03; if (key === this.was) return; this.was = key;
    const p = this.sheet.geometry.attributes.position as THREE.BufferAttribute, n = 41; for (let i = 0; i < p.count; i++) { const x = (((i % n) / (n - 1)) * 2 - 1) * half, z = ((Math.floor(i / n) / (n - 1)) * 2 - 1) * half, a = x / RADIUS, b = z / RADIUS, c = Math.sqrt(Math.max(0, 1 - a * a - b * b)), q = [0, 1, 2].map((k) => f.e[k] * a + f.s[k] * b + f.u[k] * c), lat = Math.asin(Math.max(-0.9999, Math.min(0.9999, q[1]))); p.setXYZ(i, x, 0, z); this.pat.setXY(i, Math.atan2(q[0], q[2]) * RADIUS * 0.75, -Math.asinh(Math.tan(lat)) * RADIUS * 0.75); }
    // where the day changes the count starts again: keep it going
    const mid = Math.atan2(f.u[0], f.u[2]) * RADIUS * 0.75, all = Math.PI * 2 * RADIUS * 0.75; for (let i = 0; i < p.count; i++) { const v = this.pat.getX(i); if (v - mid > all / 2) this.pat.setX(i, v - all); else if (mid - v > all / 2) this.pat.setX(i, v + all); } p.needsUpdate = true; this.pat.needsUpdate = true; void dot;
  }
  /** Rivers and lakes of a piece of ground. */
  water(rivers: Stretch[], lakes: Plot[]): THREE.Mesh | null {
    const pos: number[] = [], run: number[] = [], wide: number[] = [], idx: number[] = [], put = (x: number, y: number, z: number, a: number, b: number, w: number) => { pos.push(x, y, z); run.push(a, b); wide.push(w); return pos.length / 3 - 1; };
    for (const s of rivers) {
      const y = s.step * STEP + WATER_Y, k = s.still ? 0 : 1, a = put(s.l0[0], y, s.l0[1], -s.w * k, s.run0 * k, s.w * k), b = put(s.r0[0], y, s.r0[1], s.w * k, s.run0 * k, s.w * k), c = put(s.l1[0], y, s.l1[1], -s.w * k, s.run1 * k, s.w * k), d = put(s.r1[0], y, s.r1[1], s.w * k, s.run1 * k, s.w * k); idx.push(a, c, b, b, c, d);
      // where the next stretch lies lower the water falls: a step, like the land's
      const face = (l: XZ2, r: XZ2, at: number, to: number, on: number) => { const p = put(l[0], y, l[1], -s.w, at, s.w), q = put(r[0], y, r[1], s.w, at, s.w), m = (to < 15 ? to * STEP + WATER_Y : WATER_Y) - 0.02, t = at + on * (y - m), u = put(l[0], m, l[1], -s.w, t, s.w), v = put(r[0], m, r[1], s.w, t, s.w); idx.push(p, u, q, q, u, v); };
      if (s.after < s.step || (s.after === 15 && s.step > 0)) face(s.l1, s.r1, s.run1, s.after, 1); if (s.before < s.step || (s.before === 15 && s.step > 0)) face(s.l0, s.r0, s.run0, s.before, -1);
    }
    for (const q of lakes) { const v = [q.ring, ...q.holes].map((r) => r.map(([x, z]) => new THREE.Vector2(x, z))), o = pos.length / 3; for (const p of v.flat()) put(p.x, q.y + WATER_Y, p.y, 0, 0, 0); for (const t of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) idx.push(...t.map((i) => o + i)); }
    if (!idx.length) return null; const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', pos, 3); f('aRun', run, 2); f('aWide', wide, 1); f('aPat', pos.filter((_, i) => i % 3 !== 1), 2); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere!.radius += 6;
    const m = new THREE.Mesh(g, this.material); m.userData.free = () => g.dispose(); return m;
  }
  /** The coasts and lake shores of a piece. */
  coast(plots: Plot[]): THREE.Mesh | null {
    const seg: number[] = [], ys: number[] = []; for (const q of plots) { if (q.lake) continue; let e = 0; for (const r of [q.ring, ...q.holes]) r.forEach((a, i) => { const w = q.edges[e * 2], kind = w & 15, b = r[(i + 1) % r.length]; e++; if (kind !== 4 && kind !== 6) return; seg.push(a[0], a[1], b[0], b[1]); ys.push((kind === 6 ? (w >> 4) * STEP : 0) + WATER_Y); }); }
    if (!ys.length) return null; const g = new THREE.InstancedBufferGeometry(); g.index = this.quad.index; g.setAttribute('position', this.quad.attributes.position); g.setAttribute('iSeg', new THREE.InstancedBufferAttribute(new Float32Array(seg), 4)); g.setAttribute('iY', new THREE.InstancedBufferAttribute(new Float32Array(ys), 1)); g.instanceCount = ys.length;
    const m = new THREE.Mesh(g, this.shore); m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData.free = () => g.dispose(); return m;
  }
  /** Once a picture, before the world is drawn. */
  before(r: THREE.WebGLRenderer, camera: THREE.Camera) { r.setRenderTarget(this.target); r.setClearColor(0xff0000, 1); r.clear(); far1.uniforms.v.value = 99; quadScene.children[0].visible = true; r.render(quadScene, flatCam); r.render(this.coasts, camera); }
  /** What draws the distance to the shore. */
  get first(): THREE.Material[] { return [this.shore, far1]; }
  dispose() { this.target.dispose(); this.material.dispose(); this.shore.dispose(); this.sheet.geometry.dispose(); this.quad.dispose(); }
}
type XZ2 = readonly [number, number];
/** A clear can only write up to 1: the farthest distance is painted. */
const far1 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { v: { value: 99 } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: 'uniform float v; void main(){ gl_FragColor=vec4(v,0.0,0.0,1.0); }' }), quadScene = new THREE.Scene(), flatCam = new THREE.Camera();
{ const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), far1); q.frustumCulled = false; quadScene.add(q); }
