/**
 * The land and the sea as the player sees them (config/mapLook). One shader paints every province: the country's flat colour from
 * far; nearer, the land in flat cut steps along the zones (Steps), each zone in the flat colour of its kind of land with the country's
 * colour glowing along the borders; and stripes in both colours
 * where somebody holds or is taking what belongs to another. The lines are drawn over it (Lines), the names over those (Names).
 */
import * as THREE from 'three';
import { LOOK, MAP_LIGHT, STEPS } from '@/config/mapLook';
import { GLOBE } from '@/config/gameConfig';
import type { LightName } from '@/config/tokens';
import { grain, GRAIN } from '@/lib/paperGrain';
import { FIRST_USE } from '@/config/nuclear';
import type { Nation, Province } from '@/types';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { useNuclearStore } from '@/store/nuclearStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { useLit } from '@/store/lit';
import { PaperRivers } from '@/map/art/PaperRivers';
import { Lines } from './Lines';
import { Sides } from './sides';
import { spotOf, warmthAt } from '@/sim/seasons';
import { KINDS, Steps, STEPS_GLSL } from './Steps';

const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const UV = /* glsl */ `
  vec2 uvOf(vec3 p) { vec3 n = normalize(p); return vec2(atan(n.x, n.z) / 6.283185307 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / 3.141592654); }
`;
/** The sheet the map is drawn on: its grain lies on the ground, at about the same size at every zoom (two sizes fade into each other). */
const PAPER = /* glsl */ `
  uniform sampler2D uGrain;
  uniform float uGrainOn, uSheet;
  vec3 paper(vec3 c, vec2 uv) {
    vec2 at = vec2(uv.x * 2.0 * cos((0.5 - uv.y) * 3.14159), uv.y);
    float z = floor(log2(uSheet)), k = log2(uSheet) - z, big = exp2(z);
    float g = mix(textureGrad(uGrain, at * big, vec2(0.0), vec2(0.0)).r, textureGrad(uGrain, at * big * 2.0, vec2(0.0), vec2(0.0)).r, smoothstep(0.3, 0.7, k));
    return clamp(c + (g - 0.5) * 2.0 * uGrainOn, 0.0, 1.0);
  }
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
  uniform float uPaletteW, uRise, uGround, uTint, uBandOn, uHoverId, uSelId, uHover, uPicked, uStripe, uHiNation, uOrder, uKeep, uMix, uLeast, uAsked;
  uniform vec3 uBrass, uTone;
  uniform vec2 uView;
  ${UV}${STEPS_GLSL}${PAPER}
  /** A flag's colour as flat paint of this light. */
  vec3 paint(vec3 c) { float g = dot(c, vec3(0.3, 0.59, 0.11)); return mix(mix(mix(vec3(g), c, uKeep), uTone, uMix), vec3(1.0), max(0.0, (uLeast - g) / (1.0 - g))); }
  void main() {
    int id = int(vId + 0.5);
    ivec2 at = ivec2(id % int(uPaletteW), id / int(uPaletteW));
    vec3 own = texelFetch(uPalette, at, 0).rgb;
    vec2 uv = uvOf(vP);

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
    if (uAsked < 0.5 && uOrder < 0.5) own = paint(own); // a question or an order has its own plain colours

    vec3 col = own;
    vec3 land = texelFetch(uWaste, ivec2(id % 4096, id / 4096), 0).rgb; gWarm = land.b * 80.0 - 40.0;
    if (uRise > 0.003 || uGround > 0.003) {
      float band = texture2D(uBand, gl_FragCoord.xy / uView).r;
      float keep = smoothstep(0.0, 0.75, band) * uBandOn;
      col = stepped(own, uGround * (1.0 - keep), uTint + stripe * 0.55, uRise, int(land.g * 255.0 + 0.5));
    }
    float waste = land.r;
    col = mix(col, vec3(dot(col, vec3(0.333))) * vec3(0.62, 0.55, 0.5), waste);
    if (uHiNation > 0.5) {
      // choosing a country: it glows, the rest steps back
      bool it = abs(texelFetch(uNationTex, at, 0).r - uHiNation) < 0.5;
      col = it ? mix(col, vec3(1.0), 0.18) : col * 0.72;
    }
    if (abs(vId - uHoverId) < 0.5) col = mix(col, vec3(1.0), uHover);
    if (abs(vId - uSelId) < 0.5) col = mix(col, uBrass, uPicked) * 1.06;
    gl_FragColor = vec4(paper(col, uv), 1.0);
  }
`;

const seaVert = 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const seaFrag = /* glsl */ `
  precision highp float;
  varying vec3 vP;
  uniform vec3 uSea, uShelfA, uShelfB;
  uniform sampler2D uShore;
  uniform float uShoreOn;
  ${UV}${PAPER}
  void main() {
    // flat water, two shades lighter towards the coast, each with a cut edge
    vec2 uv = uvOf(vP); float near = uShoreOn * textureLod(uShore, uv, 0.0).r, e = fwidth(near) + 0.002;
    vec3 c = mix(uSea, uShelfA, smoothstep(${LOOK.shelf[0]} - e, ${LOOK.shelf[0]} + e, near));
    c = mix(c, uShelfB, smoothstep(${LOOK.shelf[1]} - e, ${LOOK.shelf[1]} + e, near));
    gl_FragColor = vec4(paper(c, uv), 1.0);
  }
`;
const flatFrag = 'uniform vec3 uFlat; void main() { gl_FragColor = vec4(uFlat, 1.0); }';

export interface LandShared {
  fillGeo: THREE.BufferGeometry;
  provinces: Province[];
  nations: Nation[];
  palette: THREE.IUniform; paletteW: THREE.IUniform; hoverId: THREE.IUniform; selId: THREE.IUniform; hiNation: THREE.IUniform; nationTex: THREE.IUniform;
  ocean: THREE.ShaderMaterial; lake: THREE.ShaderMaterial;
  shore: THREE.IUniform; shoreOn: THREE.IUniform;
  strong: boolean;
  light: LightName;
}

export class LandLayer {
  readonly group = new THREE.Group();
  readonly sides: Sides;
  readonly lines: Lines;
  readonly steps: Steps;
  private land: THREE.ShaderMaterial;
  private rivers: PaperRivers;
  private waste = new Uint8Array(4096 * 16 * 4); // by province: wasteland or not, its kind of land where no zone lies, and how warm its plain is (for the snow)
  private wasteTex = new THREE.DataTexture(this.waste, 4096, 16, THREE.RGBAFormat, THREE.UnsignedByteType);
  private lastWaste = 0;
  private warmAt = -1;
  private spots: [number, { lat: number; lon: number }][] = [];
  private sheet = { value: 1 };
  private sea: Record<'uSea' | 'uShelfA' | 'uShelfB' | 'uFlat', THREE.IUniform<THREE.Vector3>> = { uSea: { value: new THREE.Vector3() }, uShelfA: { value: new THREE.Vector3() }, uShelfB: { value: new THREE.Vector3() }, uFlat: { value: new THREE.Vector3() } };
  get riverPick() { return this.rivers.pick; }
  /** Which provinces a warhead has turned to waste, for the living map. */
  get wasteland(): THREE.Texture { return this.wasteTex; }
  /** How far a map that colours whole provinces (a question, an order, another view) stands before the ground itself, 0 to 1. */
  plain(): number { const view = useUIStore.getState().activeOverlay; return (this.land.uniforms.uAsked.value as number) > 0 || (view !== 'terrain' && view !== 'sovereignty') ? 1 : useLit.getState().ok ? 0.7 : 0; }
  /** The slow changes, when only the living map is drawn. */
  tick() { const now = performance.now(); if (now - this.lastWaste > 2000) { this.lastWaste = now; this.syncWaste(); } }

  constructor(shared: LandShared, private onChange: () => void) {
    this.sides = new Sides(shared.provinces, shared.nations);
    this.lines = new Lines(this.sides, onChange);
    this.steps = new Steps(shared.strong, onChange);
    for (const p of shared.provinces) this.waste[p.id * 4 + 1] = KINDS.indexOf(p.data.terrain) + 1;
    this.spots = shared.provinces.filter((p) => !p.isSea && p.centroid).map((p) => [p.id, spotOf(p.centroid)]);
    this.syncWaste(); this.wasteTex.needsUpdate = true;
    const grainTex = new THREE.DataTexture(Uint8Array.from(grain(), (v) => Math.max(0, Math.min(255, 128 + v * 127))), GRAIN, GRAIN, THREE.RedFormat, THREE.UnsignedByteType);
    grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.magFilter = grainTex.minFilter = THREE.LinearFilter; grainTex.needsUpdate = true;
    const paper = { uGrain: { value: grainTex }, uGrainOn: { value: LOOK.grain.strength }, uSheet: this.sheet };
    this.land = new THREE.ShaderMaterial({
      vertexShader: landVert, fragmentShader: landFrag,
      uniforms: {
        ...this.steps.uniforms, uR: { value: 1.00063 },
        uPalette: shared.palette, uPaletteW: shared.paletteW, uHoverId: shared.hoverId, uSelId: shared.selId, uHiNation: shared.hiNation, uNationTex: shared.nationTex,
        uSides: { value: this.sides.texture }, uColours: { value: this.sides.colours }, uWaste: { value: this.wasteTex }, uBand: { value: this.lines.band.texture },
        uRise: { value: 0 }, uGround: { value: 0 }, uTint: { value: LOOK.ground.tint }, uBandOn: { value: LOOK.band.strength }, ...paper, uKeep: { value: 1 }, uMix: { value: 0 }, uLeast: { value: 0 }, uTone: { value: new THREE.Vector3() }, uAsked: { value: 0 }, uHover: { value: LOOK.hover }, uPicked: { value: LOOK.picked },
        uStripe: { value: 1000 }, uOrder: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) }, uBrass: { value: new THREE.Vector3() },
      },
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    });
    const mesh = new THREE.Mesh(shared.fillGeo, this.land); mesh.renderOrder = 0.2; mesh.frustumCulled = false;
    this.rivers = new PaperRivers(onChange);
    this.group.add(mesh, this.rivers.group, this.lines.group);
    const o = shared.ocean; o.vertexShader = seaVert; o.fragmentShader = seaFrag;
    Object.assign(o.uniforms, { uSea: this.sea.uSea, uShelfA: this.sea.uShelfA, uShelfB: this.sea.uShelfB, uShore: shared.shore, uShoreOn: shared.shoreOn, ...paper });
    o.needsUpdate = true;
    const l = shared.lake; l.fragmentShader = flatFrag; l.uniforms.uFlat = this.sea.uFlat; l.needsUpdate = true;
    this.setLight(shared.light);
  }

  /** Day or night: the same drawing in other colours. */
  setLight(light: LightName) {
    const M = MAP_LIGHT[light], u = this.land.uniforms, s = this.sea;
    s.uSea.value.copy(rgb(M.sea)); s.uShelfA.value.copy(rgb(M.shelf[0])); s.uShelfB.value.copy(rgb(M.shelf[1])); s.uFlat.value.copy(rgb(M.lake));
    u.uKeep.value = M.fill.keep; u.uMix.value = M.fill.mix; u.uLeast.value = M.fill.least; (u.uTone.value as THREE.Vector3).copy(rgb(M.fill.tone)); (u.uBrass.value as THREE.Vector3).copy(rgb(M.picked));
    this.rivers.setColors(rgb(M.river), rgb(M.bank)); this.lines.setInk(rgb(M.ink)); this.steps.setLight(M.level, rgb(M.ink));
    this.onChange();
  }

  /** The world changed: who owns, holds or is taking what. */
  sync(owners = false) { const c = this.sides.sync(); if (c.held || owners) this.lines.sort(true); if (c.any) this.onChange(); }
  /** Who fights whom changed. */
  fronts() { this.lines.sort(false); this.onChange(); }
  /** A question is shown on the map: the colours come as they are, one flat colour a place (OverlayController paints them). */
  setAsked(on: boolean) { this.land.uniforms.uAsked.value = on ? 1 : 0; this.onChange(); }

  /** Per frame, before the map is drawn. True while something still moves by itself. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, alt: number, w: number, h: number): boolean {
    const u = this.land.uniforms, scale = renderer.getPixelRatio(), px = (2 * Math.tan((GLOBE.fov * Math.PI) / 360) * alt) / (h * scale);
    const ramp = (b: { start: number; full: number }) => Math.max(0, Math.min(1, (b.start - alt) / (b.start - b.full)));
    const view = useUIStore.getState().activeOverlay, real = view === 'terrain' && !(this.land.uniforms.uAsked.value as number), asked = (this.land.uniforms.uAsked.value as number) > 0, data = asked || (!real && view !== 'sovereignty'), lit = !!useLit.getState().ok;
    const ground = real ? 1 : data ? 0 : lit ? 0 : ramp(LOOK.ground);
    const rise = ramp(STEPS) * (data || lit ? 0.6 : 1); u.uRise.value = rise;
    u.uGround.value = ground; u.uTint.value = real ? 0 : LOOK.ground.tint; u.uBandOn.value = real ? 0 : LOOK.band.strength;
    u.uOrder.value = lit ? 1 : 0; (u.uView.value as THREE.Vector2).set(w * scale, h * scale);
    u.uStripe.value = 2 ** Math.round(Math.log2(Math.PI / (px * scale * 22)));
    this.sheet.value = Math.PI / (px * LOOK.grain.sheet * scale);
    const now = performance.now(); if (now - this.lastWaste > 2000) { this.lastWaste = now; this.syncWaste(); }
    if (rise > 0 || ground > 0) this.steps.render(renderer, camera, w, h);
    this.rivers.update(camera, alt, h);
    this.lines.render(renderer, camera, alt, w, h, scale, real ? 0 : ground);
    return false;
  }

  /** Provinces a warhead has turned to wasteland show grey. */
  private syncWaste() {
    const hours = useSimStore.getState().gameHours; let changed = false;
    for (const k of Object.keys(useNuclearStore.getState().fallout)) { const id = +k, v = falloutUnrestAt(id, hours) / FIRST_USE.falloutUnrest.HYDROGEN >= 0.35 ? 255 : 0; if (this.waste[id * 4] !== v) { this.waste[id * 4] = v; changed = true; } }
    const at = Math.floor(hours / 24); if (at !== this.warmAt) { this.warmAt = at; changed = true; for (const [id, s] of this.spots) this.waste[id * 4 + 2] = Math.max(0, Math.min(255, Math.round(((warmthAt(s.lat, s.lon, hours) + 40) / 80) * 255))); this.onChange(); }
    if (changed) this.wasteTex.needsUpdate = true;
  }

  dispose() { this.land.dispose(); this.rivers.dispose(); this.lines.dispose(); this.steps.dispose(); this.sides.dispose(); this.wasteTex.dispose(); }
}
