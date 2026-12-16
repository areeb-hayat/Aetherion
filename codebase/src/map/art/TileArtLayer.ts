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
import { ART, GROUND } from '@/config/mapArt';
import { MAP_THEMES } from '@/config/mapTheme';
import type { ThemeName } from '@/config/tokens';
import { hexToRgb } from '@/lib/color';
import { FIRST_USE } from '@/config/nuclear';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { useNuclearStore } from '@/store/nuclearStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { invEqualEarthXYZ } from './sphereXYZ';
import { GroundLayer } from './GroundLayer';

export interface TileArtMeta {
  version: number;
  /** Width of a standard piece, projected units. */
  piece: number;
  counts: { inst: number; provinces: number };
  cells: Array<{ name: string; x: number; y: number; w: number; h: number; pw: number; ph: number; avg?: number[] }>;
  atlas: [number, number];
  /** Instances are stored per chunk, north first: o = first instance, n = how many. */
  chunks: Array<{ key: string; c: [number, number, number]; r: number; o: number; n: number }>;
  provinceHash: string;
}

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
  /** The overlay palette (province id → colour), so the art can tint with the owner's colour. */
  uPalette: { value: THREE.Texture | null };
  uPaletteW: { value: number };
  /** The scene's elevation map (loaded late) and the province fill geometry, which the painted ground reuses. */
  uElev: { value: THREE.Texture | null };
  fillGeo?: THREE.BufferGeometry;
}

const WASTE_W = 4096;

const vert = /* glsl */ `
  // One instance = one painted piece: a soft contact shadow (verts 0-3) then the upright sprite (verts 4-7),
  // placed in map space and projected onto the globe here, so the baked data stays tiny.
  attribute vec3 aPos;      // base-centre x, y (projected map units), province id
  attribute vec4 aInfo;     // normal cell, wasteland cell (255 = none), shade, kind
  attribute vec4 aInfo2;    // size (1/64 of a piece), mirror, lod hash, shadow (0 none, 1 relief, 2 object)
  attribute vec4 aInfo3;    // tone shift toward the neighbours' mean colour (rgb, 128 = none)
  uniform vec4 uCells[NCELLS];
  uniform vec3 uAvg[NCELLS];
  uniform sampler2D uPalette;
  uniform float uPaletteW;
  varying vec3 vPal;
  varying float vEdge;
  uniform vec2 uAtlas;
  uniform float uS;
  uniform float uR;
  uniform float uKeep;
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
  varying vec3 vPart;       // xy: shadow disc coordinate, z: 1 for the sprite
  varying vec3 vTone;
  varying vec3 vAvgN;
  varying vec3 vAvgW;
  const float A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796;
  vec3 onGlobe(vec2 p) {
    float th = p.y;
    for (int i = 0; i < 5; i++) {
      float t2 = th * th, t6 = t2 * t2 * t2, t8 = t6 * t2;
      th -= (A1 * th + A2 * th * t2 + A3 * th * t6 + A4 * th * t8 - p.y) / (A1 + 3.0 * A2 * t2 + 7.0 * A3 * t6 + 9.0 * A4 * t8);
    }
    float t2 = th * th, t6 = t2 * t2 * t2, t8 = t6 * t2;
    float den = A1 + 3.0 * A2 * t2 + 7.0 * A3 * t6 + 9.0 * A4 * t8;
    float lng = clamp(p.x * 3.0 * den / (3.4641016 * cos(th)), -3.14159265, 3.14159265);
    float lat = asin(clamp(sin(th) / 0.8660254, -1.0, 1.0));
    float cl = cos(lat);
    return uR * vec3(cl * sin(lng), sin(lat), cl * cos(lng));
  }
  vec2 cellUv(float cell, vec2 t) {
    vec4 c = uCells[int(cell + 0.5)];
    return (c.xy + clamp(t, 0.0, 1.0) * c.zw) / uAtlas;
  }
  void main() {
    float sprite = position.z;
    int pi = int(aPos.z + 0.5);
    float waste = texelFetch(uWaste, ivec2(pi % ${WASTE_W}, pi / ${WASTE_W}), 0).r;
    bool cull = aInfo2.z / 255.0 > uKeep || (sprite < 0.5 && aInfo2.w < 0.5) || (aInfo.w > 2.5 && aInfo.w < 3.5 && waste < 0.01);
#ifdef GROUND
    cull = cull || sprite < 0.5 || aInfo.w > 0.5;
#endif
    float shown = aInfo.x < 253.5 ? aInfo.x : aInfo.y;           // a piece that exists only as wasteland sizes by that
    vec4 cc = uCells[int(min(shown, 253.0) + 0.5)];
    float W = uS * aInfo2.x / 64.0;
    float H = W * cc.w / cc.z;
    vec2 q, t;
#ifdef GROUND
    // the soft colour underlay: a disc of the piece's own average colour, a little wider than the piece
    q = aPos.xy + vec2((position.x - 0.5) * 1.5 * W, (0.5 + (position.y - 0.5) * 1.5) * W);
    t = vec2(0.0);
    vPart = vec3((position.xy - 0.5) * 2.0, 1.0);
#else
    if (sprite > 0.5) {
      q = aPos.xy + vec2((position.x - 0.5) * W, position.y * H);
      t = vec2(mix(position.x, 1.0 - position.x, aInfo2.y), 1.0 - position.y);
    } else {
      bool obj = aInfo2.w > 1.5;
      q = aPos.xy + vec2(0.0, obj ? 0.07 * W : 0.42 * W) + position.xy * (obj ? vec2(0.55, 0.16) : vec2(0.5, 0.26)) * W;
      t = vec2(0.0);
    }
    vPart = vec3(position.xy, sprite);
#endif
    vTone = aInfo3.rgb / 255.0 - 0.502;
    vEdge = aInfo3.a / 255.0;
    int pw = int(uPaletteW);
    vPal = texelFetch(uPalette, ivec2(pi % pw, pi / pw), 0).rgb;
    vAvgN = uAvg[int(min(aInfo.x, 253.0) + 0.5)];
    vAvgW = uAvg[int(min(aInfo.y, 253.0) + 0.5)];
    vHasN = step(aInfo.x, 253.5);
    vHasW = step(aInfo.y, 253.5);
    vUvN = cellUv(min(aInfo.x, 253.0), t);
    vUvW = cellUv(min(aInfo.y, 253.0), t);
    vWaste = waste;
    vShade = aInfo.z / 255.0;
    vKind = aInfo.w;
    vHi = abs(aPos.z - uSelId) < 0.5 ? 2.0 : (abs(aPos.z - uHoverId) < 0.5 ? 1.0 : 0.0);
    gl_Position = cull ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(onGlobe(q), 1.0);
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
  varying vec3 vPart;
  varying vec3 vTone;
  varying vec3 vAvgN;
  varying vec3 vAvgW;
  varying vec3 vPal;
  varying float vEdge;
  uniform float uTintBase;
  uniform float uTintEdge;
  uniform float uBorderDark;
  // the owner's colour over the painted ground: soft everywhere up close, stronger toward the province edge, near-flat far out
  vec3 owned(vec3 c) {
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 t = vPal * (0.55 + 0.9 * l);
    float amt = clamp(uTintBase + uTintEdge * vEdge * vEdge, 0.0, 0.95);
    return mix(c, t, amt) * (1.0 - uBorderDark * smoothstep(0.6, 1.0, vEdge));
  }
  void main() {
#ifdef GROUND
    float gd = clamp(1.0 - dot(vPart.xy, vPart.xy), 0.0, 1.0);
    vec3 gn = clamp(vAvgN + vTone, 0.0, 1.0), gw = vAvgW;
    vec3 gc = mix(mix(vec3(dot(gn, vec3(0.299, 0.587, 0.114))), gn, uChroma) * uLevel * (0.93 + 0.14 * vShade), mix(vec3(dot(gw, vec3(0.299, 0.587, 0.114))), gw, uWasteChroma) * uWasteLevel * uWasteTint, vWaste);
    gc = owned(gc);
    float ga = 0.9 * gd * uReveal * (vHi > 0.5 ? uWash : 1.0);
    if (ga < 0.02) discard;
    gl_FragColor = vec4(gc, ga);
    return;
#endif
    if (vPart.z < 0.5) { // contact shadow: a soft dark ellipse that fades out; dead-tree shadows only exist in a wasteland
      float d = clamp(1.0 - dot(vPart.xy, vPart.xy), 0.0, 1.0);
      float sa = 0.34 * d * d * uReveal * (vKind > 2.5 ? vWaste : 1.0) * (vHi > 0.5 ? uWash : 1.0);
      if (sa < 0.01) discard;
      gl_FragColor = vec4(0.02, 0.03, 0.05, sa);
      return;
    }
    vec4 n = texture2D(uAtlas0, vUvN) * vHasN;
    vec4 w = texture2D(uAtlas0, vUvW) * vHasW;
    float ln = dot(n.rgb, vec3(0.299, 0.587, 0.114));
    float lw = dot(w.rgb, vec3(0.299, 0.587, 0.114));
    vec3 nc = mix(vec3(ln), clamp(n.rgb + vTone, 0.0, 1.0), uChroma) * uLevel;
    vec3 wc = mix(vec3(lw), w.rgb, uWasteChroma) * uWasteLevel * uWasteTint;
    float k = 0.93 + 0.14 * vShade;
    float a = mix(n.a, w.a, vWaste);
    vec3 rgb = owned(mix(nc * n.a, wc * w.a, vWaste) / max(a, 0.001) * k);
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
  attribute vec4 aBank;     // bank colour for the land behind the water (rgb), how much of the painted light and dark to keep (a)
  varying vec4 vBank;
  uniform vec4 uCell;
  uniform vec4 uCellR;      // the strip with a river outlet
  uniform vec2 uAtlas;
  varying vec3 vUv;
  varying vec4 vCell;
  void main() {
    vUv = aUv;
    vBank = aBank;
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
  varying vec4 vBank;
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
    // the land part of the strip is repainted in the local bank colour, keeping the strip's own light and dark
    float land = smoothstep(0.02, 0.14, c.r - c.b) * (1.0 - clamp((c.b - c.r) * 4.0 + 0.2, 0.0, 1.0));
    vec3 bank = vBank.rgb * clamp(1.0 + (l / 0.68 - 1.0) * (0.6 + 1.2 * vBank.a), 0.35, 1.55);
    vec3 src = mix(c.rgb, bank, land);
    vec3 rgb = mix(vec3(dot(src, vec3(0.299, 0.587, 0.114))), src, uChroma) * uLevel;
    rgb = mix(rgb, uWater * (0.8 + 0.4 * l), blue * 0.3);
    float a = c.a * uAlpha * uReveal * smoothstep(0.0, 0.22, vUv.y); // the land edge dissolves into the terrain: no hard line
    if (a < 0.03) discard;
    gl_FragColor = vec4(rgb, a);
  }
`;

interface ChunkMesh { mesh: THREE.Mesh; ground?: THREE.Mesh; c: THREE.Vector3; r: number }

export class TileArtLayer {
  readonly group = new THREE.Group();
  /** True once the baked layout and atlas are in. */
  ready = false;
  noProps = false; // debug switch
  private ground?: GroundLayer;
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
    if (this.shared.fillGeo) {
      this.ground = new GroundLayer(this.shared.fillGeo, this.shared, this.wasteTex, ART.radius - 0.00002, () => this.onChange());
      this.group.add(this.ground.mesh);
    }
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

  private sov = 1;
  get animating() { return (this.sov !== (useUIStore.getState().activeOverlay === 'sovereignty' ? 1 : 0)) || this.wasteNow.size > 0 && [...this.wasteNow].some(([id, v]) => v !== (this.wasteTarget.get(id) ?? 0)); }

  private async load() {
    const base = '/assets/tiles/';
    const names = ['pos', 'meta'] as const;
    const [meta, parts, shoreMeta, shoreBuf, tex] = await Promise.all([
      fetch(base + 'layout.json').then((r) => r.json() as Promise<TileArtMeta>),
      Promise.all(names.map((n) => fetch(`${base}layout-${n}.bin`).then((r) => r.arrayBuffer()))),
      fetch(base + 'shore.json').then((r) => r.json() as Promise<ShoreMeta>),
      Promise.all(['pos', 'uv', 'idx', 'bank'].map((n) => fetch(`${base}shore-${n}.bin`).then((r) => r.arrayBuffer()))),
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

    const ipos = new Float32Array(buf.pos), imeta = new Uint8Array(buf.meta);
    // the shared quad pair: a shadow disc (z 0) and the sprite (z 1)
    const corners = new THREE.BufferGeometry();
    corners.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]), 3));
    corners.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const spos = new Float32Array(shoreBuf[0]), suv = new Float32Array(shoreBuf[1]), sidx = new Uint32Array(shoreBuf[2]), sbank = new Uint8Array(shoreBuf[3]);

    // project onto the globe once, per chunk (keeps the big buffers small)
    const RS = ART.shoreRadius;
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
        uAvg: { value: meta.cells.map((c) => new THREE.Vector3(...(c.avg ?? [0.5, 0.5, 0.5]))) },
        uS: { value: meta.piece },
        uR: { value: ART.radius },
        uKeep: { value: 1 },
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
        uPalette: this.shared.uPalette,
        uPaletteW: this.shared.uPaletteW,
        uTintBase: { value: 0.05 },
        uTintEdge: { value: 0.4 },
        uBorderDark: { value: 0.28 },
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
      let mesh: THREE.Mesh | undefined, ground: THREE.Mesh | undefined;
      if (ch.n > 0 && GROUND.props) {
        const g = new THREE.InstancedBufferGeometry();
        g.index = corners.index;
        g.setAttribute('position', corners.getAttribute('position'));
        g.setAttribute('aPos', new THREE.InstancedBufferAttribute(ipos.subarray(ch.o * 3, (ch.o + ch.n) * 3), 3));
        const m1 = new Uint8Array(ch.n * 4), m2 = new Uint8Array(ch.n * 4), m3 = new Uint8Array(ch.n * 4);
        for (let k = 0; k < ch.n; k++) {
          const o = (ch.o + k) * 12;
          m1.set(imeta.subarray(o, o + 4), k * 4); m2.set(imeta.subarray(o + 4, o + 8), k * 4); m3.set(imeta.subarray(o + 8, o + 12), k * 4);
        }
        g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(m1, 4));
        g.setAttribute('aInfo2', new THREE.InstancedBufferAttribute(m2, 4));
        g.setAttribute('aInfo3', new THREE.InstancedBufferAttribute(m3, 4));
        g.instanceCount = ch.n;
        g.boundingSphere = new THREE.Sphere(c, ch.r);
        mesh = new THREE.Mesh(g, this.mat);
        mesh.renderOrder = order;
        this.group.add(mesh);
      }
      this.chunks.push({ mesh: mesh as THREE.Mesh, ground, c: c.clone().normalize(), r: ch.r });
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
      g.setAttribute('aBank', new THREE.BufferAttribute(sbank.slice(ch.v[0] * 4, (ch.v[0] + n) * 4), 4, true));
      g.setIndex(new THREE.BufferAttribute(sidx.subarray(ch.i[0], ch.i[0] + ch.i[1]), 1));
      const c = new THREE.Vector3(...ch.c);
      g.boundingSphere = new THREE.Sphere(c, ch.r);
      const shore = new THREE.Mesh(g, this.shoreMat);
      shore.renderOrder = 0.5; // ground 0.2 → water 0.5 → props 0.8+: a ridge in front overdraws the shore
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
    if (this.ground) { const u = this.ground.uniforms; u.uLevel.value = T.level * (name === 'night' ? GROUND.nightLift : 1); u.uChroma.value = T.chroma * GROUND.chroma; const pp = hexToRgb(name === 'day' ? '#ece4d2' : '#2e3846'); u.uPaper.value.set(pp.r, pp.g, pp.b); u.uWasteLevel.value = T.wasteLevel; u.uWasteChroma.value = T.wasteChroma; u.uWash.value = T.washThrough; v3(T.wasteTint, u.uWasteTint.value); }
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
    const reveal = GROUND.props && !this.noProps ? Math.max(0, Math.min(1, (R.start - alt) / (R.start - R.full))) : 0;
    const GR = GROUND.reveal;
    const gReveal = Math.max(0, Math.min(1, (GR.start - alt) / (GR.start - GR.full)));
    const gOn = gReveal > 0.001 && !!this.ground?.ready;
    const on = reveal > 0.001 || gOn; // coast banks ride the ground's reveal when props are off
    this.group.visible = on || gOn;
    // zoomed out the owner's colour takes over (the art fades while the political fill beneath shows); only the sovereignty view keeps the art
    const sovNow = useUIStore.getState().activeOverlay === 'sovereignty';
    const sovTo = sovNow ? 1 : 0;
    const dtS = this.lastT ? Math.min(0.1, (nowMs - this.lastT) / 1000) : 0.016;
    this.sov += Math.sign(sovTo - this.sov) * Math.min(Math.abs(sovTo - this.sov), dtS / 0.6);
    const far = Math.max(0, Math.min(1, (alt - 0.2) / (GR.start - 0.2)));
    const k = 0.07 + 0.93 * this.sov;
    if (this.ground) {
      this.ground.mesh.visible = gOn && (k > 0.1 || (GROUND.classesOnTerrainOverlay && useUIStore.getState().activeOverlay === 'terrain')); // invisible ground is not drawn
      this.ground.sync();
      const gu = this.ground.uniforms;
      gu.uReveal.value = gReveal * k;
      gu.uTintBase.value = 0.0 + 0.55 * far * far;
      gu.uTintEdge.value = 0.2 - 0.05 * far;
      const terrainMode = GROUND.classesOnTerrainOverlay && useUIStore.getState().activeOverlay === 'terrain';
      gu.uStyle.value = GROUND.style === 'classes' || terrainMode ? 1 : 0;
      if (terrainMode) gu.uReveal.value = gReveal;
    }
    if (!on) { this.mat.uniforms.uReveal.value = 0; this.shoreMat.uniforms.uReveal.value = 0; this.lastT = nowMs; return; }
    this.mat.uniforms.uTintBase.value = 0.04 + 0.5 * far * far;
    this.mat.uniforms.uTintEdge.value = 0.06;
    this.mat.uniforms.uReveal.value = reveal * k;
    this.mat.uniforms.uKeep.value = ART.farKeep + (1 - ART.farKeep) * reveal; // thinner far out, whole when close
    this.shoreMat.uniforms.uReveal.value = Math.max(reveal, gReveal) * k;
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
      if (ch.ground) ch.ground.visible = vis;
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
