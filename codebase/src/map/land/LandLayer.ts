/**
 * The land and the sea as the player sees them (config/mapLook). One shader paints every province: the country's flat colour with
 * soft relief from far, the real ground from near with the colour kept as a band along the borders, and stripes in both colours
 * where somebody holds or is taking what belongs to another. The lines are drawn over it (Lines), the names over those (Names).
 */
import * as THREE from 'three';
import { LOOK, TILES } from '@/config/mapLook';
import { FIRST_USE } from '@/config/nuclear';
import type { Nation, Province } from '@/types';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { useNuclearStore } from '@/store/nuclearStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { useUIStore } from '@/store/uiStore';
import { useLit } from '@/store/lit';
import { PaperRivers } from '@/map/art/PaperRivers';
import { GROUND_GLSL, GroundTiles } from './GroundTiles';
import { Lines } from './Lines';
import { Sides } from './sides';

const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const UV = /* glsl */ `
  vec2 uvOf(vec3 p) { vec3 n = normalize(p); return vec2(atan(n.x, n.z) / 6.283185307 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / 3.141592654); }
`;
const RELIEF = /* glsl */ `
  // alpha is relief: flat ground sits at 0.7, light above it, shadow under it
  float light(float a, float k) { float d = (a - 0.7) * k; return 1.0 + (d > 0.0 ? d * 0.9 : d * 1.25); }
`;

const landVert = /* glsl */ `
  attribute float aId;
  uniform float uR;
  flat varying float vId;
  varying vec3 vP;
  void main() {
    vId = aId; vP = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(normalize(position) * uR, 1.0);
  }
`;
const landFrag = /* glsl */ `
  precision highp float;
  flat varying float vId;
  varying vec3 vP;
  uniform sampler2D uPalette, uSides, uColours, uWaste, uBand, uNationTex;
  uniform float uPaletteW, uRelief, uGround, uTint, uBandOn, uDim, uHoverId, uSelId, uHover, uPicked, uStripe, uHiNation, uAlt, uOurs, uOrder;
  uniform vec3 uBrass;
  uniform vec2 uView;
  ${UV}${RELIEF}${GROUND_GLSL}
  // whole-number noise: the usual sine trick runs out of digits this far from the origin and leaves stripes
  uvec2 mixed(ivec2 p) { uvec2 q = uvec2(p) * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; return uvec2(n, n * 3812015801u); }
  vec2 hash2(ivec2 p) { return vec2(mixed(p) >> 8u) / 16777216.0; }
  float noise(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i).x, hash2(i + ivec2(1, 0)).x, f.x), mix(hash2(i + ivec2(0, 1)).x, hash2(i + ivec2(1, 1)).x, f.x), f.y); }
  /** Kilometres on the nearest side of a cube round the world: square everywhere, unlike degrees. */
  vec2 flatKm(vec3 n) { vec3 a = abs(n); vec2 q = a.x > a.y && a.x > a.z ? n.zy / a.x : a.y > a.z ? n.xz / a.y : n.xy / a.z; return atan(q) * 6371.0; }
  float fbm(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.3) * 0.15 + noise(p * 8.3) * 0.08; }
  /** Fields: which one this is (x, y) and how near its hedge (z, 0 on it). */
  vec3 field(vec2 p) {
    ivec2 i = ivec2(floor(p)); vec2 f = fract(p), id = vec2(0.0); float a = 9.0, b = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 o = ivec2(x, y); vec2 h = hash2(i + o), d = vec2(o) + 0.15 + h * 0.7 - f; float r = max(abs(d.x) * 1.1, abs(d.y)); if (r < a) { b = a; a = r; id = hash2(i + o + 91); } else if (r < b) b = r; }
    return vec3(id, b - a);
  }
  void main() {
    int id = int(vId + 0.5);
    ivec2 at = ivec2(id % int(uPaletteW), id / int(uPaletteW));
    vec3 own = texelFetch(uPalette, at, 0).rgb;
    vec2 uv = uvOf(vP);
    vec4 g = ground(uv);
    float lit = light(g.a, uRelief);

    // ground held by somebody else, or being taken: stripes in both colours, wide as the taking has come
    vec4 s = texelFetch(uSides, at, 0);
    float part = 0.0; vec3 by = own;
    if (s.g != s.r) { part = 0.5; by = texelFetch(uColours, ivec2(int(s.g + 0.5), 0), 0).rgb; }
    else if (s.b > 0.5) { part = 0.5 * s.a; by = texelFetch(uColours, ivec2(int(s.b + 0.5), 0), 0).rgb; }
    float stripe = 0.0;
    if (part > 0.0) {
      float w = (uv.x * 2.0 * cos((0.5 - uv.y) * 3.14159) + uv.y) * uStripe, f = fract(w), e = fwidth(w);
      stripe = smoothstep(0.0, e, f) * (1.0 - smoothstep(part, part + e, f));
    }
    stripe *= 1.0 - uOrder * 0.8; // while an order is given, its colours come first
    own = mix(own, by, stripe);

    vec3 col = own * lit;
    if (uGround > 0.003) {
      vec3 real = g.rgb;
      // close to the ground the picture runs out of detail: fine grain, coarser where it is green (woods), finer where it is bare
      float close = smoothstep(0.11, 0.035, uAlt);
      if (close > 0.0) {
        // what kind of ground the picture shows: woods are dark and green, farmland light and green or straw, the rest is bare
        float lum = dot(real, vec3(0.3, 0.59, 0.11)), green = real.g - max(real.r * 0.96, real.b), sat = max(real.r, max(real.g, real.b)) - min(real.r, min(real.g, real.b));
        float snow = smoothstep(0.72, 0.85, lum) * smoothstep(0.2, 0.08, sat), wood = smoothstep(0.0, 0.05, green) * smoothstep(0.47, 0.36, lum);
        float flat_ = smoothstep(0.10, 0.03, abs(g.a - 0.7)), farm = flat_ * smoothstep(-0.05, 0.0, green) * (1.0 - wood) * smoothstep(0.74, 0.64, lum) * (1.0 - snow);
        vec2 q = flatKm(normalize(vP));
        float rough = fbm(q * 0.22) - 0.5, fine = fbm(q * 1.3) - 0.5;
        real *= 1.0 + (rough * 0.24 + fine * 0.2) * close * (1.0 - snow * 0.7);
        if (farm > 0.01) {
          vec3 f = field(q * 0.42 + vec2(noise(q * 0.12), noise(q * 0.12 + 40.0)) * 1.1);
          vec3 crop = mix(vec3(0.90, 1.0, 0.80), vec3(1.10, 1.03, 0.86), f.x) * (0.9 + f.y * 0.2);
          real = mix(real, real * crop, farm * close * 0.75);
          real *= 1.0 - (1.0 - smoothstep(0.02, 0.07, f.z)) * 0.16 * farm * close;
        }
        if (wood > 0.01) { float c = noise(q * 3.1) * 0.6 + noise(q * 6.7) * 0.4; real *= 1.0 + (c - 0.5) * 0.55 * wood * close; }
      }
      real = mix(real, own * (0.35 + 0.9 * dot(real, vec3(0.3, 0.59, 0.11))), uTint + stripe * 0.55);
      float band = texture2D(uBand, gl_FragCoord.xy / uView).r;
      float keep = smoothstep(0.0, 0.75, band) * uBandOn;
      col = mix(col, real, uGround * (1.0 - keep));
    }
    float waste = texelFetch(uWaste, ivec2(id % 4096, id / 4096), 0).r;
    col = mix(col, vec3(dot(col, vec3(0.333))) * vec3(0.62, 0.55, 0.5), waste);
    if (uHiNation > 0.5) {
      // choosing a country: it glows, the rest steps back
      bool it = abs(texelFetch(uNationTex, at, 0).r - uHiNation) < 0.5;
      col = it ? mix(col, vec3(1.0), 0.18) : col * 0.72;
    }
    // behind a question ours stays in its colour, the rest steps back
    if (uDim > 0.0) { bool ours = abs(s.r - uOurs) < 0.5; float grey = dot(col, vec3(0.3, 0.59, 0.11)); col = ours ? col * (1.0 - uDim * 0.12) : mix(col, vec3(grey), uDim * 0.75) * (1.0 - uDim); }
    if (abs(vId - uHoverId) < 0.5) col = mix(col, vec3(1.0), uHover);
    if (abs(vId - uSelId) < 0.5) col = mix(col, uBrass, uPicked) * 1.06;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const seaVert = 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const seaFrag = /* glsl */ `
  precision highp float;
  varying vec3 vP;
  uniform vec3 uDeep, uMid, uShelf;
  uniform sampler2D uShore, uFloor;
  uniform float uShoreOn, uDim;
  ${UV}
  void main() {
    vec2 uv = uvOf(vP);
    // a picture of the sea's floor: light over the shelves, dark over the deep
    float depth = textureLod(uFloor, uv, 0.0).r, near = uShoreOn * textureLod(uShore, uv, 0.0).r;
    vec3 c = mix(uDeep, uMid, smoothstep(0.18, 0.55, depth));
    c = mix(c, uShelf, smoothstep(0.5, 0.95, depth) * 0.45 + near * near * 0.35);
    gl_FragColor = vec4(c * (1.0 - uDim * 0.7), 1.0);
  }
`;
const flatFrag = 'uniform vec3 uFlat; uniform float uDim; void main() { gl_FragColor = vec4(uFlat * (1.0 - uDim * 0.7), 1.0); }';

export interface LandShared {
  fillGeo: THREE.BufferGeometry;
  provinces: Province[];
  nations: Nation[];
  palette: THREE.IUniform; paletteW: THREE.IUniform; hoverId: THREE.IUniform; selId: THREE.IUniform; hiNation: THREE.IUniform; nationTex: THREE.IUniform;
  ocean: THREE.ShaderMaterial; lake: THREE.ShaderMaterial;
  shore: THREE.IUniform; shoreOn: THREE.IUniform;
  strong: boolean;
}

export class LandLayer {
  readonly group = new THREE.Group();
  readonly sides: Sides;
  readonly lines: Lines;
  readonly tiles: GroundTiles;
  private land: THREE.ShaderMaterial;
  private rivers: PaperRivers;
  private waste = new Uint8Array(4096 * 16);
  private wasteTex = new THREE.DataTexture(this.waste, 4096, 16, THREE.RedFormat, THREE.UnsignedByteType);
  private lastWaste = 0;
  private dim = { value: 0 };
  private ours = { value: -1 };
  private dimTo = 0;
  private floor: THREE.IUniform = { value: null };
  get riverPick() { return this.rivers.pick; }

  constructor(shared: LandShared, private onChange: () => void) {
    this.sides = new Sides(shared.provinces, shared.nations);
    this.lines = new Lines(this.sides, onChange);
    this.tiles = new GroundTiles(shared.strong ? TILES.kept.high : TILES.kept.low, shared.strong ? 2 : 1, onChange);
    this.wasteTex.needsUpdate = true;
    this.land = new THREE.ShaderMaterial({
      vertexShader: landVert, fragmentShader: landFrag,
      uniforms: {
        ...this.tiles.uniforms, uR: { value: 1.00063 },
        uPalette: shared.palette, uPaletteW: shared.paletteW, uHoverId: shared.hoverId, uSelId: shared.selId, uHiNation: shared.hiNation, uOurs: this.ours, uNationTex: shared.nationTex,
        uSides: { value: this.sides.texture }, uColours: { value: this.sides.colours }, uWaste: { value: this.wasteTex }, uBand: { value: this.lines.band.texture },
        uRelief: { value: 0 }, uGround: { value: 0 }, uTint: { value: LOOK.ground.tint }, uBandOn: { value: LOOK.band.strength }, uDim: this.dim, uHover: { value: LOOK.hover }, uPicked: { value: LOOK.picked },
        uStripe: { value: 1000 }, uAlt: { value: 1 }, uOrder: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) }, uBrass: { value: rgb('#e9b949') },
      },
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    });
    const mesh = new THREE.Mesh(shared.fillGeo, this.land); mesh.renderOrder = 0.2; mesh.frustumCulled = false;
    this.rivers = new PaperRivers(onChange);
    this.rivers.setColors(rgb(LOOK.river.water), rgb(LOOK.river.bank));
    this.group.add(mesh, this.rivers.group, this.lines.group);
    const o = shared.ocean; o.vertexShader = seaVert; o.fragmentShader = seaFrag;
    Object.assign(o.uniforms, { uDeep: { value: rgb(LOOK.sea.deep) }, uMid: { value: rgb(LOOK.sea.mid) }, uShelf: { value: rgb(LOOK.sea.shelf) }, uFloor: this.floor, uShore: shared.shore, uShoreOn: shared.shoreOn, uDim: this.dim });
    o.needsUpdate = true;
    new THREE.TextureLoader().load(TILES.floor, (t) => { t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; this.floor.value = t; onChange(); });
    const l = shared.lake; l.fragmentShader = flatFrag; Object.assign(l.uniforms, { uFlat: { value: rgb(LOOK.lake) }, uDim: this.dim }); l.needsUpdate = true;
  }

  /** The world changed: who owns, holds or is taking what. */
  sync(owners = false) { const c = this.sides.sync(); if (c.held || owners) this.lines.sort(true); if (c.any) this.onChange(); }
  /** Who fights whom changed. */
  fronts() { this.lines.sort(false); this.onChange(); }
  /** Darken the map behind a question shown on it. */
  setDim(on: boolean) { this.ours.value = this.sides.numberOf(playerActor() ?? ''); this.dimTo = on ? LOOK.dim : 0; this.onChange(); }

  /** Per frame, before the map is drawn. True while something still moves by itself. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, alt: number, w: number, h: number): boolean {
    const u = this.land.uniforms, scale = renderer.getPixelRatio(), px = (2 * Math.tan((camera.fov * Math.PI) / 360) * alt) / (h * scale);
    const ramp = (b: { start: number; full: number }) => Math.max(0, Math.min(1, (b.start - alt) / (b.start - b.full)));
    const view = useUIStore.getState().activeOverlay, real = view === 'satellite' || view === 'terrain', data = !real && view !== 'sovereignty', lit = !!useLit.getState().ok;
    const ground = real ? 1 : data ? 0 : ramp(LOOK.ground) * (lit ? 0.25 : 1);
    u.uRelief.value = real ? 0 : ramp(LOOK.relief) * LOOK.relief.amount * (data ? 0.6 : 1);
    u.uGround.value = ground; u.uTint.value = real ? 0 : LOOK.ground.tint; u.uBandOn.value = real ? 0 : LOOK.band.strength;
    u.uOrder.value = lit ? 1 : 0; u.uAlt.value = alt; (u.uView.value as THREE.Vector2).set(w * scale, h * scale);
    u.uStripe.value = 2 ** Math.round(Math.log2(Math.PI / (px * scale * 22)));
    const moving = Math.abs(this.dim.value - this.dimTo) > 0.004; this.dim.value = moving ? this.dim.value + (this.dimTo - this.dim.value) * 0.2 : this.dimTo;
    const now = performance.now(); if (now - this.lastWaste > 2000) { this.lastWaste = now; this.syncWaste(); }
    const fading = this.tiles.update(renderer, camera, px, ground > 0 || alt < LOOK.relief.start);
    this.rivers.update(camera, alt, h);
    this.lines.render(renderer, camera, alt, w, h, scale, real ? 0 : ground);
    return moving || fading;
  }

  /** Provinces a warhead has turned to wasteland show grey. */
  private syncWaste() {
    const hours = useSimStore.getState().gameHours; let changed = false;
    for (const k of Object.keys(useNuclearStore.getState().fallout)) { const id = +k, v = falloutUnrestAt(id, hours) / FIRST_USE.falloutUnrest.STRATEGIC >= 0.35 ? 255 : 0; if (this.waste[id] !== v) { this.waste[id] = v; changed = true; } }
    if (changed) this.wasteTex.needsUpdate = true;
  }

  dispose() { this.land.dispose(); this.rivers.dispose(); this.lines.dispose(); this.tiles.dispose(); this.sides.dispose(); this.wasteTex.dispose(); }
}
