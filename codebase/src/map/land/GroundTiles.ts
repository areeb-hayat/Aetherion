/**
 * The real ground, as sharp as the screen needs: one picture of the whole world, always there, and three finer levels cut into
 * tiles that are fetched as the camera moves and kept on the graphics card (scripts/art/build-ground-tiles.mjs). In each picture
 * the colours are the land as seen from above and the alpha is soft relief, light and shadow only.
 * A small table tells the shader which tile lies where; a finer tile fades in over the coarser one, so nothing pops.
 */
import * as THREE from 'three';
import { TILES } from '@/config/mapLook';

interface Tile { level: number; x: number; y: number; slot: number; born: number; used: number }
const FULL = TILES.px + TILES.rim * 2;
const LEVELS = TILES.widths.length;
const cellsX = (l: number) => TILES.widths[l] / TILES.px;
const cellsY = (l: number) => TILES.widths[l] / TILES.px / 2;
const CX = cellsX(LEVELS - 1), CY = cellsY(LEVELS - 1);
const key = (l: number, x: number, y: number) => l * 1e6 + y * 1e3 + x;

/** GLSL: `ground(uv)` gives the land's colour and, in alpha, its relief. Needs uTiles, uTable, uUnder, uSheet, uSheetLod. */
export const GROUND_GLSL = /* glsl */ `
  uniform highp sampler2DArray uTiles;
  uniform sampler2D uTable, uUnder, uSheet;   // which tile lies here, which lay here before, and the whole world
  uniform float uSheetLod;
  vec4 tileAt(vec4 t, vec2 uv, vec4 none) {
    float level = floor(t.b * 255.0 + 0.5);
    if (level < 0.5) return none;
    vec2 cells = vec2(${cellsX(0)}.0, ${cellsY(0)}.0) * exp2(level - 1.0);
    vec2 in01 = fract(uv * cells);
    vec2 px = (in01 * ${TILES.px}.0 + ${TILES.rim}.0) / ${FULL}.0;
    return textureLod(uTiles, vec3(px, floor(t.r * 255.0 + 0.5) + floor(t.g * 255.0 + 0.5) * 256.0), 0.0);
  }
  vec4 ground(vec2 uv) {
    vec4 far = textureLod(uSheet, uv, uSheetLod);
    ivec2 cell = ivec2(clamp(uv, 0.0, 0.99999) * vec2(${CX}.0, ${CY}.0));
    vec4 t = texelFetch(uTable, cell, 0), u = texelFetch(uUnder, cell, 0);
    if (t.b < 0.001) return far;
    vec4 under = t.a > 0.996 ? far : tileAt(u, uv, far);
    return mix(under, tileAt(t, uv, far), t.a);
  }
`;

export class GroundTiles {
  readonly uniforms: Record<string, THREE.IUniform>;
  private tiles: THREE.DataArrayTexture;
  private table = new Uint8Array(CX * CY * 4);
  private under = new Uint8Array(CX * CY * 4);
  private tableTex: THREE.DataTexture;
  private underTex: THREE.DataTexture;
  private there = new Map<number, Tile>();
  private free: number[] = [];
  private exists = new Set<number>();
  private loading = new Set<number>();
  /** Fetched, and not yet on the card: not to be fetched again. */
  private queued = new Set<number>();
  private waiting: { tile: Tile; bitmap: ImageBitmap }[] = [];
  private wanted: [number, number, number][] = [];
  private level = -1;
  private dirty = false;
  private fading = false;
  private dead = false;
  private lastView = '';
  private frame = 0;
  private sheetW = 4096;
  /** How long the last tile took from asking to showing, and how many are missing now (for the speed test). */
  missing = 0;

  constructor(private slots: number, private top: number, private onChange: () => void) {
    this.tiles = new THREE.DataArrayTexture(null as unknown as Uint8Array, FULL, FULL, slots);
    this.tiles.format = THREE.RGBAFormat; this.tiles.type = THREE.UnsignedByteType;
    this.tiles.minFilter = this.tiles.magFilter = THREE.LinearFilter; this.tiles.generateMipmaps = false; this.tiles.colorSpace = THREE.NoColorSpace;
    this.tiles.needsUpdate = true;
    for (let i = slots - 1; i >= 0; i--) this.free.push(i);
    const make = (d: Uint8Array) => { const t = new THREE.DataTexture(d, CX, CY, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.tableTex = make(this.table); this.underTex = make(this.under);
    const blank = new THREE.DataTexture(new Uint8Array([120, 128, 96, 180]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType); blank.needsUpdate = true;
    this.uniforms = { uTiles: { value: this.tiles }, uTable: { value: this.tableTex }, uUnder: { value: this.underTex }, uSheet: { value: blank }, uSheetLod: { value: 0 } };
    void this.loadSheet();
    void fetch(TILES.index).then((r) => r.json()).then((list: number[][][]) => { list.forEach((l, level) => l.forEach(([x, y]) => this.exists.add(key(level, x, y)))); this.lastView = ''; onChange(); }).catch(() => undefined);
  }

  private async loadSheet() {
    const bmp = await fetch(TILES.sheet).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).catch(() => null);
    if (!bmp || this.dead) return;
    const t = new THREE.Texture(bmp); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
    this.sheetW = bmp.width; this.uniforms.uSheet.value = t; this.onChange();
  }

  /** What the camera sees, before the map is drawn. `px` is the ground one device pixel covers (radians). Says whether anything is still fading in. */
  update(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, px: number, on: boolean): boolean {
    this.frame++;
    this.uniforms.uSheetLod.value = Math.max(0, Math.log2((px * this.sheetW) / (Math.PI * 2)));
    if (on) this.look(camera, px);
    this.upload(renderer);
    if (this.dirty || this.fading) this.write();
    return this.fading || this.waiting.length > 0;
  }

  private ray = new THREE.Vector3();
  private look(camera: THREE.PerspectiveCamera, px: number) {
    const p = camera.position, view = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)},${camera.aspect.toFixed(3)},${px.toExponential(2)}`;
    if (view !== this.lastView) {
      this.lastView = view;
      // the coarsest level with a pixel no bigger than about one of the screen's
      const need = (Math.PI * 2) / (px * 1.3); let level = 0; while (level < this.top && TILES.widths[level] < need) level++;
      if (need < 4096 * 0.8) { this.wanted = []; this.level = -1; this.dirty = true; return; }
      const seen = new Map<number, [number, number, number, number]>(), pp = p.lengthSq() - 1;
      // from far off a finer level would need more tiles than can be fetched in time: one step coarser then
      for (;; level--) { seen.clear(); const nx = cellsX(level), ny = cellsY(level);
      for (let j = -1; j <= 17; j++) for (let i = -1; i <= 25; i++) {
        const sx = (i / 24) * 2 - 1, sy = (j / 16) * 2 - 1;
        const d = this.ray.set(sx, sy, 0.5).unproject(camera).sub(p).normalize(), b = p.dot(d), q = b * b - pp; if (q < 0) continue;
        const t = -b - Math.sqrt(q), x = p.x + d.x * t, y = p.y + d.y * t, z = p.z + d.z * t;
        const u = Math.atan2(x, z) / (Math.PI * 2) + 0.5, v = 0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI;
        const cx = Math.min(nx - 1, Math.floor(u * nx)), cy = Math.min(ny - 1, Math.floor(v * ny)), k = key(level, cx, cy), far = sx * sx + sy * sy, had = seen.get(k);
        if (!had || had[3] > far) seen.set(k, [level, cx, cy, far]);
      }
      if (level === 0 || seen.size <= TILES.most) break; }
      // the coarser tile under each comes first: something sharp-ish at once, the rest after it
      const list = [...seen.values()].sort((a, b) => a[3] - b[3]), under = new Map<number, [number, number, number]>();
      if (level > 0) for (const [, x, y] of list) under.set(key(level - 1, x >> 1, y >> 1), [level - 1, x >> 1, y >> 1]);
      this.wanted = [...under.values(), ...list.map(([l, x, y]) => [l, x, y] as [number, number, number])].filter(([l, x, y]) => this.exists.has(key(l, x, y))).slice(0, this.slots - 8);
      if (level !== this.level) { this.level = level; this.dirty = true; }
    }
    let missing = 0;
    for (const [l, x, y] of this.wanted) {
      const k = key(l, x, y), t = this.there.get(k);
      if (t) { t.used = this.frame; continue; }
      missing++;
      if (!this.loading.has(k) && !this.queued.has(k) && this.loading.size + this.waiting.length < TILES.loading * 2 && this.loading.size < TILES.loading) void this.load(l, x, y, k);
    }
    this.missing = missing;
  }

  private async load(level: number, x: number, y: number, k: number) {
    this.loading.add(k);
    try {
      const bitmap = await createImageBitmap(await (await fetch(TILES.url(level, x, y))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      if (this.dead) return;
      this.queued.add(k); this.waiting.push({ tile: { level, x, y, slot: -1, born: 0, used: this.frame }, bitmap });
      this.onChange();
    } catch { this.exists.delete(k); } finally { this.loading.delete(k); }
  }

  private upload(renderer: THREE.WebGLRenderer) {
    if (!this.waiting.length) return;
    renderer.initTexture(this.tiles);
    const gl = renderer.getContext() as WebGL2RenderingContext, handle = (renderer.properties.get(this.tiles) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!handle) return;
    for (let n = 0; n < TILES.uploads && this.waiting.length; n++) {
      const { tile, bitmap } = this.waiting.shift()!, k = key(tile.level, tile.x, tile.y);
      this.queued.delete(k);
      if (this.there.has(k)) { bitmap.close(); continue; } // never two of the same: the first would lose its place on the card for good
      let slot = this.free.pop();
      if (slot === undefined) {
        let old: Tile | undefined; for (const t of this.there.values()) if (!old || t.used < old.used) old = t;
        if (!old || old.used >= this.frame - 1) { bitmap.close(); continue; } // everything on the card is on the screen
        slot = old.slot; this.there.delete(key(old.level, old.x, old.y));
      }
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, handle);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, slot, FULL, FULL, 1, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      bitmap.close();
      tile.slot = slot; tile.born = performance.now(); tile.used = this.frame;
      this.there.set(k, tile);
      this.dirty = true;
    }
  }

  /** Write the table again: for each cell the finest tile there is (no finer than asked for), and the next one under it. */
  private write() {
    const now = performance.now(), { table, under } = this;
    this.dirty = false; this.fading = false;
    for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) {
      const o = (y * CX + x) * 4; let first: Tile | undefined, second: Tile | undefined;
      for (let l = this.level; l >= 0; l--) { const s = LEVELS - 1 - l, t = this.there.get(key(l, x >> s, y >> s)); if (!t) continue; if (!first) first = t; else { second = t; break; } }
      const put = (d: Uint8Array, t: Tile | undefined, a: number) => { d[o] = t ? t.slot & 255 : 0; d[o + 1] = t ? t.slot >> 8 : 0; d[o + 2] = t ? t.level + 1 : 0; d[o + 3] = a; };
      const a = first ? Math.min(1, (now - first.born) / TILES.fadeMs) : 0; if (first && a < 1) this.fading = true;
      put(table, first, Math.round(a * 255)); put(under, second, 255);
    }
    this.tableTex.needsUpdate = true; this.underTex.needsUpdate = true;
  }

  dispose() { this.dead = true; this.tiles.dispose(); this.tableTex.dispose(); this.underTex.dispose(); for (const w of this.waiting) w.bitmap.close(); (this.uniforms.uSheet.value as THREE.Texture).dispose(); }
}
