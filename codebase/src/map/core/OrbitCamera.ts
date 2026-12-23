/**
 * Perspective orbit camera for the 3D globe. The globe is fixed at the origin;
 * the camera orbits it (longitude/latitude) and dollies in/out (distance). A
 * perspective projection means the visible patch naturally flattens out as you
 * approach the surface — the "Google Earth" feel — so edge countries (NZ, the
 * poles) read correctly instead of warping at a flat map's rim.
 */
import * as THREE from 'three';
import { GLOBE_R } from '@/map/data/sphere';
import { GLOBE } from '@/config/gameConfig';

const clamp = THREE.MathUtils.clamp;

export class OrbitCamera {
  readonly camera: THREE.PerspectiveCamera;

  private lng = 0;            // camera azimuth (radians)
  private lat = 0.35;         // camera latitude (radians)
  private dist: number = GLOBE.maxDist;
  private tLng = 0;
  private tLat = 0.35;
  private tDist: number = GLOBE.maxDist;
  private w = 1;
  private h = 1;
  private pos = new THREE.Vector3();
  private seen = new THREE.Matrix4();

  constructor() {
    this.camera = new THREE.PerspectiveCamera(GLOBE.fov, 1, 0.01, 100);
    this.apply();
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = Math.max(1, h);
    this.camera.aspect = w / this.h;
    this.camera.updateProjectionMatrix();
    // from any farther the corners of the window would look past the planet's edge
    const t = Math.tan((GLOBE.fov * Math.PI) / 360), corner = Math.atan(t * Math.hypot(1, this.camera.aspect));
    this.far = Math.min(GLOBE.maxDist, (GLOBE_R / Math.sin(corner)) * 0.985);
    if (this.titled) { this.far = GLOBE.title.dist; if (this.shift) this.tDist = this.far; this.camera.setViewOffset(w, this.h, -w * this.shift, this.h * this.up, w, this.h); }
    this.tDist = Math.min(this.tDist, this.far); this.dist = Math.min(this.dist, this.far); this.apply();
  }
  private far: number = GLOBE.maxDist;
  private titled = false; private shift = 0; private up = 0;
  /** The title: the whole globe, a little to the right of the words on the left. */
  title(on: boolean, shift = 0, up = 0) {
    if (on === this.titled && shift === this.shift && up === this.up) return;
    const was = this.titled; this.titled = on; this.shift = shift; this.up = up; if (!on) this.camera.clearViewOffset();
    this.resize(this.w, this.h); if (on) this.tDist = this.far; if (on && !was) this.dist = this.far;
    if (on && !was) this.lat = this.tLat = GLOBE.title.lat;
    this.apply();
  }

  /** Drag → rotate the globe so the ground under the cursor stays under it: the angle one pixel covers at this height (a degree of
   *  longitude is narrower away from the equator). */
  rotateByPixels(dx: number, dy: number) {
    const fovY = (this.camera.fov * Math.PI) / 180;
    const k = (2 * Math.tan(fovY / 2) * (this.tDist - GLOBE_R)) / (this.h * GLOBE_R);
    this.tLng -= (dx * k) / Math.max(0.2, Math.cos(this.tLat));
    this.tLat = clamp(this.tLat + dy * k, -GLOBE.maxLat, GLOBE.maxLat);
  }

  /** Under a mouse drag the camera goes where the hand is, with no easing behind it (easing is what made the map swim). */
  snap() {
    this.lng = this.tLng;
    this.lat = this.tLat;
    this.apply();
  }

  /** Wheel → dolly toward / away from the surface. Steps scale the ALTITUDE, so
   *  they stay fine close up; cubed so the whole range keeps about the same
   *  number of notches (a 1.1 wheel step is 1.33 of altitude). */
  zoomBy(factor: number) {
    this.tDist = clamp(GLOBE_R + (this.tDist - GLOBE_R) * factor ** 3, GLOBE.minDist, this.far);
  }

  private aim = new THREE.PerspectiveCamera();
  /** The ground under a pixel, seen from where the camera is heading; null when that is sky. */
  private groundAt(px: number, py: number): { lng: number; lat: number } | null {
    const a = this.aim, cl = Math.cos(this.tLat);
    a.fov = this.camera.fov; a.aspect = this.camera.aspect; a.near = 0.001; a.far = 10; a.updateProjectionMatrix();
    a.position.set(this.tDist * cl * Math.sin(this.tLng), this.tDist * Math.sin(this.tLat), this.tDist * cl * Math.cos(this.tLng)); a.up.set(0, 1, 0); a.lookAt(0, 0, 0); a.updateMatrixWorld();
    const d = new THREE.Vector3((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(a).sub(a.position).normalize(), b = a.position.dot(d), q = b * b - (a.position.lengthSq() - GLOBE_R * GLOBE_R);
    if (q < 0) return null;
    const g = a.position.clone().addScaledVector(d, -b - Math.sqrt(q));
    return { lng: Math.atan2(g.x, g.z), lat: Math.asin(clamp(g.y, -1, 1)) };
  }
  /** Wheel over a place: come closer to it (or away from it), and it stays under the pointer. */
  zoomAt(factor: number, px: number, py: number) {
    const from = this.groundAt(px, py); this.zoomBy(factor); if (!from) return;
    for (let i = 0; i < 3; i++) {
      const to = this.groundAt(px, py); if (!to) return;
      let d = from.lng - to.lng; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      this.tLng += d; this.tLat = clamp(this.tLat + from.lat - to.lat, -GLOBE.maxLat, GLOBE.maxLat);
    }
  }

  /** Continuous slow spin for the menu backdrop. Nudges the current AND target
   *  azimuth together so orbit damping never fights the rotation. */
  orbit(dLng: number) {
    this.lng += dLng;
    this.tLng += dLng;
  }

  /** Ease the camera to frame a point on the globe (used by the country picker
   *  and the campaign-entry intro). Chooses the nearest equivalent azimuth so
   *  the globe never spins the long way around. */
  flyTo(lng: number, lat: number, dist: number) {
    const twoPi = Math.PI * 2;
    let d = ((lng - this.tLng + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
    this.tLng = this.tLng + d;
    this.tLat = clamp(lat, -GLOBE.maxLat, GLOBE.maxLat);
    this.tDist = clamp(dist, GLOBE.minDist, this.far);
  }

  /** Where the camera is heading (for bookmarks). */
  view() { return { lng: this.tLng, lat: this.tLat, dist: this.tDist }; }

  update(dt: number) {
    const k = 1 - Math.pow(1 - GLOBE.damping, dt * 60);
    this.lng += (this.tLng - this.lng) * k;
    this.lat += (this.tLat - this.lat) * k;
    this.dist += (this.tDist - this.dist) * k;
    this.apply();
  }

  /** True once the inertial easing has converged — the camera is visually
   *  still. Gates the render-on-demand idle throttle (see GlobeScene.loop). */
  get settled() {
    return (
      Math.abs(this.tLng - this.lng) + Math.abs(this.tLat - this.lat) < 1e-4 &&
      Math.abs(this.tDist - this.dist) < 1e-4
    );
  }

  /** Altitude above the surface (0 at the ground). Drives layer reveals. */
  get altitude() {
    return this.dist - GLOBE_R;
  }
  /** 0 (fully zoomed out) → 1 (at the surface). */
  get zoom01() {
    return clamp(1 - (this.dist - GLOBE.minDist) / (GLOBE.maxDist - GLOBE.minDist), 0, 1);
  }
  get distance() {
    return this.dist;
  }

  /** Project a world point to canvas pixels; also reports if it's on the near
   *  (visible) hemisphere — points beyond the horizon are culled by callers. */
  worldToScreen(p: THREE.Vector3, out: { x: number; y: number }): boolean {
    const e = this.seen.elements, { x, y, z } = p, d = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    out.x = ((e[0] * x + e[4] * y + e[8] * z + e[12]) * d * 0.5 + 0.5) * this.w;
    out.y = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * d * 0.5) * this.h;
    // on our side of the globe when it stands clear of the horizon: cos(angle) > R / dist
    return x * this.pos.x + y * this.pos.y + z * this.pos.z > GLOBE_R * Math.hypot(x, y, z);
  }

  resetTo() {
    this.tLng = 0;
    this.tLat = 0.35;
    this.tDist = this.far;
  }

  private apply() {
    const cl = Math.cos(this.lat);
    this.pos.set(
      this.dist * cl * Math.sin(this.lng),
      this.dist * Math.sin(this.lat),
      this.dist * cl * Math.cos(this.lng),
    );
    this.camera.position.copy(this.pos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.seen.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    // Keep depth precision tight around the globe shell.
    this.camera.near = Math.max(0.005, this.dist - GLOBE_R * 1.6);
    this.camera.far = this.dist + GLOBE_R * 1.6;
    this.camera.updateProjectionMatrix();
  }
}
