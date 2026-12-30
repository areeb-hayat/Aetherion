/**
 * The stepped land: every zone a flat cut piece, as high as its ground (public/data/map/steps.bin, scripts/art/build-steps.mjs).
 * The pieces are drawn first, lowest to highest and each with its side face, into a picture of their own that says for every point
 * how high it stands, whether it is a side face, and what kind of land it is. The land's shader (LandLayer) paints from it: STEPS_GLSL.
 */
import * as THREE from 'three';
import { wholeGlobe } from '@/map/core/whole';
import { STEPS } from '@/config/mapLook';
import { COLDER, SNOW } from '@/config/seasons';
import type { TerrainId } from '@/config/terrain';
import { invEqualEarth } from '@/map/data/sphere';
import { allZones, zoneCorners } from '@/sim/zones';

export const KINDS = Object.keys(STEPS.kinds);
interface Head { zones: number; kinds: string[]; counts: number[] }

/** Read the baked file: the kind of land of every corner, and the triangles, highest zones first. */
export function readSteps(head: Head, bin: ArrayBuffer, zones: Iterable<{ po: number; pr: number[] }>, corners: number): { kind: Uint8Array; height: Uint8Array; index: Uint32Array } {
  const of = new Uint8Array(bin, 0, head.zones * 2), kind = new Uint8Array(corners), height = new Uint8Array(corners); let i = 0;
  for (const z of zones) { let n = 0; for (const k of z.pr) n += k; kind.fill(of[i * 2 + 1], z.po / 2, z.po / 2 + n); height.fill(of[i * 2], z.po / 2, z.po / 2 + n); i++; }
  return { kind, height, index: new Uint32Array(bin, Math.ceil((head.zones * 2) / 4) * 4) };
}

const vert = /* glsl */ `
  attribute float aKind;
  uniform vec2 uShift; // clip space
  flat varying float vKind;
  varying float vFront;
  void main() {
    vKind = aKind;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.xy += uShift * gl_Position.w;
    // the far side of the globe is thrown away; near the rim point by point, or a piece half behind it would be drawn out across the picture
    vFront = dot(position, cameraPosition);
    if (vFront < 0.6) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const frag = /* glsl */ `
  uniform float uStep, uSide;
  flat varying float vKind;
  varying float vFront;
  void main() { if (vFront < 0.98) discard; gl_FragColor = vec4(uStep, uSide * 255.0, vKind, 255.0) / 255.0; }
`;

/** Paints one point of the land from the picture of the steps. Needs uSteps, uStepScale, uStepWay, uStepLen, uStepGap, uStepReach, uKinds. */
export const STEPS_GLSL = /* glsl */ `
  uniform sampler2D uSteps;
  uniform float uStepScale, uStepLen, uStepGap, uStepReach, uStepDark, uStepShade, uStepLift, uStepInk, uStepEdge;
  uniform vec2 uStepWay;
  uniform vec2 uCold[${KINDS.length + 1}]; // how much colder than the plain each kind is, and how much snow stays on it
  uniform vec3 uSnow;
  float gWarm = 30.0; // the plain's warmth here: the land's shader sets it
  float snowOn(int k) { float x = clamp((${SNOW.from.toFixed(1)} - (gWarm - uCold[k].x)) / ${(SNOW.from - SNOW.full).toFixed(1)}, 0.0, 1.0); return x * x * (3.0 - 2.0 * x) * uCold[k].y; }
  uniform vec3 uKinds[${KINDS.length + 1}], uLight, uStepLine, uStepCool;
  /** How high (x), a side face (y), which kind of land (z). */
  vec3 stepAt(ivec2 p) { return floor(texelFetch(uSteps, clamp(p, ivec2(0), textureSize(uSteps, 0) - 1), 0).rgb * 255.0 + 0.5); }
  /** own: the country's colour. bare: how much the kind of land shows. tint: what stays of the country's colour in it. shown: how far the steps have come up. */
  vec3 stepped(vec3 own, float bare, float tint, float shown, int kind) {
    ivec2 p = ivec2(gl_FragCoord.xy * uStepScale);
    vec3 here = stepAt(p);
    // ground just past a side face, away from the light, lies in a hard shadow
    float dark = 1.0;
    // the taller the ground, the farther its shadow reaches, and it thins out as it goes
    if (here.y < 1.0) for (int j = 1; j <= 5; j++) {
      float over = stepAt(p - ivec2(floor(uStepWay * (uStepLen + float(j) * uStepGap) + 0.5))).x - here.x;
      if (over > 0.5) dark = min(dark, 1.0 - uStepDark * shown * clamp((over + 2.5 - float(j)) * 0.6, 0.0, 1.0) * (1.0 - float(j - 1) * 0.13));
    }
    int reach = max(1, int(uStepReach + 0.5)); ivec2 sun = ivec2(floor(uStepWay * max(1.0, uStepReach * 1.5) + 0.5));
    vec3 sum = vec3(0.0);
    for (int k = 0; k < 4; k++) {
      ivec2 q = p + ivec2(k & 1, k >> 1);
      vec3 v = stepAt(q);
      int land = v.z > 0.5 ? int(v.z) : kind;
      vec3 c = mix(own, mix(mix(uKinds[land], uSnow, snowOn(land) * 0.92), own, tint), bare);
      if (v.y > 0.5) c *= mix(1.0, uStepShade, shown);
      else {
        c = mix(c, uLight, min(v.x * uStepLift, 0.45) * shown) * mix(uStepCool, vec3(1.0), dark);
        if (stepAt(q - sun).x < v.x) c = mix(c, uLight, uStepEdge * shown); // the edge turned to the sun
        else if (stepAt(q + ivec2(reach, 0)).x < v.x || stepAt(q - ivec2(reach, 0)).x < v.x || stepAt(q + ivec2(0, reach)).x < v.x || stepAt(q - ivec2(0, reach)).x < v.x) c = mix(c, uStepLine, uStepInk * shown);
      }
      sum += c;
    }
    return sum * 0.25;
  }
`;

const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

export class Steps {
  readonly uniforms: Record<string, THREE.IUniform>;
  private scene = new THREE.Scene();
  private target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private sides: THREE.ShaderMaterial[] = [];
  private seen = ''; private dead = false;
  /** Triangles in the last picture of the steps (0: none is drawn), for the checks and the speed test. */
  drawn = 0;

  constructor(private strong: boolean, private onChange: () => void) {
    const S = STEPS, len = Math.hypot(S.side[0], S.side[1]);
    this.uniforms = {
      uSteps: { value: this.target.texture }, uStepScale: { value: 1 }, uStepLen: { value: 1 }, uStepGap: { value: 1 }, uStepReach: { value: 1 }, uStepDark: { value: S.shadow.dark }, uStepShade: { value: S.sideShade }, uStepEdge: { value: S.edge }, uStepCool: { value: rgb(S.shadow.colour) }, uStepLift: { value: S.lift }, uStepInk: { value: S.ink },
      uStepWay: { value: new THREE.Vector2(S.side[0] / len, -S.side[1] / len) }, uKinds: { value: [S.kinds.GRASSLAND, ...Object.values(S.kinds)].map(rgb) }, uLight: { value: rgb(S.light) }, uSnow: { value: rgb('#f4f6f5') }, uCold: { value: ['GRASSLAND', ...KINDS].map((k) => new THREE.Vector2(COLDER[k as TerrainId] ?? 0, SNOW.dry[k as TerrainId] ?? 1)) }, uStepLine: { value: rgb('#2b2622') },
    };
    void this.load();
  }

  /** Day or night: how bright the kinds of land stand, and the ink round them. */
  setLight(level: number, ink: THREE.Vector3) {
    const u = this.uniforms, of = (h: string) => { const c = rgb(h), grey = c.x * 0.3 + c.y * 0.59 + c.z * 0.11; return level === 1 ? c : c.lerp(new THREE.Vector3(grey, grey, grey), 0.2).multiplyScalar(level); };
    u.uKinds.value = [STEPS.kinds.GRASSLAND, ...Object.values(STEPS.kinds)].map(of); u.uLight.value = rgb(STEPS.light).multiplyScalar(level === 1 ? 1 : level + 0.14); u.uStepLine.value = ink.clone(); u.uSnow.value = of('#f4f6f5');
  }

  private async load() {
    const xy = zoneCorners(), n = xy.length / 2;
    const [head, bin] = await Promise.all([fetch('/data/map/steps.json').then((r) => r.json() as Promise<Head>), fetch('/data/map/steps.bin').then((r) => r.arrayBuffer())]);
    if (this.dead || !n) return;
    const { kind, index } = readSteps(head, bin, allZones(), n), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; ) { // a slice at a time, so the start does not stand still
      for (const end = Math.min(n, i + 40_000); i < end; i++) { const [lng, lat] = invEqualEarth(xy[i * 2], xy[i * 2 + 1]), c = Math.cos(lat); pos[i * 3] = c * Math.sin(lng) * 1.00063; pos[i * 3 + 1] = Math.sin(lat) * 1.00063; pos[i * 3 + 2] = c * Math.cos(lng) * 1.00063; }
      await new Promise((r) => setTimeout(r)); if (this.dead) return;
    }
    const position = new THREE.BufferAttribute(pos, 3), aKind = new THREE.BufferAttribute(kind, 1), idx = new THREE.BufferAttribute(index, 1);
    head.counts.forEach((count, step) => {
      // painter's order: a step's side face, then its top, then the step above it
      for (const side of step ? [1, 0] : [0]) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', position); g.setAttribute('aKind', aKind); g.setIndex(idx); g.setDrawRange(0, count); g.boundingSphere = wholeGlobe();
        const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uShift: { value: new THREE.Vector2() }, uStep: { value: step }, uSide: { value: side } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
        if (side) this.sides.push(m);
        const mesh = new THREE.Mesh(g, m); mesh.renderOrder = step * 2 + 1 - side; mesh.frustumCulled = false; this.scene.add(mesh);
      }
    });
    this.onChange();
  }
  get ready() { return this.scene.children.length > 0; }

  /** Before the map is drawn: the picture of the steps, made again only when the view has changed. `w`, `h` in screen px at 100%. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, w: number, h: number) {
    if (!this.ready) return;
    const dpr = renderer.getPixelRatio(), fine = this.strong && w * h * dpr * dpr < 4.2e6 ? 2 : 1, W = Math.round(w * dpr) * fine, H = Math.round(h * dpr) * fine, u = this.uniforms;
    u.uStepScale.value = fine; u.uStepLen.value = Math.hypot(STEPS.side[0], STEPS.side[1]) * fine * dpr; u.uStepGap.value = (STEPS.shadow.px / 3) * fine * dpr; u.uStepReach.value = fine * dpr;
    camera.updateMatrixWorld();
    const view = `${W} ${H} ${camera.matrixWorld.elements.join()} ${camera.projectionMatrix.elements.join()}`; if (view === this.seen) return; this.seen = view;
    if (this.target.width !== W || this.target.height !== H) this.target.setSize(W, H);
    for (const m of this.sides) (m.uniforms.uShift.value as THREE.Vector2).set((STEPS.side[0] * 2) / w, (-STEPS.side[1] * 2) / h);
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(this.scene, camera); this.drawn = renderer.info.render.triangles;
    renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha);
  }

  dispose() { this.dead = true; this.target.dispose(); this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
}
