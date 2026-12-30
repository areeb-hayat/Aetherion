/**
 * The forces of the campaign as machines on the ground: a formation for each group in its zone, a column on the march, ships off their yard,
 * aircraft beside their hangars. Each machine drives from where it was to where it belongs, whatever moved it there.
 */
import * as THREE from 'three';
import { homeZone, zoneRoute } from '@/features/units3d/zoneRoute';
import { riverWay } from '@/features/units3d/water';
import { equalEarth, invEqualEarth } from '@/map/data/sphere';
import { legHoursAtSea } from '@/sim/naval';
import { riverLift } from '@/sim/reaches';
import { domainOfType, unitName, type Unit } from '@/sim/units';
import { zoneById } from '@/sim/zones';
import { UNIT_TYPES } from '@/config/units';
import { baseZones } from '@/store/baseZones';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { marchHours, useUnitStore } from '@/store/unitStore';
import { standsAt } from '@/store/marchWays';
import { useWalks, walkOf } from '@/store/walks';
import { lastSeen, seen, waiting } from '@/store/hurt';
import { useWorldStore } from '@/store/worldStore';
import type { Crowd } from '../crowd';
import { inRing, type XZ } from '../land';
import { sideOf, WATER_Y, type Side } from '../look';
import { PIECES, type PieceId } from '../pieces';
import { pieceOf, stood, useShown, type Post } from '../shown';
import { dot, fall, onBall, RADIUS, type Frame, type Plot } from './earth';

type V3 = [number, number, number];
/** A piece of ground in view, and where it lies on the table. */
export interface Ground { frame: Frame; m: THREE.Matrix4; plots: Plot[] }
const lift = (f: Frame, x: number, z: number): V3 => { const a = x / RADIUS, b = z / RADIUS, c = Math.sqrt(Math.max(0, 1 - a * a - b * b)); return [f.e[0] * a + f.s[0] * b + f.u[0] * c, f.e[1] * a + f.s[1] * b + f.u[1] * c, f.e[2] * a + f.s[2] * b + f.u[2] * c]; };
const down = (f: Frame, p: V3): XZ => [dot(p, f.e) * RADIUS, dot(p, f.s) * RADIUS], ball = (at: readonly [number, number]): V3 => onBall(...invEqualEarth(at[0], at[1])), apart = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * RADIUS;
/** Which way a formation at rest looks: a little to the viewer, so that its shape is read. */
const REST = 2.25, MEN = new Set<PieceId>(['soldier', 'special', 'canopy', 'militia', 'riot', 'powered', 'mountain', 'marine']), SQUAD: Partial<Record<PieceId, PieceId[]>> = { soldier: ['soldier', 'rocketman', 'soldier', 'radioman'], canopy: ['soldier', 'radioman', 'soldier'], militia: ['militia', 'militia2'] };
const LONE = new Set<PieceId>(['jetBomber', 'propBomber', 'swingBomber', 'flyingWing', 'newWing', 'earlyWarning', 'refueller', 'tactical', 'airlifter', 'carrier', 'superCarrier', 'lightCarrier', 'heliCarrier', 'gunDestroyer', 'missileDestroyer', 'missileBoat', 'cruiser', 'gunship', 'swarm', 'watcher', 'corvette', 'frigate', 'droneShip', 'attackSub', 'missileSub', 'robotSub', 'assault', 'landing', 'oiler']), ROTOR = new Set<PieceId>(['heli', 'utility', 'tandem', 'tiltrotor']);

interface Body { id: PieceId; /** Where it is, on the ball. */ p: V3; heading: number; gone: number; size: number; plot: Plot | null; y: number; fresh: boolean; seed: number }
interface Slot { id: PieceId; /** From the middle of the group: to its right, ahead; or how far behind the first on the march. */ x: number; z: number; back: number; size: number }
interface Group { post: Post; side: Side; land: boolean; wet: boolean; air: boolean; /** On patrol: it flies. */ up: boolean; /** At rest: the middle, on the ball. */ at: V3; face: number; slots: Slot[]; way: V3[] | null; run: number[]; done: number; bodies: Body[]; top: number }
/** Ground units a second a column makes, at most: a turn's march is seen, and does not take long. */
const PACE = 22;

export class Troops {
  private groups = new Map<string, Group>(); private bodies = new Map<string, Body[]>(); private last = 0; private said = ''; private saidAt = 0; /** Machines on their way now. */ moving = 0; /** Where a unit is fighting from, by its id. */ readonly where = new Map<string, Group>();
  private home(u: Unit): { zone?: number; at: readonly [number, number] } | null {
    const dom = domainOfType(u.type), { provinces } = useWorldStore.getState(), p = provinces.get(u.location); if (!p) return null;
    const z = dom === 'land' ? u.zone ?? homeZone(u.location)?.id : (u.type === 'HELICOPTER' ? u.zone : undefined) ?? baseZones(u.location).find((b) => b.kind === (dom === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE'))?.zone ?? (dom === 'naval' ? undefined : u.zone) ?? (p.isSea ? undefined : homeZone(u.location)?.id), zone = z === undefined ? undefined : zoneById(z); return zone ? { zone: zone.id, at: zone.c } : { at: p.centroid };
  }
  /** The way of a march and how much of it is behind the unit. */
  private march(u: Unit): { way: V3[]; t: number } | null {
    const on = walkOf(u.id); if (on) return { way: on.pts.map((q) => ball(q)), t: on.done }; // just sent: it is seen going there
    const o = u.order; if (o?.kind !== 'MOVE' && o?.kind !== 'SAIL') return null; const [a, b] = o.path; if (b === undefined) return null; const { provinces } = useWorldStore.getState(), pa = provinces.get(a), pb = provinces.get(b); if (!pa || !pb) return null;
    const total = o.kind === 'SAIL' ? legHoursAtSea(u, a, b) : marchHours(u, [a, b]), t = Math.max(0, Math.min(1, 1 - (o.legEnd - standsAt(u)) / Math.max(1, total)));
    if (o.kind === 'SAIL') return { way: [ball(pa.centroid), ball(pb.centroid)], t }; const last = u.zone ?? stood.get(u.id), own = last !== undefined ? zoneById(last) : undefined, za = (own?.p === a ? own : undefined) ?? homeZone(a), zb = homeZone(b);
    const pts = riverLift(a, b) > 1 ? [za?.c ?? pa.centroid, ...(riverWay(pa.centroid, pb.centroid) ?? []), zb?.c ?? pb.centroid] : (za && zb && zoneRoute(za, zb)) || [pa.centroid, pb.centroid]; return { way: pts.map((q) => ball(q)), t };
  }
  private form(units: Unit[], room: number): { slots: Slot[]; top: number } {
    const out: Slot[] = [], by = [...units].sort((a, b) => UNIT_TYPES[b.type].weight - UNIT_TYPES[a.type].weight), first = pieceOf(by[0]), fit = Math.max(0.55, Math.min(1.1, room / 8)), long = (id: PieceId) => { const g = PIECES[id].geometry(1).boundingBox!; return { l: (g.max.z - g.min.z) * PIECES[id].scale, w: (g.max.x - g.min.x) * PIECES[id].scale, h: g.max.y * PIECES[id].scale }; }; let back = 0, top = long(MEN.has(first) ? 'soldier' : first).h * fit;
    if (MEN.has(first)) { const mix = SQUAD[first] ?? [first], n = Math.max(3, Math.ceil(by[0].strength * 9)); for (let i = 0; i < n; i++) out.push({ id: mix[i % mix.length], x: ((i % 3) - 1) * 0.95 + Math.sin(i * 7) * 0.12, z: -Math.floor(i / 3) * 1.05 + 1 + Math.cos(i * 5) * 0.12, back: Math.floor(i / 2) * 1.1, size: fit }); back = n * 0.55 + 1.6; }
    else { const d = long(first), n = LONE.has(first) ? 1 : Math.max(1, Math.ceil(by[0].strength * 3)), k = LONE.has(first) ? Math.min(fit, 0.9) : fit; for (let i = 0; i < n; i++) out.push({ id: first, x: i ? (i % 2 ? 1 : -1) * d.w * 1.35 * k : 0, z: i ? -d.l * 0.55 * k : d.l * 0.3 * k, back: i * (d.l * 1.35 + 0.4) * k, size: k }); if (first === 'mortar' || first === 'towedGun') for (let i = 0; i < 4; i++) out.push({ id: 'soldier', x: (i - 1.5) * 1.1, z: -2.4, back: n * d.l * 1.5 + i * 0.8, size: fit }); back = n * (d.l * 1.35 + 0.4) * k; top = d.h * k; }
    // who else stands here: one machine of each kind behind the first
    const more = [...new Set(by.slice(1).map(pieceOf))].filter((id) => id !== first).slice(0, 2); more.forEach((id, i) => { const p = MEN.has(id) ? 'soldier' : id, d = long(p), k = fit * (LONE.has(p) ? 0.8 : 1); out.push({ id: p, x: (i ? -1 : 1) * (d.w * 0.5 + 0.9), z: -3.6 - d.l * 0.4, back: back + 1, size: k }); back += d.l * 1.4; }); return { slots: out, top };
  }
  /** The off side of a yard: where its ships lie, and which way they look. */
  private roads(z: Plot): { at: XZ; face: number } | null { for (const want of [4, 6, 3]) { let best = -1, len = 0; z.ring.forEach((a, i) => { const b = z.ring[(i + 1) % z.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (z.kinds[i * 2] === want && l > len) { len = l; best = i; } }); if (best < 0 || len < 1) continue; const a = z.ring[best], b = z.ring[(best + 1) % z.ring.length], out: XZ = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len], off = want === 3 ? 0.9 : 5.5; let m: XZ = [(a[0] + b[0]) / 2 + out[0] * off, (a[1] + b[1]) / 2 + out[1] * off]; if (inRing(z.ring, ...m)) { out[0] *= -1; out[1] *= -1; m = [(a[0] + b[0]) / 2 + out[0] * off, (a[1] + b[1]) / 2 + out[1] * off]; } return { at: m, face: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }; } return null; }
  /** Reads the campaign: who stands where. */
  private read(ground: Ground[]) {
    const zones = new Map<number, { q: Plot; g: Ground }>(); for (const g of ground) for (const q of g.plots) if (q.main) zones.set(q.id, { q, g }); const by = new Map(useUnitStore.getState().units.map((u): [string, Unit] => [u.id, u])), sets = new Map<string, { units: Unit[]; side: 'own' | 'ally' | 'enemy'; zone?: number; at: readonly [number, number] }>();
    if (waiting()) { for (const [id, u] of by) by.set(id, { ...u, strength: seen(u) }); for (const u of lastSeen()) by.set(u.id, u); } // a blow is seen when it lands
    for (const m of useUnitMarkerStore.getState().markers) for (const id of m.unitIds) { const u = by.get(id); if (!u || u.strength <= 0 || u.carrier || u.type.endsWith('SAT') || m.side === 'held') continue; const go = u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL' || walkOf(u.id) !== null, h = this.home(u); if (!h) continue; if (!go && u.zone !== undefined) stood.set(u.id, u.zone); const dom = domainOfType(u.type), k = go ? u.id : `${h.zone ?? `p${u.location}`}-${m.side}${m.side === 'ally' ? u.nation : ''}-${dom === 'land' || dom === 'missile' ? 'land' : dom}`; (sets.get(k) ?? sets.set(k, { units: [], side: m.side, ...h }).get(k)!).units.push(u); }
    // those who share a zone stand beside each other in it: ours on the left, our allies, then the enemy
    const share = new Map<string, string[]>(); for (const [k, s] of sets) if (s.zone !== undefined && k.includes('-')) { const at = `${s.zone}|${k.slice(k.lastIndexOf('-'))}`; (share.get(at) ?? share.set(at, []).get(at)!).push(k); }
    const turnOf = (k: string) => (k.includes('-own') ? 0 : k.includes('-ally') ? 1 : 2), place = new Map<string, number>(); for (const l of share.values()) if (l.length > 1) l.sort((a, b) => turnOf(a) - turnOf(b) || (a < b ? -1 : 1)).forEach((k, i) => place.set(k, (i / (l.length - 1)) * 2 - 1));
    this.groups.clear(); this.where.clear();
    for (const [key, s] of sets) {
      const u = s.units[0], dom = domainOfType(u.type), wet = dom === 'naval', air = dom === 'air' || dom === 'drone', go = this.march(u), z = s.zone === undefined ? undefined : zones.get(s.zone), room = z?.q.r ?? 9; let at = ball(s.at), face = REST; if (!go && s.zone !== undefined && !z) continue;
      if (z && !go) { if (wet) { const r = this.roads(z.q); if (r) { at = lift(z.g.frame, ...r.at); face = r.face; } } else { let south = z.q.r * (z.q.tags.includes('urban') || air ? 0.55 : 0.42); while (south > 0.4 && !inRing(z.q.ring, z.q.c[0], z.q.c[1] + south + 1)) south *= 0.6; const beside = (place.get(key) ?? 0) * z.q.r * 0.4; at = lift(z.g.frame, z.q.c[0] + beside, z.q.c[1] + south); } }
      const { slots, top } = this.form(s.units, wet || go ? 9 : room), sum = s.units.reduce((a, b) => a + b.strength, 0), run: number[] = [0]; if (go) for (let i = 1; i < go.way.length; i++) run.push(run[i - 1] + apart(go.way[i - 1], go.way[i])); const ids = s.units.map((x) => x.id), who = ids[0]; let bodies = this.bodies.get(who) ?? [];
      bodies = slots.map((q, i) => (bodies[i]?.id === q.id ? Object.assign(bodies[i], { size: q.size }) : { id: q.id, p: bodies[0]?.p ?? at, heading: face, gone: 0, size: q.size, plot: null, y: 0, fresh: !bodies[0], seed: ((i + 1) * 0.37 + ids[0].length * 0.13) % 1 })); this.bodies.set(who, bodies);
      const label = s.units.length === 1 ? unitName(u) : `${s.units.length} units`, g: Group = { post: { key, ids, side: s.side, nation: u.nation, pid: u.location, zone: s.zone, at: [s.at[0], s.at[1]], up: 0, strength: sum / s.units.length, label }, side: sideOf(u.nation), land: dom === 'land' || dom === 'missile', wet, air, up: air && u.order?.kind === 'MISSION', at, face, slots, way: go?.way ?? null, run, done: go ? go.t * run[run.length - 1] : 0, bodies, top }; this.groups.set(key, g); for (const id of ids) this.where.set(id, g);
    }
    if (this.bodies.size > 600) this.bodies.clear();
  }
  private along(g: Group, d: number): V3 { const w = g.way!, r = g.run, s = Math.max(0, Math.min(r[r.length - 1], d)); let i = 1; while (i < r.length - 1 && r[i] < s) i++; const a = w[i - 1], b = w[i], k = (s - r[i - 1]) / Math.max(1e-6, r[i] - r[i - 1]), p: V3 = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l]; }
  /** Every picture: drives them on and hands them to the crowd. `dot1`: ground units to a dot of the screen. */
  draw(crowd: Crowd, F: Frame, ground: Ground[], dt: number, t: number, dot1: number, reach: number) {
    const now = performance.now(); const walking = useWalks.getState().going > 0 || waiting(); if (now - this.last > (walking ? 60 : 250)) { this.last = now; this.read(ground); } this.moving = walking ? 1 : 0; const v = new THREE.Vector3(), posts: Post[] = [];
    for (const g of this.groups.values()) {
      const c = down(F, g.way ? this.along(g, g.done) : g.at), step = Math.min(0.1, dt) * PACE; if (Math.hypot(...c) > reach + 30) { for (const b of g.bodies) b.fresh = true; continue; } let mx = 0, mz = 0;
      g.bodies.forEach((b, i) => {
        const s = g.slots[i]; let to: XZ, face = g.face;
        if (g.way) { const l = g.run[g.run.length - 1], d = Math.min(l, g.done - s.back), k = Math.max(0, d), p = down(F, this.along(g, k)), q = down(F, this.along(g, Math.min(l, k + 0.6))), o = down(F, this.along(g, Math.max(0, Math.min(l, k + 0.6) - 0.6))); face = Math.atan2(q[0] - o[0], -(q[1] - o[1])); /* before it sets out, the column stands behind the first */ to = d < 0 ? [p[0] + Math.sin(face) * d, p[1] - Math.cos(face) * d] : p; } else { const cs = Math.cos(face), sn = Math.sin(face); to = [c[0] + cs * s.x + sn * s.z, c[1] + sn * s.x - cs * s.z]; }
        if (g.up) { const a = t * 0.35 + i * 0.5, R = 9; to = [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R]; const y = 8 + i * 0.5; crowd.put(b.id, { x: to[0], y, z: to[1], heading: a + Math.PI, roll: -0.35, size: b.size, side: g.side, seed: b.seed, work: 1 }); this.moving++; mx += c[0] / g.bodies.length; mz += c[1] / g.bodies.length; return; }
        const at = down(F, b.p), dx = to[0] - at[0], dz = to[1] - at[1], l = Math.hypot(dx, dz); let turn = face;
        if (b.fresh || !dt || l > 260) { b.fresh = false; b.p = lift(F, ...to); at[0] = to[0]; at[1] = to[1]; b.heading = face; b.plot = null; }
        else if (l > 0.03) { const k = Math.min(1, Math.max(step * Math.min(1, l / 3 + 0.12), step * (l / 45)) / l); at[0] += dx * k; at[1] += dz * k; b.p = lift(F, ...at); b.gone += l * k; if (l > 0.5) turn = Math.atan2(dx, -dz); this.moving++; }
        let h = turn - b.heading; h -= Math.round(h / (Math.PI * 2)) * Math.PI * 2; if (Math.abs(h) > 0.01) { b.heading += h * Math.min(1, dt * 6); this.moving++; }
        // the ground it stands on
        let y: number; if (g.wet) y = WATER_Y + Math.sin(t * 1.1 + b.seed * 6) * 0.03 - (at[0] ** 2 + at[1] ** 2) / (2 * RADIUS); else { for (const e of ground) { const q = down(e.frame, b.p); if (Math.hypot(...q) > 170) continue; const on = b.plot && e.plots.includes(b.plot) && inRing(b.plot.ring, ...q) ? b.plot : e.plots.find((z) => inRing(z.ring, ...q)); if (on) { b.plot = on; const k = Math.min(1, dt * 9); b.y = b.gone && Math.abs(on.y - b.y) < 6 ? b.y + (on.y - b.y) * k : on.y; v.set(q[0], b.y - fall(...q), q[1]).applyMatrix4(e.m); break; } v.set(q[0], b.y - fall(...q), q[1]).applyMatrix4(e.m); } y = v.y; }
        crowd.put(b.id, { x: at[0], y, z: at[1], heading: b.heading, gone: b.gone, size: b.size, side: g.side, seed: b.seed, work: g.air && l < 1 ? 0 : ROTOR.has(b.id) ? 1 : l > 0.3 || !MEN.has(g.slots[0].id) ? 1 : 0.2, roll: g.wet ? Math.sin(t * 0.9 + b.seed * 9) * 0.015 : 0 });
        if (g.wet && l > 1) crowd.put('wake', { x: at[0], y: y + 0.02, z: at[1], heading: b.heading, size: (PIECES[b.id].reach() * PIECES[b.id].scale * b.size) / (21 * PIECES.wake.scale), side: 0 }); mx += at[0] / g.bodies.length; mz += at[1] / g.bodies.length;
      });
      const m = lift(F, mx, mz), up = g.top * 0.8 + (g.up ? 9 : 0.5); posts.push({ ...g.post, at: equalEarth(Math.atan2(m[0], m[2]), Math.asin(m[1])), up: Math.round(up / dot1 / (window.devicePixelRatio || 1)) + 8 });
    }
    const say = posts.map((p) => `${p.key}${p.at[0].toFixed(5)}${p.at[1].toFixed(5)}${p.up}${p.strength.toFixed(2)}${p.ids.length}`).join(); if (say !== this.said && (now - this.saidAt > 60)) { this.said = say; this.saidAt = now; useShown.setState({ posts }); } else if (say !== this.said) this.moving++;
  }
  /** Where a nation's forces stand in a province: those of one kind, or the first. */
  find(pid: number, nation: string, piece?: PieceId): V3 | null { let any: V3 | null = null; for (const g of this.groups.values()) { if (g.post.pid !== pid || g.post.nation !== nation) continue; const b = g.bodies.find((x) => x.id === piece) ?? null; if (b) return b.p; any ??= g.bodies[0]?.p ?? null; } return any; }
  rest() { this.groups.clear(); if (this.said) { this.said = ''; useShown.setState({ posts: [] }); } this.moving = 0; }
}
