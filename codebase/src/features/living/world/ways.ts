/**
 * Roads, highways, railways and canals of the campaign on the world's ground. Each runs along zone borders from the hub of one province to the
 * hub of the next, on the bank where the border is a river, and over it on a bridge. Ways that meet or share a stretch are made together, as a
 * patch round a middle of its own.
 */
import * as THREE from 'three';
import { hub } from '@/features/units3d/zonePaths';
import { neighbours } from '@/sim/graph';
import { useRoadStore } from '@/store/roadStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { invEqualEarth } from '@/map/data/sphere';
import type { Crowd } from '../crowd';
import type { Shared } from '../glsl';
import { inRing, useZones, type XZ } from '../land';
import { STEP } from '../look';
import type { PieceId } from '../pieces';
import { makeRoads, type Path, type Way, type WayKind } from '../roads';
import { LOOP } from '../site';
import { dot, frameAt, layOn, onBall, RADIUS, type Earth, type Frame, type Head, type Plot } from './earth';
import { Part } from './stock';
import { Yard } from './yard';

type V3 = [number, number, number];
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** A point of a piece, on the ball. */
const lift = (f: Frame, x: number, z: number): V3 => { const a = x / RADIUS, b = z / RADIUS; return add(add(add([0, 0, 0], f.e, a), f.s, b), f.u, Math.sqrt(Math.max(0, 1 - a * a - b * b))); };
const down = (f: Frame, p: V3): XZ => [dot(p, f.e) * RADIUS, dot(p, f.s) * RADIUS], apart = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * RADIUS;
/** How far the ground lies below the sheet of its frame, for patches too wide for the quick way. */
const sag = (x: number, z: number) => RADIUS - Math.sqrt(Math.max(0, RADIUS * RADIUS - x * x - z * z));

interface Job { key: string; a: number; b: number; kind: WayKind; wide: boolean; /** How much of it is ready. */ done: number }
interface Patch { word: string; frame: Frame; r: number; group: THREE.Group; part: Part; paths: { path: Path; kind: WayKind }[]; used: number; free: () => void }
/** A patch grows no wider than this (ground units), and what a river, a slope and the sea's edge add to a way. */
const WIDE = 800, BRIDGE = 14, STEEP = 7, SPAN = 6.5;
/** How far from the water a way runs. */
const BANK = 1.3, wet = (k: number) => k === 3 || k === 4 || k > 5;
/** Corner `k` of a zone, moved inland if it lies on water. */
function ashore(q: Plot, k: number): XZ {
  const n = q.ring.length, p = q.ring[k], a = q.ring[(k + n - 1) % n], b = q.ring[(k + 1) % n], wa = wet(q.kinds[((k + n - 1) % n) * 2]), wb = wet(q.kinds[k * 2]); if (!wa && !wb) return p; const by = Math.min(BANK, q.r * 0.45);
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, u: XZ = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], v: XZ = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb], sin = Math.max(0.35, Math.abs(u[0] * v[1] - u[1] * v[0]));
  // along the border that is dry; between two wet ones, along both
  const s: XZ = wa && wb ? [((u[0] + v[0]) * by) / sin, ((u[1] + v[1]) * by) / sin] : wa ? [(v[0] * by) / sin, (v[1] * by) / sin] : [(u[0] * by) / sin, (u[1] * by) / sin], most = wa && wb ? 2.6 * by : Math.min(2.2 * by, (wa ? lb : la) * 0.45), l = Math.hypot(...s); if (l < 1e-6) return p; const c = Math.min(1, most / l), to: XZ = [p[0] + s[0] * c, p[1] + s[1] * c];
  if (inRing(q.ring, p[0] + s[0] * c * 0.98, p[1] + s[1] * c * 0.98) || !(wa && wb)) { if (!(wa && wb) || l > 0.4 * by) return to; } // nearly straight: square to the bank
  const w: XZ = [b[0] - a[0], b[1] - a[1]], lw = Math.hypot(...w) || 1, m: XZ = [(-w[1] / lw) * by, (w[0] / lw) * by], one: XZ = [p[0] + m[0], p[1] + m[1]]; return inRing(q.ring, ...one) ? one : [p[0] - m[0], p[1] - m[1]];
}

export class Ways {
  private jobs: Job[] = []; private groups: { word: string; jobs: Job[]; at: V3; r: number }[] = []; private patches = new Map<string, Patch>(); private routes = new Map<string, V3[]>(); private grid = new Map<string, V3[]>(); private off: () => void; private stale = true; private shown: Patch[] = []; private middles = new Map<number, V3>(); private shore = new Map<V3, V3>();
  /** Changes whenever a way does. */ rev = 1;
  constructor(private earth: Earth, private scene: THREE.Scene, private shared: Shared, private changed: () => void) {
    const again = () => { this.stale = true; this.rev++; this.changed(); }, off = [useRoadStore.subscribe((s, p) => { if (s.links !== p.links || s.canals !== p.canals || s.projects !== p.projects) again(); }), useSimStore.subscribe((s, p) => { if (useRoadStore.getState().projects.length && Math.floor(s.gameHours / 24) !== Math.floor(p.gameHours / 24)) again(); })]; this.off = () => off.forEach((f) => f());
  }
  /** The same corner, whichever piece it is read from. */
  private one(p: V3): V3 { const c = p.map((v) => Math.round((v * RADIUS) / 0.6)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of this.grid.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []) if (apart(p, q) < 0.12) return q; const k = c.join(); (this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push(p); return p; }
  private middle(pid: number): V3 { let m = this.middles.get(pid); if (!m) { const c = useWorldStore.getState().provinces.get(pid)!.centroid; this.middles.set(pid, (m = onBall(...invEqualEarth(c[0], c[1])))); } return m; }
  /** The zones of some provinces, each with the piece it lies on. */
  private zones(pids: number[]): { q: Plot; f: Frame }[] { const want = new Set(pids), seen = new Set<Head>(), out: { q: Plot; f: Frame }[] = []; for (const pid of pids) for (const { p } of this.earth.near(this.middle(pid), 420)) { if (seen.has(p)) continue; seen.add(p); for (const q of this.earth.plots(p)) if (want.has(q.p)) out.push({ q, f: p.frame }); } return out; }
  /** From hub to hub by the borders of these provinces. `busy`: stretches a railway should leave to the road. */
  private walk(pids: number[], a: number, b: number, busy: Set<string>): V3[] | null {
    const id = new Map<V3, number>(), pts: V3[] = [], near: { to: number; l: number }[][] = [], bank: Set<number>[] = [], high: number[] = [];
    for (const [n, { q, f }] of this.zones(pids).entries()) {
      if (q.lake) continue; const at = q.ring.map(([x, z], k) => { const c = this.one(lift(f, x, z)), dry = !wet(q.kinds[k * 2]) && !wet(q.kinds[((k + q.ring.length - 1) % q.ring.length) * 2]); let p = this.shore.get(c); if (!p) { if (dry) p = c; else this.shore.set(c, (p = this.one(lift(f, ...ashore(q, k))))); } let i = id.get(p); if (i === undefined) { id.set(p, (i = pts.length)); pts.push(p); near.push([]); bank.push(new Set()); high.push(q.step); } else high[i] = Math.max(high[i], q.step); return i; });
      at.forEach((i, k) => { const j = at[(k + 1) % at.length], kind = q.kinds[k * 2]; if (i === j) return; const l = apart(pts[i], pts[j]) * (kind === 3 ? 1.1 : kind === 4 ? 1.25 : kind > 5 ? 1.2 : 1); near[i].push({ to: j, l }); near[j].push({ to: i, l }); if (kind === 3) { bank[i].add(n); bank[j].add(n); } });
    }
    if (!pts.length) return null; const banks = pts.map((_, i) => i).filter((i) => bank[i].size); for (const i of banks) for (const j of banks) if (j > i) { const d = apart(pts[i], pts[j]); if (d < SPAN && d > 0.4 && ![...bank[i]].some((n) => bank[j].has(n))) { near[i].push({ to: j, l: d + BRIDGE }); near[j].push({ to: i, l: d + BRIDGE }); } }
    const end = (pid: number) => { const h = hub(pid); if (!h) return -1; const p = onBall(...invEqualEarth(h[0], h[1])); let m = 0; for (let i = 1; i < pts.length; i++) if (apart(pts[i], p) < apart(pts[m], p)) m = i; return m; }, s = end(a), e = end(b); if (s < 0 || e < 0) return null;
    const far = new Float64Array(pts.length).fill(Infinity), from = new Int32Array(pts.length).fill(-1), open = new Set([s]); far[s] = 0; while (open.size) { let n = -1; for (const o of open) if (n < 0 || far[o] < far[n]) n = o; open.delete(n); if (n === e) break; for (const { to, l } of near[n]) { const d = far[n] + l * (busy.has(this.stretch(pts[n], pts[to])) ? 4 : 1) + Math.abs(high[n] - high[to]) * STEEP; if (d < far[to] - 1e-9) { far[to] = d; from[to] = n; open.add(to); } } }
    if (far[e] === Infinity) return null; const out: V3[] = []; for (let n = e; n >= 0; n = from[n]) out.push(pts[n]); return out.reverse();
  }
  private names = new Map<V3, number>();
  private stretch(a: V3, b: V3) { const n = (p: V3) => this.names.get(p) ?? (this.names.set(p, this.names.size), this.names.size - 1), i = n(a), j = n(b); return i < j ? `${i}|${j}` : `${j}|${i}`; }
  private route(j: Job, busy: Set<string>): V3[] { let r = this.routes.get(j.key); if (!r) { const lo = Math.min(j.a, j.b), hi = Math.max(j.a, j.b); r = this.walk([lo, hi], lo, hi, busy) ?? this.walk([...new Set([lo, hi, ...neighbours(lo), ...neighbours(hi)])].filter((p) => !useWorldStore.getState().provinces.get(p)?.isSea), lo, hi, busy) ?? []; this.routes.set(j.key, r); } return r; }
  /** Reads the campaign again: which ways there are, and which belong together. */
  private read() {
    if (!this.stale) return; this.stale = false; const { links, canals, projects } = useRoadStore.getState(), now = useSimStore.getState().gameHours, jobs: Job[] = [], of = (key: string) => key.replace('~', '').split('|').map(Number), laid = new Set(projects.map((p) => p.key)), { provinces } = useWorldStore.getState();
    for (const [k, l] of Object.entries(links)) { if (laid.has(k) && l.tier === 3) continue; const [a, b] = of(k); jobs.push({ key: `${k}:${l.tier === 3 ? 'rail' : 'road'}`, a, b, kind: l.tier === 3 ? 'rail' : 'road', wide: l.tier === 2, done: 1 }); } for (const k of Object.keys(canals)) { const [a, b] = of(k); jobs.push({ key: `${k}:canal`, a, b, kind: 'canal', wide: false, done: 1 }); }
    for (const p of projects) { const kind: WayKind = p.tier === 3 ? 'rail' : p.tier === 4 ? 'canal' : 'road'; if (jobs.some((j) => j.key === `${p.key.replace('~', '')}:${kind}`)) continue; jobs.push({ key: `${p.key.replace('~', '')}:${kind}`, a: p.a, b: p.b, kind, wide: p.tier === 2, done: Math.max(0.05, Math.min(0.95, Math.round(((now - p.startedAt) / Math.max(1, p.completesAt - p.startedAt)) * 12) / 12)) }); }
    this.jobs = jobs.filter((j) => provinces.has(j.a) && provinces.has(j.b)); const at = new Map<number, Job[]>(), left = new Set(this.jobs); for (const j of this.jobs) for (const p of [j.a, j.b]) (at.get(p) ?? at.set(p, []).get(p)!).push(j); this.groups = [];
    for (const first of this.jobs) { if (!left.has(first)) continue; left.delete(first); const jobs2 = [first], c = this.middle(first.a), todo = [first.a, first.b]; let r = 0; while (todo.length) { const p = todo.pop()!; for (const j of at.get(p) ?? []) { if (!left.has(j) || apart(this.middle(j.a), c) > WIDE || apart(this.middle(j.b), c) > WIDE) continue; left.delete(j); jobs2.push(j); todo.push(j.a, j.b); } } for (const j of jobs2) for (const p of [j.a, j.b]) r = Math.max(r, apart(this.middle(p), c)); this.groups.push({ word: jobs2.map((j) => `${j.key}${j.wide}${j.done}`).sort().join(), jobs: jobs2, at: c, r: r + 90 }); }
    const live = new Set(this.groups.map((g) => g.word)); for (const [w, p] of this.patches) if (!live.has(w)) { p.free(); this.patches.delete(w); }
  }
  private make(g: { word: string; jobs: Job[]; at: V3; r: number }): Patch {
    const lng = Math.atan2(g.at[0], g.at[2]), frame = frameAt(lng, Math.asin(g.at[1])), ways: Way[] = [], busy = new Set<string>(), pids = new Set<number>(), order: WayKind[] = ['road', 'rail', 'canal', 'dirt'];
    for (const j of [...g.jobs].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
      const r = this.route(j, busy); if (r.length < 2) continue; pids.add(j.a).add(j.b); for (let i = 1; i < r.length; i++) busy.add(this.stretch(r[i - 1], r[i])); const pts = r.map((p) => down(frame, p));
      if (j.done >= 1) { ways.push({ kind: j.kind, pts, wide: j.wide }); continue; } let left = j.done * pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0), cut = pts.length - 1, mid = pts[cut]; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (left < l) { cut = i; const t = left / l; mid = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; break; } left -= l; }
      ways.push({ kind: j.kind, pts: [...pts.slice(0, cut), mid], wide: j.wide }, { kind: 'dirt', pts: [mid, ...pts.slice(cut)] });
    }
    const wide = new Set(pids); for (const p of pids) for (const n of neighbours(p)) if (!useWorldStore.getState().provinces.get(n)?.isSea) wide.add(n);
    useZones(this.zones([...wide]).map(({ q, f }) => ({ ...q, c: down(frame, lift(f, ...q.c)), ring: q.ring.map(([x, z]) => down(frame, lift(f, x, z))) })), STEP);
    const net = makeRoads(ways, this.shared), pos = net.mesh.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - sag(pos.getX(i), pos.getZ(i)));
    const yard = new Yard(); for (const b of net.bridges) yard.add(b.kind === 'rail' ? 'bridgeRail' : 'bridgeRoad', 1e9, { x: b.x, y: b.y - 0.03, z: b.z, heading: b.heading, pitch: b.pitch, seed: 0.4 });
    const group = new THREE.Group(); group.matrixAutoUpdate = false; group.visible = false; group.add(net.mesh); this.scene.add(group);
    return { word: g.word, frame, r: g.r, group, part: new Part(frame, yard.still), paths: net.paths.map((path, i) => ({ path, kind: ways[i].kind })), used: 0, free: () => { this.scene.remove(group); net.mesh.geometry.dispose(); (net.mesh.material as THREE.Material).dispose(); (net.mesh.userData.shadow as THREE.Material).dispose(); } };
  }
  /** Before a picture: what is in view, laid on the table. `time`: may more be made now? True when all is there. */
  look(F: Frame, wide: number, time: () => boolean): { ready: boolean; parts: Part[] } {
    this.read(); let ready = true; for (const p of this.shown) p.group.visible = false; this.shown = [];
    for (const g of this.groups) { if (apart(g.at, F.u) > wide + g.r) continue; let p = this.patches.get(g.word); if (!p) { if (!time()) { ready = false; continue; } this.patches.set(g.word, (p = this.make(g))); } layOn(F, p.frame, p.group.matrix); p.group.matrixWorldNeedsUpdate = true; p.group.visible = true; this.shown.push(p); }
    return { ready, parts: this.shown.map((p) => p.part) };
  }
  /** Roads are turned off under "Show". */
  hide(): { ready: boolean; parts: Part[] } { for (const p of this.shown) p.group.visible = false; this.shown = []; return { ready: true, parts: [] }; }
  /** What a piece of ground has to leave free, as a question about its own points; and a word for it. */
  over(head: Head): { word: string; at: (x: number, z: number) => boolean } {
    this.read(); const cells = new Set<string>(), words: string[] = [], G = head.frame;
    for (const g of this.groups) { if (apart(g.at, G.u) > g.r + 160) continue; const busy = new Set<string>(); for (const j of g.jobs) { if (Math.min(apart(this.middle(j.a), G.u), apart(this.middle(j.b), G.u)) > 330) continue; const r = this.routes.get(j.key); if (!r) { if (!this.patches.has(g.word)) this.patches.set(g.word, this.make(g)); } const pts = (r ?? this.route(j, busy)).map((p) => down(G, p)); let hit = false, reach = j.wide ? 3 : 2; if (j.kind === 'canal') reach = 3; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.min(Math.hypot(...a), Math.hypot(...b)) > 150) continue; hit = true; for (let d = 0; d <= l; d += 0.45) { const x = a[0] + ((b[0] - a[0]) * d) / l, z = a[1] + ((b[1] - a[1]) * d) / l; for (let m = -reach; m <= reach; m++) for (let n = -reach; n <= reach; n++) cells.add(`${Math.round(x / 0.5) + m}|${Math.round(z / 0.5) + n}`); } } if (hit) words.push(`${j.key}${j.wide}`); } }
    return { word: words.sort().join(), at: (x, z) => cells.size > 0 && cells.has(`${Math.round(x / 0.5)}|${Math.round(z / 0.5)}`) };
  }
  /** Lorries, cars and trains. How many were put out. */
  traffic(crowd: Crowd, t: number, far: number, reach: number): number {
    let n = 0; const v = new THREE.Vector3(), soft = (d: number, l: number) => Math.min(1, d / 2, (l - d) / 2);
    for (const p of this.shown) {
      const m = p.group.matrix, e = m.elements, turn = Math.atan2(e[2], e[0]), put = (id: PieceId, x: number, y: number, z: number, heading: number, pitch: number, d: number, size: number, seed: number) => { v.set(x, y - sag(x, z), z).applyMatrix4(m); if (size < 0.05 || Math.hypot(v.x, v.z) > reach) return; crowd.put(id, { x: v.x, y: v.y, z: v.z, heading: heading + turn, pitch, gone: d, seed, size }); n++; };
      p.paths.forEach(({ path, kind }, k) => {
        const L = path.length; if (L < 12) return;
        if (kind === 'road') { const c = Math.max(1, Math.round(L / 40)), laps = Math.max(1, Math.round((LOOP * 3) / L)); for (let i = 0; i < c * 3; i++) { const back = i % 3 === 2, d = ((((i / (c * 3) + k * 0.37 + (t / LOOP) * laps) % 1) + 1) % 1) * L, s = path.at(back ? L - d : d, back ? -0.25 : 0.25); put((['lorryA', 'car', 'lorryB', 'car', 'tanker'] as const)[(i + k) % 5], s.x, s.y, s.z, s.heading + (back ? Math.PI : 0), back ? -s.pitch : s.pitch, d, soft(d, L), ((i + 1) * 0.37 + k * 0.11) % 1); } }
        else if (kind === 'rail') { const cars: PieceId[] = L > 40 ? ['loco', 'wagonTank', 'wagonCoal', 'wagonCoal', 'wagonBox', 'wagonBox'] : ['loco', 'wagonCoal', 'wagonBox']; cars.forEach((id, i) => { const d = ((t / LOOP + k * 0.29) % 1) * L - i * 2.02; if (d < 1 || d > L - 1) return; const q = path.at(d - 0.62), w = path.at(d + 0.62); put(id, (q.x + w.x) / 2, (q.y + w.y) / 2 + 0.07, (q.z + w.z) / 2, Math.atan2(w.x - q.x, -(w.z - q.z)), Math.atan2(w.y - q.y, 1.24), d, soft(d - 1, L - 2), 0.3 + i * 0.05); }); }
      });
    }
    return far > 0 ? n : 0;
  }
  dispose() { this.off(); for (const p of this.patches.values()) p.free(); this.patches.clear(); }
}
