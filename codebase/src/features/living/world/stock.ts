/**
 * Everything that stands still on the world's map, in one list for each kind of model: a town of three hundred houses and twenty mines costs as
 * many calls as it has kinds. Each piece of ground keeps its own part of the lists; they are joined again only when other pieces come into view.
 */
import * as THREE from 'three';
import { FLOATS, writePut, type Crowd } from '../crowd';
import { PIECES, type PieceId } from '../pieces';
import { dot, fall, layOn, RADIUS, type Frame } from './earth';
import { sizeOf, type Lot } from './yard';

/** What one piece of ground adds to the lists. */
export class Part { private stamp = -1; readonly data = new Map<string, Float32Array>(); constructor(readonly frame: Frame, readonly lots: Map<string, Lot>) {}
  /** The things of this piece as numbers for the graphics card, in the anchor's frame: moved, and tilted as the globe is round. */
  ready(A: Frame, stamp: number) {
    if (this.stamp === stamp) return; this.stamp = stamp; const G = this.frame, m = [dot(G.e, A.e), dot(G.u, A.e), dot(G.s, A.e), dot(G.e, A.u), dot(G.u, A.u), dot(G.s, A.u), dot(G.e, A.s), dot(G.u, A.s), dot(G.s, A.s)];
    for (const [k, l] of this.lots) {
      let d = this.data.get(k); if (!d || d.length !== l.puts.length * FLOATS) this.data.set(k, (d = new Float32Array(l.puts.length * FLOATS)));
      l.puts.forEach((p, i) => {
        writePut(d!, i, l.id, p); const o = i * FLOATS, y = p.y - fall(p.x, p.z), h = -(p.heading ?? 0), a = p.pitch ?? 0, r = p.roll ?? 0; d![o] = m[0] * p.x + m[1] * (y + RADIUS) + m[2] * p.z; d![o + 1] = m[3] * p.x + m[4] * y + m[5] * p.z + (m[4] - 1) * RADIUS; d![o + 2] = m[6] * p.x + m[7] * (y + RADIUS) + m[8] * p.z;
        // the turn of the thing itself (about y, x, z), then the turn of its ground, read back as three angles
        const cy = Math.cos(h), sy = Math.sin(h), cx = Math.cos(a), sx = Math.sin(a), cz = Math.cos(r), sz = Math.sin(r), R = [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx], q = (i2: number, j: number) => m[i2 * 3] * R[j] + m[i2 * 3 + 1] * R[3 + j] + m[i2 * 3 + 2] * R[6 + j];
        d![o + 4] = -Math.atan2(q(0, 2), q(2, 2)); d![o + 5] = Math.asin(Math.max(-1, Math.min(1, -q(1, 2)))); d![o + 6] = Math.atan2(q(1, 0), q(1, 1));
      });
    }
  }
}
interface Kind { id: PieceId; far: number; r: number; mesh: THREE.Mesh[]; /** Its models are made and on the card. */ made: boolean; data: Float32Array; buf: THREE.InstancedInterleavedBuffer; n: number }
/** Another anchor when the middle of the picture is so far from the old one (ground units). */
const AWAY = 700;
export class Stock {
  readonly group = new THREE.Group(); private kinds = new Map<string, Kind>(); private anchor: Frame | null = null; private stamp = 0; private was: Part[] = []; private wasStamp = -1; count = 0;
  constructor(private crowd: Crowd) { this.group.matrixAutoUpdate = false; }
  private room(k: Kind, n: number) {
    const size = Math.max(16, Math.ceil(n * 1.4)); k.data = new Float32Array(size * FLOATS); k.buf = new THREE.InstancedInterleavedBuffer(k.data, FLOATS); k.buf.setUsage(THREE.DynamicDrawUsage);
    if (k.made) this.dress(k);
  }
  /** Makes the model of a kind, one level of detail at a time while there is time. True when all of it is there. */
  private model(k: Kind, time: () => boolean): boolean { const p = PIECES[k.id]; for (let l = 0; l < p.lods; l++) { if (p.has(l)) continue; if (!time()) return false; p.geometry(l); } k.made = true; this.dress(k); return true; }
  /** The model itself, at every level of detail, over the numbers of where it stands. */
  private dress(k: Kind) {
    k.mesh.forEach((m, lod) => { const src = PIECES[k.id].geometry(lod), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); for (let i = 0; i < 4; i++) g.setAttribute(`i${i}`, new THREE.InterleavedBufferAttribute(k.buf, 4, i * 4)); m.geometry.dispose(); m.geometry = g; });
  }
  private kind(key: string, l: Lot): Kind { let k = this.kinds.get(key); if (!k) { const make = () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.crowd.material); m.frustumCulled = false; m.userData.shadow = this.crowd.shadow; m.visible = false; this.group.add(m); return m; }; this.kinds.set(key, (k = { id: l.id, far: l.far, r: sizeOf(l.id), mesh: Array.from({ length: PIECES[l.id].lods }, make), made: false, data: new Float32Array(0), buf: null!, n: 0 })); } return k; }
  /** Models still to be made for what is in view. */ behind = 0;
  /** Before a picture: which pieces are in view, from where, how much ground one dot of the screen covers, and whether a picture may wait for one more model. */
  show(parts: Part[], F: Frame, far: number, dot1: number, time: () => boolean) {
    if (!this.anchor || dot(this.anchor.u, F.u) < Math.cos(AWAY / RADIUS)) { this.anchor = F; this.stamp++; }
    if (this.wasStamp !== this.stamp || parts.length !== this.was.length || parts.some((p, i) => p !== this.was[i])) {
      this.was = parts; this.wasStamp = this.stamp; const sum = new Map<string, number>(); this.count = 0; for (const p of parts) { p.ready(this.anchor, this.stamp); for (const [key, l] of p.lots) { sum.set(key, (sum.get(key) ?? 0) + l.puts.length); this.kind(key, l); } }
      for (const [key, k] of this.kinds) { const n = (k.n = sum.get(key) ?? 0); if (!n) continue; this.count += n; if (n * FLOATS > k.data.length) this.room(k, n); let o = 0; for (const p of parts) { const d = p.data.get(key); if (d) { k.data.set(d, o); o += d.length; } } k.buf.clearUpdateRanges(); k.buf.addUpdateRange(0, o); k.buf.needsUpdate = true; }
    }
    layOn(F, this.anchor, this.group.matrix); this.group.matrixWorldNeedsUpdate = true;
    this.behind = 0; for (const k of this.kinds.values()) { let on = k.n > 0 && far < k.far && k.r * 2 > dot1 * 2.2; if (on && !k.made) { on = this.model(k, time); if (!on) this.behind++; } const far1 = this.crowd.near * (k.r / 1.4 + 0.3), lod = Math.min(k.mesh.length - 1, far > far1 * 2 ? 2 : far > far1 ? 1 : 0); k.mesh.forEach((m, i) => { m.visible = on && i === lod; (m.geometry as THREE.InstancedBufferGeometry).instanceCount = k.n; }); }
  }
  dispose() { for (const k of this.kinds.values()) for (const m of k.mesh) { m.geometry.dispose(); this.group.remove(m); } this.kinds.clear(); }
}
