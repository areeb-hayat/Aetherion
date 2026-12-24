/**
 * Whose a thing is. Every nation's own flag (the game's pictures in public/data/flags) in one stack on the graphics card, used by the cloth,
 * the paint on vehicles and the markers; and the markers themselves: a small card over each unit with its flag, its sign and its strength.
 */
import * as THREE from 'three';
import { ART, type PaintedName } from '@/ui/icons/art';
import { NATIONS, type Side } from './look';
import { drawRoundel } from './roundels';

const W = 192, H = 128, SIGN = 128;
/** The signs are the game's own; it has none for a helicopter yet. */
const HELI = '<path fill="currentColor" d="M3 5h20v2h-9v2.2c4.6.5 8 3.6 8 7.8v2H12.5c-2.8 0-4.6-1.2-5.6-3.4L4.6 15 2 10h2l2 2.4h3.6c.8-1.8 1.7-2.8 2.4-3.2V7H3zm13 7v4h3.8c-.4-2-1.700-3.500-3.800-4M9 21h13v2H9z" transform="translate(3 2)"/>';
export const SIGNS = ['armour', 'infantry', 'gun', 'jet', 'heli', 'ship', 'base', 'supply'] as const;
export type Sign = (typeof SIGNS)[number];

const stack = (w: number, h: number, n: number, colour: boolean) => { const t = new THREE.DataArrayTexture(new Uint8Array(w * h * 4 * n), w, h, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
/** One flag a nation, one layer a flag. */ export const FLAGS = stack(W, H, NATIONS.length, true);
/** One roundel a nation. */ export const ROUNDS = stack(W, W, NATIONS.length, true);
const MARKS = stack(SIGN, SIGN, SIGNS.length, false);
const draw = async (src: string, t: THREE.DataArrayTexture, layer: number, w: number, h: number) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.translate(0, h); g.scale(1, -1); g.drawImage(i, 0, 0, w, h); (t.image.data as Uint8Array).set(g.getImageData(0, 0, w, h).data, layer * w * h * 4); t.needsUpdate = true; };
/** The roundel, painted from its row, or from the three colours most seen in the flag. */
const paintRoundel = (layer: number) => { const id = NATIONS[layer].id, f = FLAGS.image.data as Uint8Array, seen = new Map<string, number>(); for (let i = layer * W * H * 4; i < (layer + 1) * W * H * 4; i += 148) { const k = '#' + [f[i], f[i + 1], f[i + 2]].map((v) => (v & 0xe0 | 0x10).toString(16).padStart(2, '0')).join(''); seen.set(k, (seen.get(k) ?? 0) + 1); } const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d', { willReadFrequently: true })!; g.translate(0, W); g.scale(1, -1); drawRoundel(g, W, id, [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k)); (ROUNDS.image.data as Uint8Array).set(g.getImageData(0, 0, W, W).data, layer * W * W * 4); ROUNDS.needsUpdate = true; };
export const loadFlags = () => Promise.all([
  ...NATIONS.map((n, i) => (n.flag ? draw(`/data/flags/${n.flag}.png`, FLAGS, i, W, H) : null)),
  ...SIGNS.map((s, i) => draw(`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIGN}" height="${SIGN}" viewBox="0 0 32 32" color="#000">${s === 'heli' ? HELI : ART[s as PaintedName]}</svg>`)}`, MARKS, i, SIGN, SIGN)),
]).then(() => NATIONS.forEach((n, i) => n.id && paintRoundel(i)));

/** Sizes of a marker, in points of the screen. */
const CARD = { w: 62, h: 29, stem: 13, edge: 2, drop: 3, gap: 3 }, FLOATS = 8, ROOM = 256;
export interface Mark { key: object; x: number; y: number; z: number; side: Side; sign: Sign; /** 0 to 1. */ strength: number; alpha: number }
/** The markers, drawn over the finished picture so that they stay sharp in every light. */
export class Markers {
  private list: Mark[] = []; private scene = new THREE.Scene(); private data = new Float32Array(ROOM * FLOATS); private buf = new THREE.InstancedInterleavedBuffer(this.data, FLOATS); private geo = new THREE.InstancedBufferGeometry(); private lift = new WeakMap<object, number>(); private was = 0; private m: THREE.ShaderMaterial; private v = new THREE.Vector4();
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), g = this.geo; g.index = q.index; g.setAttribute('position', q.attributes.position); this.buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.instanceCount = 0;
    const f = (n: number) => n.toFixed(1), { w, h, edge, drop } = CARD;
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, uniforms: { tFlags: { value: FLAGS }, tSigns: { value: MARKS }, uView: { value: new THREE.Vector2() }, uDim: { value: 0 } },
      vertexShader: /* glsl */ `in vec4 iA, iB; uniform vec2 uView; out vec2 vQ; flat out vec4 vI; flat out float vA; void main(){ float stem=iB.w; vec2 q=vec2(position.x*${f(w + drop)},position.y*(${f(h + drop)}+stem)-${f(drop)}); vQ=vec2(q.x,q.y-stem); vI=vec4(iA.w,iB.xy,stem); vA=iB.z; vec2 at=floor(iA.xy)+vec2(q.x-${f(w / 2)},q.y); gl_Position=vec4(at/uView*2.0-1.0,0.0,1.0); }`,
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler2DArray; uniform sampler2DArray tFlags, tSigns; uniform float uDim; in vec2 vQ; flat in vec4 vI; flat in float vA; out vec4 o;
        float box(vec2 q, vec2 a, vec2 b){ vec2 d=max(a-q,q-b); return clamp(0.5-max(d.x,d.y)/max(fwidth(vQ.x),1e-4),0.0,1.0); }
        void main(){ const vec2 Z=vec2(${f(w)},${f(h)}); const float E=${f(edge)}; vec3 ink=vec3(0.169,0.149,0.133), paper=vec3(0.965,0.941,0.882); float card=box(vQ,vec2(0),Z), drop=box(vQ,vec2(${f(drop)},-${f(drop)}),Z+vec2(${f(drop)},-${f(drop)})), stem=box(vQ,vec2(Z.x*0.5-1.0,-vI.w),vec2(Z.x*0.5+1.0,0.0));
          vec3 c=mix(ink,paper,box(vQ,vec2(E),Z-E)); vec2 fa=vec2(E,E+4.0), fs=vec2((Z.y-E*2.0-4.0)*1.5,Z.y-E*2.0-4.0), u=(vQ-fa)/fs; vec3 flag=texture(tFlags,vec3(clamp(u,0.01,0.99),vI.x)).rgb; flag=mix(flag*12.92,1.055*pow(max(flag,vec3(1e-5)),vec3(1.0/2.4))-0.055,step(0.0031308,flag)); c=mix(c,flag,box(vQ,fa,fa+fs)); c=mix(c,ink,box(vQ,vec2(fa.x+fs.x,E),vec2(fa.x+fs.x+1.0,Z.y-E)));
          vec2 sa=vec2(fa.x+fs.x+2.5,E+4.5), su=(vQ-sa)/(fs.y-1.0); if(su.x>0.0&&su.x<1.0&&su.y>0.0&&su.y<1.0) c=mix(c,ink,textureLod(tSigns,vec3(su,vI.y),max(0.0,log2(128.0*fwidth(vQ.x)/fs.y))).a);
          float bar=box(vQ,vec2(E),vec2(Z.x-E,E+3.0)); vec3 k=vI.z>0.6?vec3(0.29,0.44,0.27):vI.z>0.3?vec3(0.85,0.64,0.23):vec3(0.66,0.22,0.17); c=mix(c,mix(ink*1.6+0.12,k,step(vQ.x,E+(Z.x-E*2.0)*vI.z)),bar); c=mix(c,ink,box(vQ,vec2(E,E+3.0),vec2(Z.x-E,E+4.0)));
          c*=mix(vec3(1.0),vec3(0.80,0.83,0.90),uDim); float a=max(card,max(drop*0.8,stem)); if(a<0.01) discard; o=vec4(mix(ink,c,card),a*vA); }` });
    const mesh = new THREE.Mesh(g, this.m); mesh.frustumCulled = false; this.scene.add(mesh);
  }
  begin() { this.list.length = 0; }
  add(m: Mark) { this.list.push(m); }
  /** `k`: points of the screen to a pixel. A card that would cover another stands on a longer pole. */
  render(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, w: number, h: number, k: number, t: number, night: number) {
    const vw = w / k, vh = h / k, dt = t - this.was, snap = dt < 0 || dt > 0.25; this.was = t; const l = this.list.map((m) => { const v = this.v.set(m.x, m.y, m.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); return { m, x: (v.x / v.w * 0.5 + 0.5) * vw, y: (v.y / v.w * 0.5 + 0.5) * vh, up: 0 }; }).filter((p) => p.x > -60 && p.x < vw + 60 && p.y > -80 && p.y < vh + 60).sort((a, b) => a.y - b.y).slice(0, ROOM), put: typeof l = [];
    l.forEach((p, i) => { let up: number = CARD.stem; for (let n = 0; n < 6; n++) { const hit = put.find((o) => Math.abs(o.x - p.x) < CARD.w + CARD.gap && Math.abs(o.y + o.up - p.y - up) < CARD.h + CARD.gap); if (!hit) break; up = hit.y + hit.up - p.y + CARD.h + CARD.gap + 0.1; } p.up = up; put.push(p); const old = this.lift.get(p.m.key), now = old === undefined || snap ? up : old + (up - old) * (1 - Math.exp(-dt * 8)); this.lift.set(p.m.key, now); this.data.set([p.x, p.y, 0, p.m.side, SIGNS.indexOf(p.m.sign), Math.max(0, p.m.strength), p.m.alpha, now], i * FLOATS); });
    this.geo.instanceCount = l.length; if (!l.length) return; this.buf.needsUpdate = true; this.m.uniforms.uView.value.set(vw, vh); this.m.uniforms.uDim.value = night; r.setRenderTarget(null); r.render(this.scene, camera);
  }
}
