/**
 * Owns the overlay palette texture: a 1-row RGBA float texture indexed by
 * province ID. Switching overlays recomputes target colors and CROSS-FADES the
 * palette over ~300ms (no jarring instant snap) — one tiny GPU upload per frame
 * during the fade, nothing re-uploaded on the globe geometry.
 */
import { useLit } from '@/store/lit';
import * as THREE from 'three';
import type { Nation, OverlayId, WorldData } from '@/types';
import { getOverlay } from '@/config/overlays';
import { hexToRgb as parseHex, type RGB } from '@/lib/color';
import { motion, color as tokenColor, mapViz } from '@/config/tokens';
import { MAP_THEMES } from '@/config/mapTheme';
import { MAP_STYLE } from '@/config/mapArt';
import { countryPastels } from '@/map/art/countryPastels';
import { GROUND_FAMILY } from '@/map/art/stampSpecs';
import { useSettingsStore } from '@/store/settingsStore';

/** Palette is a 2D texture so province count can exceed GL_MAX_TEXTURE_SIZE
 *  (district-level has ~50k provinces; a 1-row texture would overflow 16384). */
const PALETTE_W = 2048;
/** Least time between two repaints of the world (ms): in a war the sides and the units change many times in one frame. */
const REPAINT_MS = 120;

/** Hex to numbers, remembered: a repaint asks for 24,000 provinces and there are only a few hundred colours. Read only. */
const rgbs = new Map<string, RGB>();
const hexToRgb = (hex: string): RGB => { let c = rgbs.get(hex); if (!c) { if (rgbs.size > 5000) rgbs.clear(); rgbs.set(hex, (c = parseHex(hex))); } return c; };

export class OverlayController {
  readonly texture: THREE.DataTexture;
  /** Static per-province terrain palette: rgb = terrain colour, a = style seed
   *  (0 = no terrain tint, i.e. sea provinces / ocean). Built once. */
  readonly terrainTexture: THREE.DataTexture;
  readonly width = PALETTE_W;
  readonly height: number;

  private from: Float32Array;
  private to: Float32Array;
  private data: Float32Array; // backing store for the texture (RGBA)
  private t = 1; // fade progress 0..1 (1 = settled)
  private wanted: OverlayId | null = null; // asked for, painted by the next frame: ten requests in a frame are one repaint
  private paintedAt = -Infinity;
  private pastels?: Map<string, string>;
  private readonly nationsById: Map<string, Nation>;
  private readonly provinces: WorldData['provinces'];

  constructor(world: WorldData) {
    this.height = Math.ceil((world.meta.provinceCount + 1) / PALETTE_W);
    this.provinces = world.provinces;
    this.nationsById = new Map(world.nations.map((n) => [n.id, n]));

    const texels = PALETTE_W * this.height * 4;
    this.data = new Float32Array(texels);
    this.from = new Float32Array(texels);
    this.to = new Float32Array(texels);

    this.texture = new THREE.DataTexture(this.data, PALETTE_W, this.height, THREE.RGBAFormat, THREE.FloatType);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;

    // Seed with the sovereignty overlay, fully settled (no opening fade).
    this.computeInto(this.to, 'sovereignty');
    this.data.set(this.to);
    this.from.set(this.to);
    this.texture.needsUpdate = true;

    // Terrain palette: flat muted ground per terrain, per theme (config/mapTheme).
    const tdata = new Float32Array(texels);
    this.terrainTexture = new THREE.DataTexture(tdata, PALETTE_W, this.height, THREE.RGBAFormat, THREE.FloatType);
    this.terrainTexture.magFilter = THREE.NearestFilter;
    this.terrainTexture.minFilter = THREE.NearestFilter;
    this.terrainTexture.generateMipmaps = false;
    this.setTerrainTheme(useSettingsStore.getState().theme);
  }

  /** Re-colour the terrain palette for a theme. a = (style index + ground family / 4) / 32:
   *  the style seeds the grain, the family picks the ground detail texture. */
  setTerrainTheme(name: 'day' | 'night') {
    const palette = MAP_THEMES[name].terrain;
    const styleIndex = new Map(Object.keys(mapViz.terrain.palette).map((k, i) => [k, i + 1]));
    const tdata = this.terrainTexture.image.data as unknown as Float32Array;
    tdata.fill(0);
    for (const p of this.provinces) {
      const t = p.data.terrain;
      const hex = t && t !== 'OCEAN' ? palette[t] ?? mapViz.terrain.palette[t] : undefined;
      if (!hex) continue;
      const c = hexToRgb(hex);
      const o = p.id * 4;
      tdata[o] = c.r;
      tdata[o + 1] = c.g;
      tdata[o + 2] = c.b;
      tdata[o + 3] = ((styleIndex.get(t) ?? 1) + (GROUND_FAMILY[t] ?? 1) / 4) / 32;
    }
    this.terrainTexture.needsUpdate = true;
  }

  /** Begin a cross-fade to a new overlay. */
  setOverlay(id: OverlayId) {
    this.wanted = id;
  }

  /** Mid-fade? (Keeps the render loop at full rate until the fade settles.) */
  get animating(): boolean {
    return this.t < 1 || this.wanted !== null;
  }

  /** Advance the fade; returns true while still animating. */
  update(dtSeconds: number): boolean {
    const now = performance.now();
    if (this.wanted !== null && now - this.paintedAt >= REPAINT_MS) {
      this.from.set(this.data); // fade from whatever is on screen now
      this.computeInto(this.to, this.wanted);
      this.wanted = null;
      this.paintedAt = now;
      this.t = 0;
    }
    if (this.t >= 1) return this.animating;
    this.t = Math.min(1, this.t + dtSeconds / motion.duration.slow);
    const e = easeOut(this.t);
    for (let i = 0; i < this.data.length; i++) {
      this.data[i] = this.from[i] + (this.to[i] - this.from[i]) * e;
    }
    this.texture.needsUpdate = true;
    return this.animating;
  }

  private computeInto(buf: Float32Array, id: OverlayId) {
    const overlay = getOverlay(id);
    // the contour map paints ownership in its own neighbour-distinct pastels (Night darkens the same set)
    const day = MAP_STYLE === 'contour' && id === 'sovereignty';
    if (day) this.pastels ??= countryPastels(this.provinces, this.nationsById);
    const ocean = hexToRgb(tokenColor.navy);
    buf[0] = ocean.r;
    buf[1] = ocean.g;
    buf[2] = ocean.b;
    buf[3] = 1;
    const lit = useLit.getState().ok, gold = hexToRgb(tokenColor.goldLight);
    for (const p of this.provinces) {
      const c = hexToRgb((day && p.nationId && this.pastels!.get(p.nationId)) || overlay.colorFor(p, { nationsById: this.nationsById }));
      const o = p.id * 4;
      buf[o] = c.r;
      buf[o + 1] = c.g;
      buf[o + 2] = c.b;
      // Ownerless International Waters carry no tint — the open ocean reads as
      // one living sea, not a Voronoi patchwork (cells stay hover/selectable).
      buf[o + 3] = p.isSea && !p.nationId ? 0 : 1;
      if (lit && !lit.has(p.id)) { const g = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, k = 0.82; buf[o] = g * k + 0.62 * (1 - k); buf[o + 1] = g * k + 0.61 * (1 - k); buf[o + 2] = g * k + 0.58 * (1 - k); }
      // every place the order can go to is gold, whatever map is up: the words on the screen say "click a gold place"
      else if (lit) { const k = p.isSea && !p.nationId ? 1 : 0.9; buf[o] = c.r * (1 - k) + gold.r * k; buf[o + 1] = c.g * (1 - k) + gold.g * k; buf[o + 2] = c.b * (1 - k) + gold.b * k; buf[o + 3] = 1; }
    }
  }
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
