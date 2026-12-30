/** One piece of the world's ground as cut sheets: the same drawing as the approved table (land.ts), with the owners of the land read from the game. */
import * as THREE from 'three';
import { COLDER, SNOW } from '@/config/seasons';
import type { TerrainId } from '@/config/terrain';
import type { Shared } from '../glsl';
import { code, FRAG, landShadow, seedOf, VERT, type Sheet, type XZ, type Zone } from '../land';
import { GROUND, HOLDS, KINDS, lin, PALETTE, STEP, WATER_Y, type Hold } from '../look';
import { BEND, type Plot } from './earth';

/** What the ground reads from the game: textures and numbers the map already keeps. */
export interface Owners { tSides: THREE.IUniform; tColours: THREE.IUniform; tPalette: THREE.IUniform; tWaste: THREE.IUniform; tNation: THREE.IUniform; uWide: THREE.IUniform; uPlain: THREE.IUniform; uHoverId: THREE.IUniform; uSelId: THREE.IUniform; uHiNation: THREE.IUniform; uBrass: THREE.IUniform }
let shadow: THREE.ShaderMaterial | null = null;
/** No side of a triangle is longer: a large zone must follow the globe. Every side is cut at its middle, so neighbours cut the same. */
const LONG = 40;

export function makeGround(plots: Plot[], shared: Shared, owners: Owners, holds: Map<number, Hold>, sheets: Sheet[]): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], zn: number[] = [], at: number[] = [], tone: number[] = [], top: number[] = [], cold: number[] = [], idx: number[] = [], edges: number[] = []; let first = 0, count = 0, hold = 0, wide = 0, mid: XZ | undefined, z: Zone = plots[0], col = lin('#ffffff');
  const put = (x: number, h: number, w: number, nx: number, ny: number, nz: number, t: number) => { pos.push(x, h, w); nor.push(nx, ny, nz); zn.push(first, count, hold, seedOf(z.id)); at.push((mid ?? z.c)[0], (mid ?? z.c)[1], wide || z.r, z.step); tone.push(col.r, col.g, col.b); top.push(t); cold.push(COLDER[z.t as TerrainId] ?? 0, SNOW.dry[z.t as TerrainId] ?? 1); return pos.length / 3 - 1; };
  const flat = (rings: XZ[][], y: number) => {
    const v = rings.map((r) => r.map(([x, w]) => new THREE.Vector2(x, w))), all = v.flat(), made = new Map<string, number>(), ids = all.map((p) => put(p.x, y, p.y, 0, 1, 0, 1));
    const half = (a: number, b: number) => { const k = a < b ? `${a}|${b}` : `${b}|${a}`; let m = made.get(k); if (m === undefined) made.set(k, (m = put((pos[a * 3] + pos[b * 3]) / 2, y, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2, 0, 1, 0, 1))); return m; }, long = (a: number, b: number) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
    const tri = (a: number, b: number, c: number) => { const l = [long(a, b), long(b, c), long(c, a)], m = Math.max(...l); if (m > LONG * LONG) { if (m === l[0]) { const h = half(a, b); tri(a, h, c); tri(h, b, c); } else if (m === l[1]) { const h = half(b, c); tri(b, h, a); tri(h, c, a); } else { const h = half(c, a); tri(c, h, b); tri(h, a, b); } return; } idx.push(a, b, c); };
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) tri(ids[a], ids[b], ids[c]);
  };
  const wall = (a: XZ, b: XZ, y: number, foot: number, out: 1 | -1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > LONG) { const m: XZ = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; wall(a, m, y, foot, out); wall(m, b, y, foot, out); return; } const nx = (out * (b[1] - a[1])) / (l || 1), nz = (-out * (b[0] - a[0])) / (l || 1), o = put(a[0], y, a[1], nx, 0, nz, 0); put(b[0], y, b[1], nx, 0, nz, 0); put(b[0], foot, b[1], nx, 0, nz, 0); put(a[0], foot, a[1], nx, 0, nz, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const holes = new Map<Zone, XZ[]>(); for (const s of sheets) if (s.from === s.zone.y && s.y < s.from) holes.set(s.zone, s.ring);
  for (const me of plots) {
    z = me; if (me.lake) { // the lake itself is water (sea.ts); only its rim is ground, where the land beside it lies lower
      first = 0; count = 0; hold = 0; wide = 0; mid = undefined; col = lin(GROUND.HILLS); let e = 0; for (const r of [me.ring, ...me.holes]) r.forEach((a, i) => { const low = me.edges[e * 2] >> 4; e++; if (low < me.step) wall(a, r[(i + 1) % r.length], me.y + WATER_Y + 0.02, low * STEP - 0.05, 1); }); continue; }
    const cut = holes.get(me), rings = [me.ring, ...me.holes]; first = edges.length / 8; hold = code(holds.get(me.id)); wide = holds.get(me.id)?.reach ?? 0; mid = holds.get(me.id)?.at; col = lin(GROUND[me.t] ?? GROUND.STEPPE); let e = 0;
    for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length], w = me.edges[e * 2]; edges.push(a[0], a[1], b[0], b[1], w & 15, w >> 4, me.edges[e * 2 + 1], me.p); e++; }); cut?.forEach((a, i) => { const b = cut[(i + 1) % cut.length]; edges.push(a[0], a[1], b[0], b[1], 5, me.step - 1, me.p, me.p); }); count = edges.length / 8 - first;
    flat(cut ? [...rings, cut] : rings, me.y); e = 0;
    for (const r of rings) r.forEach((a, i) => { const w = me.edges[e * 2], kind = w & 15, low = w >> 4; e++; if (kind < 3 && low >= me.step) return; wall(a, r[(i + 1) % r.length], me.y, kind >= 3 ? Math.min(low, me.step) * STEP + WATER_Y - 0.5 : low * STEP - 0.05, 1); });
  }
  for (const s of sheets) {
    wide = 0; mid = undefined; z = s.zone; first = edges.length / 8; hold = code(s.hold); const n = s.ring.length, down = s.y < s.from, k = HOLDS.indexOf(s.hold.id) * 3; col = s.tone ? lin(s.tone) : down ? PALETTE[k + 1].clone().lerp(PALETTE[k + 2], 0.45) : lin(GROUND[z.t] ?? GROUND.STEPPE).lerp(PALETTE[k + 2], 0.6);
    s.ring.forEach((a, i) => { const b = s.ring[(i + 1) % n]; edges.push(a[0], a[1], b[0], b[1], 0, down ? z.step + 1 : z.step - 1, z.p, z.p); }); s.hole?.forEach((a, i) => { const b = s.hole![(i + 1) % s.hole!.length]; edges.push(a[0], a[1], b[0], b[1], 5, z.step - 1, z.p, z.p); }); count = edges.length / 8 - first;
    flat(s.hole ? [s.ring, s.hole] : [s.ring], s.y); s.ring.forEach((a, i) => wall(a, s.ring[(i + 1) % n], Math.max(s.y, s.from), Math.min(s.y, s.from), down ? -1 : 1));
  }
  const g = new THREE.BufferGeometry(), f = (name: string, v: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)); f('position', pos, 3); f('normal', nor, 3); f('aZone', zn, 4); f('aAt', at, 4); f('aTone', tone, 3); f('aTop', top, 1); f('aCold', cold, 2); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere!.radius += 6;
  const W = 2048, H = Math.max(1, Math.ceil(edges.length / 4 / W)), data = new Float32Array(W * H * 4); data.set(edges); const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, defines: { WORLD: 1 }, uniforms: { ...shared, ...owners, tEdge: { value: t }, uBend: { value: BEND }, uPal: { value: PALETTE }, uKind: { value: KINDS } }, vertexShader: VERT, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(g, m); mesh.userData.shadow = shadow ??= landShadow(BEND); mesh.userData.free = () => { g.dispose(); m.dispose(); t.dispose(); }; return mesh;
}
