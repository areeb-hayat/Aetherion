/**
 * Owns the overlay palette texture: a 1-row RGBA float texture indexed by
 * province ID. Switching overlays recomputes target colors and CROSS-FADES the
 * palette over ~300ms (no jarring instant snap) — one tiny GPU upload per frame
 * during the fade, nothing re-uploaded on the globe geometry.
 */
import { useLit } from '@/store/lit';
import { useAsked } from '@/store/asked';
import { MAP_LIGHT } from '@/config/mapLook';
import { playerActor } from '@/store/diplomacyStore';
import { useSettingsStore } from '@/store/settingsStore';
import * as THREE from 'three';
import type { Nation, OverlayId, WorldData } from '@/types';
import { getOverlay } from '@/config/overlays';
import { hexToRgb as parseHex, type RGB } from '@/lib/color';
import { motion, color as tokenColor } from '@/config/tokens';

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
  readonly width = PALETTE_W;
  readonly height: number;

  private from: Float32Array;
  private to: Float32Array;
  private data: Float32Array; // backing store for the texture (RGBA)
  private t = 1; // fade progress 0..1 (1 = settled)
  private wanted: OverlayId | null = null; // asked for, painted by the next frame: ten requests in a frame are one repaint
  private paintedAt = -Infinity;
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
    const ocean = hexToRgb(tokenColor.navy);
    buf[0] = ocean.r;
    buf[1] = ocean.g;
    buf[2] = ocean.b;
    buf[3] = 1;
    const lit = useLit.getState().ok, light = MAP_LIGHT[useSettingsStore.getState().light].asked, gold = hexToRgb(light.lit), dull = hexToRgb(light.far);
    // a question on the map: who makes it, who could, and grey for the rest
    const asked = lit ? null : useAsked.getState().asked;
    if (asked) {
      const A = MAP_LIGHT[useSettingsStore.getState().light].asked, made = hexToRgb(A.made), could = hexToRgb(A.could), rest = hexToRgb(A.rest), far = hexToRgb(A.far), me = playerActor();
      for (const p of this.provinces) { const own = asked.tint?.get(p.id), c = own ? hexToRgb(own) : asked.made.has(p.id) ? made : asked.could.has(p.id) ? could : p.nationId === me ? rest : far, o = p.id * 4; buf[o] = c.r; buf[o + 1] = c.g; buf[o + 2] = c.b; buf[o + 3] = p.isSea ? 0 : 1; }
      return;
    }
    for (const p of this.provinces) {
      const c = hexToRgb(overlay.colorFor(p, { nationsById: this.nationsById }));
      const o = p.id * 4;
      buf[o] = c.r;
      buf[o + 1] = c.g;
      buf[o + 2] = c.b;
      // Ownerless International Waters carry no tint — the open ocean reads as
      // one living sea, not a Voronoi patchwork (cells stay hover/selectable).
      buf[o + 3] = p.isSea && !p.nationId ? 0 : 1;
      if (lit && !lit.has(p.id)) { const k = 0.9; buf[o] = c.r * (1 - k) + dull.r * k; buf[o + 1] = c.g * (1 - k) + dull.g * k; buf[o + 2] = c.b * (1 - k) + dull.b * k; }
      // every place the order can go to is gold, whatever map is up: the words on the screen say "click a lit place"
      else if (lit) { const k = p.isSea && !p.nationId ? 1 : 0.9; buf[o] = c.r * (1 - k) + gold.r * k; buf[o + 1] = c.g * (1 - k) + gold.g * k; buf[o + 2] = c.b * (1 - k) + gold.b * k; buf[o + 3] = 1; }
    }
  }
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
