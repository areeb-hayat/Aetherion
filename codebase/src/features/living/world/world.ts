/**
 * The living map in the game: the approved look on the real world. The globe's camera says where we look; here that place becomes the
 * middle of a table, and every piece of the world near it is laid on that table where the globe has it. Near things stay exact and the
 * game's own drawings over the map (names, orders, signs) still fit, because both are seen through the same camera.
 */
import * as THREE from 'three';
import { Crowd } from '../crowd';
import { Fx } from '../fx';
import { FLAGS, loadFlags, ROUNDS } from '../flags';
import { filmOver } from '@/features/menu/opening';
import { Glass } from '../glass';
import { makeRoads } from '../roads';
import { LAMPS } from '../glsl';
import { useZones, type XZ } from '../land';
import { STEP, WATER_Y } from '../look';
import { watersRev } from '@/sim/dams';
import { PIECES, type PieceId } from '../pieces';
import { LOOP } from '../site';
import { Stage } from '../stage';
import { dot, Earth, fall, frameAt, layOn, place, RADIUS, type Frame, type Head, type Plot } from './earth';
import { makeGround, type Owners } from './ground';
import { Sea } from './sea';
import { standsAtSea, standsIn, standsRev, watchStands, wordOf, type Stand } from './stands';
import { Part, Stock } from './stock';
import { useLayers } from '@/features/map/layers';
import { zoneById } from '@/sim/zones';
import { calm, NEAR } from '../shown';
import { Troops, type Ground } from './troops';
import { Ways } from './ways';
import { Strikes } from './strikes';
import { furnish, Yard, type Wall } from './yard';

/** Where the globe's camera stands. */
export interface Eye { lng: number; lat: number; /** Globe radii above the ground. */ alt: number; tilt: number; /** Half the lens, as a tangent. */ lens: number }
/** `far` of the approved table (how far a lens of 30 degrees would stand) for a height over the globe. */
export const farOf = (alt: number) => (alt * RADIUS * Math.tan((38 * Math.PI) / 360)) / Math.tan(Math.PI / 12);
/** Pieces kept, the most time a picture may spend on making new ones (ms). From how near plants are grown, things move, and lamps shine. */
const KEEP = 140, AHEAD = 170, SLICE = { still: 9, moving: 4 }, GROW = 330, MOVE = 190, SHINE = 260, SMOKE = 420;

interface Piece {
  head: Head; group: THREE.Group; plots: Plot[]; coast: THREE.Mesh | null; used: number; free: (() => void)[]; /** What stood there when it was made. */ word: string; rev: number; /** Where its roads run. */ road: (x: number, z: number) => boolean;
  yard: Yard; stands: (Stand | undefined)[]; built: Part; fx: Fx | null; /** What grows: made zone by zone when we come near. */ grown: Part | null; growing: Yard; next: number;
}

/** The middle of the great city a zone holds a part of, as this piece of ground has it. */
const coreOf = (head: Head, s?: Stand): XZ | undefined => (s?.part ? place(head.frame, s.part.at[0], s.part.at[1]) : undefined);
/** Where the wall of a dam crosses the river, which way it looks (down the river), and how high its lake may stand. */
const wallOf = (earth: Earth, head: Head, s?: Stand): Wall | undefined => {
  if (!s?.wall) return undefined; const size = 1 + Math.min(0.9, s.wall.gw * 0.05), top = earth.level(s.wall.basin[0]) * STEP + WATER_Y, m = earth.mouth(head, s.wall); if (m) return { x: m.x, z: m.z, heading: Math.atan2(-m.dx, m.dz), top, size: m.wide ? Math.max(0.8, Math.min(2, m.wide / 9.4)) : size };
  const [x, z] = place(head.frame, s.wall.at[0], s.wall.at[1]), [a, b] = place(head.frame, s.wall.at[0] + Math.cos(s.wall.to) * 1e-4, s.wall.at[1] + Math.sin(s.wall.to) * 1e-4), l = Math.hypot(a - x, b - z) || 1;
  return { x, z, heading: Math.atan2(-(a - x) / l, (b - z) / l), top, size };
};
/** The landmarks of a city, as this piece of ground has them. */
const marksOf = (head: Head, s?: Stand) => s?.marks?.map((m) => ({ ...m, on: place(head.frame, m.at[0], m.at[1]) }));
export class World {
  private readonly ways: Ways; readonly troops = new Troops(); private readonly strikes: Strikes; private near = false; private step = 0; private using: unknown = null;
  readonly stage: Stage; readonly crowd: Crowd; private readonly sea: Sea; private readonly stock: Stock; private readonly glass: Glass; private readonly pieces = new Map<number, Piece>(); private shown: Piece[] = []; private tick = 0; private frame: Frame = frameAt(0, 0); private t = 0; private off: () => void; private moving = 0;
  /** Rigs and wind farms: small pieces of the world without ground. */ private afloat: Piece[] = []; private afloatRev = 0;
  private constructor(renderer: THREE.WebGLRenderer, readonly earth: Earth, private readonly owners: Owners, wake: () => void) {
    this.stage = new Stage(renderer, true); this.stage.set('P', 'day'); this.sea = new Sea(this.stage.shared); this.stage.scene.add(this.sea.sheet); this.stage.scene.matrixWorldAutoUpdate = true; this.crowd = new Crowd(this.stage.scene, this.stage.shared); this.stage.before = () => this.sea.before(renderer, this.stage.camera);
    this.stock = new Stock(this.crowd); this.stage.scene.add(this.stock.group); this.glass = new Glass(this.stage); this.off = watchStands(wake); this.ways = new Ways(earth, this.stage.scene, this.stage.shared, wake); this.strikes = new Strikes(this.stage, earth, this.troops, wake);
  }
  static async open(renderer: THREE.WebGLRenderer, owners: Owners, wake: () => void): Promise<World> { const w = new World(renderer, await Earth.load(), owners, wake); w.stage.size(16, 16); await w.warm(); w.rehearse(); return w; }
  /** The models of a strike are made while nothing happens, so that the first one does not stutter. */
  private rehearse() { const ids: PieceId[] = ['missile', 'missileBig', 'multirole', 'jetBomber', 'oneWay', 'wake', 'heli', 'attacker', 'wingman', 'tank', 'soldier', 'howitzer']; const next = () => { const id = ids.pop(); if (!id) return; for (let l = 0; l < 2; l++) PIECES[id].geometry(l); setTimeout(next, 120); }; setTimeout(next, 1500); }
  light(l: 'day' | 'night') { this.stage.set('P', l); }
  size(w: number, h: number) { this.stage.size(w, h); this.sea.size(w, h); }

  private standsOf(plots: Plot[]) { return plots.map((p) => standsIn(p.p).get(p.id)); }
  /** Everything in land.ts speaks of these zones now. */
  private use(plots: Plot[]) { if (this.using !== plots) { this.using = plots; useZones(plots, STEP); } }
  private make(head: Head): Piece {
    const plots = this.earth.plots(head), group = new THREE.Group(), free: (() => void)[] = []; group.matrixAutoUpdate = false; const road = this.ways.over(head); this.using = null; this.use(plots);
    const yard = new Yard(), stands = this.standsOf(plots); plots.forEach((p, i) => furnish(yard, p, stands[i], 'rough', road.at, coreOf(head, stands[i]), marksOf(head, stands[i]), wallOf(this.earth, head, stands[i])));
    const ground = makeGround(plots, this.stage.shared, this.owners, yard.holds, yard.sheets), water = this.sea.water(this.earth.rivers(head), plots.filter((p) => p.lake)), coast = this.sea.coast(plots); for (const m of [ground, water]) if (m) { group.add(m); free.push(m.userData.free as () => void); } if (coast) { this.sea.coasts.add(coast); free.push(() => { this.sea.coasts.remove(coast); (coast.userData.free as () => void)(); }); }
    return this.finish({ head, group, plots, coast, used: this.tick, free, word: `${stands.map(wordOf).join(';')}#${road.word}#${this.earth.lakes(head)}`, road: road.at, rev: this.rev, yard, stands, built: new Part(head.frame, yard.still), fx: null, grown: null, growing: new Yard(), next: 0 });
  }
  private finish(p: Piece): Piece {
    const { stage } = this, { yard, group, free } = p; group.visible = false; stage.scene.add(group);
    if (yard.puffs.length || yard.marks.length) { const fx = (p.fx = new Fx(stage.shared, stage.depth, LOOP)); fx.puff(...yard.puffs); fx.mark(...yard.marks); fx.bend(fall); fx.seal(); stage.smoke.push(fx.puffs); stage.shades.push(fx.shade); stage.marks.push(fx.marks); free.push(() => { for (const [l, m] of [[stage.smoke, fx.puffs], [stage.shades, fx.shade], [stage.marks, fx.marks]] as const) l.splice(l.indexOf(m), 1); fx.dispose(); }); }
    return p;
  }
  private drop(p: Piece) { this.crowd.uproot(p.group); p.free.forEach((f) => f()); this.stage.scene.remove(p.group); if (this.pieces.get(p.head.id) === p) this.pieces.delete(p.head.id); }
  /** The state of the campaign has changed: is this piece still true? */
  private fresh(p: Piece): Piece { const stands = this.standsOf(p.plots); if (`${stands.map(wordOf).join(';')}#${this.ways.over(p.head).word}#${this.earth.lakes(p.head)}` === p.word) { p.rev = this.rev; return p; } const n = this.make(p.head); this.drop(p); this.pieces.set(p.head.id, n); return n; }
  private get rev() { return standsRev * 1e6 + this.ways.rev; }
  /** Things at sea are few: all of them are made again when one changes. */
  private rigs() {
    if (this.afloatRev === standsRev) return; this.afloatRev = standsRev; for (const p of this.afloat) this.drop(p); this.afloat = standsAtSea().map(({ pid, at, list }) => {
      const [lng, lat] = this.earth.placeOf(at), frame = frameAt(lng, lat), yard = new Yard(); this.use([]); list.forEach((s, i) => { const x = (i - (list.length - 1) / 2) * 16, r = 8; furnish(yard, { id: pid * 100 + i, p: pid, t: 'SEA', step: 0, y: 0, c: [x, 0], r, ring: [[x - r, -r], [x + r, -r], [x + r, r], [x - r, r]], tags: [], kinds: [4, 0, 4, 0, 4, 0, 4, 0], holes: [], edges: new Uint16Array(0), lake: true, main: true }, s, 'rough', () => false); });
      return this.finish({ head: { id: -pid, lng, lat, frame, z: 0, zn: 0, r: 0, rn: 0 }, group: new THREE.Group(), plots: [], coast: null, used: this.tick, free: [], word: '', road: () => false, rev: 0, yard, stands: [], built: new Part(frame, yard.still), fx: null, grown: null, growing: new Yard(), next: 1e9 });
    }); for (const p of this.afloat) p.group.matrixAutoUpdate = false;
  }
  /** Plants of the next zone. */
  private grow(p: Piece) {
    this.use(p.plots); const i = p.next++, z = p.plots[i], one = new Yard(); furnish(one, z, p.stands[i], 'fine', p.road, coreOf(p.head, p.stands[i]), marksOf(p.head, p.stands[i]), wallOf(this.earth, p.head, p.stands[i]));
    for (const [, l] of one.still) { if (l.puts.length > 400) this.crowd.plant(l.id, l.puts.map((q) => ({ ...q, y: q.y - fall(q.x, q.z) })), l.far, l.puts.length > 900 ? 1 : 0, 0, p.group); else for (const q of l.puts) p.growing.add(l.id, l.far > 200 ? GROW : l.far, q); }
    if (p.next >= p.plots.length) { p.next = 1e9; p.grown = new Part(p.head.frame, p.growing.still); }
  }
  private lay(p: Piece) { const m = p.group.matrix; layOn(this.frame, p.head.frame, m); p.group.matrixWorldNeedsUpdate = true; if (p.coast) { p.coast.matrix.copy(m); p.coast.matrixWorldNeedsUpdate = true; } p.fx?.follow(m); }
  private see(p: Piece, on: boolean, smoke = on) { p.group.visible = on; if (p.coast) p.coast.visible = on; if (p.fx) { p.fx.puffs.visible = p.fx.shade.visible = smoke && p.yard.puffs.length > 0; p.fx.marks.visible = smoke && p.yard.marks.length > 0; } }
  private readonly heights = new Map<number, number>(); private heightsAt = 0;
  /** How high a zone lies, in globe radii. */
  height(zone?: number): number { if (zone === undefined) return 0; if (this.heightsAt !== watersRev()) { this.heightsAt = watersRev(); this.heights.clear(); } let h = this.heights.get(zone); if (h === undefined) { h = 0; const z = zoneById(zone); if (z) for (const { p } of this.earth.near(this.earth.up(z.c), 150)) { const on = this.earth.plots(p).find((q) => q.id === zone); if (on) { h = on.y / RADIUS; break; } } this.heights.set(zone, h); } return h; }
  /**
   * Before a picture. Says how much of what we would see is ready, 0 to 1. `goal`: where the camera is going, if that is somewhere else. Its ground is made
   * first, or ground we only fly over would keep it waiting; the paper map is on the screen till then (map/core/GlobeScene).
   */
  look(eye: Eye, dt: number, moving: boolean, goal?: { lng: number; lat: number }): number {
    this.tick++; const still = calm(); this.t = still ? 17 : this.t + dt; this.stage.shared.uMotion.value = still ? 0 : 1; this.step = still ? 0 : dt; this.near = eye.alt < NEAR && useLayers.getState().units; const s = this.stage, far = farOf(eye.alt), f = (this.frame = frameAt(eye.lng, eye.lat)); s.aim({ x: 0, z: 0, y: 0, far, tilt: eye.tilt, fov: (Math.atan(eye.lens) * 360) / Math.PI }, this.t);
    const half = far * Math.tan(Math.PI / 12), wide = Math.hypot(half * (s.w / s.h), half / Math.sin(eye.tilt)) + 14, near = this.earth.near(f.u, wide + 110), from = performance.now(), slice = moving ? SLICE.moving : SLICE.still, time = () => performance.now() - from < slice; let need = 0, have = 0, swapped = false; const now: Piece[] = [], clear: Piece[] = [];
    if (goal) { const g = frameAt(goal.lng, goal.lat); if (Math.acos(Math.min(1, dot(g.u, f.u))) * RADIUS > wide * 0.5) for (const { p: head } of this.earth.near(g.u, wide + 60)) { if (!time()) break; const had = this.pieces.get(head.id); if (had) had.used = this.tick; else { const p = this.make(head); this.pieces.set(head.id, p); this.see(p, false); } } }
    for (const { p: head, d } of near) { let p = this.pieces.get(head.id); const seen = d < wide + 60; if (!p && time()) this.pieces.set(head.id, (p = this.make(head))); else if (p && p.rev !== this.rev && time() && !swapped) { const n = this.fresh(p); swapped = n !== p; p = n; } if (seen) { need++; if (p) have++; } if (p) { p.used = this.tick; now.push(p); if (seen) clear.push(p); this.lay(p); } }
    this.rigs(); for (const p of this.afloat) { this.lay(p); const m = p.group.matrix.elements; if (Math.hypot(m[12], m[14]) < wide + 20) { now.push(p); clear.push(p); } }
    for (const p of this.shown) this.see(p, false); for (const p of now) this.see(p, true, far < SMOKE); this.shown = now;
    this.behind = need - have + now.filter((p) => p.rev !== this.rev && p.head.id >= 0).length; if (far < GROW) for (const p of clear) while (p.next < p.plots.length && time()) { this.grow(p); if (p.next < p.plots.length) this.behind++; }
    if (this.pieces.size > KEEP) for (const p of [...this.pieces.values()].sort((a, b) => a.used - b.used).slice(0, this.pieces.size - KEEP)) if (p.used < this.tick) this.drop(p);
    const net = useLayers.getState().links ? this.ways.look(f, wide, time) : this.ways.hide(); this.using = null; if (!net.ready) this.behind++; this.reach = wide;
    this.stock.show([...net.parts, ...clear.map((p) => p.built), ...(far < GROW ? clear.flatMap((p) => (p.grown ? [p.grown] : [])) : [])], f, far, s.pixel, time); if (this.stock.behind) this.behind += this.stock.behind; this.sea.aim(f, Math.min(900, wide * 1.15)); return (need ? have / need : 1) * (this.stock.behind ? 0.98 : 1);
  }
  /**
   * Ground made while nothing else is going on, for the places we are likely to look at next: a piece at a time, so that it is there before we arrive.
   * True when something was made. What is made for this is kept as long as there is room.
   */
  ahead(places: readonly { lng: number; lat: number }[]): boolean {
    for (const at of places) for (const { p: head } of this.earth.near(frameAt(at.lng, at.lat).u, AHEAD)) {
      const had = this.pieces.get(head.id); if (had) { had.used = Math.max(had.used, this.tick - 1); if (had.rev === this.rev) continue; const n = this.fresh(had); this.see(n, false); if (n !== had) return true; continue; }
      if (this.pieces.size > KEEP) return false; const p = this.make(head); p.used = this.tick - 1; this.pieces.set(head.id, p); this.see(p, false); return true;
    }
    return false;
  }
  private behind = 0; private reach = 0;
  /** Is there still something to be made for this view? */
  get busy() { return this.behind > 0; }
  /** Does anything here move by itself, so that the picture must go on? */
  get alive() { return this.moving > 0 && !calm(); }
  /** Something flies: every picture counts. */
  get quick() { return this.strikes.quick; }
  /** The paper map is back. */
  rest() { this.strikes.rest(); }
  private actors(far: number) {
    const { crowd, t } = this, on = far < MOVE, v = new THREE.Vector3(); this.moving = 0; const domes: [number, number, number, number][] = [], s = this.stage.shared, lp = s.uLampP.value, lc = s.uLampC.value, dim = 0.35 + 0.65 * s.uNight.value; let k = 0; const lamps: { d: number; x: number; y: number; z: number; r: number; c: readonly number[] }[] = [];
    if (on && useLayers.getState().links) this.moving += this.ways.traffic(crowd, t, far, this.reach);
    for (const p of this.shown) {
      const m = p.group.matrix, e = m.elements, turn = Math.atan2(e[2], e[0]); if (p.fx && p.fx.puffs.visible) this.moving++;
      if (on) for (const a of p.yard.moving) { if (a.far && far > a.far) continue; const q = a.pose(t % LOOP); if (!q || (q.size ?? 1) < 0.02) continue; v.set(q.x, q.y - fall(q.x, q.z), q.z).applyMatrix4(m); crowd.put(a.id, { ...q, x: v.x, y: v.y, z: v.z, heading: (q.heading ?? 0) + turn }); this.moving++; }
      for (const d of p.yard.domes) { v.set(d[0], d[1] - fall(d[0], d[2]), d[2]).applyMatrix4(m); domes.push([v.x, v.y, v.z, d[3]]); }
      if (far < SHINE) for (const l of p.yard.lamps) { v.set(l.at[0], l.at[1], l.at[2]).applyMatrix4(m); lamps.push({ d: Math.hypot(v.x, v.z), x: v.x, y: v.y, z: v.z, r: l.r, c: l.colour }); }
    }
    if (this.near) { const g: Ground[] = this.shown.filter((p) => p.plots.length).map((p) => ({ frame: p.head.frame, m: p.group.matrix, plots: p.plots })); this.troops.draw(crowd, this.frame, g, this.step, t, this.stage.pixel, this.reach); this.moving += this.troops.moving; } else this.troops.rest();
    this.moving += this.strikes.draw(crowd, this.frame, t, far, this.reach, (x, y, z, r, c) => lamps.push({ d: -1, x, y, z, r, c }));
    this.glass.set(domes); for (const l of lamps.sort((a, b) => a.d - b.d)) { if (k >= LAMPS || l.d > far * 0.75 + l.r) break; const b = dim * (0.8 + 0.2 * Math.sin(t * 13)); lp[k].set(l.x, l.y, l.z, l.r); lc[k++].set(l.c[0] * b, l.c[1] * b, l.c[2] * b, 0); } s.uLamps.value = k;
  }
  draw(cover: number) { const { stage, crowd, t } = this, far = stage.at.far; crowd.near = 46 * (stage.h / 992); crowd.begin(stage.camera, far); this.actors(far); crowd.end(far); stage.render(t % LOOP, t, 0, cover); }
  /**
   * Everything the graphics card has to learn before the first picture, learnt while the paper map is still on the screen: left to the first picture
   * it holds up the game for five seconds. One of each kind is kept, or the card forgets it when the last piece that used it is let go.
   */
  private kept: THREE.Material[] = [];
  async warm() {
    const { stage, crowd, sea } = this, ground = makeGround([], stage.shared, this.owners, new Map(), []), roads = makeRoads([], stage.shared).mesh, fx = new Fx(stage.shared, stage.depth, LOOP), of = (m: THREE.Mesh) => m.material as THREE.Material, shade = (m: THREE.Mesh) => m.userData.shadow as THREE.Material;
    this.kept = [of(ground), of(roads), shade(roads), of(fx.puffs), of(fx.shade), of(fx.marks)];
    await stage.warm({ main: [crowd.material, sea.material, of(ground), of(roads)], sun: [crowd.shadow, shade(ground), shade(roads), of(fx.shade)], over: [of(fx.puffs), of(fx.marks), of(this.glass.mesh)], shore: sea.first });
    // the flags on cloth and the roundels on vehicles; then the large pictures go to the card, one at a time
    await loadFlags(false); for (const t of [FLAGS, ROUNDS, stage.shared.tPaper.value, stage.shared.tNoise.value]) { await new Promise((r) => setTimeout(r, 60)); stage.renderer.initTexture(t); }
    await filmOver; await stage.strokes([crowd.material, sea.material, of(ground), of(roads)]);
  }
  dispose() { this.kept.forEach((m) => m.dispose()); this.off(); this.strikes.dispose(); this.ways.dispose(); for (const p of [...this.pieces.values(), ...this.afloat]) this.drop(p); this.stock.dispose(); this.sea.dispose(); }
}
