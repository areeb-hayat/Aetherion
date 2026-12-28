/**
 * Every strike of the campaign as it happens on the ground: the launch where the shooter stands, the flight, the hit on the zone that was
 * struck. Near enough to see both ends it is one scene; farther apart the launch climbs out of its own and the blow comes in over the horizon.
 */
import * as THREE from 'three';
import { homeZone } from '@/features/units3d/zoneRoute';
import { useFxStore, type Fx as Said } from '@/features/fx/fxStore';
import { invEqualEarth } from '@/map/data/sphere';
import { zoneById } from '@/sim/zones';
import type { UnitType } from '@/config/units';
import { landed } from '@/store/hurt';
import { useWorldStore } from '@/store/worldStore';
import { add, curve, fly, hit, inAir, kickoff, lob, mushroom, pass, shell, splash, type Rig, type Way } from '../attacks';
import type { Crowd, Put } from '../crowd';
import { burn, Fx, plume, shot, tracer, type Air, type Mark, type P3, type Puff } from '../fx';
import { inRing } from '../land';
import { sideOf, WATER_Y, type Side } from '../look';
import type { PieceId } from '../pieces';
import { calm, pieceOf } from '../shown';
import { LOOP } from '../site';
import type { Stage } from '../stage';
import { fall, frameAt, layOn, onBall, RADIUS, dot, type Earth, type Frame } from './earth';
import type { Troops } from './troops';

type V3 = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), R = (a: number, b: number) => a + Math.random() * (b - a);
const frameOf = (p: V3): Frame => frameAt(Math.atan2(p[0], p[2]), Math.asin(clamp(p[1], -1, 1)));
/** Both ends in one scene up to so many ground units; a fight goes on for so many seconds before it is written anew. */
const JOIN = 80, ROUND = 9;
const BOMBERS = new Set<PieceId>(['propBomber', 'jetBomber', 'swingBomber', 'flyingWing', 'newWing']), ROTOR = new Set<PieceId>(['heli', 'utility', 'tandem', 'tiltrotor']), LOW = new Set<PieceId>(['cruise', 'coastal', 'missileDestroyer', 'corvette', 'frigate', 'droneShip', 'attackSub', 'robotSub']);

/** One place where something happens, in ground units round it. Everything in it is timed from its own start. */
class Scene implements Air {
  readonly fx: Fx; readonly m = new THREE.Matrix4(); readonly actors: { id: PieceId; pose: (t: number) => Put | null }[] = []; readonly lights: [number, P3, number][] = []; until = 0; private off: () => void;
  constructor(stage: Stage, readonly frame: Frame, readonly t0: number) { const fx = (this.fx = new Fx(stage.shared, stage.depth, LOOP)); stage.smoke.push(fx.puffs); stage.shades.push(fx.shade); stage.marks.push(fx.marks); this.off = () => { for (const [l, o] of [[stage.smoke, fx.puffs], [stage.shades, fx.shade], [stage.marks, fx.marks]] as const) l.splice(l.indexOf(o), 1); fx.dispose(); }; }
  private when = (T: number) => (((this.t0 + T) % LOOP) + LOOP) % LOOP;
  puff(...p: Puff[]) { for (const q of p) { this.until = Math.max(this.until, q.every ? 0 : q.born + q.life); this.fx.puff({ ...q, born: q.every ? q.born : this.when(q.born) }); } }
  mark(...m: Mark[]) { for (const q of m) { if (q.life < LOOP) this.until = Math.max(this.until, q.born + q.life); this.fx.mark({ ...q, born: this.when(q.born) }); } }
  rig(side: Side): Rig { return { act: (id, pose) => { this.actors.push({ id, pose }); }, show: { fx: this, flashes: this.lights, quakes: [], fires: [], side } }; }
  seal() { this.until = Math.min(this.until, LOOP - 0.5); this.fx.bend(fall); this.fx.seal(); return this; }
  drop() { this.off(); }
}
/** The same smoke, larger round one place: from high above a small cloud would not be read. */
const larger = (fx: Air, c: P3, k: number): Air => ({ puff: (...l) => fx.puff(...l.map((p): Puff => ({ ...p, at: [c[0] + (p.at[0] - c[0]) * k, c[1] + (p.at[1] - c[1]) * k, c[2] + (p.at[2] - c[2]) * k], vel: p.vel && [p.vel[0] * k, p.vel[1] * k, p.vel[2] * k], size: [p.size[0] * k, p.size[1] * k] }))), mark: (...l) => fx.mark(...l) });
interface Running { said: Said; scenes: Scene[]; /** When a fight is to be written again. */ again: number }

export class Strikes {
  private readonly runs = new Map<string, Running>(); private readonly waste = new Map<string, Scene>(); private offs: (() => void)[]; /** Something is in the air: the picture must be smooth. */ quick = false; private far = 100; /** The first hit of the picture that is being written, in seconds. */ private first = Infinity;
  constructor(private readonly stage: Stage, private readonly earth: Earth, private readonly troops: Troops, wake: () => void) { this.offs = [useFxStore.subscribe(wake)]; }

  /** How high the ground is there; null on the open sea. */
  private ground(p: V3): number | null { for (const { p: h } of this.earth.near(p, 150)) { const x = dot(p, h.frame.e) * RADIUS, z = dot(p, h.frame.s) * RADIUS, on = this.earth.plots(h).find((q) => inRing(q.ring, x, z)); if (on) return on.lake ? null : on.y; } return null; }
  private spotOf(pid: number, nation: string, zone?: number, piece?: PieceId): V3 | null {
    const z = zone === undefined ? undefined : zoneById(zone), stands = z ? null : this.troops.find(pid, nation, piece); if (stands) return stands;
    const c = (z ?? homeZone(pid))?.c ?? useWorldStore.getState().provinces.get(pid)?.centroid; return c ? onBall(...invEqualEarth(c[0], c[1])) : null;
  }
  private scene(at: V3, t0: number) { return new Scene(this.stage, frameOf(at), t0); }

  private write(s: Said, t0: number): Scene[] {
    const piece = s.unit ? pieceOf({ type: s.unit as UnitType, model: s.model }) : s.type === 'nuclear' ? 'ballistic' : s.type === 'missile' ? 'cruise' : s.type === 'artillery' ? 'howitzer' : s.type === 'naval' ? 'gunDestroyer' : 'multirole';
    const Q = this.spotOf(s.pid, s.against, s.zones?.[0]); if (!Q) return []; const A = s.from === undefined ? null : this.spotOf(s.from, s.side, undefined, s.type === 'nuclear' ? undefined : piece), here = this.scene(Q, t0), F = here.frame, qy = this.ground(Q), wet = qy === null, b = clamp(this.far / 90, 1, 2.6);
    const ours = here.rig(sideOf(s.side)), theirs = here.rig(sideOf(s.against)), fx: Air = here, q: P3 = [0, (qy ?? WATER_Y) + 0.25, 0]; let dx = A ? dot(A, F.e) * RADIUS : 0, dz = A ? dot(A, F.s) * RADIUS : 0, l = Math.hypot(dx, dz); const over = A ? dot(A, F.u) > 0 : false; if (l < 2) { dx = -14; dz = 4; l = Math.hypot(dx, dz); }
    const dir: P3 = [-dx / l, 0, -dz / l], heading = Math.atan2(dir[0], -dir[2]), out = [here], good = s.outcome === 'hit' || s.outcome === 'destroyed' || s.outcome === 'taken', stopped = s.outcome === 'intercepted' || s.outcome === 'repelled';
    const near = !A || (over && l < JOIN), at = (d: number, up: number): P3 => [dir[0] * d, q[1] + up, dir[2] * d], round = (r: number): P3 => { const a = R(0, 6.28), k = Math.sqrt(Math.random()) * r; return [Math.cos(a) * k, q[1], Math.sin(a) * k]; };
    const strike = (p: P3, T: number, size: number) => { this.first = Math.min(this.first, T); if (wet) { splash(ours, [p[0], WATER_Y + 0.05, p[2]], T, 1.1 * size * b); if (good) hit(ours, [p[0], p[1] + 0.4, p[2]], T + 0.05, 0.7 * size * b, { mark: null }); } else hit(ours, p, T, size * b, { stay: 26 }); };
    const after = (T: number, size = 1) => { if (good) burn(fx, [q[0], q[1] + 0.1, q[2]], T, T + 16, size * b); };
    if (s.type === 'unrest') { for (let i = 0; i < 3; i++) { const p = round(4); plume(fx, p, { rate: 8, life: 0.7, size: [0.2, 0.4], up: 1.4, kind: 'fire', spread: 0.25 }); plume(fx, p, { rate: 3.4, life: 6, size: [0.24, 1.5], up: 1.15, colour: '#39342f', spread: 0.2 }); } return [here.seal()]; }
    if (s.type === 'terror') { strike(q, 0.6, 1.3); after(0.6, 0.9); return [here.seal()]; }

    // where it starts, in its own scene when it is far away
    let from: Scene = here, rig = ours, a: P3 = near ? [A ? dx : -dir[0] * 22, 0, A ? dz : -dir[2] * 22] : [0, 0, 0]; const ay = A ? this.ground(A) : qy, base = (ay ?? WATER_Y + 0.6) + 1.1; let gone = dir; if (!near) { from = this.scene(A!, t0); rig = from.rig(sideOf(s.side)); const g = from.frame, vx = dot(Q, g.e), vz = dot(Q, g.s), n = Math.hypot(vx, vz) || 1; gone = [vx / n, 0, vz / n]; } a = [a[0], base, a[2]];
    const leave = (d: number, up: number): P3 => [a[0] + gone[0] * d, a[1] + up, a[2] + gone[2] * d];
    /** One missile, launched at T: high over the sky or low over the land. Says when it arrives. */
    const missile = (T: number, to: P3, high: boolean, o: { big?: boolean; size?: number; slip?: number } = {}) => {
      const p = o.big ? 'missileBig' : 'missile', size = (o.size ?? 1) * Math.min(1.7, b), thick = (o.big ? 1.8 : 1) * Math.min(1.8, b), side = o.slip ?? 0, m: P3 = [a[0] - gone[2] * side, a[1], a[2] + gone[0] * side], k = stopped ? 0.72 : 1; kickoff(rig, m, T, (o.big ? 1.5 : 0.9) * b);
      let way: Way, start = T, life: number;
      if (near) { const h = high ? 12 + l * 0.32 : 5; way = high ? curve(m, add(m, [0, h, 0]), add(to, [-dir[0] * 7, h * 0.95, -dir[2] * 7]), to) : curve(m, add(m, [dir[0] * 5, h, dir[2] * 5]), add(to, [-dir[0] * 9, h, -dir[2] * 9]), to); life = high ? 2.9 : 1.6 + l / 45; }
      else { const climb = high ? curve(m, add(m, [0, 16, 0]), add(m, [gone[0] * 9, 34, gone[2] * 9]), add(m, [gone[0] * 40, 62, gone[2] * 40])) : curve(m, add(m, [gone[0] * 5, 5, gone[2] * 5]), add(m, [gone[0] * 20, 6, gone[2] * 20]), add(m, [gone[0] * 95, 9, gone[2] * 95])); fly(rig, climb, T, 2.3, { piece: p, size, thick, stay: 4, dense: 2, ease: (u) => 0.1 * u + 0.9 * Math.pow(u, 1.9) }); start = T + 1.9; way = high ? curve(at(-46, 66), at(-26, 44), add(to, [-dir[0] * 6, 18, -dir[2] * 6]), to) : curve(at(-95, 9), at(-40, 6), add(to, [-dir[0] * 9, 5, -dir[2] * 9]), to); life = high ? 1.5 : 1.9; }
      const w = way, end = fly(ours, (u) => w(u * k), start, life, { piece: p, size, thick, stay: 4, dense: near ? 1 + l / 60 : high ? 3 : 4, ease: near ? (high ? (u) => 0.15 * u + 0.85 * Math.pow(u, 1.8) : undefined) : (u) => u });
      if (stopped) { const meet = w(k), up: P3 = [to[0] + 3, q[1] + 1, to[2] + 2]; kickoff(theirs, up, end - 0.9, 0.8 * b); fly(theirs, curve(up, add(up, [0, 7, 0]), add(meet, [2, -4, 1]), meet), end - 0.9, 0.9, { size: 0.8 * Math.min(1.7, b), stay: 3 }); inAir(theirs, meet, end, (o.big ? 1.5 : 1) * b); }
      return end;
    };
    const big = (d: number) => round(d * (wet ? 1.4 : 1));
    if (s.type === 'nuclear') { const T = missile(0.4, add(q, [0, 0.8, 0]), true, { big: true, size: 1.15 }); if (!stopped) mushroom({ ...ours, show: { ...ours.show, fx: larger(fx, q, Math.max(1.35, b)) } }, q, T, false); }
    else if (s.type === 'missile') { const high = !LOW.has(piece), n = high ? 2 : 4; let last = 0; for (let i = 0; i < n; i++) { const to = i ? big(3.2) : q, T = missile(0.3 + i * (high ? 0.8 : 0.35), to, high, { big: high, slip: (i - (n - 1) / 2) * 1.3 }); if (!stopped) strike(s.outcome === 'miss' ? big(8) : to, T, high ? 1.9 : 1.25); last = T; } if (!stopped) after(last, 1.2); }
    else if (s.type === 'artillery' || (s.type === 'naval' && !wet)) {
      const rockets = piece === 'rocketLorry', n = rockets ? 14 : 9; let last = 0; for (let i = 0; i < n; i++) { const T = 0.3 + i * (rockets ? 0.16 : 0.42) + R(0, 0.08), to = big(s.outcome === 'miss' ? 7 : 4.2), side = ((i % 3) - 1) * 1.8, m: P3 = [a[0] - gone[2] * side, a[1], a[2] + gone[0] * side], h = 5 + l * 0.2; let end: number;
        if (rockets) { kickoff(rig, m, T, 0.45 * b); if (near) end = fly(ours, lob(m, to, h), T, 1.9, { size: 0.55 * b, thick: 0.6 * b, stay: 1.8, ease: (u) => u }); else { fly(rig, curve(m, leave(12, 8), leave(30, 17), leave(60, 26)), T, 1.2, { size: 0.55 * b, thick: 0.6 * b, stay: 1.8 }); end = fly(ours, curve(at(-60, 26), at(-30, 20), at(-12, 9), to), T + 1.1, 1.1, { size: 0.55 * b, thick: 0.6 * b, stay: 1.8, ease: (u) => u }); } }
        else { shot(from, add(m, [gone[0] * 0.9, 0.3, gone[2] * 0.9]), Math.atan2(gone[0], -gone[2]), T, 1.2 * b, a[1] - 1.1); rig.show.flashes.push([T, m, 8]); if (near) end = shell(here, m, to, T, 1.1, h, b); else { shell(from, m, leave(60, 24), T, 0.9, 5, b); end = shell(here, at(-60, 24), to, T + 0.9, 0.8, 5, b); } } strike(to, end, rockets ? 0.75 : 0.9); last = end; } after(last, 1);
    } else if (s.type === 'naval') { for (let i = 0; i < 8; i++) { const T = 0.3 + i * 0.6, back = i % 2 === 1, e: P3 = [a[0] * 0.98, WATER_Y + 1.2, a[2]], w = big(3); w[1] = WATER_Y + 0.4; const m = near ? e : at(-14, 1), [x, y] = back ? [add(w, [0, 0.6, 0]), m] : [m, w]; shot(here, x, back ? heading + Math.PI : heading, T, 1.1 * b, WATER_Y); const end = shell(here, x, y, T, 0.9, 2.6, b); if (!back && good && i % 4 === 2) hit(ours, [0.4, WATER_Y + 0.9, 0.3], end, 0.9 * b, { mark: null }); else splash(ours, [y[0] + R(-1.6, 1.6), WATER_Y + 0.05, y[2] + R(-1.6, 1.6)], end, 1.1 * b); } if (good) burn(fx, [0, WATER_Y + 0.8, 0], 3, 16, b); }
    else if (s.type === 'air' || s.type === 'drone') {
      if (BOMBERS.has(piece)) { const life = 5, T = 0.3, p0 = at(-70, 12), p1 = at(70, 12); pass(ours, piece, p0, p1, T, life, { size: Math.min(1.4, b), falls: s.outcome === 'repelled' ? T + life * 0.36 : undefined }); if (s.outcome === 'repelled') inAir(theirs, at(-20, 12), T + life * 0.36, 1.2 * b); else { let last = 0; for (let k = 0; k < 12; k++) { const d = -6.5 + k * 1.15, u = (d + 66) / 140, t = T + u * life, p = at(d, 0); p[0] += R(-0.6, 0.6); p[2] += R(-0.6, 0.6); fly(ours, curve(at(d - 4, 11.6), at(d - 2, 10), at(d, 5), p), t - 0.75, 0.75, { size: 0.35, trail: null, ease: (v) => v }); strike(p, t, 0.95); last = t; } after(last, 1.2); } }
      else if (piece === 'oneWay') { let last = 0; for (let i = 0; i < 9; i++) { const T = 0.2 + i * 0.32, to = big(3.6), side = (i - 4) * 2.4, p0 = at(-62, 6 + (i % 3)), end = T + 2.6; p0[0] -= dir[2] * side; p0[2] += dir[0] * side; const way = curve(p0, at(-30, 7), add(to, [-dir[0] * 6, 6, -dir[2] * 6]), to), k = stopped || i % 3 === 2 ? 0.8 : 1; fly(ours, (u) => way(u * k), T, 2.6, { piece: 'oneWay', trail: null, size: Math.min(1.5, b), ease: (u) => u }); if (k < 1) inAir(theirs, way(k), end, 0.7 * b); else strike(to, end, 0.9); last = end; } if (!stopped) after(last); }
      else { const n = 2, low = ROTOR.has(piece) || piece === 'attacker', life = ROTOR.has(piece) ? 5.5 : 3.4; let last = 0; for (let i = 0; i < n; i++) { const side = (i - 0.5) * 5, sx = -dir[2] * side, sz = dir[0] * side, h = (low ? 5 : 8.5) + i * 0.6, T = 0.2 + i * 0.35, p0 = add(at(-72, h), [sx, 0, sz]), p1 = add(at(-9, h - 1), [sx, 0, sz]), down = s.outcome === 'repelled' && i === 0 ? T + life * 0.33 : undefined, w = pass(ours, piece, p0, p1, T, life, { leave: [dir[0] * 10 - dir[2] * (side > 0 ? 46 : -46), 6, dir[2] * 10 + dir[0] * (side > 0 ? 46 : -46)], size: Math.min(1.5, b), falls: down });
        if (s.outcome === 'repelled') { const u: P3 = [2 + i, q[1] + 1, 2]; if (i === 0) { const p = w(down!); kickoff(theirs, u, down! - 0.9, 0.8 * b); fly(theirs, curve(u, add(u, [0, 6, 0]), add(p, [2, -3, 1]), p), down! - 0.9, 0.9, { stay: 3, size: 0.8 }); inAir(theirs, p, down!, b); } continue; }
        for (let k = 0; k < 2; k++) { const t = T + life * (0.36 + k * 0.05), m = add(w(t), [0, -0.5, 0]), to = k || i ? big(3) : q, end = fly(ours, curve(m, add(m, [dir[0] * 9, -0.6, dir[2] * 9]), add(to, [-dir[0] * 7, 4, -dir[2] * 7]), to), t, 1, { size: 0.6 * b, thick: 0.7 * b, stay: 2.2 }); strike(s.outcome === 'miss' ? big(7) : to, end, 1.25); last = end; } } if (s.outcome !== 'repelled') after(last, 1.1); }
    } else { // on the ground: two lines that fire on each other
      const e: P3 = near && l > 6 && l < 46 ? [dx, base - 0.4, dz] : at(-13, 0.7), foe: P3 = [0, q[1] + 0.6, 0]; for (let i = 0; i < 26; i++) { const back = i % 2 === 1, x = add(back ? foe : e, [R(-2, 2), 0, R(-2, 2)]), y = add(back ? e : foe, [R(-2.6, 2.6), 0, R(-2.6, 2.6)]), T = 0.2 + R(0, ROUND - 2.5); tracer(here, x, y, T, 34, 1.2 * b); tracer(here, x, y, T + 0.12, 34, 1.2 * b); }
      for (let i = 0; i < 7; i++) { const back = i % 2 === 1, x = add(back ? foe : e, [R(-1.6, 1.6), 0.3, R(-1.6, 1.6)]), y = add(back ? e : foe, [R(-3, 3), -0.35, R(-3, 3)]), T = 0.4 + i * 1.05 + R(0, 0.3), h = back ? heading + Math.PI : heading; shot(here, x, h, T, b, x[1] - 0.8); const end = shell(here, x, y, T, 0.42, 0.7, b); hit(ours, y, end, R(0.6, 0.95) * b, { stay: 18 }); } if (s.outcome === 'taken') after(ROUND - 2, 1);
    }
    if (from !== here) out.push(from.seal()); here.seal(); return out;
  }
  /** Every picture: begins what is new, moves what flies, ends what is over. `lamp`: a light of the picture. */
  draw(crowd: Crowd, F: Frame, t: number, far: number, reach: number, lamp: (x: number, y: number, z: number, r: number, c: readonly number[]) => void): number {
    this.far = far; this.quick = false; const { live, marks } = useFxStore.getState(), now = performance.now(); let fresh = 0;
    if (!calm()) for (const s of live) {
      const had = this.runs.get(s.key); if (s.type === 'coup' || (had && !(s.loop && s.type === 'ground' && t > had.again))) continue; if (!had && !s.loop && now - s.start > 1800) continue; const q = this.spotOf(s.pid, s.against, s.zones?.[0]); if (!q) continue; const x = Math.hypot(dot(q, F.e), dot(q, F.s)) * RADIUS, a = s.from === undefined ? null : this.spotOf(s.from, s.side), y = a && dot(a, F.u) > 0 ? Math.hypot(dot(a, F.e), dot(a, F.s)) * RADIUS : 1e9; if (dot(q, F.u) < 0 || Math.min(x, y) > reach + 40) continue;
      if (had) { had.scenes.push(...this.write(s, t)); had.again = t + ROUND; } else { this.first = Infinity; const wait = 0.3 * fresh++; this.runs.set(s.key, { said: s, scenes: this.write(s, t + wait), again: t + ROUND }); if (this.first < Infinity) landed(s.key, (wait + this.first) * 1000); } if (fresh > 3) break;
    }
    for (const m of marks) if (!this.waste.has(m.key)) { const q = this.spotOf(m.pid, '', m.zones?.[0]); if (!q) continue; const s = this.scene(q, t), y = this.ground(q); for (const id of m.zones?.slice(1) ?? []) { const z = zoneById(id); if (!z) continue; const c = onBall(...invEqualEarth(z.c[0], z.c[1])), h = this.ground(c); if (h !== null) s.fx.mark({ at: [dot(c, s.frame.e) * RADIUS, h + 0.1, dot(c, s.frame.s) * RADIUS], r: clamp(z.r * RADIUS * 1.2, 4, 12), born: 0, life: LOOP * 2, kind: 'scorch', turn: id % 6 }); } if (y !== null) for (const [r, kind] of [[12, 'scorch'], [9, 'scorch'], [6.5, 'scorch'], [5.4, 'crater']] as const) s.fx.mark({ at: [0, y + 0.1, 0], r, born: 0, life: LOOP * 2, kind, turn: r }); this.waste.set(m.key, s.seal()); }
    for (const [k, s] of this.waste) if (!marks.some((m) => m.key === k)) { s.drop(); this.waste.delete(k); } else { layOn(F, s.frame, s.m); s.fx.follow(s.m); }
    let busy = 0; const v = new THREE.Vector3();
    for (const [key, r] of this.runs) {
      const on = live.some((x) => x.key === key); r.scenes = r.scenes.filter((s) => { if (t - s.t0 <= s.until || (r.said.type === 'unrest' && on)) return true; s.drop(); return false; }); if (!r.scenes.length && !on) { this.runs.delete(key); continue; }
      for (const s of r.scenes) {
        layOn(F, s.frame, s.m); s.fx.follow(s.m); busy++; const at = t - s.t0, e = s.m.elements, turn = Math.atan2(e[2], e[0]); if (at < 0 && r.said.type !== 'unrest') continue;
        for (const a of s.actors) { const q = a.pose(at); if (!q || (q.size ?? 1) < 0.02) continue; this.quick = true; v.set(q.x, q.y - fall(q.x, q.z), q.z).applyMatrix4(s.m); crowd.put(a.id, { ...q, x: v.x, y: v.y, z: v.z, heading: (q.heading ?? 0) + turn }); }
        for (const [T, p, size] of s.lights) { const k = at - T; if (k < 0 || k > 0.55) { if (k < 0 && k > -2) this.quick = true; continue; } const f = (1 - k / 0.55) ** 2; v.set(p[0], p[1], p[2]).applyMatrix4(s.m); lamp(v.x, v.y, v.z, size, [9 * f, 5.4 * f, 2.2 * f]); }
      }
    }
    return busy;
  }
  /** The map went back to paper: nothing goes on unseen. */
  rest() { for (const r of this.runs.values()) for (const s of r.scenes) s.drop(); this.runs.clear(); this.quick = false; }
  dispose() { this.rest(); for (const s of this.waste.values()) s.drop(); this.waste.clear(); this.offs.forEach((f) => f()); }
}
