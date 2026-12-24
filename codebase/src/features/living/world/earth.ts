/**
 * The ground of the whole world for the living map, as scripts/art/bake-ground.mjs left it: pieces of about 120 ground units, each flat
 * round its own middle (x to the east, z to the south, 5000 units to the radius of the globe), so that near things stay exact.
 */
import { zoneById } from '@/sim/zones';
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
export interface Plot extends Zone { holes: XZ[][]; /** For every edge, outer ring first: kind, low step, province over it. */ edges: Uint16Array; lake: boolean; /** The largest part of its zone: what stands in the zone stands here. */ main: boolean }
/** A straight stretch of river: its four corners, its length so far at both ends, half its width; how high it stands, and its neighbours (15: none). */
export interface Stretch { l0: XZ; r0: XZ; l1: XZ; r1: XZ; run0: number; run1: number; w: number; step: number; before: number; after: number }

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
  readonly pieces: Head[]; private readonly byId = new Map<number, Head>(); private readonly known = new Map<number, Plot[]>();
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
  /** The zones of a piece, in its own units. */
  plots(p: Head): Plot[] {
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
  rivers(p: Head): Stretch[] {
    const out: Stretch[] = []; let o = p.r; const pt = (w: number): XZ => [((w >> 16) | 0) * this.unit, ((w << 16) >> 16) * this.unit];
    for (let n = 0; n < p.rn; n++, o += 7) { const u = this.words, k = u[o + 6]; out.push({ l0: pt(u[o]), r0: pt(u[o + 1]), l1: pt(u[o + 2]), r1: pt(u[o + 3]), run0: u[o + 4] / 100, run1: u[o + 5] / 100, w: (k & 65535) / 1000, step: (k >> 16) & 15, before: (k >> 20) & 15, after: (k >> 24) & 15 }); } return out;
  }
}
