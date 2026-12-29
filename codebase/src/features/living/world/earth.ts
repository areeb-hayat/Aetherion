/**
 * The ground of the whole world for the living map, as scripts/art/bake-ground.mjs left it: pieces of about 120 ground units, each flat
 * round its own middle (x to the east, z to the south, 5000 units to the radius of the globe), so that near things stay exact.
 */
import { damOfBasin, type DamPlace, floodedZones, isFlooded, watersRev } from '@/sim/dams';
import { ringsOfZone, zoneById } from '@/sim/zones';
import { DATA } from '@/config/gameConfig';
import { invEqualEarth } from '@/map/data/sphere';
import { inRing, insetOf, type XZ, type Zone } from '../land';
import { STEP } from '../look';

/** Ground units in one radius of the globe. */
export const RADIUS = 5000;
/** How far the ground lies below the flat sheet of its piece, for each square unit from the middle. */
export const BEND = 1 / (2 * RADIUS);
export const fall = (x: number, z: number) => (x * x + z * z) * BEND;
type V3 = [number, number, number];
export interface Frame { e: V3; s: V3; u: V3 }
/** East, south and up at a place on the globe. */
export const frameAt = (lng: number, lat: number): Frame => { const sl = Math.sin(lng), cl = Math.cos(lng), sa = Math.sin(lat), ca = Math.cos(lat); return { e: [cl, 0, -sl], s: [sa * sl, -ca, sa * cl], u: [ca * sl, sa, ca * cl] }; };
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const onBall = (lng: number, lat: number): V3 => { const c = Math.cos(lat); return [c * Math.sin(lng), Math.sin(lat), c * Math.cos(lng)]; };
/** A point of the flat map (Equal Earth) on a piece of ground. */
export const place = (f: Frame, x: number, y: number): XZ => { const p = onBall(...invEqualEarth(x, y)); return [dot(p, f.e) * RADIUS, dot(p, f.s) * RADIUS]; };

export interface Head { id: number; lng: number; lat: number; frame: Frame; z: number; zn: number; r: number; rn: number }
/** One zone, or the part of it on this side of a river. */
export interface Plot extends Zone { holes: XZ[][]; /** For every edge, outer ring first: kind, low step, province over it. */ edges: Uint16Array; lake: boolean; /** The largest part of its zone: what stands in the zone stands here. */ main: boolean; /** Drowned hills: their tops stand out of the lake. */ hill?: boolean }
interface Wet { plots: Plot[]; rivers: Stretch[]; word: string }
/** How far a point is from a line between two others. */
const away = (a: XZ, b: XZ, x: number, z: number) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
/** A straight stretch of river: its four corners, its length so far at both ends, half its width; how high it stands, and its neighbours (15: none). */
export interface Stretch { l0: XZ; r0: XZ; l1: XZ; r1: XZ; run0: number; run1: number; w: number; step: number; before: number; after: number; /** Part of a lake now. */ still?: boolean }

/** Lays what is flat round one frame where the globe has it, seen from another. `m` is a three.js Matrix4. */
export const layOn = (F: Frame, G: Frame, m: { set(...n: number[]): unknown }) => { m.set(dot(G.e, F.e), dot(G.u, F.e), dot(G.s, F.e), dot(G.u, F.e) * RADIUS, dot(G.e, F.u), dot(G.u, F.u), dot(G.s, F.u), (dot(G.u, F.u) - 1) * RADIUS, dot(G.e, F.s), dot(G.u, F.s), dot(G.s, F.s), dot(G.u, F.s) * RADIUS, 0, 0, 0, 1); };

const area = (r: XZ[]) => { let s = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; }); return Math.abs(s / 2); };
/** The middle of the largest circle in a ring, near enough. */
function middle(ring: XZ[]): { c: XZ; r: number } {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  let best: XZ = [(x0 + x1) / 2, (z0 + z1) / 2], r = -1e9, step = Math.max(x1 - x0, z1 - z0) / 8; for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) { const d = insetOf(ring, x, z); if (d > r) { r = d; best = [x, z]; } }
  for (let n = 0; n < 5; n++) { step /= 2; const [cx, cz] = best; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const d = insetOf(ring, cx + a * step, cz + b * step); if (d > r) { r = d; best = [cx + a * step, cz + b * step]; } } }
  return { c: best, r: Math.max(0.1, r) };
}

export class Earth {
  readonly pieces: Head[]; private readonly byId = new Map<number, Head>(); private readonly known = new Map<number, Plot[]>(); private readonly wet = new Map<number, Wet>(); private wetAt = 0; private steps: Map<number, number> | null = null;
  private constructor(head: { words: number; corners: number; dot: number; pieces: number[][] }, private readonly words: Uint32Array, private readonly at: Int16Array, private readonly edge: Uint16Array, private readonly unit: number) {
    this.pieces = head.pieces.map(([id, lng, lat, z, zn, r, rn]) => ({ id, lng, lat, frame: frameAt(lng, lat), z, zn, r, rn })); for (const p of this.pieces) this.byId.set(p.id, p);
  }
  static async load(): Promise<Earth> {
    const [head, raw] = await Promise.all([fetch(DATA.map.ground).then((r) => r.json()), fetch(DATA.map.groundBin).then((r) => r.arrayBuffer())]), a = head.words * 4, b = a + head.corners * 4;
    return new Earth(head, new Uint32Array(raw, 0, head.words), new Int16Array(raw, a, head.corners * 2), new Uint16Array(raw, b, head.corners * 2), 1 / head.dot);
  }
  /** Longitude and latitude of a point of the flat map. */
  placeOf(at: readonly [number, number]) { return invEqualEarth(at[0], at[1]); }
  /** Where a point of the flat map lies on the ball. */
  up(c: readonly [number, number]): V3 { return onBall(...invEqualEarth(c[0], c[1])); }
  piece(id: number) { return this.byId.get(id); }
  /** The pieces whose middle lies within `reach` ground units of a place, nearest first. */
  near(up: V3, reach: number): { p: Head; d: number }[] { const least = Math.cos(Math.min(3, reach / RADIUS)), out: { p: Head; d: number }[] = []; for (const p of this.pieces) { const c = dot(p.frame.u, up); if (c >= least) out.push({ p, d: Math.acos(Math.min(1, c)) * RADIUS }); } return out.sort((a, b) => a.d - b.d); }
  /** How high the land of a zone was cut. */
  private stepOf(zone: number): number { if (!this.steps) { this.steps = new Map(); for (const p of this.pieces) { let o = p.z; for (let n = 0; n < p.zn; n++) { this.steps.set(this.words[o], this.words[o + 1] & 7); o += 3 + (this.words[o + 1] >> 8); } } } return this.steps.get(zone) ?? 0; }
  /** The water behind a dam is one level sheet: as high as the lowest ground of its valley, so that no land beside it lies under it. */
  level(zone: number): number { const d = damOfBasin(zone); return d ? Math.min(...d.basin.map((z) => this.stepOf(z))) : this.stepOf(zone); }
  /** The zones of a piece as they lie today, and its rivers: with the lakes that dams have made (sim/dams). */
  private today(p: Head): Wet {
    if (this.wetAt !== watersRev()) { this.wetAt = watersRev(); this.wet.clear(); } const had = this.wet.get(p.id); if (had) return had;
    const land = this.dry(p), base = this.banks(p), put = (w: Wet) => { this.wet.set(p.id, w); return w; }; if (!floodedZones().size) return put({ plots: land, rivers: base, word: '' });
    // every lake that touches this piece, as rings in its own units
    const near = new Map<number, XZ[]>(), add = (id: number) => { if (!isFlooded(id) || near.has(id)) return; const z = zoneById(id); if (z) { const ring = ringsOfZone(z)[0]; near.set(id, Array.from({ length: ring.length / 2 }, (_, i) => place(p.frame, ring[2 * i], ring[2 * i + 1]))); } };
    for (const q of land) { add(q.id); for (const n of zoneById(q.id)?.nb ?? []) add(n); } if (!near.size) return put({ plots: land, rivers: base, word: '' });
    const beside = (x: number, z: number, within: number, not = -1) => { let best = -1, d = within; for (const [id, r] of near) { if (id === not) continue; const m = inRing(r, x, z) ? 0 : Math.abs(insetOf(r, x, z)); if (m < d) { d = m; best = id; } } return best; };
    const on = (x: number, z: number) => land.find((q) => inRing(q.ring, x, z)), mid = (s: Stretch): XZ => [(s.l0[0] + s.r0[0] + s.l1[0] + s.r1[0]) / 4, (s.l0[1] + s.r0[1] + s.l1[1] + s.r1[1]) / 4];
    // a river that runs through the lake, or along its shore, rises with it, unless dry land beside it lies lower
    const up = base.map((s) => { const m = mid(s), id = beside(m[0], m[1], s.w + 0.4); if (id < 0) return -1; const l = this.level(id), nx = (s.r0[0] - s.l0[0]) / (2 * s.w || 1), nz = (s.r0[1] - s.l0[1]) / (2 * s.w || 1); for (const k of [-1, 1]) { const q = on(m[0] + nx * k * (s.w + 0.6), m[1] + nz * k * (s.w + 0.6)); if (q && !isFlooded(q.id) && q.step < l) return -1; } return l; });
    const at = (x: number, z: number) => { let best = -1, d = 0.6; base.forEach((s, i) => { if (up[i] < 0) return; const m = Math.min(away(s.l0, s.l1, x, z), away(s.r0, s.r1, x, z)); if (m < d) { d = m; best = up[i]; } }); return best; };
    const rivers = base.map((s, i) => { const f = [(s.l1[0] + s.r1[0]) / 2, (s.l1[1] + s.r1[1]) / 2], b = [(s.l0[0] + s.r0[0]) / 2, (s.l0[1] + s.r0[1]) / 2], next = (c: number[], end: boolean) => base.findIndex((o, j) => j !== i && Math.hypot((end ? o.l0[0] + o.r0[0] : o.l1[0] + o.r1[0]) / 2 - c[0], (end ? o.l0[1] + o.r0[1] : o.l1[1] + o.r1[1]) / 2 - c[1]) < 0.05), a = next(f, true), z = next(b, false);
      if (up[i] < 0 && !(a >= 0 && up[a] >= 0) && !(z >= 0 && up[z] >= 0)) return s; const step = up[i] >= 0 ? up[i] : s.step, edge = (j: number, was: number, c: number[]) => (j >= 0 ? (up[j] >= 0 ? up[j] : was) : up[i] >= 0 && beside(c[0], c[1], s.w + 0.4) >= 0 ? step : was); return { ...s, step, after: edge(a, s.after, f), before: edge(z, s.before, b), still: up[i] >= 0 }; });
    const plots = land.map((q): Plot => {
      const lake = isFlooded(q.id), step = lake ? this.level(q.id) : q.step, edges = q.edges.slice(); let e = 0, changed = lake;
      for (const r of [q.ring, ...q.holes]) r.forEach((a, i) => { const b = r[(i + 1) % r.length], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, w = edges[e * 2], kind = w & 15; if (kind === 3) { const l = at(x, z); if (l >= 0) { edges[e * 2] = 3 | (l << 4); changed = true; } } else if (kind < 3) { const id = beside(x, z, 0.25, q.id); if (id >= 0) { edges[e * 2] = (lake ? kind : 6) | (this.level(id) << 4); changed = true; } } e++; });
      if (!changed) return q; const kinds: number[] = []; for (let i = 0; i < q.ring.length; i++) kinds.push(edges[i * 2] & 15, edges[i * 2] >> 4); return { ...q, step, y: step * STEP, edges, kinds, lake: q.lake || lake, hill: lake && /HILL|MOUNT|HIGH|ALPINE/.test(q.t) };
    });
    return put({ plots, rivers, word: [...near.keys()].sort((a, b) => a - b).join('+') });
  }
  /** Where the wall of a dam stands: where a river leaves its valley beside the wall's own zone, turned the way the river goes on; if none does, along the border the two share. */
  mouth(p: Head, d: DamPlace): { x: number; z: number; dx: number; dz: number; wide?: number } | null {
    const rings = [...d.basin, d.wall].map((id) => { const z = zoneById(id), r = z && ringsOfZone(z)[0]; return r ? Array.from({ length: r.length / 2 }, (_, i) => place(p.frame, r[2 * i], r[2 * i + 1])) : []; }), own = rings.pop()!, [ax, az] = place(p.frame, d.at[0], d.at[1]), l = this.banks(p), mid = (a: XZ, b: XZ): XZ => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const wet = l.map((s) => { const [x, z] = mid(mid(s.l0, s.r0), mid(s.l1, s.r1)); return rings.some((r) => r.length && (inRing(r, x, z) || Math.abs(insetOf(r, x, z)) < s.w + 0.4)); }); let best: ReturnType<Earth['mouth']> = null, near = 40;
    l.forEach((s, i) => { if (!wet[i]) return; for (const [here, there] of [[mid(s.l1, s.r1), mid(s.l0, s.r0)], [mid(s.l0, s.r0), mid(s.l1, s.r1)]]) {
      const on = l.findIndex((o, j) => j !== i && (Math.hypot(mid(o.l0, o.r0)[0] - here[0], mid(o.l0, o.r0)[1] - here[1]) < 0.05 || Math.hypot(mid(o.l1, o.r1)[0] - here[0], mid(o.l1, o.r1)[1] - here[1]) < 0.05)); if (on >= 0 && wet[on]) continue; const m = Math.hypot(here[0] - ax, here[1] - az); if (m >= near || Math.abs(insetOf(own, here[0], here[1])) > s.w + 1.5) continue;
      const len = Math.hypot(here[0] - there[0], here[1] - there[1]) || 1; const dx = (here[0] - there[0]) / len, dz = (here[1] - there[1]) / len; if (rings.some((r) => r.length && inRing(r, here[0] + dx * 1.5, here[1] + dz * 1.5))) continue; near = m; best = { x: here[0], z: here[1], dx, dz }; } });
    if (best) return best; near = 0;
    own.forEach((a, i) => { const b = own[(i + 1) % own.length], [x, z] = mid(a, b), wide = Math.hypot(b[0] - a[0], b[1] - a[1]); if (wide <= near || !rings.some((r) => r.length && Math.abs(insetOf(r, x, z)) < 0.25)) return; const nx = (b[1] - a[1]) / wide, nz = -(b[0] - a[0]) / wide, to = inRing(own, x + nx * 0.3, z + nz * 0.3) ? 1 : -1; near = wide; best = { x: x + nx * to * 0.5, z: z + nz * to * 0.5, dx: nx * to, dz: nz * to, wide }; });
    return best;
  }
  plots(p: Head): Plot[] { return this.today(p).plots; }
  rivers(p: Head): Stretch[] { return this.today(p).rivers; }
  /** Which lakes of dams a piece shows: when it changes, the piece is made again. */
  lakes(p: Head): string { return this.today(p).word; }
  /** The zones of a piece as they were cut, in its own units. */
  private dry(p: Head): Plot[] {
    const had = this.known.get(p.id); if (had) return had; const out: Plot[] = []; let o = p.z; const pt = (i: number): XZ => [this.at[i * 2] * this.unit, this.at[i * 2 + 1] * this.unit];
    for (let n = 0; n < p.zn; n++) {
      const id = this.words[o], w = this.words[o + 1], rings = w >> 8; let c = this.words[o + 2]; const first = c, l: XZ[][] = []; for (let k = 0; k < rings; k++) { const m = this.words[o + 3 + k]; l.push(Array.from({ length: m }, (_, i) => pt(c + i))); c += m; } o += 3 + rings; const z = zoneById(id); if (!z) continue;
      const step = w & 7, ring = l[0], edges = this.edge.subarray(first * 2, c * 2), kinds: number[] = []; for (let i = 0; i < ring.length; i++) kinds.push(edges[i * 2] & 15, edges[i * 2] >> 4);
      let mid = place(p.frame, z.c[0], z.c[1]), r = z.r * RADIUS; if (!inRing(ring, ...mid) || insetOf(ring, ...mid) < r * 0.7) { const m = middle(ring); mid = m.c; r = m.r; }
      out.push({ id, p: z.p, t: z.t, step, y: step * STEP, c: mid, r, ring, name: z.n, tags: z.g, kinds, holes: l.slice(1), edges, lake: (w & 128) > 0, main: true });
    }
    const big = new Map<number, Plot>(); for (const q of out) { const b = big.get(q.id); if (!b || area(q.ring) > area(b.ring)) big.set(q.id, q); } for (const q of out) q.main = big.get(q.id) === q;
    this.known.set(p.id, out); return out;
  }
  private banks(p: Head): Stretch[] {
    const out: Stretch[] = []; let o = p.r; const pt = (w: number): XZ => [((w >> 16) | 0) * this.unit, ((w << 16) >> 16) * this.unit];
    for (let n = 0; n < p.rn; n++, o += 7) { const u = this.words, k = u[o + 6]; out.push({ l0: pt(u[o]), r0: pt(u[o + 1]), l1: pt(u[o + 2]), r1: pt(u[o + 3]), run0: u[o + 4] / 100, run1: u[o + 5] / 100, w: (k & 65535) / 1000, step: (k >> 16) & 15, before: (k >> 20) & 15, after: (k >> 24) & 15 }); } return out;
  }
}
