/**
 * What pieces are made of: boxes, tubes, plates and skins with a colour, a stuff (MAT) and a way to move (RIG). Metres, nose towards -z,
 * standing on y = 0. A piece is one mesh, so a hundred of them are one call to the graphics card.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lin, MAT } from './look';

export type Mat = keyof typeof MAT;
/** Ways to move; all are worked out on the graphics card from the numbers of the instance. */
export const RIG = { still: 0, wheel: 1, rotor: 2, turret: 3, gun: 4, rock: 5, crank: 6, sway: 7, thigh: 8, shin: 9, body: 10, rod: 11, track: 12, fan: 13, flag: 14, crane: 15 } as const;
export type Rig = keyof typeof RIG;
export type P3 = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Give a shape its colour and stuff. */
export function paint(g: THREE.BufferGeometry, hex: string, mat: Mat = 'paint'): THREE.BufferGeometry {
  const n0 = g.index ? g.toNonIndexed() : g, n = n0.attributes.position.count, c = lin(hex), a = new Float32Array(n * 4), old = n0.attributes.aCol as THREE.BufferAttribute | undefined; for (let i = 0; i < n; i++) { const k = old ? old.getX(i) : 1; a.set([c.r * k, c.g * k, c.b * k, MAT[mat]], i * 4); }
  n0.setAttribute('aCol', new THREE.BufferAttribute(a, 4)); for (const k of Object.keys(n0.attributes)) if (!['position', 'normal', 'aCol', 'aRig', 'aAux'].includes(k)) n0.deleteAttribute(k);
  if (!n0.attributes.aRig) n0.setAttribute('aRig', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); if (!n0.attributes.aAux) n0.setAttribute('aAux', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return n0;
}
/** Let it move: about `pivot`, with two numbers of its own. */
export function rig(g: THREE.BufferGeometry | THREE.BufferGeometry[], kind: Rig, pivot: P3 = [0, 0, 0], a = 0, b = 0): THREE.BufferGeometry {
  const o = Array.isArray(g) ? join(g) : g, n = o.attributes.position.count, r = new Float32Array(n * 4), x = o.attributes.aAux as THREE.BufferAttribute; for (let i = 0; i < n; i++) { r.set([RIG[kind], ...pivot], i * 4); if (kind !== 'track') x.setXY(i, a, b); } o.setAttribute('aRig', new THREE.BufferAttribute(r, 4)); return o;
}
export const put = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | P3 = 1) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s)));
export const join = (l: THREE.BufferGeometry[]) => { const g = mergeGeometries(l); if (!g) throw new Error('pieces do not fit together'); return g; };

/** A box with its edges cut off: the cut is lighter, like the core of a card or worn paint. cut 0 is a plain box. */
export function chamfer(w: number, h: number, d: number, cut: number): THREE.BufferGeometry {
  if (cut <= 0) return new THREE.BoxGeometry(w, h, d).toNonIndexed(); const X = w / 2, Y = h / 2, Z = d / 2, k = Math.min(cut, X * 0.8, Y * 0.8, Z * 0.8), p: number[] = [], n: number[] = [], c: number[] = [];
  const face = (q: THREE.Vector3[], tone: number) => { const m = V().crossVectors(q[1].clone().sub(q[0]), q[2].clone().sub(q[0])).normalize(), mid = q.reduce((a, b) => a.add(b), V()); const l = m.dot(mid) < 0 ? [...q].reverse() : q; if (l !== q) m.negate(); for (let i = 1; i < l.length - 1; i++) for (const v of [l[0], l[i], l[i + 1]]) { p.push(v.x, v.y, v.z); n.push(m.x, m.y, m.z); c.push(tone, tone, tone, 0); } };
  for (const s of [-1, 1]) { face([V(s * X, -Y + k, -Z + k), V(s * X, Y - k, -Z + k), V(s * X, Y - k, Z - k), V(s * X, -Y + k, Z - k)], 1); face([V(-X + k, s * Y, -Z + k), V(X - k, s * Y, -Z + k), V(X - k, s * Y, Z - k), V(-X + k, s * Y, Z - k)], 1); face([V(-X + k, -Y + k, s * Z), V(X - k, -Y + k, s * Z), V(X - k, Y - k, s * Z), V(-X + k, Y - k, s * Z)], 1);
    for (const t of [-1, 1]) { face([V(s * X, t * (Y - k), -Z + k), V(s * X, t * (Y - k), Z - k), V(s * (X - k), t * Y, Z - k), V(s * (X - k), t * Y, -Z + k)], 1.28); face([V(s * X, -Y + k, t * (Z - k)), V(s * X, Y - k, t * (Z - k)), V(s * (X - k), Y - k, t * Z), V(s * (X - k), -Y + k, t * Z)], 1.2); face([V(-X + k, s * Y, t * (Z - k)), V(X - k, s * Y, t * (Z - k)), V(X - k, s * (Y - k), t * Z), V(-X + k, s * (Y - k), t * Z)], 1.28); for (const u of [-1, 1]) face([V(s * X, t * (Y - k), u * (Z - k)), V(s * (X - k), t * Y, u * (Z - k)), V(s * (X - k), t * (Y - k), u * Z)], 1.3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 4)); return g;
}
/** Everything a model needs, for one level of detail: 0 near, 1 far. Small parts are left out of the far one. */
export function tools(lod: number) {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, m: Mat = 'paint', rx = 0, ry = 0, rz = 0) => put(paint(chamfer(w, h, d, lod ? 0 : Math.min(w, h, d) * 0.1), c, m), x, y, z, rx, ry, rz);
  const tube = (r0: number, r1: number, l: number, x: number, y: number, z: number, c: string, m: Mat = 'paint', axis: 'x' | 'y' | 'z' = 'y', n = 14) => put(paint(new THREE.CylinderGeometry(r0, r1, l, lod ? Math.max(5, Math.round(n * 0.5)) : n), c, m), x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
  /** A bar from one point to another. */
  const bar = (a: P3, b: P3, r: number, c: string, m: Mat = 'paint', n = 5) => { const p = V(...a), q = V(...b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), lod ? 3 : n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); return put(paint(g, c, m), ...(p.add(q).multiplyScalar(0.5).toArray() as P3)); };
  /** A plate cut to shape. 'side': points (z, y) across x; 'top': (x, z), up y. */
  const plate = (pts: [number, number][], t: number, plane: 'side' | 'top', off: P3, c: string, m: Mat = 'paint', bevel = 0.03) => { const s = new THREE.Shape(); pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); s.closePath(); const k = lod ? 0 : bevel, g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, t - k * 2), bevelEnabled: k > 0, bevelSize: k, bevelThickness: k, bevelSegments: 1 }); g.translate(0, 0, -(t - k * 2) / 2); if (plane === 'side') g.rotateY(-Math.PI / 2); else g.rotateX(Math.PI / 2); return put(paint(g, c, m), ...off); };
  /** A skin over a row of cuts: [z, half width, half height, y, squareness]. */
  const loft = (rows: number[][], c: string, m: Mat = 'paint', n = 24) => { const q = lod ? 10 : n, p: number[] = [], ix: number[] = []; rows.forEach(([z, w, h, y, k = 2]) => { for (let i = 0; i < q; i++) { const a = (i / q) * Math.PI * 2, C = Math.cos(a), S = Math.sin(a); p.push(Math.sign(C) * Math.pow(Math.abs(C), 2 / k) * w, y + Math.sign(S) * Math.pow(Math.abs(S), 2 / k) * h, z); } }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < q; i++) { const a = j * q + i, b = j * q + ((i + 1) % q); ix.push(a, b, a + q, b, b + q, a + q); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return paint(g, c, m); };
  /** The same skin, standing: [y, half width, half depth, x, z, squareness]. For people. */
  const limb = (rows: number[][], c: string, m: Mat = 'cloth', n = 12) => { const g = loft(rows.map(([y, w, d, , z = 0, k = 2.3]) => [y, w, d, -z, k]), c, m, n); return put(g, rows[0][3] ?? 0, 0, 0, -Math.PI / 2); };
  const ball = (r: number, x: number, y: number, z: number, c: string, m: Mat = 'paint', s: P3 = [1, 1, 1], d = 1) => put(paint(new THREE.IcosahedronGeometry(r, lod ? 0 : d), c, m), x, y, z, 0, 0, 0, s);
  /** A roof with a ridge along z. */
  const roof = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, m: Mat = 'paint', ry = 0) => { const g = new THREE.BufferGeometry(), a = w / 2, e = d / 2, q = [[-a, 0, -e], [a, 0, -e], [0, h, -e], [-a, 0, e], [a, 0, e], [0, h, e]], f = [[0, 2, 1], [3, 4, 5], [0, 3, 5], [0, 5, 2], [1, 2, 5], [1, 5, 4]], p = f.flat().flatMap((i) => q[i]); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return put(paint(g, c, m), x, y, z, 0, ry); };
  /** A belt of track round its wheels; it runs with the way the thing has gone. */
  const track = (path: [number, number][], w: number, x: number, c: string) => { const p: number[] = [], u: number[] = [], ix: number[] = [], t = 0.09, mid = path.reduce((a, b) => [a[0] + b[0] / path.length, a[1] + b[1] / path.length], [0, 0]); let run = 0; const l = [...path, path[0]]; l.forEach((a, i) => { if (i) run += Math.hypot(a[0] - l[i - 1][0], a[1] - l[i - 1][1]); const o = Math.hypot(a[0] - mid[0], a[1] - mid[1]) || 1, ox = ((a[0] - mid[0]) / o) * t, oy = ((a[1] - mid[1]) / o) * t; for (const [s, k] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(x + (s * w) / 2, a[1] + (k ? -oy : 0), a[0] + (k ? -ox : 0)); u.push(run, k); } if (i) { const b = (i - 1) * 4, e = i * 4; for (const [m, n] of [[0, 1], [1, 2], [2, 3], [3, 0]]) ix.push(b + m, b + n, e + m, b + n, e + n, e + m); } });
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g0.setAttribute('aAux', new THREE.Float32BufferAttribute(u, 2)); g0.setIndex(ix); const g = g0.toNonIndexed(); g.computeVertexNormals(); return rig(paint(g, c, 'track'), 'track'); };
  /** The flag of whoever it belongs to, painted flat or as cloth. Facing the camera of the model (+z) until turned. */
  const flag = (w: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, nx = 1, ny = 1) => { const g = new THREE.PlaneGeometry(w, h, nx, ny).toNonIndexed(), uv = Array.from(g.attributes.uv.array), q = paint(g, '#ffffff', 'flag'), c = q.attributes.aCol as THREE.BufferAttribute; for (let i = 0; i < c.count; i++) c.setXY(i, uv[i * 2], uv[i * 2 + 1]); return put(q, x, y, z, rx, ry, rz); };
  /** The roundel of whoever it belongs to, `d` across: lying on a roof or a wing (`up`), or standing on both flanks `x` from the middle. */
  const roundel = (d: number, x: number, y: number, z: number, rx = -Math.PI / 2, ry = 0, rz = 0) => { const g = flag(d, d, 0, 0, 0), c = g.attributes.aCol as THREE.BufferAttribute; for (let i = 0; i < c.count; i++) c.setW(i, MAT.roundel); return put(g, x, y, z, rx, ry, rz); };
  const sides = (d: number, x: number, y: number, z: number) => join([roundel(d, x, y, z, 0, Math.PI / 2), roundel(d, -x, y, z, 0, -Math.PI / 2)]);
  return { flag, roundel, sides, lod, near: lod === 0, box, tube, bar, plate, loft, limb, ball, roof, track };
}
export type Tools = ReturnType<typeof tools>;
