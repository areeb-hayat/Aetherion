/**
 * TileArtLayer — the painted tile map art, drawn from the layout baked by
 * scripts/art/build-tile-art.mjs (public/assets/tiles/layout.{json,bin}).
 *
 * The bake already clipped every piece to its province polygon, so drawing is
 * just a few big static meshes, one per map chunk (frustum + horizon culled).
 * Nothing here is random.
 *
 *  - LOD: nothing is drawn above `ART.reveal.start` (plain tint); fades in to `full`.
 *  - Theme: tiles are desaturated toward the Calm Brutal palette and multiplied to
 *    the day/night level (MAP_THEMES[theme].tile).
 *  - Wasteland: each vertex knows its province; a small R8 texture holds how far
 *    that province has turned to wasteland. The shader crossfades the normal
 *    tile to its pre-baked wasteland twin. Driven read-only from the fallout state.
 *  - Selection and hover wash show through: the shader reads the SAME hover/select
 *    uniforms as the fill and thins the art over those provinces.
 *  - Draws under borders, rivers, lakes, labels and unit tokens (render order + radius).
 */
import * as THREE from 'three';
import { ART } from '@/config/mapArt';
import { MAP_THEMES } from '@/config/mapTheme';
import type { ThemeName } from '@/config/tokens';
import { hexToRgb } from '@/lib/color';
import { FIRST_USE } from '@/config/nuclear';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { useNuclearStore } from '@/store/nuclearStore';
import { useSimStore } from '@/store/simStore';
import { invEqualEarthXYZ } from './sphereXYZ';

export interface TileArtMeta {
  version: number;
  counts: { verts: number; idx: number; pieces: number; provinces: number };
  cells: Array<{ name: string; x: number; y: number; w: number; h: number; pw: number; ph: number }>;
  atlas: [number, number];
  chunks: Array<{ key: string; c: [number, number, number]; r: number; v: number[]; i: number[] }>;
  provinceHash: string;
}

/** shore.json: the continuous coast / lake ribbons, baked beside the layout. */
export interface ShoreMeta {
  counts: { verts: number; idx: number };
  cells: TileArtMeta['cells'];
  atlas: [number, number];
  tile: number;
  chunks: Array<{ key: string; c: [number, number, number]; r: number; v: number[]; i: number[] }>;
}

/** Uniform objects shared with the fill material, so the art reads the same hover/selection. */
export interface SharedUniforms {
  uHoveredId: { value: number };
  uSelectedId: { value: number };
  uHoverTint: { value: THREE.Vector3 };
  uSelectTint: { value: THREE.Vector3 };
}

const WASTE_W = 4096;

const vert = /* glsl */ `
  attribute vec2 aUv;
  attribute vec4 aInfo;     // normal cell, wasteland cell (255 = none), shade, kind
  attribute float aProv;
  uniform vec4 uCells[NCELLS];
  uniform vec2 uAtlas;
  uniform sampler2D uWaste;
  uniform float uHoverId;
  uniform float uSelId;
  varying vec2 vUvN;
  varying vec2 vUvW;
  varying float vWaste;
  varying float vShade;
  varying float vKind;
  varying float vHi;
  varying float vHasN;
  varying float vHasW;
  vec2 cellUv(float cell, vec2 t) {
    vec4 c = uCells[int(cell + 0.5)];
    return (c.xy + clamp(t, 0.0, 1.0) * c.zw) / uAtlas;
  }
  void main() {
    vHasN = step(aInfo.x, 253.5);
    vHasW = step(aInfo.y, 253.5);
    vUvN = cellUv(min(aInfo.x, 253.0), aUv);
    vUvW = cellUv(min(aInfo.y, 253.0), aUv);
    int pi = int(aProv + 0.5);
    vWaste = texelFetch(uWaste, ivec2(pi % ${WASTE_W}, pi / ${WASTE_W}), 0).r;
    vShade = aInfo.z / 255.0;
    vKind = aInfo.w;
    vHi = abs(aProv - uSelId) < 0.5 ? 2.0 : (abs(aProv - uHoverId) < 0.5 ? 1.0 : 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const frag = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas0;
  uniform float uReveal;
  uniform float uLevel;
  uniform float uChroma;
  uniform float uWasteLevel;
  uniform float uWasteChroma;
  uniform vec3 uWasteTint;
  uniform vec3 uHoverTint;
  uniform vec3 uSelectTint;
  uniform float uWash;
  varying vec2 vUvN;
  varying vec2 vUvW;
  varying float vWaste;
  varying float vShade;
  varying float vKind;
  varying float vHi;
  varying float vHasN;
  varying float vHasW;
  void main() {
    vec4 n = texture2D(uAtlas0, vUvN) * vHasN;
    vec4 w = texture2D(uAtlas0, vUvW) * vHasW;
    float ln = dot(n.rgb, vec3(0.299, 0.587, 0.114));
    float lw = dot(w.rgb, vec3(0.299, 0.587, 0.114));
    vec3 nc = mix(vec3(ln), n.rgb, uChroma) * uLevel;
    vec3 wc = mix(vec3(lw), w.rgb, uWasteChroma) * uWasteLevel * uWasteTint;
    float k = 0.93 + 0.14 * vShade;
    float a = mix(n.a, w.a, vWaste);
    vec3 rgb = mix(nc * n.a, wc * w.a, vWaste) / max(a, 0.001) * k;
    // a hovered or selected province lets the wash below show through
    float thin = vHi > 0.5 ? uWash : 1.0;
    rgb = mix(rgb, vHi > 1.5 ? uSelectTint : uHoverTint, vHi > 0.5 ? 0.12 : 0.0);
    a *= uReveal * thin;
    if (a < 0.03) discard;
    gl_FragColor = vec4(rgb, a);
  }
`;

const shoreVert = /* glsl */ `
  attribute vec3 aUv;       // along (in tiles), across 0..1, 1 = river-mouth tile
  uniform vec4 uCell;
  uniform vec4 uCellR;      // the strip with a river outlet
  uniform vec2 uAtlas;
  varying vec3 vUv;
  varying vec4 vCell;
  void main() {
    vUv = aUv;
    vCell = aUv.z > 0.5 ? uCellR : uCell;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const shoreFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas0;
  uniform vec2 uAtlas;
  uniform float uReveal;
  uniform float uLevel;
  uniform float uChroma;
  uniform vec3 uWater;
  uniform float uAlpha;
  varying vec3 vUv;
  varying vec4 vCell;
  void main() {
    // the painted strip repeats along the coast; gradients come from the unwrapped coordinate so mips stay clean
    vec2 t = vec2(vUv.z > 0.5 ? clamp(vUv.x, 0.0, 1.0) : fract(vUv.x), clamp(vUv.y, 0.0, 1.0));
    vec2 uv = (vCell.xy + t * vCell.zw) / uAtlas;
    vec2 g = vec2(vUv.x, vUv.y);
    vec4 c = textureGrad(uAtlas0, uv, dFdx(g) * vCell.zw / uAtlas, dFdy(g) * vCell.zw / uAtlas);
    float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    float blue = clamp((c.b - c.r) * 3.0, 0.0, 1.0);
    vec3 rgb = mix(vec3(l), c.rgb, uChroma) * uLevel;
    rgb = mix(rgb, uWater * (0.8 + 0.4 * l), blue * 0.3);
    float a = c.a * uAlpha * uReveal;
    if (a < 0.03) discard;
    gl_FragColor = vec4(rgb, a);
  }
`;

interface ChunkMesh { mesh: THREE.Mesh; c: THREE.Vector3; r: number }

export class TileArtLayer {
  readonly group = new THREE.Group();
  /** True once the baked layout and atlas are in. */
  ready = false;
  private chunks: ChunkMesh[] = [];
  private shores: ChunkMesh[] = [];
  private mat?: THREE.ShaderMaterial;
  private shoreMat?: THREE.ShaderMaterial;
  private wasteTex: THREE.DataTexture;
  private wasteData: Uint8Array;
  private wasteNow = new Map<number, number>();
  private wasteTarget = new Map<number, number>();
  private dead = false;
  private camDir = new THREE.Vector3();
  meta?: TileArtMeta;

  constructor(
    private shared: SharedUniforms,
    private tier: 'full' | 'light',
    private onChange: () => void,
  ) {
    const rows = 16; // 4096 × 16 = 65,536 ids
    this.wasteData = new Uint8Array(WASTE_W * rows);
    this.wasteTex = new THREE.DataTexture(this.wasteData, WASTE_W, rows, THREE.RedFormat, THREE.UnsignedByteType);
    this.wasteTex.minFilter = this.wasteTex.magFilter = THREE.NearestFilter;
    this.wasteTex.needsUpdate = true;
    this.group.visible = false;
    void this.load();
    // Fallout is read-only here: a strike changes the record, time decays it.
    this.unsub = useNuclearStore.subscribe((s, p) => { if (s.fallout !== p.fallout) this.syncWaste(); });
    this.syncWaste();
  }
  private unsub: () => void;
  private lastSync = 0;

  /** How far a province has turned to wasteland, 0..1, from its fallout unrest (read-only). */
  private readWaste(id: number): number {
    const u = falloutUnrestAt(id, useSimStore.getState().gameHours);
    const share = u / FIRST_USE.falloutUnrest.STRATEGIC;
    return Math.max(0, Math.min(1, (share - ART.wasteFromUnrest + 0.15) / 0.25));
  }

  get animating() { return this.wasteNow.size > 0 && [...this.wasteNow].some(([id, v]) => v !== (this.wasteTarget.get(id) ?? 0)); }

  private async load() {
    const base = '/assets/tiles/';
    const names = ['pos', 'uv', 'info', 'prov', 'idx'] as const;
    const [meta, parts, shoreMeta, shoreBuf, tex] = await Promise.all([
      fetch(base + 'layout.json').then((r) => r.json() as Promise<TileArtMeta>),
      Promise.all(names.map((n) => fetch(`${base}layout-${n}.bin`).then((r) => r.arrayBuffer()))),
      fetch(base + 'shore.json').then((r) => r.json() as Promise<ShoreMeta>),
      Promise.all(['pos', 'uv', 'idx'].map((n) => fetch(`${base}shore-${n}.bin`).then((r) => r.arrayBuffer()))),
      new Promise<THREE.Texture>((res) => new THREE.TextureLoader().load(base + 'atlas.png', res)),
    ]);
    const buf: Record<string, ArrayBuffer> = Object.fromEntries(names.map((n, i) => [n, parts[i]]));
    if (this.dead) return;
    this.meta = meta;
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.tier === 'full' ? 16 : 4; // keep the painted detail crisp at a slant
    tex.premultiplyAlpha = false;
    tex.flipY = false; // cell rects are in image rows from the top

    const pos = new Float32Array(buf.pos), uv = new Uint16Array(buf.uv), info = new Uint8Array(buf.info);
    const prov = new Float32Array(buf.prov), idx = new Uint32Array(buf.idx);
    const spos = new Float32Array(shoreBuf[0]), suv = new Float32Array(shoreBuf[1]), sidx = new Uint32Array(shoreBuf[2]);

    // project onto the globe once, per chunk (keeps the big buffers small)
    const R = ART.radius, RS = ART.shoreRadius;
    const cells = new Float32Array(meta.cells.length * 4);
    meta.cells.forEach((c, i) => cells.set([c.x, c.y, c.w, c.h], i * 4));
    const cellsVec = Array.from({ length: meta.cells.length }, (_, i) => new THREE.Vector4(cells[i * 4], cells[i * 4 + 1], cells[i * 4 + 2], cells[i * 4 + 3]));
    const atlas = new THREE.Vector2(meta.atlas[0], meta.atlas[1]);
    const T = MAP_THEMES.night.tile;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      defines: { NCELLS: meta.cells.length },
      uniforms: {
        uCells: { value: cellsVec },
        uAtlas: { value: atlas },
        uAtlas0: { value: tex },
        uWaste: { value: this.wasteTex },
        uHoverId: this.shared.uHoveredId,
        uSelId: this.shared.uSelectedId,
        uHoverTint: this.shared.uHoverTint,
        uSelectTint: this.shared.uSelectTint,
        uReveal: { value: 0 },
        uLevel: { value: T.level },
        uChroma: { value: T.chroma },
        uWasteLevel: { value: T.wasteLevel },
        uWasteChroma: { value: T.wasteChroma },
        uWasteTint: { value: new THREE.Vector3(1, 1, 1) },
        uWash: { value: T.washThrough },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coast = meta.cells.findIndex((c) => c.name === 'coast1000-00');
    this.shoreMat = new THREE.ShaderMaterial({
      vertexShader: shoreVert,
      fragmentShader: shoreFrag,
      uniforms: {
        uCell: { value: cellsVec[coast] },
        uCellR: { value: cellsVec[meta.cells.findIndex((c) => c.name === 'coast1000-river1000-00')] },
        uAtlas: { value: atlas },
        uAtlas0: { value: tex },
        uReveal: { value: 0 },
        uLevel: { value: T.level },
        uChroma: { value: T.chroma },
        uWater: { value: new THREE.Vector3() },
        uAlpha: { value: 0.9 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Pieces stand over borders, so chunks paint north to south like the pieces inside them.
    const rank = new Map([...meta.chunks].sort((a, b) => b.c[1] - a.c[1]).map((ch, i) => [ch.key, i]));
    for (const ch of meta.chunks) {
      const order = 0.8 + (rank.get(ch.key) ?? 0) * 0.0004;
      const c = new THREE.Vector3(...ch.c);
      let mesh: THREE.Mesh | undefined;
      if (ch.v[1] > 0) {
        const n = ch.v[1];
        const xyz = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) invEqualEarthXYZ(pos[(ch.v[0] + k) * 2], pos[(ch.v[0] + k) * 2 + 1], R, xyz, k * 3);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
        g.setAttribute('aUv', new THREE.BufferAttribute(uv.subarray(ch.v[0] * 2, (ch.v[0] + n) * 2), 2, true));
        g.setAttribute('aInfo', new THREE.BufferAttribute(info.subarray(ch.v[0] * 4, (ch.v[0] + n) * 4), 4, false));
        g.setAttribute('aProv', new THREE.BufferAttribute(prov.subarray(ch.v[0], ch.v[0] + n), 1));
        g.setIndex(new THREE.BufferAttribute(idx.subarray(ch.i[0], ch.i[0] + ch.i[1]), 1));
        g.boundingSphere = new THREE.Sphere(c, ch.r);
        mesh = new THREE.Mesh(g, this.mat);
        mesh.renderOrder = order;
        this.group.add(mesh);
      }
      this.chunks.push({ mesh: mesh as THREE.Mesh, c: c.clone().normalize(), r: ch.r });
    }
    // Coast and lake ribbons, one mesh per chunk, painted over the pieces and under rivers and borders.
    for (const ch of shoreMeta.chunks) {
      const n = ch.v[1];
      if (n <= 0) continue;
      const xyz = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) invEqualEarthXYZ(spos[(ch.v[0] + k) * 2], spos[(ch.v[0] + k) * 2 + 1], RS, xyz, k * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
      g.setAttribute('aUv', new THREE.BufferAttribute(suv.subarray(ch.v[0] * 3, (ch.v[0] + n) * 3), 3));
      g.setIndex(new THREE.BufferAttribute(sidx.subarray(ch.i[0], ch.i[0] + ch.i[1]), 1));
      const c = new THREE.Vector3(...ch.c);
      g.boundingSphere = new THREE.Sphere(c, ch.r);
      const shore = new THREE.Mesh(g, this.shoreMat);
      shore.renderOrder = 1.5;
      this.group.add(shore);
      this.shores.push({ mesh: shore, c: c.clone().normalize(), r: ch.r });
    }
    this.ready = true;
    this.setTheme(this.theme); // the theme may have been chosen before the art finished loading
    this.onChange();
  }

  private theme: ThemeName = 'night';
  setTheme(name: ThemeName) {
    this.theme = name;
    const T = MAP_THEMES[name].tile;
    const set = (m: THREE.ShaderMaterial | undefined, f: (u: Record<string, THREE.IUniform>) => void) => m && f(m.uniforms);
    const v3 = (hex: string, t: THREE.Vector3) => { const c = hexToRgb(hex); t.set(c.r, c.g, c.b); };
    set(this.mat, (u) => {
      u.uLevel.value = T.level; u.uChroma.value = T.chroma; u.uWasteLevel.value = T.wasteLevel; u.uWasteChroma.value = T.wasteChroma;
      u.uWash.value = T.washThrough; v3(T.wasteTint, u.uWasteTint.value);
    });
    set(this.shoreMat, (u) => { u.uLevel.value = T.level; u.uChroma.value = T.chroma; v3(T.shoreWater, u.uWater.value); u.uAlpha.value = T.shoreAlpha; });
  }

  /** Mark a province as wasteland (0 = untouched, 1 = fully scorched). The picture crossfades. */
  setWaste(provinceId: number, amount: number) {
    if (amount <= 0 && !this.wasteNow.has(provinceId)) return;
    this.wasteTarget.set(provinceId, Math.max(0, Math.min(1, amount)));
    if (!this.wasteNow.has(provinceId)) this.wasteNow.set(provinceId, 0);
  }

  /** Re-read the fallout state for every province that has, or had, a share of wasteland. */
  syncWaste() {
    const ids = new Set<number>(this.wasteNow.keys());
    for (const k of Object.keys(useNuclearStore.getState().fallout)) ids.add(+k);
    for (const id of ids) this.setWaste(id, this.readWaste(id));
    this.onChange();
  }

  private lastT = 0;
  /** Per frame: fade, reveal ladder, horizon culling. `alt` is camera altitude (globe radii). */
  update(cam: THREE.PerspectiveCamera, dist: number, alt: number, nowMs: number) {
    if (!this.ready || !this.mat || !this.shoreMat) return;
    const R = ART.reveal;
    const reveal = Math.max(0, Math.min(1, (R.start - alt) / (R.start - R.full)));
    const on = reveal > 0.001;
    this.group.visible = on;
    if (!on) { this.lastT = nowMs; return; }
    this.mat.uniforms.uReveal.value = reveal;
    this.shoreMat.uniforms.uReveal.value = reveal;
    // crossfade each province toward its target at wasteFadeSec per full swing
    const dt = this.lastT ? Math.min(0.1, (nowMs - this.lastT) / 1000) : 0;
    this.lastT = nowMs;
    if (nowMs - this.lastSync > 2000) { this.lastSync = nowMs; this.syncWaste(); } // game time decays fallout
    if (dt > 0 && this.wasteNow.size) {
      const step = dt / ART.wasteFadeSec;
      let changed = false;
      for (const [id, cur] of this.wasteNow) {
        const tgt = this.wasteTarget.get(id) ?? 0;
        if (cur === tgt) { if (tgt === 0) this.wasteNow.delete(id); continue; }
        const nx = cur < tgt ? Math.min(tgt, cur + step) : Math.max(tgt, cur - step);
        this.wasteNow.set(id, nx);
        this.wasteData[id] = Math.round(nx * 255);
        changed = true;
      }
      if (changed) this.wasteTex.needsUpdate = true;
    }
    // horizon: a chunk is drawn only if some of it can face the camera
    this.camDir.copy(cam.position).normalize();
    const horizon = Math.acos(Math.min(1, 1 / dist));
    for (const ch of this.chunks) {
      const ang = Math.acos(Math.max(-1, Math.min(1, ch.c.dot(this.camDir))));
      const vis = ang - ch.r < horizon;
      if (ch.mesh) ch.mesh.visible = vis;
    }
    for (const ch of this.shores) {
      const ang = Math.acos(Math.max(-1, Math.min(1, ch.c.dot(this.camDir))));
      ch.mesh.visible = ang - ch.r < horizon;
    }
  }

  dispose() {
    this.dead = true;
    for (const ch of [...this.chunks, ...this.shores]) ch.mesh?.geometry.dispose();
    this.unsub();
    this.mat?.dispose(); this.shoreMat?.dispose(); this.wasteTex.dispose();
  }
}
