/**
 * The living map in the game: the approved look on the real world. The globe's camera says where we look; here that place becomes the
 * middle of a table, and every piece of the world near it is laid on that table where the globe has it. Near things stay exact and the
 * game's own drawings over the map (names, orders, signs) still fit, because both are seen through the same camera.
 */
import * as THREE from 'three';
import { Crowd } from '../crowd';
import type { Hold } from '../look';
import { STEP } from '../look';
import { useZones, type Sheet } from '../land';
import { Stage } from '../stage';
import { dot, Earth, frameAt, RADIUS, type Frame, type Head, type Plot } from './earth';
import { makeGround, type Owners } from './ground';
import { Sea } from './sea';

/** Where the globe's camera stands. */
export interface Eye { lng: number; lat: number; /** Globe radii above the ground. */ alt: number; tilt: number; /** Half the lens, as a tangent. */ lens: number }
/** `far` of the approved table (how far a lens of 30 degrees would stand) for a height over the globe. */
export const farOf = (alt: number) => (alt * RADIUS * Math.tan((38 * Math.PI) / 360)) / Math.tan(Math.PI / 12);
/** Pieces kept, the most time a picture may spend on making new ones (ms). */
const KEEP = 110, SLICE = { still: 9, moving: 4 };

interface Piece { head: Head; group: THREE.Group; plots: Plot[]; ground: THREE.Mesh; coast: THREE.Mesh | null; used: number; free: (() => void)[] }

export class World {
  readonly stage: Stage; readonly crowd: Crowd; private readonly sea: Sea; private readonly pieces = new Map<number, Piece>(); private shown: Piece[] = []; private tick = 0; private frame: Frame = frameAt(0, 0); private t = 0;
  private constructor(renderer: THREE.WebGLRenderer, readonly earth: Earth, private readonly owners: Owners) {
    this.stage = new Stage(renderer, true); this.stage.set('P', 'day'); this.sea = new Sea(this.stage.shared); this.stage.scene.add(this.sea.sheet); this.stage.scene.matrixWorldAutoUpdate = true; this.crowd = new Crowd(this.stage.scene, this.stage.shared); this.stage.before = () => this.sea.before(renderer, this.stage.camera);
  }
  static async open(renderer: THREE.WebGLRenderer, owners: Owners): Promise<World> { const w = new World(renderer, await Earth.load(), owners); w.stage.size(16, 16); return w; }
  light(l: 'day' | 'night') { this.stage.set('P', l); }
  size(w: number, h: number) { this.stage.size(w, h); this.sea.size(w, h); }

  private make(head: Head): Piece {
    const plots = this.earth.plots(head), group = new THREE.Group(), free: (() => void)[] = [], holds = new Map<number, Hold>(), sheets: Sheet[] = []; group.matrixAutoUpdate = false; useZones(plots, STEP);
    const ground = makeGround(plots, this.stage.shared, this.owners, holds, sheets), water = this.sea.water(this.earth.rivers(head), plots.filter((p) => p.lake)), coast = this.sea.coast(plots); for (const m of [ground, water]) if (m) { group.add(m); free.push(m.userData.free as () => void); } if (coast) { this.sea.coasts.add(coast); free.push(() => { this.sea.coasts.remove(coast); (coast.userData.free as () => void)(); }); }
    group.visible = false; this.stage.scene.add(group); return { head, group, plots, ground, coast, used: this.tick, free };
  }
  private drop(p: Piece) { this.crowd.uproot(p.group); p.free.forEach((f) => f()); this.stage.scene.remove(p.group); this.pieces.delete(p.head.id); }
  /** Lays a piece on the table: from its own flat place to where the globe has it, seen from the middle of the picture. */
  private lay(p: Piece) {
    const F = this.frame, G = p.head.frame, m = p.group.matrix, up = dot(G.u, F.u) - 1; m.set(dot(G.e, F.e), dot(G.u, F.e), dot(G.s, F.e), dot(G.u, F.e) * RADIUS, dot(G.e, F.u), dot(G.u, F.u), dot(G.s, F.u), up * RADIUS, dot(G.e, F.s), dot(G.u, F.s), dot(G.s, F.s), dot(G.u, F.s) * RADIUS, 0, 0, 0, 1);
    p.group.matrixWorldNeedsUpdate = true; if (p.coast) { p.coast.matrix.copy(m); p.coast.matrixWorldNeedsUpdate = true; }
  }
  /** Before a picture. Says how much of what we would see is ready, 0 to 1. */
  look(eye: Eye, dt: number, moving: boolean): number {
    this.tick++; this.t += dt; const s = this.stage, far = farOf(eye.alt), f = (this.frame = frameAt(eye.lng, eye.lat)); s.aim({ x: 0, z: 0, y: 0, far, tilt: eye.tilt, fov: (Math.atan(eye.lens) * 360) / Math.PI }, this.t);
    const half = far * Math.tan(Math.PI / 12), wide = Math.hypot(half * (s.w / s.h), half / Math.sin(eye.tilt)) + 14, near = this.earth.near(f.u, wide + 110), from = performance.now(), slice = moving ? SLICE.moving : SLICE.still; let need = 0, have = 0; const now: Piece[] = [];
    for (const { head, d } of near.map((n) => ({ head: n.p, d: n.d }))) { let p = this.pieces.get(head.id); const seen = d < wide + 60; if (!p && performance.now() - from < slice) this.pieces.set(head.id, (p = this.make(head))); if (seen) { need++; if (p) have++; } if (p) { p.used = this.tick; now.push(p); this.lay(p); } }
    for (const p of this.shown) p.group.visible = false; if (this.shown.length) for (const p of this.shown) if (p.coast) p.coast.visible = false; for (const p of now) { p.group.visible = true; if (p.coast) p.coast.visible = true; } this.shown = now;
    if (this.pieces.size > KEEP) for (const p of [...this.pieces.values()].sort((a, b) => a.used - b.used).slice(0, this.pieces.size - KEEP)) if (p.used < this.tick) this.drop(p);
    this.sea.aim(f, Math.min(900, wide * 1.15)); return need ? have / need : 1;
  }
  /** Is there still ground to be made? */
  get busy() { return this.shown.length < 1; }
  draw(cover: number) { const { stage, crowd, t } = this, far = stage.at.far; crowd.near = 46 * (stage.h / 992); crowd.begin(stage.camera, far); crowd.end(far); stage.shared.uLamps.value = 0; stage.render(t % 40, t, 0, cover); }
  warm() { return this.stage.warm(); }
  dispose() { for (const p of [...this.pieces.values()]) this.drop(p); this.sea.dispose(); }
}
