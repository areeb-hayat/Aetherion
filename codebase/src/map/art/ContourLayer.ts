/**
 * ContourLayer — the map as flat pastel countries that rise, past a certain zoom, into thin stacked
 * cut layers: each step a flat shade of the province's own country colour, with a darker side face and
 * an ink edge. Only elevation is drawn: no land-type marks. Water is one flat style, lower than the land, under a
 * paper grain; rivers are angular strips (PaperRivers).
 *
 * The step outlines are vectors baked by scripts/art/build-contours.mjs. They carry no owner, so they are
 * first painted into a screen-sized "how high is this pixel" buffer, and the province fill then colours
 * each pixel from it. Settings in CONTOUR (config/mapArt).
 */
import * as THREE from 'three';
import { CONTOUR } from '@/config/mapArt';
import { FIRST_USE } from '@/config/nuclear';
import type { ThemeName } from '@/config/tokens';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { useNuclearStore } from '@/store/nuclearStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { PaperRivers } from './PaperRivers';

const PI = Math.PI.toFixed(8);

const levelVert = /* glsl */ `
  uniform vec2 uShift; // clip space
  varying vec3 vP;
  void main() {
    float lng = (position.x - 0.5) * 2.0 * ${PI}, lat = (0.5 - position.y) * ${PI};
    vP = vec3(cos(lat) * sin(lng), sin(lat), cos(lat) * cos(lng)) * 1.001;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
    gl_Position.xy += uShift * gl_Position.w;
  }
`;
const levelFrag = /* glsl */ `
  uniform float uLevel, uSide;
  uniform vec3 uCam;
  varying vec3 vP;
  void main() {
    if (dot(normalize(vP), normalize(uCam)) < 1.0 / length(uCam)) discard; // far side of the globe
    gl_FragColor = vec4(uLevel / 255.0, uSide, 0.0, 1.0);
  }
`;

const landVert = /* glsl */ `
  attribute float aId;
  uniform float uR, uSelId;
  varying float vId, vSel;
  void main() {
    vId = aId;
    vSel = abs(aId - uSelId) < 0.5 ? 1.0 : 0.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(normalize(position) * uR, 1.0);
  }
`;

const landFrag = /* glsl */ `
  precision highp float;
  varying float vId, vSel;
  uniform sampler2D uLevels, uPalette, uWaste;
  uniform float uPaletteW, uReveal, uPastel, uNight, uChroma, uDpr, uHoverId, uSelId;
  uniform vec3 uCream, uInk, uHoverTint, uSelectTint;
  uniform float uInkAmt, uLift, uSideShade, uShadowMul, uSideLen, uShadowStep;
  uniform vec2 uSideDir;

  // r = step, g = 1 on a side face
  vec2 level(ivec2 p) {
    vec2 t = texelFetch(uLevels, clamp(p, ivec2(0), textureSize(uLevels, 0) - 1), 0).rg;
    return vec2(floor(t.r * 255.0 + 0.5), t.g);
  }
  void main() {
    int pid = int(vId + 0.5);
    ivec2 at = ivec2(pid % int(uPaletteW), pid / int(uPaletteW));
    vec3 pal = texelFetch(uPalette, at, 0).rgb;
    float grey = dot(pal, vec3(0.299, 0.587, 0.114));
    vec3 base = mix(pal, uCream, uPastel);
    base = mix(vec3(dot(base, vec3(0.299, 0.587, 0.114))), base, uChroma) * uNight;
    vec3 col = base;

    if (uReveal > 0.003) {
      // the level buffer is twice the screen, so four taps make smooth edges
      ivec2 p = ivec2(gl_FragCoord.xy) * 2;
      int reach = int(2.0 * uDpr + 0.5);
      // cast shadow: ground that lies just beyond a step's side face (away from the light, up and left) is one flat shade darker,
      // a hard-edged strip a few pixels wide, so a step reads as raised ground and not as one more border line
      float shade = 1.0;
      vec2 v0 = level(p);
      if (v0.y < 0.5) {
        for (int j = 1; j <= 3; j++) {
          ivec2 q = p - ivec2(floor(uSideDir * (uSideLen + float(j) * uShadowStep) + 0.5));
          if (level(q).x > v0.x) shade = uShadowMul;
        }
      }
      vec3 sum = vec3(0.0);
      for (int k = 0; k < 4; k++) {
        ivec2 q = p + ivec2(k & 1, k >> 1);
        vec2 v = level(q);
        vec3 c = mix(base, uCream * uNight, min(v.x * uLift, 0.5));
        c *= shade;
        if (v.y > 0.5) c = base * uSideShade * (1.0 + 0.02 * v.x);
        else if (level(q + ivec2(reach, 0)).x < v.x || level(q - ivec2(reach, 0)).x < v.x || level(q + ivec2(0, reach)).x < v.x || level(q - ivec2(0, reach)).x < v.x)
          c = mix(c, uInk, uInkAmt);
        sum += c;
      }
      col = mix(base, sum * 0.25, uReveal);
    }

    float waste = texelFetch(uWaste, ivec2(pid % 4096, pid / 4096), 0).r;
    col = mix(col, vec3(dot(col, vec3(0.333))) * vec3(0.6, 0.54, 0.5), waste);
    if (abs(vId - uHoverId) < 0.5) col = mix(col, uHoverTint, 0.2);
    // the selected province is a lifted paper piece: its own colour, solid and brighter
    // (its shadow and ink outline are drawn over the map by SelectedPiece)
    if (vSel > 0.5) col = clamp(mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 1.6) * mix(1.6, 1.08, step(0.9, uNight)), 0.0, 1.0);
    gl_FragColor = vec4(col, 1.0);
  }
`;

// the land's cut edge: the same fill, nudged down the screen and drawn first, so it only shows over water
const coastVert = /* glsl */ `
  uniform float uR;
  uniform vec2 uShift;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(normalize(position) * uR, 1.0);
    gl_Position.xy += uShift * gl_Position.w;
  }
`;
const coastFrag = 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }';

export interface ContourShared {
  fillGeo: THREE.BufferGeometry;
  palette: THREE.IUniform;
  paletteW: THREE.IUniform;
  hoverId: THREE.IUniform;
  selId: THREE.IUniform;
  ocean: THREE.ShaderMaterial;
  lake: THREE.ShaderMaterial;
  sea?: THREE.ShaderMaterial;
  maritime?: THREE.LineBasicMaterial;
  composite: THREE.ShaderMaterial;
  river?: THREE.ShaderMaterial;
}

const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const oceanFlat = 'uniform vec3 uFlat; void main() { gl_FragColor = vec4(uFlat, 1.0); }';

export class ContourLayer {
  readonly group = new THREE.Group();
  private land: THREE.ShaderMaterial;
  private levels = new THREE.Scene();
  private target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private sideMats: THREE.ShaderMaterial[] = [];
  private camPos = new THREE.Vector3();
  private waste = new Uint8Array(4096 * 16);
  private wasteTex = new THREE.DataTexture(this.waste, 4096, 16, THREE.RedFormat, THREE.UnsignedByteType);
  private lastWaste = 0;
  private dead = false;
  private dark = false;
  private coast: THREE.ShaderMaterial;
  private rivers: PaperRivers;
  get riverPick() { return this.rivers.pick; }

  /** `flat` keeps the steps and marks off at every zoom (the player turned map art off). */
  constructor(private shared: ContourShared, private flat: boolean, onChange: () => void) {
    this.wasteTex.needsUpdate = true;
    this.land = new THREE.ShaderMaterial({
      vertexShader: landVert, fragmentShader: landFrag,
      uniforms: {
        uR: { value: 1.00063 }, uLevels: { value: this.target.texture }, uWaste: { value: this.wasteTex },
        uPalette: shared.palette, uPaletteW: shared.paletteW, uHoverId: shared.hoverId, uSelId: shared.selId,
        uReveal: { value: 0 }, uShadowMul: { value: 1 - CONTOUR.shadow.day }, uSideLen: { value: 6 }, uShadowStep: { value: 2 }, uSideDir: { value: new THREE.Vector2(0.55, -0.83) }, uInkAmt: { value: CONTOUR.ink }, uLift: { value: CONTOUR.lift }, uSideShade: { value: CONTOUR.sideShade }, uPastel: { value: CONTOUR.pastel.sovereignty }, uNight: { value: 1 }, uChroma: { value: 1 }, uDpr: { value: 1 },
        uCream: { value: rgb('#f4eeda') }, uInk: { value: rgb('#2b2622') }, uHoverTint: { value: rgb('#ffffff') }, uSelectTint: { value: rgb('#d9a23b') },
      },
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    });
    const mesh = new THREE.Mesh(shared.fillGeo, this.land);
    mesh.renderOrder = 0.2;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.coast = new THREE.ShaderMaterial({
      vertexShader: coastVert, fragmentShader: coastFrag,
      uniforms: { uR: { value: 1.00062 }, uShift: { value: new THREE.Vector2() }, uColor: { value: new THREE.Vector3() } },
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    });
    const edge = new THREE.Mesh(shared.fillGeo, this.coast);
    edge.renderOrder = 0.15;
    edge.frustumCulled = false;
    this.rivers = new PaperRivers(onChange);
    this.group.add(edge, this.rivers.group);
    if (shared.river) shared.river.visible = false; // the painted ribbons
    shared.composite.uniforms.uGrain.value = CONTOUR.grain;
    shared.ocean.fragmentShader = oceanFlat;
    shared.lake.fragmentShader = oceanFlat;
    for (const m of [shared.ocean, shared.lake]) { m.uniforms.uFlat = { value: new THREE.Vector3() }; m.needsUpdate = true; }
    shared.composite.uniforms.uVignette.value = 0; // solid colours to the edge of the screen
    void this.load(onChange);
  }

  private async load(onChange: () => void) {
    const [meta, bin] = await Promise.all([
      fetch('/data/map/contours.json').then((r) => r.json() as Promise<{ vertices: number; indices: number; levels: { start: number; count: number }[] }>),
      fetch('/data/map/contours.bin').then((r) => r.arrayBuffer()),
    ]);
    if (this.dead) return;
    const xy = new Uint16Array(bin, 0, meta.vertices * 2);
    const pos = new Float32Array(meta.vertices * 3);
    for (let i = 0; i < meta.vertices; i++) { pos[i * 3] = xy[i * 2] / 65535; pos[i * 3 + 1] = xy[i * 2 + 1] / 65535; }
    const position = new THREE.BufferAttribute(pos, 3);
    const index = new THREE.BufferAttribute(new Uint32Array(bin.slice(meta.vertices * 4)), 1);
    meta.levels.forEach((l, i) => {
      // painter's order: a step's side face, then its top, then the step above
      for (const side of [1, 0]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', position);
        g.setIndex(index);
        g.setDrawRange(l.start, l.count);
        const m = new THREE.ShaderMaterial({
          vertexShader: levelVert, fragmentShader: levelFrag,
          uniforms: { uShift: { value: new THREE.Vector2() }, uLevel: { value: i + 1 }, uSide: { value: side }, uCam: { value: this.camPos } },
          side: THREE.DoubleSide, depthTest: false, depthWrite: false,
        });
        if (side) this.sideMats.push(m);
        const mesh = new THREE.Mesh(g, m);
        mesh.renderOrder = i * 2 + (1 - side);
        mesh.frustumCulled = false;
        this.levels.add(mesh);
      }
    });
    onChange();
  }

  setTheme(name: ThemeName) {
    const dark = name === 'night';
    this.land.uniforms.uNight.value = dark ? CONTOUR.night.level : 1;
    this.land.uniforms.uChroma.value = dark ? CONTOUR.night.chroma : 1;
    this.dark = dark;
    const look = dark ? CONTOUR : CONTOUR.day;
    this.land.uniforms.uInkAmt.value = look.ink;
    this.land.uniforms.uLift.value = look.lift;
    this.land.uniforms.uSideShade.value = look.sideShade;
    this.land.uniforms.uShadowMul.value = 1 - (dark ? CONTOUR.shadow.night : CONTOUR.shadow.day);
    for (const m of [this.shared.ocean, this.shared.lake]) (m.uniforms.uFlat.value as THREE.Vector3).copy(rgb(CONTOUR.water[name]));
    this.rivers.setColors(rgb(CONTOUR.water[name]), rgb(CONTOUR.bank[name]));
    (this.coast.uniforms.uColor.value as THREE.Vector3).copy(rgb(CONTOUR.bank[name]));
    // water stays flat: no owner tint or sea-border lines over it (a hovered or selected sea still lights)
    if (this.shared.sea) this.shared.sea.uniforms.uFillAlpha.value = 0;
    if (this.shared.maritime) this.shared.maritime.opacity = 0;
  }

  /** Per frame, before the map is drawn: zoom fade, and the level buffer while steps show. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, alt: number, width: number, height: number) {
    const { start, full } = CONTOUR.reveal;
    const reveal = this.flat || !this.levels.children.length ? 0 : Math.max(0, Math.min(1, (start - alt) / (start - full)));
    const u = this.land.uniforms;
    const dpr = renderer.getPixelRatio();
    u.uReveal.value = reveal;
    u.uDpr.value = dpr;
    // the shadow strip follows the side face's direction and sits just past its end (buffer pixels: twice the screen's)
    const [sx, sy] = CONTOUR.side, sl = Math.hypot(sx, sy);
    (u.uSideDir.value as THREE.Vector2).set(sx / sl, -sy / sl);
    u.uSideLen.value = sl * 2 * dpr;
    u.uShadowStep.value = (CONTOUR.shadow.px / 3) * 2 * dpr;
    // day ownership colours are already pastels (OverlayController); everything else is softened with cream
    u.uPastel.value = useUIStore.getState().activeOverlay !== 'sovereignty' ? CONTOUR.pastel.overlay : this.dark ? CONTOUR.pastel.sovereignty : 0;
    const now = performance.now();
    if (now - this.lastWaste > 2000) { this.lastWaste = now; this.syncWaste(); }
    this.rivers.update(camera, alt, height);
    (this.coast.uniforms.uShift.value as THREE.Vector2).set(0, (-CONTOUR.coastPx * 2) / height);
    if (reveal <= 0) return;
    const w = Math.round(width * dpr) * 2, h = Math.round(height * dpr) * 2;
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    for (const m of this.sideMats) (m.uniforms.uShift.value as THREE.Vector2).set((CONTOUR.side[0] * 2) / width, (-CONTOUR.side[1] * 2) / height);
    this.camPos.copy(camera.position);
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.levels, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
  }

  /** Provinces a warhead has turned to wasteland show grey (read-only from the fallout record). */
  private syncWaste() {
    const hours = useSimStore.getState().gameHours;
    let changed = false;
    for (const key of Object.keys(useNuclearStore.getState().fallout)) {
      const id = +key;
      const v = falloutUnrestAt(id, hours) / FIRST_USE.falloutUnrest.STRATEGIC >= 0.35 ? 255 : 0;
      if (this.waste[id] !== v) { this.waste[id] = v; changed = true; }
    }
    if (changed) this.wasteTex.needsUpdate = true;
  }

  dispose() {
    this.dead = true;
    this.land.dispose(); this.coast.dispose(); this.rivers.dispose(); this.target.dispose(); this.wasteTex.dispose();
    this.levels.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
}
