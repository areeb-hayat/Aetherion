/**
 * The lines of the land: coast, provinces, countries and fronts, each as thick at every zoom and smooth at any screen size.
 * Every line is one flat ribbon with round ends, made on the graphics card from its two end points (public/data/map/lines.bin,
 * scripts/art/build-lines.mjs). The same border lines are also drawn very wide and soft into a small picture of their own, the
 * "band": how near a border is, which the ground uses to keep the country's colour along it.
 */
import * as THREE from 'three';
import { LOOK } from '@/config/mapLook';
import { spherifyPositions } from '@/map/data/sphere';
import type { Sides } from './sides';

const R = 1.00074;

const vert = /* glsl */ `
  attribute vec3 aFrom, aTo;
  attribute vec2 aSides;           // country number left and right of the line
  uniform vec2 uView;              // the screen, px
  uniform float uHalf;             // half the width, px
  uniform sampler2D uColours;
  varying vec2 vAt;                // px along and across, from the first end
  varying float vLong;
  varying vec3 vLeft, vRight;
  void main() {
    vec4 a = projectionMatrix * modelViewMatrix * vec4(aFrom, 1.0), b = projectionMatrix * modelViewMatrix * vec4(aTo, 1.0);
    vec2 pa = a.xy / a.w * uView * 0.5, pb = b.xy / b.w * uView * 0.5;
    vec2 d = pb - pa; float len = length(d);
    d = len > 1e-4 ? d / len : vec2(1.0, 0.0);
    vec2 n = vec2(-d.y, d.x);
    float r = uHalf + 1.0, end = position.x;
    vec2 off = d * (end * 2.0 - 1.0) * r + n * position.y * r;
    vec4 at = end < 0.5 ? a : b;
    vAt = vec2(end < 0.5 ? -r : len + r, position.y * r);
    vLong = len;
    vLeft = texelFetch(uColours, ivec2(int(aSides.x + 0.5), 0), 0).rgb;
    vRight = texelFetch(uColours, ivec2(int(aSides.y + 0.5), 0), 0).rgb;
    gl_Position = vec4(at.xy + off / (uView * 0.5) * at.w, at.zw);
    // the far side of the globe is not drawn
    if (dot(aFrom, cameraPosition) < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const inkFrag = /* glsl */ `
  uniform vec3 uInk; uniform float uAlpha, uHalf;
  varying vec2 vAt; varying float vLong;
  void main() {
    float d = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLong), vAt.y));
    float a = (1.0 - smoothstep(uHalf - 0.5, uHalf + 0.5, d)) * uAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uInk, a);
  }
`;
const frontFrag = /* glsl */ `
  uniform float uHalf, uTime;
  varying vec2 vAt; varying float vLong; varying vec3 vLeft, vRight;
  void main() {
    float d = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLong), vAt.y));
    float a = 1.0 - smoothstep(uHalf - 0.5, uHalf + 0.5, d);
    if (a < 0.01) discard;
    vec3 c = vAt.y > 0.0 ? vLeft : vRight;
    c = mix(c, vec3(1.0), 0.12);
    c = mix(vec3(0.98, 0.94, 0.84), c, smoothstep(0.4, 1.2, abs(vAt.y)));   // a thin light seam where the two sides meet
    gl_FragColor = vec4(c, a);
  }
`;
const bandFrag = /* glsl */ `
  uniform float uHalf;
  varying vec2 vAt; varying float vLong;
  void main() {
    float d = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLong), vAt.y)) / uHalf;
    gl_FragColor = vec4(vec3(1.0 - clamp(d, 0.0, 1.0)), 1.0);
  }
`;

type Kind = 'province' | 'coast' | 'country' | 'front';
/** Which kinds a line list holds, by its numbers in the file. */
class Ribbon {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  constructor(readonly mat: THREE.ShaderMaterial, order: number) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 2, 1, 3]);
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  fill(of: ArrayLike<number>, n: number, ends: Float32Array, side: (line: number, out: Float32Array, at: number) => void) {
    const a = new Float32Array(n * 3), b = new Float32Array(n * 3), s = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const e = of[i] * 6; for (let k = 0; k < 3; k++) { a[i * 3 + k] = ends[e + k]; b[i * 3 + k] = ends[e + 3 + k]; } side(of[i], s, i * 2); }
    this.geo.dispose();
    for (const [name, d, w] of [['aFrom', a, 3], ['aTo', b, 3], ['aSides', s, 2]] as const) this.geo.setAttribute(name, new THREE.InstancedBufferAttribute(d, w));
    this.geo.instanceCount = n; (this.geo as unknown as { _maxInstanceCount?: number })._maxInstanceCount = n;
    this.mesh.visible = n > 0;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

export class Lines {
  readonly group = new THREE.Group();
  /** How near a border is, 0 to 1, half the size of the screen. */
  readonly band = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  private bands = new THREE.Scene();
  private view = { value: new THREE.Vector2(1, 1) };
  private half: THREE.Vector2 = new THREE.Vector2(1, 1);
  private made: Record<Kind | 'frontEdge' | 'bandLand' | 'bandCoast', Ribbon>;
  private ends = new Float32Array(0);
  private left = new Uint32Array(0); private right = new Uint32Array(0);
  private dead = false;
  /** Lines of the front, for the drawings that sit on it (numbers in the file). */
  front: number[] = [];

  constructor(private sides: Sides, onChange: () => void) {
    const colours = { value: sides.colours }, ink = new THREE.Color(LOOK.ink), v = new THREE.Vector3(ink.r, ink.g, ink.b);
    const c = parseInt(LOOK.ink.slice(1), 16); v.set((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
    const mat = (fragmentShader: string, view: { value: THREE.Vector2 }, more: object = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader, uniforms: { uView: view, uHalf: { value: 1 }, uAlpha: { value: 1 }, uInk: { value: v }, uColours: colours, uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...more });
    const soft = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false };
    const halfView = { value: this.half };
    this.made = {
      province: new Ribbon(mat(inkFrag, this.view), 4),
      coast: new Ribbon(mat(inkFrag, this.view), 4.05),
      country: new Ribbon(mat(inkFrag, this.view), 4.1),
      frontEdge: new Ribbon(mat(inkFrag, this.view), 4.2),
      front: new Ribbon(mat(frontFrag, this.view), 4.21),
      bandLand: new Ribbon(mat(bandFrag, halfView, soft), 0),
      bandCoast: new Ribbon(mat(bandFrag, halfView, soft), 0),
    };
    const { bandLand, bandCoast, ...seen } = this.made;
    this.group.add(...Object.values(seen).map((r) => r.mesh));
    this.bands.add(bandLand.mesh, bandCoast.mesh);
    void this.load(onChange);
  }

  private async load(onChange: () => void) {
    const buf = await (await fetch('/data/map/lines.bin')).arrayBuffer();
    if (this.dead) return;
    const n = buf.byteLength / 24, f = new Float32Array(buf), u = new Uint32Array(buf), xy = new Float32Array(n * 4);
    this.left = new Uint32Array(n); this.right = new Uint32Array(n);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) xy[i * 4 + k] = f[i * 6 + k]; this.left[i] = u[i * 6 + 4]; this.right[i] = u[i * 6 + 5]; }
    this.ends = spherifyPositions(xy, R);
    this.sort(true);
    onChange();
  }

  /** Sort the lines again: `all` when land changed owner, else only the fronts. */
  sort(all: boolean) {
    const { left, right, sides } = this, n = left.length;
    if (!n) return;
    const { owner, holder } = sides, front: number[] = [], country: number[] = [], coast: number[] = [], inner: number[] = [];
    sides.foes.clear();
    for (let i = 0; i < n; i++) {
      const a = left[i], b = right[i];
      if (!a || !b) { if (all) coast.push(i); continue; }
      if (sides.foes.of(holder[a], holder[b])) front.push(i);
      if (all) (owner[a] !== owner[b] ? country : inner).push(i);
    }
    this.front = front;
    const own = (i: number, out: Float32Array, at: number) => { out[at] = left[i] ? owner[left[i]] : 0; out[at + 1] = right[i] ? owner[right[i]] : 0; };
    const held = (i: number, out: Float32Array, at: number) => { out[at] = holder[left[i]]; out[at + 1] = holder[right[i]]; };
    if (all) {
      this.made.province.fill(inner, inner.length, this.ends, own);
      this.made.coast.fill(coast, coast.length, this.ends, own);
      this.made.country.fill(country, country.length, this.ends, own);
      this.made.bandLand.fill(country, country.length, this.ends, own);
      this.made.bandCoast.fill(coast, coast.length, this.ends, own);
    }
    this.made.frontEdge.fill(front, front.length, this.ends, held);
    this.made.front.fill(front, front.length, this.ends, held);
  }

  /** Before the map is drawn: widths for this screen, and the band while the ground shows. `scale` is device pixels to a px. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera, alt: number, w: number, h: number, scale: number, ground: number) {
    const L = LOOK.line, m = this.made, far = Math.max(0, Math.min(1, (0.8 - alt) / 0.5));
    this.view.value.set(w * scale, h * scale);
    const set = (r: Ribbon, width: number, alpha: number) => { r.mat.uniforms.uHalf.value = (width * scale) / 2; r.mat.uniforms.uAlpha.value = alpha; };
    const inner = Math.max(0, Math.min(1, (L.province.start - alt) / (L.province.start - L.province.full)));
    set(m.province, L.province.width, L.province.alpha * inner); m.province.mesh.visible = inner > 0.01;
    set(m.coast, L.coast.width, L.coast.alpha);
    set(m.country, L.country.width * (0.6 + 0.4 * far), L.country.alpha);
    const front = L.front.width * (0.7 + 0.3 * far);
    set(m.front, front, 1); set(m.frontEdge, front + L.front.edge * 2, 1);
    if (ground <= 0.01) return;
    const bw = Math.max(1, Math.round((w * scale) / 2)), bh = Math.max(1, Math.round((h * scale) / 2));
    if (this.band.width !== bw || this.band.height !== bh) this.band.setSize(bw, bh);
    this.half.set(bw, bh);
    m.bandLand.mat.uniforms.uHalf.value = (LOOK.band.land * scale) / 2; m.bandCoast.mat.uniforms.uHalf.value = (LOOK.band.coast * scale) / 2;
    const was = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.band); renderer.setClearColor(0x000000, 1); renderer.clear();
    renderer.render(this.bands, camera);
    renderer.setRenderTarget(null); renderer.setClearColor(was, alpha);
  }

  dispose() { this.dead = true; for (const r of Object.values(this.made)) r.dispose(); this.band.dispose(); }
}
