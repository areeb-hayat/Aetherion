/**
 * Furnishes the zones of one piece of the world: hands each zone to its row in sites.ts, and keeps what comes out. What stands still goes to the
 * shared lists (stock.ts), what moves is asked for its place in every picture, smoke is written once.
 */
import type { Put } from '../crowd';
import { plume, type Air, type Mark, type P3, type Puff } from '../fx';
import { seedOf, zoneAt, type Sheet, type XZ, type Zone } from '../land';
import { STEP, WATER_Y, type Hold, type Side } from '../look';
import { PIECES, type PieceId } from '../pieces';
import { between, SIZES, SPREAD } from '../cities';
import { Site, type Actor, type Host, type Lamp } from '../site';
import { ITEMS } from '../sites';
import type { Plot } from './earth';
import type { Mark as Landmark } from './marks';
import type { Stand } from './stands';

/** A struck base: how many of its things are burnt, how badly, how many craters, how many columns of smoke. */
const MENDS = new Set<PieceId>(['crane', 'scaffold', 'stacks']), WOUNDS = { 1: [0.22, 0.4, 3, 1], 2: [0.45, 0.55, 6, 2], 3: [0.8, 0.75, 10, 3] } as const;

/** Things of one kind, not drawn from farther than `far`. */
export interface Lot { id: PieceId; far: number; puts: Put[] }
export class Yard { readonly holds = new Map<number, Hold>(); readonly sheets: Sheet[] = []; readonly still = new Map<string, Lot>(); readonly moving: Actor[] = []; readonly lamps: Lamp[] = []; readonly domes: [number, number, number, number][] = []; readonly puffs: Puff[] = []; readonly marks: Mark[] = [];
  add(id: PieceId, far: number, p: Put) { const k = `${id}|${far}`; (this.still.get(k) ?? this.still.set(k, { id, far, puts: [] }).get(k)!).puts.push(p); } }
const ROW = new Map(ITEMS.map((i) => [i.id, i])), STAGE = { '1': { built: 0.3 }, '2': { built: 0.7 }, X: { hurt: 0.6 }, R: { hurt: 0.35 }, '': {} } as const;
/** Room a row was drawn for: the radius of its zone in the mock-up. */
const ROOM: Record<string, number> = { airBase: 11.5, militaryBase: 11.5, navalYard: 12.5, airport: 11, port: 8.4, shipyard: 8.4, fish: 7.4, fort: 9.4, bunkers: 9.4, shieldBig: 9.4, spaceport: 9.4 }, MOST = 1.3, SHORE = new Set(['port', 'shipyard', 'navalYard', 'fish', 'riverPort']);
const NONE = () => undefined, nothing: Host = { side: 0, holds: new Map(), get sheets() { return []; }, get actors() { return []; }, get flags() { return []; }, get lamps() { return []; }, get flashes() { return []; }, get domes() { return []; }, get quakes() { return []; }, get fires() { return []; }, fx: { puff: NONE, mark: NONE }, plant: NONE, onRoad: () => true, quiet: true };
const SPECK: Zone = { id: 1, p: 0, t: 'STEPPE', step: 1, y: 0, c: [0, 0], r: 0.5, ring: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], tags: [], kinds: [0, 0, 0, 0, 0, 0, 0, 0] };
/** Nobody sees it: the other half of a row that shows two faces. */
const blank = () => new Site(nothing, '', [0, 0], 1, false, SPECK);

/** What grows where nobody has built, on a zone of middling size. */
const WILD: Record<string, number> = { FOREST: 42, TAIGA: 40, RAINFOREST: 46, MANGROVE: 26, WETLAND: 14, SWAMP: 22, HILLS: 20, HIGHLANDS: 14, MOUNTAINS: 9, ALPINE: 5, GRASSLAND: 10, PLAINS: 9, SAVANNA: 9, STEPPE: 6, TUNDRA: 5, DESERT: 4, POLAR: 0 };

/** One zone, turned so that its water lies to the south, as the rows of the shore are written. */
class Corner implements Host {
  readonly holds = new Map<number, Hold>(); readonly sheets: Sheet[] = []; readonly actors: Actor[] = []; readonly flags: Host['flags'] = []; readonly lamps: Lamp[] = []; readonly flashes: Host['flashes'] = []; readonly domes: Host['domes'] = []; readonly quakes: Host['quakes'] = []; readonly fires: Host['fires'] = []; readonly fx: Air; readonly quiet = true;
  readonly own: Zone; private c = 1; private s = 0;
  constructor(private yard: Yard, private plot: Plot, readonly side: Side, readonly pass: 'rough' | 'fine', private stage: Stand['stage'], turn: number, private road: (x: number, z: number) => boolean, private harm?: Stand['harm'], private mend = false) {
    this.c = Math.cos(turn); this.s = Math.sin(turn); this.turn = turn; const y = plot.lake ? plot.y + WATER_Y : plot.y, to = ([x, z]: XZ): XZ => { const a = x - plot.c[0], b = z - plot.c[1]; return [plot.c[0] + a * this.c - b * this.s, plot.c[1] + a * this.s + b * this.c]; };
    this.own = { ...plot, y, ring: turn ? plot.ring.map(to) : plot.ring, kinds: plot.kinds.map((k, i) => (i % 2 || k !== 6 ? k : 4)) }; const quiet = pass === 'fine' || stage !== '' || harm === 3;
    this.fx = { puff: (...l) => { if (!quiet) for (const p of l) yard.puffs.push({ ...p, at: this.back(p.at), vel: p.vel && this.away(p.vel) }); }, mark: () => undefined };
  }
  private turn: number;
  /** Which things the blows caught: always the same ones. */
  private scar(p: Put): Partial<Put> { if (!this.harm) return STAGE[this.stage]; const [share, deep] = WOUNDS[this.harm], h = Math.abs(Math.sin(p.x * 41.3 + p.z * 17.9) * 977) % 1; return h < share * (this.mend ? 0.6 : 1) ? { hurt: deep * (0.75 + 0.25 * (h / share)) } : {}; }
  private away(p: P3): P3 { return [p[0] * this.c + p[2] * this.s, p[1], -p[0] * this.s + p[2] * this.c]; }
  private back(p: P3): P3 { const [x, , z] = this.away([p[0] - this.plot.c[0], 0, p[2] - this.plot.c[1]]); return [this.plot.c[0] + x, p[1], this.plot.c[1] + z]; }
  private home(p: Put): Put { if (!this.turn) return p; const [x, , z] = this.back([p.x, p.y, p.z]); return { ...p, x, z, heading: (p.heading ?? 0) - this.turn }; }
  onRoad(x: number, z: number) { if (!this.turn) return this.road(x, z); const [a, , b] = this.back([x, 0, z]); return this.road(a, b); }
  dryAt(x: number, z: number) { const [a, , b] = this.back([x, 0, z]), q = zoneAt(a, b); return !!q && !(q as Plot).lake; }
  plant(id: PieceId, p: Put, far: number, _group: number, wild = false) { if (wild === (this.pass === 'fine')) this.yard.add(id, far, { ...this.home(p), side: 0, ...(wild ? {} : this.scar(p)) }); }
  /** Everything that came out goes to the piece it stands on. */
  close() {
    if (this.pass === 'fine') return; const { yard, plot } = this, b2 = ([x, z]: XZ): XZ => { const p = this.back([x, 0, z]); return [p[0], p[2]]; };
    for (const [k, h] of this.holds) yard.holds.set(k, h); for (const s of this.sheets) yard.sheets.push({ ...s, zone: plot, ring: this.turn ? s.ring.map(b2) : s.ring, hole: s.hole && this.turn ? s.hole.map(b2) : s.hole });
    for (const a of this.actors) { if (a.still) yard.add(a.id, 1e9, { ...this.home(a.still), side: this.side, ...(this.harm && MENDS.has(a.id) ? {} : this.scar(a.still)) }); else if (this.harm === 3) { const p = a.pose(17); if (p && p.y < plot.y - 0.02 && (p.size ?? 1) > 0.02) yard.add(a.id, 1e9, { ...this.home(p), side: this.side, ...this.scar(p) }); } else if (!this.stage) yard.moving.push({ id: a.id, far: a.far, pose: (t) => { const p = a.pose(t); return p && this.home({ ...p, side: p.side ?? this.side }); } }); }
    if (!this.stage && this.harm !== 3) { for (const l of this.lamps) yard.lamps.push({ ...l, at: this.back(l.at) }); for (const d of this.domes) { const p = this.back([d[0], d[1], d[2]]); yard.domes.push([p[0], p[1], p[2], d[3]]); } }
  }
  /** Struck: craters where the blows fell, and smoke until somebody repairs it. */
  wound(s: Site, harm: 1 | 2 | 3, mend: boolean) {
    const [, , most, fires] = WOUNDS[harm], { yard, plot } = this, f = Math.max(0.45, Math.min(1, s.fit)), holes = mend ? Math.ceil(most / 2) : most, ring = plot.ring.reduce((m, [x, z]) => Math.max(m, Math.hypot(x - plot.c[0], z - plot.c[1])), 0), spots: P3[] = []; for (let i = 0; i < 160 && spots.length < holes; i++) { const a = s.q() * 6.283, d = Math.sqrt(s.q()) * Math.min(ring * 0.72, 15 * s.k), x = Math.cos(a) * d, z = Math.sin(a) * d; if (s.edge(x, z) < 0.7 * f || spots.some((p) => Math.hypot(p[0] - x, p[2] - z) < 2 * f)) continue; spots.push([x, 0, z]); }
    spots.forEach(([x, , z], i) => {
      const at = this.back([s.c[0] + x, s.y, s.c[1] + z]), r = (0.7 + s.q() * 0.6) * f; yard.marks.push({ at, r: r * 1.8, born: 0, life: 1e6, kind: 'scorch', turn: i }, { at, r, born: 0, life: 1e6, kind: 'crater', turn: i * 1.7 }); if (mend || i >= fires) return;
      const air: Air = { puff: (...l) => yard.puffs.push(...l), mark: NONE }, k = (harm === 3 ? 1.7 : 0.8) * f; plume(air, [at[0], at[1] + 0.3, at[2]], { rate: 2.2, life: 6, size: [0.26 * k, 1.5 * k], up: 1.2, colour: '#453e38', spread: 0.2 * f }); if (harm > 1 && i < 2) plume(air, at, { rate: 8, life: 0.7, size: [0.2 * k, 0.42 * k], up: 1.3, kind: 'fire', spread: 0.25 * f });
    });
    if (mend) { const near = [...spots].sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2])); for (const [i, [x, , z]] of near.entries()) s.put((['crane', 'stacks', 'scaffold', 'crane'] as const)[i % 4], x / s.k, z / s.k, 0.4 + i * 1.6, { size: i % 4 === 2 ? 1 : 1.5 }); }
  }
  /** Looted: it still smokes. */
  ruin(s: Site) { const [x, z] = s.c, k = s.k; for (const [a, b, r] of [[-1.6, -1, 0.9], [1.9, 0.6, 0.6]]) { plume({ puff: (...l) => this.yard.puffs.push(...l), mark: NONE }, [x + a * k, s.y + 0.8, z + b * k], { rate: 2, life: 6, size: [0.35 * r, 2.1 * r], up: 0.9, colour: '#3b3632', spread: 0.5 }); this.yard.marks.push({ at: [x + a * k, s.y, z + b * k], r: 2.4 * r, born: 0, life: 1e6, kind: 'scorch' }); } }
}
/** The way from the middle of a zone to its water, as the turn that brings it to the south; null: no water. */
function waterside(z: Plot, kinds: number[]): number | null { let x = 0, y = 0, n = 0; z.ring.forEach((a, i) => { if (!kinds.includes(z.kinds[i * 2])) return; const b = z.ring[(i + 1) % z.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); x += b[1] - a[1]; y -= b[0] - a[0]; n += l; }); return n > 0.5 && Math.hypot(x, y) > 0.2 ? Math.atan2(x, y) : null; }

/** The height of the water beside a zone: the sea, or its river, which stands higher inland. */
const bankOf = (z: Plot) => { let low = 0; if (!z.kinds.some((k, i) => i % 2 === 0 && k === 4)) z.kinds.forEach((k, i) => { if (i % 2 === 0 && k === 3) low = Math.max(low, z.kinds[i + 1]); }); return low * STEP + WATER_Y; };

/** The houses of prayer, as `faith` counts them. */
const PRAYER = ['mosque', 'latinMark', 'temple', 'islesMark', 'eastMark'];
/** The wall of a dam: where it crosses the river, turned down the river, and the height of its lake. */
export interface Wall { x: number; z: number; heading: number; top: number; size: number }
/** Puts up one zone. `rough`: what stands there and what it does to the ground; `fine`: what grows round it. */
export function furnish(yard: Yard, z: Plot, stand: Stand | undefined, pass: 'rough' | 'fine', road: (x: number, z: number) => boolean, core?: XZ, marks?: (Landmark & { on: XZ })[], wall?: Wall) {
  // the tops of drowned hills stand out of the lake
  if (z.hill && z.main && pass === 'rough' && z.r > 3) { const q = seedOf(z.id), n = 7, k = z.r * 0.24, [x, y] = [z.c[0] + (q - 0.5) * z.r * 0.7, z.c[1] + (((q * 7) % 1) - 0.5) * z.r * 0.7]; yard.sheets.push({ zone: z, ring: Array.from({ length: n }, (_, i): XZ => { const a = (i / n) * Math.PI * 2 + q * 6, r = k * (0.7 + 0.5 * ((q * (i + 3) * 5) % 1)); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), y: z.y + 0.12, from: z.y + WATER_Y - 0.4, hold: { id: 'none' } }); }
  if (z.r < 0.9) return; const id = stand?.id, wide = Math.min(3.2, Math.max(0.35, (z.r / 9) ** 2));
  if (!stand || (!z.main && !stand.part)) { if (pass === 'fine' && !z.lake) { const c = new Corner(yard, z, 0, pass, '', 0, road), s = new Site(c, '', z.c, z.id, false, c.own); s.green(Math.round((WILD[z.t] ?? 8) * wide)); } return; }
  const shore = SHORE.has(id!) && !z.lake, turn = shore ? waterside(z, [4, 6]) ?? waterside(z, [3]) : 0, c = new Corner(yard, z, stand.side, pass, stand.stage, turn ?? 0, road, stand.harm, stand.mend), s = new Site(c, id!, z.c, z.id, false, c.own); s.water = z.lake ? c.own.y : bankOf(z); s.fit = Math.min(MOST, z.r / (ROOM[id!] ?? 8.8));
  if (shore && turn !== null) c.own.kinds.forEach((k, i) => { if (i % 2 === 0 && k === 3 && waterside(z, [4, 6]) === null) c.own.kinds[i] = 4; });
  if (id === 'city') { const part = stand.part && core ? { x: core[0] - z.c[0], z: core[1] - z.c[1], wide: stand.part.wide, mark: stand.part.mark && z.main, full: stand.part.full } : undefined; s.reach = Math.min(z.r, between(SPREAD, stand.size) / between(SIZES, stand.size)); s.city(stand.region, stand.size, stand.wealth, stand.among?.map((e) => ({ id: (e.id === 'market' ? 'marketHall' : e.id === 'worship' ? PRAYER[stand.faith] : e.id) as PieceId, o: STAGE[e.stage] })).filter((e) => e.id in PIECES), part, marks?.map((m) => ({ piece: m.piece, x: m.on[0] - z.c[0], z: m.on[1] - z.c[1], r: m.r, size: m.size, here: m.zone === z.id && z.main }))); }
  else if (z.lake && !stand.worked && id !== 'fish' && !id!.startsWith('sea')) return; // what lies under a lake is not seen
  else if (id === 'mud') { s.hold('mud', true); s.green(3); }
  else if (id === 'damSite' && wall) { s.at('dam', wall.x, wall.z, wall.top + 0.45 - 1.3 * wall.size, wall.heading, { size: wall.size }); s.water = wall.top - 1; if (!stand.stage && !stand.harm) s.spill(wall.x, wall.z, wall.heading); s.put('inverter', 0, 0, 0.3); s.green(Math.round((WILD[z.t] ?? 8) * wide)); }
  else if (id === 'wonder') { s.wonder(stand.wonder!); s.green(Math.round((WILD[z.t] ?? 8) * wide * 0.6)); }
  else if (id === 'villages') { s.villages(stand.region, stand.wealth, stand.size); s.green(Math.round((WILD[z.t] ?? 8) * wide * 0.7)); }
  else if (id === 'fish' && !stand.worked) { if (z.lake) s.shoal(); else if (turn !== null) { const [x, y] = s.coast(0), wet = new Site(c, 'fish', [x, y + 5], z.id, true); wet.shoal(); } if (!z.lake) s.green(Math.round((WILD[z.t] ?? 8) * wide)); }
  else if (id === 'fish' && z.lake) { s.shoal(); for (const [i, [x, y]] of [[-0.5, 0.1], [0.4, 0.4], [0.2, -0.5]].entries()) s.float(i % 2 ? 'boatRed' : 'boatBlue', s.c[0] + x * z.r, s.c[1] + y * z.r, i * 1.9); }
  else if (id === 'airDefence') { s.hold('gravel', true); for (const [x, y] of [[-3.8, -1.4], [3.8, -1.8], [0, 2.8]]) { s.put('flak', x, y, 0.5, { size: 1.25 }); s.put('revetment', x, y, 0.5 + Math.PI, { size: 0.86 }); } s.put('radarLorry', 0.2, -1, 0.6); s.yard(['crates', 'jeep', 'lamps', 'truck'], 4); } // level 1 is guns; the missiles come with the shield sites
  else if (id === 'trenches') { for (const [x, y, a] of [[-4.4, 0.6, 0.35], [0, 2, 0], [4.4, 0.8, -0.35], [-2.2, -2.6, 0.1], [2.4, -2.4, -0.1]]) s.put('trench', x, y, a, { size: 0.9 }, 1); for (const [x, y, a] of [[-3, 5, 0.2], [1.6, 5.4, 0]]) s.put('teeth', x, y, a, { size: 0.9 }, 1); s.green(Math.round((WILD[z.t] ?? 8) * wide * 0.6)); }
  else if (id === 'riverPort') s.riverPort(turn !== null);
  else if (id === 'bridge') { s.bridge(); s.green(Math.round((WILD[z.t] ?? 8) * wide)); }
  else { const row = ROW.get(id === 'deepBunkers' ? 'bunkers' : id!); if (row) { const n = Math.max(1, row.cells.length), mine = id === 'worship' ? stand.faith : n === 2 && stand.worked ? 1 : 0; row.build(Array.from({ length: n }, (_, i) => (i === mine ? s : blank()))); } }
  if (id === 'deepBunkers') s.guard('deepBunkers', {}); for (const e of stand.beside ?? []) s.guard(e.id, STAGE[e.stage]);
  if (pass === 'rough') { if (stand.stage === 'X') c.ruin(s); if (stand.harm) c.wound(s, stand.harm, !!stand.mend); if (stand.stage === '1' || stand.stage === '2') { s.put('crane', 3.4, 2.2, 0.8); s.put('stacks', -3.2, 3, 0.3); } if (stand.stage === 'R') s.put('scaffold', 1.6, 1.8, 0.3); }
  c.close();
}
/** The largest a thing gets: used to leave out what would be smaller than a dot. */
export const sizeOf = (id: PieceId) => PIECES[id].reach() * PIECES[id].scale;
