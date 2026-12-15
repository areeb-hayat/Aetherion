/**
 * StampLayer — draws a StampField as GPU-instanced upright sprites standing on
 * the globe. One draw call. Each stamp is a camera-facing quad anchored at its
 * surface point; the far hemisphere is culled in the vertex shader. Sprites get
 * a flat Calm Brutal treatment in the fragment shader: desaturated toward the
 * theme, multiplied to the theme's level, outlined in ink.
 */
import * as THREE from 'three';
import { MAP_ART, MAP_THEMES } from '@/config/mapTheme';
import type { ThemeName } from '@/config/tokens';
import { hexToRgb } from '@/lib/color';
import { StampField, type StampSource } from './stampField';
import type { MapArtTier } from '@/config/mapTheme';

const vert = /* glsl */ `
  attribute vec3 aPos;
  attribute vec4 aInfo;     // cell, size, seed, flip
  uniform vec3 uCamPos;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform float uReveal;
  uniform float uHorizon;   // R / camera distance
  varying vec2 vUv;
  varying float vSeed;
  varying float vFade;
  void main() {
    vec3 n = normalize(aPos);
    float facing = dot(n, normalize(uCamPos));
    // Beyond the horizon (or not yet revealed): collapse the quad.
    float vis = step(uHorizon + 0.04, facing) * step(0.001, uReveal);
    float size = aInfo.y * mix(0.55, 1.0, uReveal) * vis;
    vec2 q = position.xy;                                  // -0.5 .. 0.5
    // Anchor the sprite's base (its lower fifth) on the surface point.
    vec3 p = aPos + (uRight * q.x + uUp * (q.y + 0.34)) * size;
    float cell = aInfo.x;
    vec2 cellXY = vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0));
    vUv = (cellXY + vec2(0.5 + q.x * aInfo.w, q.y + 0.5)) * 0.25;
    vSeed = aInfo.z;
    vFade = uReveal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const frag = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas;
  uniform vec3 uInk;
  uniform float uLevel;
  uniform float uChroma;
  uniform float uOutline;   // outline width in screen px
  varying vec2 vUv;
  varying float vSeed;
  varying float vFade;
  void main() {
    // Edge taps for the ink outline: ~uOutline screen pixels, in atlas uv.
    vec2 px = max(fwidth(vUv), vec2(1e-5)) * uOutline;
    vec4 c = texture2D(uAtlas, vUv);
    float a = c.a;
    float ring = max(max(texture2D(uAtlas, vUv + vec2(px.x, 0.0)).a, texture2D(uAtlas, vUv - vec2(px.x, 0.0)).a),
                     max(texture2D(uAtlas, vUv + vec2(0.0, px.y)).a, texture2D(uAtlas, vUv - vec2(0.0, px.y)).a));
    float diag = max(max(texture2D(uAtlas, vUv + px).a, texture2D(uAtlas, vUv - px).a),
                     max(texture2D(uAtlas, vUv + vec2(px.x, -px.y)).a, texture2D(uAtlas, vUv + vec2(-px.x, px.y)).a));
    ring = max(ring, diag);
    float body = smoothstep(0.35, 0.7, a);
    float edge = smoothstep(0.35, 0.7, ring) * (1.0 - body);
    float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    vec3 col = mix(vec3(l), c.rgb, uChroma) * uLevel * (0.92 + 0.16 * vSeed);
    vec3 rgb = mix(col, uInk, edge);
    float alpha = max(body, edge) * vFade;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(rgb, alpha);
  }
`;

export class StampLayer {
  readonly mesh: THREE.Mesh;
  private field: StampField;
  private mat: THREE.ShaderMaterial;
  private geo: THREE.InstancedBufferGeometry;
  private posAttr: THREE.InstancedBufferAttribute;
  private infoAttr: THREE.InstancedBufferAttribute;
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();

  constructor(src: StampSource, tier: MapArtTier, private onBuilt?: () => void) {
    this.field = new StampField(src, tier, () => this.sync());
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    this.posAttr = new THREE.InstancedBufferAttribute(this.field.pos, 3);
    this.infoAttr = new THREE.InstancedBufferAttribute(this.field.info, 4);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.infoAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('aPos', this.posAttr);
    this.geo.setAttribute('aInfo', this.infoAttr);
    this.geo.instanceCount = 0;

    const tex = new THREE.TextureLoader().load('/assets/map-art/stamps.png', () => this.onBuilt?.());
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uAtlas: { value: tex },
        uCamPos: { value: new THREE.Vector3() },
        uRight: { value: this.right },
        uUp: { value: this.up },
        uReveal: { value: 0 },
        uHorizon: { value: 0 },
        uInk: { value: new THREE.Vector3() },
        uLevel: { value: 1 },
        uChroma: { value: 0.6 },
        uOutline: { value: 1.6 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    this.pump();
  }

  /** Plant in the background on a timer (not on the render loop), so the field finishes
   *  at the same pace whatever the frame rate. */
  private pump = () => {
    if (this.dead || this.field.done) return;
    this.field.step(MAP_ART.buildMsPerFrame);
    setTimeout(this.pump, 6);
  };
  private dead = false;

  get active() { return this.field.count > 0; }

  setTheme(name: ThemeName) {
    const t = MAP_THEMES[name];
    const ink = hexToRgb(t.ink);
    (this.mat.uniforms.uInk.value as THREE.Vector3).set(ink.r, ink.g, ink.b);
    this.mat.uniforms.uLevel.value = t.stampLevel;
    this.mat.uniforms.uChroma.value = t.stampChroma;
  }

  /** Per frame: background build, then camera uniforms. `alt` is camera altitude. */
  update(cam: THREE.PerspectiveCamera, dist: number, alt: number) {
    const R = MAP_ART.reveal;
    const reveal = Math.max(0, Math.min(1, (R.start - alt) / (R.start - R.full)));
    this.mesh.visible = reveal > 0.001 && this.field.count > 0;
    if (!this.mesh.visible) return;
    cam.matrixWorld.extractBasis(this.right, this.up, new THREE.Vector3());
    const u = this.mat.uniforms;
    u.uCamPos.value.copy(cam.position);
    u.uReveal.value = reveal;
    u.uHorizon.value = 1 / dist;
    // Outline stays ~2px whatever the zoom.
    u.uOutline.value = 1.6;
  }

  /** True while the background build is still planting (keeps the render loop awake). */
  get building() { return !this.field.done; }

  private synced = 0;
  private sync() {
    const from = this.synced, to = this.field.count;
    this.geo.instanceCount = to;
    // Upload only the stamps planted since the last sync.
    this.posAttr.clearUpdateRanges(); this.posAttr.addUpdateRange(from * 3, (to - from) * 3);
    this.infoAttr.clearUpdateRanges(); this.infoAttr.addUpdateRange(from * 4, (to - from) * 4);
    this.posAttr.needsUpdate = true;
    this.infoAttr.needsUpdate = true;
    this.synced = to;
  }

  dispose() { this.dead = true; this.geo.dispose(); this.mat.dispose(); }
}
