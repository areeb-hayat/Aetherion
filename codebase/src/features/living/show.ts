/**
 * Every piece of the game on one board, each in a zone of its own. A `Site` is one zone being furnished; the `Show` draws them all.
 * Where a thing is comes from the moment `t` alone, as in the sample.
 */
import { makeBoard, type Board } from './board';
import { Crowd, type Put } from './crowd';
import { Markers } from './flags';
import { Fx, type P3 } from './fx';
import { LAMPS } from './glsl';
import { groundY, HIGH, ZONES, makeLand, makeWater, useGround, zone, zoneAt, type Sheet, type XZ } from './land';
import { STEP, type Hold, type Side } from './look';
import type { PieceId } from './pieces';
import { makeRoads, Path, type Network, type Way } from './roads';
import { LOOP, Site, type Actor, type Flag } from './site';
import { Glass } from './glass';
import { HILLS, hillWays, STANDS } from './hills';
import { ATTACKS } from './attacks';
import { LAYOUT, plan, type Item } from './sites';
import type { Stage } from './stage';

export const BOARD_STEP = 0.9;
const PI = Math.PI, smooth = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); }, frac = (v: number) => v - Math.floor(v);
/** What the page shows: every piece in its zone, a real corner of the map, or every way to strike from afar. */
export type Scenery = 'board' | 'hills' | 'attacks';

export class Show {
  readonly crowd: Crowd; readonly fx: Fx; readonly markers = new Markers(); readonly roads: Network; readonly board: Board | null; side: Side = 1; actorsDrawn = 0;
  readonly holds = new Map<number, Hold>(); readonly sheets: Sheet[] = []; readonly actors: Actor[] = []; readonly flags: Flag[] = []; readonly lamps: { at: P3; colour: [number, number, number]; r: number }[] = []; readonly flashes: [number, P3, number][] = []; readonly domes: [number, number, number, number][] = [];
  /** The ground shakes: when, how hard, where. */ readonly quakes: [number, number, number, number][] = []; /** Light of things that burn for a while. */ readonly fires: { at: P3; from: number; to: number; r: number }[] = [];
  /** Where to look for each thing. */ readonly spots = new Map<string, { x: number; z: number; far: number; item: Item; names: { x: number; z: number; y: number; text: string }[] }>(); private plants = new Map<string, Put[]>();
  readonly real: boolean; private places: ReturnType<typeof plan>['places'] = [];
  constructor(private stage: Stage, readonly scene: Scenery = 'board') {
    const real = (this.real = scene === 'hills'), { places, rows } = plan(scene === 'attacks' ? ATTACKS : LAYOUT); this.places = places; this.board = real ? null : makeBoard(rows); if (this.board) useGround(this.board.patch, BOARD_STEP); else useGround(HILLS, STEP); const s = stage.shared; this.crowd = new Crowd(stage.scene, s); this.fx = new Fx(s, stage.depth, LOOP); stage.shades.push(this.fx.shade); stage.marks.push(this.fx.marks); stage.smoke.push(this.fx.puffs);
    this.roads = makeRoads(real ? this.passes() : scene === 'attacks' ? [] : this.ways(), s); for (const b of this.roads.bridges) { const p: Put = { x: b.x, y: b.y - 0.03, z: b.z, heading: b.heading, pitch: b.pitch, size: 1, seed: 0.4 }; this.actors.push({ id: b.kind === 'rail' ? 'bridgeRail' : 'bridgeRoad', still: p, pose: () => p }); }
    for (const p of this.roads.paths) for (let d = 0; d < p.length; d += 0.4) { const s = p.at(d); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) this.tarmac.add(`${Math.round(s.x / 0.5) + a}|${Math.round(s.z / 0.5) + b}`); }
    if (real) {
      const used = new Set<number>(); for (const { item, zones } of STANDS) { const sites = zones.map((id) => { used.add(id); const q = new Site(this, item.id, zone(id).c, id, false); q.fit = Math.min(1, q.zone.r / (item.group === 'Bases' ? 11.5 : item.id === 'fort' || item.id === 'bunkers' ? 9.4 : 8.8)); return q; }); item.build(sites); const x = sites.reduce((a, q) => a + q.c[0], 0) / sites.length, z = sites.reduce((a, q) => a + q.c[1], 0) / sites.length; this.spots.set(item.id, { x, z, far: sites.length > 1 ? 47 : 30, item, names: [] }); }
      for (const z of ZONES) if (!used.has(z.id)) { const q = new Site(this, '', z.c, z.id, false); q.green(z.t === 'HILLS' ? 26 : z.t === 'HIGHLANDS' ? 20 : z.t === 'ALPINE' || z.t === 'MOUNTAINS' ? (z.step > 5 ? 5 : 16) : z.t === 'GRASSLAND' ? 12 : 5); }
    } else for (const { item, keys } of places.flat()) { if (!keys.length) { this.spots.set(item.id, { x: this.crossing[0], z: this.crossing[1], far: item.far ?? 24, item, names: [] }); continue; } const sites = keys.map((k, i) => new Site(this, k, this.board!.spots.get(k)!, this.board!.ids.get(k)!, item.cells[i].t === 'SEA')); item.build(sites); if (!item.id) continue; const x = sites.reduce((a, q) => a + q.c[0], 0) / sites.length, z = sites.reduce((a, q) => a + q.c[1], 0) / sites.length; const air = item.group === 'Air force' || item.group === 'Drones and space'; this.spots.set(item.id, { x, z: z - (air ? 2.8 : item.group === 'Attacks' ? 2 : 0), far: item.far ?? (sites.length > 1 ? 47 : item.group === 'Army' ? 19 : air ? 25 : item.group === 'Navy' ? 22 : 30), item, names: [{ x, y: sites[0].y, z: Math.max(...sites.map((q) => (q.zone.ring.length ? Math.max(...q.zone.ring.map((p) => p[1])) : q.c[1] + 7))), text: item.name }] }); }
    stage.scene.add(makeLand(s, this.holds, () => this.side, this.sheets), makeWater(s, true), this.roads.mesh); if (this.domes.length) { const g = new Glass(stage); g.set(this.domes); } for (const [k, l] of this.plants) { const [id, far, zone0] = k.split('|'), f = Number(far); void zone0; if (f > 200) this.crowd.plant(id as PieceId, l, f, 1, 60); this.crowd.plant(id as PieceId, l, Math.min(f, f > 200 ? 60 : f), l.length > 420 ? 1 : 0); }
    if (this.roads.paths.length) this.traffic(); this.fx.seal();
  }
  plant(id: PieceId, p: Put, far: number, group: number) { const k = `${id}|${far}|${this.real ? `${Math.floor(p.x / 44)},${Math.floor(p.z / 44)}` : group}`; (this.plants.get(k) ?? this.plants.set(k, []).get(k)!).push(p); }
  private tarmac = new Set<string>(); private crossing: XZ = [0, 0]; private roadKinds: string[] = [];
  onRoad(x: number, z: number) { return this.tarmac.has(`${Math.round(x / 0.5)}|${Math.round(z / 0.5)}`); }
  private passes(): Way[] { const w = hillWays(); this.roadKinds = w.map((q) => q.kind); return w; }
  /** Roads and a railway along the borders of zones, as in the game. */
  private ways(): Way[] { const b = this.board!, near = (l: XZ[], p: XZ) => l.reduce((m, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(m[0] - p[0], m[1] - p[1]) ? q : m)), top = b.border(2), low = b.border(4), k3 = this.places[3].flatMap((p) => p.keys), k4 = this.places[4].flatMap((p) => p.keys), pairs = k3.slice(1).flatMap((k, i) => k4.slice(1).map((m, j) => { const u = b.between(k3[i], k), d = b.between(k4[j], m); return { u, d, gap: Math.hypot(u[u.length - 1][0] - d[0][0], u[u.length - 1][1] - d[0][1]), dam: k3[i].startsWith('dam') || k.startsWith('dam') }; })).filter((p) => !p.dam).sort((p, q) => p.gap - q.gap), { u: up, d: down } = pairs[0], A = near(top, up[0]), B = near(low, down[down.length - 1]), cross = [A, ...up.slice(1), ...down.slice(0, -1), B]; this.crossing = [(up[up.length - 1][0] + down[0][0]) / 2, (up[up.length - 1][1] + down[0][1]) / 2]; this.roadKinds = ['road', 'road', 'road', 'rail', 'road']; const ways: Way[] = [{ kind: 'road', pts: top }, { kind: 'road', pts: low }, { kind: 'road', pts: cross }, { kind: 'rail', pts: b.border(5) }, { kind: 'road', pts: b.border(7) }]; return ways; }
  private traffic() { const run = (path: Path, id: PieceId, n: number, off: number, back: boolean) => { for (let i = 0; i < n; i++) this.actors.push({ id, far: 160, pose: (t) => { const L = path.length, d = frac(i / n + off + (t / LOOP) * Math.max(1, Math.round((LOOP * 3.2) / L))) * L, s = path.at(back ? L - d : d, back ? -0.25 : 0.25); return { ...s, y: s.y, heading: s.heading + (back ? PI : 0), pitch: back ? -s.pitch : s.pitch, gone: d, seed: frac((i + 1) * 0.37 + off), size: smooth(0, 2, d) * smooth(0, 2, L - d) }; } }); }; for (const [i, p] of this.roads.paths.entries()) { if (this.roadKinds[i] === 'rail') continue; const n = Math.max(1, Math.round(p.length / 45)); run(p, 'lorryA', n, 0.1, false); run(p, 'car', n, 0.35, false); run(p, 'lorryB', n, 0.2, true); run(p, 'car', n, 0.6, true); }
    const rail = this.roads.paths[this.roadKinds.indexOf('rail')], cars: PieceId[] = ['loco', 'wagonTank', 'wagonTank', 'wagonCoal', 'wagonCoal', 'wagonCoal', 'wagonBox', 'wagonBox']; cars.forEach((id, i) => this.actors.push({ id, far: 200, pose: (t) => { const L = rail.length, d = frac(t / LOOP + 0.2) * L - i * 2.02; if (d < 1 || d > L - 1) return null; const q = rail.at(d - 0.62), w = rail.at(d + 0.62); return { x: (q.x + w.x) / 2, y: (q.y + w.y) / 2 + 0.07, z: (q.z + w.z) / 2, heading: Math.atan2(w.x - q.x, -(w.z - q.z)), pitch: Math.atan2(w.y - q.y, 1.24), gone: d, seed: 0.3 + i * 0.05, size: smooth(1, 4, d) * smooth(1, 4, L - d) }; } })); }
  update(t: number, far: number) {
    const { crowd, stage } = this, s = stage.shared, day = 1 - s.uNight.value; crowd.near = 46 * (stage.h / 992); crowd.begin(stage.camera, far); this.actorsDrawn = 0; this.markers.begin();
    for (const a of this.actors) { if (a.far && far > a.far) continue; const p = a.still ?? a.pose(t); if (!p || (p.size ?? 1) < 0.02) continue; const side = p.side; if (a.still) { a.still.side = this.side; crowd.put(a.id, a.still); } else { if (side === undefined) p.side = this.side; crowd.put(a.id, p); this.actorsDrawn++; } }
    crowd.end(far); if (far < (this.real ? 260 : 120)) for (const f of this.flags) { const p = f.pose(t); if (p) this.markers.add({ key: f, x: p.x, y: p.y + f.up, z: p.z, side: f.enemy ? (this.side === 3 ? 1 : 3) : this.side, sign: f.sign, strength: f.strength?.(t) ?? 1, alpha: 1 }); }
    let k = 0; const lp = s.uLampP.value, lc = s.uLampC.value, dim = 0.35 + 0.65 * (1 - day), eye = stage.at, lamp = (at: P3, r: number, c: [number, number, number], p: number) => { if (k >= LAMPS || p < 0.01 || Math.hypot(at[0] - eye.x, at[2] - eye.z) > far * 0.75 + r) return; lp[k].set(at[0], at[1], at[2], r); lc[k++].set(c[0] * p * dim, c[1] * p * dim, c[2] * p * dim, 0); };
    for (const [ts, at, r] of this.flashes) if (t >= ts && t < ts + 0.5) lamp(at, r, [7, 4, 1.7], Math.exp(-(t - ts) * 7)); for (const f of this.fires) if (t > f.from && t < f.to) lamp(f.at, f.r, [3.8, 1.3, 0.3], (0.75 + 0.25 * Math.sin(t * 15)) * smooth(f.to, f.to - 3, t)); stage.shake = 0; for (const [ts, k2, x, z] of this.quakes) if (t >= ts && t < ts + 1.6 && Math.hypot(x - eye.x, z - eye.z) < far) stage.shake += k2 * Math.exp(-(t - ts) * 3) * s.uMotion.value; for (const l of this.lamps) lamp(l.at, l.r, l.colour, 0.8 + 0.2 * Math.sin(t * 13)); s.uLamps.value = k;
  }
}
export { groundY, HIGH, zoneAt };
