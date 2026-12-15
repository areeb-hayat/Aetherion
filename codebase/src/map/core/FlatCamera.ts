/**
 * Orthographic pan/zoom camera for the flat, equal-area Equal-Earth map.
 *
 * Equal-Earth keeps every area true to scale (Greenland stays a fraction of
 * Africa) — unlike Mercator. The camera looks straight down the +Z axis at the
 * projected plane: x in [-EE_HALF_W, EE_HALF_W], y in [-EE_HALF_H, EE_HALF_H].
 *
 * It exposes the same surface the globe's OrbitCamera had (`altitude`, `zoom01`,
 * `settled`, `flyTo`, `worldToScreen`, …) so the scene's reveal ladders, labels
 * and unit markers work unchanged: zoom is mapped onto the old dolly-distance
 * range, so "altitude" bands keep their meaning.
 */
import * as THREE from 'three';
import { GLOBE } from '@/config/gameConfig';
import { EE_HALF_H, EE_HALF_W, GLOBE_R, equalEarth } from '@/map/data/sphere';

const clamp = THREE.MathUtils.clamp;

/** Closest view: this many world units tall (≈ a province-sized window). */
const MIN_VIEW_H = 0.07;
/** Margin around the framed world. */
const FRAME_PAD = 1.04;
const CAM_Z = 40;

export class FlatCamera {
  readonly camera: THREE.OrthographicCamera;

  private cx = 0;
  private cy = 0;
  private vh = 3; // visible world height (current)
  private tcx = 0;
  private tcy = 0;
  private tvh = 3; // visible world height (target)
  private w = 1;
  private h = 1;
  private maxVh = 3;
  private framed = false;

  constructor() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 80);
    this.camera.position.set(0, 0, CAM_Z);
    this.apply();
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = Math.max(1, h);
    const aspect = this.w / this.h;
    // Frame the whole world: fit by height or by width, whichever binds.
    this.maxVh = Math.max(2 * EE_HALF_H * FRAME_PAD, (2 * EE_HALF_W * FRAME_PAD) / aspect);
    if (!this.framed) {
      // First layout: start with the whole world framed.
      this.framed = true;
      this.tvh = this.vh = this.maxVh;
    }
    this.tvh = clamp(this.tvh, MIN_VIEW_H, this.maxVh);
    this.vh = clamp(this.vh, MIN_VIEW_H, this.maxVh);
    this.clampCenter();
    this.apply();
  }

  /** Drag → pan the map (grab feel: the point under the cursor follows it). */
  rotateByPixels(dx: number, dy: number) {
    const k = this.tvh / this.h;
    this.tcx -= dx * k;
    this.tcy += dy * k;
    this.clampTarget();
  }

  /** Wheel → zoom toward the view centre (<1 in, >1 out). */
  zoomBy(factor: number) {
    this.tvh = clamp(this.tvh * factor, MIN_VIEW_H, this.maxVh);
    this.clampTarget();
  }

  /** The menu backdrop used to spin the globe; a flat map just stays put. */
  orbit(_dLng: number) {
    /* no-op */
  }

  /** Ease to frame a lng/lat (radians). `dist` is the old dolly distance; it is
   *  converted to a zoom level so existing call sites keep their meaning. */
  flyTo(lng: number, lat: number, dist: number) {
    const [x, y] = equalEarth(lng, clamp(lat, -1.5, 1.5));
    this.tcx = x;
    this.tcy = y;
    // The globe's dolly distance → a visible height: a country framed from
    // (dist − 1) radii away spans about 2.2 × that many world units.
    this.tvh = clamp(2.2 * (dist - GLOBE_R) + 0.05, MIN_VIEW_H, this.maxVh);
    this.clampTarget();
  }

  update(dt: number) {
    const k = 1 - Math.pow(1 - GLOBE.damping, dt * 60);
    this.cx += (this.tcx - this.cx) * k;
    this.cy += (this.tcy - this.cy) * k;
    // Zoom eases in log space so it feels even at every scale.
    this.vh = Math.exp(Math.log(this.vh) + (Math.log(this.tvh) - Math.log(this.vh)) * k);
    this.apply();
  }

  get settled() {
    return (
      Math.abs(this.tcx - this.cx) + Math.abs(this.tcy - this.cy) < 1e-5 &&
      Math.abs(Math.log(this.tvh / this.vh)) < 1e-4
    );
  }

  /** 0 (whole world framed) → 1 (closest). Log scale, like a zoom feels. */
  get zoom01() {
    return clamp(1 - Math.log(this.vh / MIN_VIEW_H) / Math.log(this.maxVh / MIN_VIEW_H), 0, 1);
  }
  /** Synthetic dolly distance in the old globe range, so reveal bands still apply. */
  get distance() {
    return GLOBE.minDist + (1 - this.zoom01) * (GLOBE.maxDist - GLOBE.minDist);
  }
  get altitude() {
    return this.distance - GLOBE_R;
  }

  /** Project a flat-world point (x, y, z) to canvas pixels. True while on-screen. */
  worldToScreen(p: THREE.Vector3, out: { x: number; y: number }): boolean {
    const half = this.vh / 2;
    const halfW = half * (this.w / this.h);
    const nx = (p.x - this.cx) / halfW;
    const ny = (p.y - this.cy) / half;
    out.x = (nx * 0.5 + 0.5) * this.w;
    out.y = (-ny * 0.5 + 0.5) * this.h;
    return Math.abs(nx) <= 1.05 && Math.abs(ny) <= 1.05;
  }

  /** Screen pixel → projected world XY (for tooltips, ranges, etc.). */
  screenToWorld(px: number, py: number): { x: number; y: number } {
    const half = this.vh / 2;
    const halfW = half * (this.w / this.h);
    return {
      x: this.cx + ((px / this.w) * 2 - 1) * halfW,
      y: this.cy - ((py / this.h) * 2 - 1) * half,
    };
  }

  resetTo() {
    this.tcx = 0;
    this.tcy = 0;
    this.tvh = this.maxVh;
  }

  private clampTarget() {
    const half = this.tvh / 2;
    const halfW = half * (this.w / this.h);
    this.tcx = clampAxis(this.tcx, EE_HALF_W, halfW);
    this.tcy = clampAxis(this.tcy, EE_HALF_H, half);
  }
  private clampCenter() {
    this.clampTarget();
    this.cx = this.tcx;
    this.cy = this.tcy;
  }

  private apply() {
    const half = this.vh / 2;
    const halfW = half * (this.w / this.h);
    const c = this.camera;
    c.left = -halfW;
    c.right = halfW;
    c.top = half;
    c.bottom = -half;
    c.position.set(this.cx, this.cy, CAM_Z);
    c.updateProjectionMatrix();
  }
}

/** Keep the view inside the map; when the window is larger than the map, centre it. */
function clampAxis(c: number, mapHalf: number, viewHalf: number): number {
  const slack = mapHalf - viewHalf;
  return slack <= 0 ? 0 : clamp(c, -slack, slack);
}
