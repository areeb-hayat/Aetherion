/**
 * Whose a thing is. Every nation's own flag (the game's pictures in public/data/flags) in one stack on the graphics card, used by the cloth,
 * the paint on vehicles and the markers; and the markers themselves. Near: only a bar of strength over the unit, for its own flag or roundel says whose it is.
 * Zoomed out: its silhouette, standing on a strip with its flag and its strength.
 */
import * as THREE from 'three';
import { lin, NATIONS, SIDES, sideOf, type Side } from './look';
import { manyNations } from './nations';
import type { PieceId } from './pieces';
import { flagUrl } from '@/features/flags/flagPicture';
import { drawRoundel } from './roundels';
import { CUTS, loadSigns, SH, signOf, SW } from './signs';

const MANY = manyNations(), W = MANY ? 96 : 192, H = MANY ? 64 : 128;
const stack = (w: number, h: number, n: number, colour: boolean) => { const t = new THREE.DataArrayTexture(new Uint8Array(w * h * 4 * n), w, h, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
/** One flag a nation, one layer a flag. */ export const FLAGS = stack(W, H, NATIONS.length, true);
/** One roundel a nation. */ export const ROUNDS = stack(W, W, NATIONS.length, true);
/** In the small apps (scripts/art/living-apps.mjs) the flags come along with the program. */
const kept = (globalThis as { __flags?: Record<string, string> }).__flags;
const draw = async (src: string, t: THREE.DataArrayTexture, layer: number, w: number, h: number) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.translate(0, h); g.scale(1, -1); g.drawImage(i, 0, 0, w, h); (t.image.data as Uint8Array).set(g.getImageData(0, 0, w, h).data, layer * w * h * 4); if (!MANY) t.needsUpdate = true; };
/** The roundel, painted from its row, or from the three colours most seen in the flag. */
const paintRoundel = (layer: number) => { const id = NATIONS[layer].id, f = FLAGS.image.data as Uint8Array, seen = new Map<string, number>(); for (let i = layer * W * H * 4; i < (layer + 1) * W * H * 4; i += 148) { const k = '#' + [f[i], f[i + 1], f[i + 2]].map((v) => (v & 0xe0 | 0x10).toString(16).padStart(2, '0')).join(''); seen.set(k, (seen.get(k) ?? 0) + 1); } const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d', { willReadFrequently: true })!; g.translate(0, W); g.scale(1, -1); drawRoundel(g, W, id, [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k)); (ROUNDS.image.data as Uint8Array).set(g.getImageData(0, 0, W, W).data, layer * W * W * 4); if (!MANY) ROUNDS.needsUpdate = true; };
/** `signs`: the silhouettes too, for the markers of the sample; the game draws its own. */
export const loadFlags = (signs = true) => Promise.all([
  ...NATIONS.map((n, i) => (n.flag ? draw(kept?.[n.flag] ?? flagUrl(n.flag), FLAGS, i, W, H).catch(() => undefined) : null)),
  signs ? loadSigns() : null,
]).then(async () => { for (const [i, n] of NATIONS.entries()) { if (n.id) paintRoundel(i); if (i % 6 === 5) await new Promise((r) => setTimeout(r)); } FLAGS.needsUpdate = ROUNDS.needsUpdate = true; });

/** A country flies another flag, or is founded: its cloth, its roundel and its colour, painted again. */
export async function newFlag(id: string, flag: string | null, colour: string): Promise<void> {
  const i = sideOf(id); if (!i) return;
  NATIONS[i].flag = flag ?? ''; NATIONS[i].colour = colour; SIDES[i].copy(lin(colour) as never);
  if (flag) { await draw(flagUrl(flag), FLAGS, i, W, H).catch(() => undefined); paintRoundel(i); FLAGS.needsUpdate = ROUNDS.needsUpdate = true; }
}

/** Sizes of a marker, in points of the screen. */
const CARD = { w: 74, art: 43, h: 16, stem: 9, edge: 1.5, drop: 2.5, gap: 4 }, FLOATS = 8, ROOM = 256;
/** The bar of strength alone, and the height (`far`) from which the silhouettes take over. */
const BAR = { w: 42, h: 7, edge: 1.5, stem: 2 }, ZOOMED_OUT = 70;
export interface Mark { key: object; x: number; y: number; z: number; side: Side; sign: PieceId; /** 0 to 1. */ strength: number; alpha: number }
/** The markers, drawn over the finished picture so that they stay sharp in every light. */
export class Markers {
  private list: Mark[] = []; private scene = new THREE.Scene(); private data = new Float32Array(ROOM * FLOATS); private buf = new THREE.InstancedInterleavedBuffer(this.data, FLOATS); private geo = new THREE.InstancedBufferGeometry(); private lift = new WeakMap<object, number>(); private was = 0; private full = -1; private m: THREE.ShaderMaterial; private v = new THREE.Vector4();
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), g = this.geo; g.index = q.index; g.setAttribute('position', q.attributes.position); this.buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.instanceCount = 0;
    const f = (n: number) => n.toFixed(1), { w, h, art, edge, drop } = CARD, tall = h + art;
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, uniforms: { tFlags: { value: FLAGS }, tSigns: { value: CUTS }, uView: { value: new THREE.Vector2() }, uDim: { value: 0 }, uFull: { value: 1 } },
      vertexShader: /* glsl */ `in vec4 iA, iB; uniform vec2 uView; out vec2 vQ; flat out vec4 vI; flat out float vA; void main(){ float stem=iB.w; vec2 q=vec2(position.x*${f(w + drop)},position.y*(${f(tall + drop)}+stem)-${f(drop)}); vQ=vec2(q.x,q.y-stem); vI=vec4(iA.w,iB.xy,stem); vA=iB.z; vec2 at=floor(iA.xy)+vec2(q.x-${f(w / 2)},q.y); gl_Position=vec4(at/uView*2.0-1.0,0.0,1.0); }`,
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler2DArray; uniform sampler2DArray tFlags, tSigns; uniform float uDim, uFull; in vec2 vQ; flat in vec4 vI; flat in float vA; out vec4 o;
        float box(vec2 q, vec2 a, vec2 b){ vec2 d=max(a-q,q-b); return clamp(0.5-max(d.x,d.y)/max(fwidth(vQ.x),1e-4),0.0,1.0); }
        void main(){ const vec2 Z=vec2(${f(w)},${f(h)}); const float E=${f(edge)}; vec3 ink=vec3(0.169,0.149,0.125), paper=vec3(0.965,0.941,0.882); float card=box(vQ,vec2(0),Z), drop=box(vQ,vec2(${f(drop)},-${f(drop)}),Z+vec2(${f(drop)},-${f(drop)})), stem=box(vQ,vec2(Z.x*0.5-1.0,-vI.w),vec2(Z.x*0.5+1.0,0.0));
          // the strip: the flag of the nation, and how strong the unit still is
          vec3 c=mix(ink,paper,box(vQ,vec2(E),Z-E)); vec2 fa=vec2(E), fs=vec2((Z.y-E*2.0)*1.5,Z.y-E*2.0), u=(vQ-fa)/fs; vec3 flag=texture(tFlags,vec3(clamp(u,0.01,0.99),vI.x)).rgb; flag=mix(flag*12.92,1.055*pow(max(flag,vec3(1e-5)),vec3(1.0/2.4))-0.055,step(0.0031308,flag)); c=mix(c,flag,box(vQ,fa,fa+fs)); c=mix(c,ink,box(vQ,vec2(fa.x+fs.x,E),vec2(fa.x+fs.x+E,Z.y-E)));
          vec2 ba=vec2(fa.x+fs.x+E+3.0,Z.y*0.5-2.5), bb=vec2(Z.x-E-3.0,Z.y*0.5+2.5); vec3 k=vI.z>0.6?vec3(0.29,0.44,0.27):vI.z>0.3?vec3(0.85,0.64,0.23):vec3(0.66,0.22,0.17); c=mix(c,mix(vec3(0.78,0.74,0.66),k,step(vQ.x,mix(ba.x,bb.x,vI.z))),box(vQ,ba,bb));
          // the silhouette stands on it, its feet a little over the edge
          vec2 su=vec2(vQ.x/Z.x,(vQ.y-Z.y+1.5)/(Z.x*${(SH / SW).toFixed(4)})); vec4 art=vec4(0); if(su.x>0.0&&su.x<1.0&&su.y>0.0&&su.y<1.0) art=textureLod(tSigns,vec3(su,vI.y),max(0.0,log2(${f(SW)}*fwidth(vQ.x)/Z.x)-0.4));
          float under=max(card,max(drop,stem)), a=max(under,art.a); c=mix(ink,c,card); c=mix(c,art.rgb,art.a/max(a,0.001)*step(0.01,art.a)); c*=mix(vec3(1.0),vec3(0.80,0.83,0.90),uDim);
          // near: the bar alone
          vec2 ha=vec2((Z.x-${f(BAR.w)})*0.5,0.0), hb=ha+vec2(${f(BAR.w)},${f(BAR.h)}); float bar=box(vQ,ha,hb); vec3 n=mix(ink,mix(vec3(0.93,0.90,0.83),k,step(vQ.x,mix(ha.x+${f(BAR.edge)},hb.x-${f(BAR.edge)},vI.z))),box(vQ,ha+${f(BAR.edge)},hb-${f(BAR.edge)}))*mix(vec3(1.0),vec3(0.80,0.83,0.90),uDim);
          float af=a*uFull, an=bar*(1.0-uFull), al=af+an*(1.0-af); if(al<0.01) discard; o=vec4(mix(n,c,af/max(al,0.001)),al*vA); }` });
    const mesh = new THREE.Mesh(g, this.m); mesh.frustumCulled = false; this.scene.add(mesh);
  }
  begin() { this.list.length = 0; }
  add(m: Mark) { this.list.push(m); }
  /** `k`: points of the screen to a pixel; `far`: how high we look from. A card that would cover another stands on a longer pole. */
  render(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, w: number, h: number, k: number, t: number, night: number, far: number) {
    const vw = w / k, vh = h / k, dt = t - this.was, snap = dt <= 0 || dt > 0.25 || this.full < 0, out = far > ZOOMED_OUT; this.was = t; this.full = snap ? Number(out) : Math.max(0, Math.min(1, this.full + (out ? dt : -dt) * 6)); this.m.uniforms.uFull.value = this.full; const wide = out ? CARD.w : BAR.w, tall = out ? CARD.h + CARD.art : BAR.h; const l = this.list.map((m) => { const v = this.v.set(m.x, m.y, m.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); return { m, x: (v.x / v.w * 0.5 + 0.5) * vw, y: (v.y / v.w * 0.5 + 0.5) * vh, up: 0 }; }).filter((p) => p.x > -60 && p.x < vw + 60 && p.y > -80 && p.y < vh + 60).sort((a, b) => a.y - b.y).slice(0, ROOM), put: typeof l = [];
    l.forEach((p, i) => { let up: number = out ? CARD.stem : BAR.stem; for (let n = 0; n < 6; n++) { const hit = put.find((o) => Math.abs(o.x - p.x) < wide + CARD.gap && Math.abs(o.y + o.up - p.y - up) < tall + CARD.gap); if (!hit) break; up = hit.y + hit.up - p.y + tall + CARD.gap + 0.1; } p.up = up; put.push(p); const old = this.lift.get(p.m.key), now = old === undefined || snap ? up : old + (up - old) * (1 - Math.exp(-dt * 8)); this.lift.set(p.m.key, now); this.data.set([p.x, p.y, 0, p.m.side, signOf(p.m.sign), Math.max(0, p.m.strength), p.m.alpha, now], i * FLOATS); });
    this.geo.instanceCount = l.length; if (!l.length) return; this.buf.needsUpdate = true; this.m.uniforms.uView.value.set(vw, vh); this.m.uniforms.uDim.value = night; r.setRenderTarget(null); r.render(this.scene, camera);
  }
}
