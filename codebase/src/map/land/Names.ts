/**
 * Country names on the land itself: each is laid along the middle of its country, bent as the land bends and as large as the land
 * allows, so names never overlap by nature. A name shows once its letters are big enough to read and fades away when they grow past
 * reading size (then the cities take over). Laid again only for countries whose land changed.
 */
import * as THREE from 'three';
import type { Nation, Province } from '@/types';
import { wholeGlobe } from '@/map/core/whole';
import { LOOK } from '@/config/mapLook';
import { neighbours } from '@/sim/graph';
import { spherifyPoint } from '@/map/data/sphere';

const EM = 64, ROW = 88, SHEET = 4096, STEPS = 14, R = 1.0011;
const FONT = `700 ${EM}px Inter, system-ui, sans-serif`;

const vert = /* glsl */ `
  attribute vec2 aUv; attribute vec3 aMid; attribute float aSize;   // the middle of the name; letter height on the ground, globe radii
  uniform float uPx;                            // ground one css px covers at the middle of the screen
  varying vec2 vUv; varying float vSeen, vNear;
  void main() {
    float px = aSize / uPx;
    vSeen = smoothstep(${LOOK.names.least.toFixed(1)}, ${LOOK.names.full.toFixed(1)}, px) * (1.0 - smoothstep(${LOOK.names.leave.toFixed(1)}, ${LOOK.names.gone.toFixed(1)}, px));
    // once it is large enough it grows no more, and stays in the middle of its country
    vec3 at = normalize(mix(aMid, position, min(1.0, ${LOOK.names.most.toFixed(1)} / px))) * length(position);
    vUv = aUv;
    vNear = dot(normalize(at), normalize(cameraPosition - at)); // letters fade as they turn over the edge of the globe; a name is hidden whole or not at all
    gl_Position = vSeen < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(at, 1.0);
  }
`;
const frag = /* glsl */ `
  uniform sampler2D uText; uniform float uShow; uniform vec3 uInk, uEdge;
  varying vec2 vUv; varying float vSeen, vNear;
  void main() {
    float t = texture2D(uText, vUv).r, halo = max(texture2D(uText, vUv, 2.0).r, texture2D(uText, vUv, 3.0).r);
    float a = max(t, min(1.0, halo * 1.6) * 0.8) * vSeen * uShow * smoothstep(0.02, 0.2, vNear);
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(uEdge, uInk, smoothstep(0.15, 0.75, t)), a);
  }
`;

/** Where a name runs: points along it (world) and its letter height (globe radii). */
interface Laid { line: THREE.Vector3[]; mark: THREE.Vector3; letter: number; step: number }
/** Which province lies where, coarsely (a sixth of a degree): enough to lay a name inside a border. */
const GW = 2160, GH = 1080;
function gridOf(land: { positions: Float32Array; ids: Float32Array; index: Uint32Array }) {
  const { positions: p, ids, index } = land, n = ids.length, u = new Float32Array(n), v = new Float32Array(n), grid = new Uint16Array(GW * GH);
  for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; u[i] = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) * GW - 0.5; v[i] = (0.5 - Math.asin(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z)))) / Math.PI) * GH - 0.5; }
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2], l = Math.min(u[a], u[b], u[c]), r = Math.max(u[a], u[b], u[c]); if (r - l > GW / 2) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(v[a], v[b], v[c]))); j <= Math.min(GH - 1, Math.max(v[a], v[b], v[c])); j++) for (let i = Math.max(0, Math.ceil(l)); i <= Math.min(GW - 1, r); i++) {
      const s = (e: number, f: number) => (u[f] - u[e]) * (j - v[e]) - (v[f] - v[e]) * (i - u[e]), q = s(a, b), w = s(b, c), z = s(c, a);
      if ((q >= 0 && w >= 0 && z >= 0) || (q <= 0 && w <= 0 && z <= 0)) grid[j * GW + i] = ids[a];
    }
  }
  return grid;
}
interface Written { x: number; y: number; w: number; chars: number }

export class Names {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private geo = new THREE.BufferGeometry();
  private written = new Map<string, Written>();
  private pos: Float32Array; private mid: Float32Array; private size: Float32Array; private uv: Float32Array;
  private slot = new Map<string, number>();
  private todo = new Set<string>();
  private laid = new Map<string, Laid>();
  private lands = new Map<string, Province[]>();
  private text?: THREE.DataTexture;
  private dead = false;
  private grid: Uint16Array;

  constructor(private provinces: Province[], private nations: Nation[], land: { positions: Float32Array; ids: Float32Array; index: Uint32Array }, private onChange: () => void) {
    this.grid = gridOf(land);
    const n = nations.length, per = (STEPS + 1) * 2;
    this.pos = new Float32Array(n * per * 3); this.mid = new Float32Array(n * per * 3); this.uv = new Float32Array(n * per * 2); this.size = new Float32Array(n * per);
    const idx: number[] = [];
    nations.forEach((x, i) => { this.slot.set(x.id, i); for (let k = 0; k < STEPS; k++) { const q = i * per + k * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } });
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('aMid', new THREE.BufferAttribute(this.mid, 3)); this.geo.setAttribute('aUv', new THREE.BufferAttribute(this.uv, 2)); this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uText: { value: null }, uPx: { value: 1 }, uShow: { value: 1 }, uInk: { value: new THREE.Vector3() }, uEdge: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.geo.boundingSphere = wholeGlobe();
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
    void this.write();
  }

  setLight(ink: THREE.Vector3, edge: THREE.Vector3) { (this.mat.uniforms.uInk.value as THREE.Vector3).copy(ink); (this.mat.uniforms.uEdge.value as THREE.Vector3).copy(edge); this.onChange(); }

  /** A country has another name: the sheet is written again if any differs. */
  rewrite() { if (this.text && this.nations.some((n) => n.name.toUpperCase() !== this.said.get(n.id))) void this.write(); }
  private said = new Map<string, string>();
  /** Every name written once on one sheet. */
  private async write() {
    await document.fonts.load(FONT, 'India').catch(() => undefined);
    if (this.dead) return;
    const c = document.createElement('canvas'); c.width = SHEET;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    this.said = new Map(this.nations.map((n) => [n.id, n.name.toUpperCase()]));
    const at: [string, number, number][] = []; let x = 8, y = 0;
    g.font = FONT; (g as unknown as { letterSpacing: string }).letterSpacing = `${EM * 0.1}px`;
    for (const n of this.nations) { const name = n.name.toUpperCase(), w = Math.ceil(g.measureText(name).width) + 24; if (x + w > SHEET) { x = 8; y += ROW; } this.written.set(n.id, { x, y, w, chars: name.length }); at.push([name, x, y]); x += w + 8; }
    c.height = y + ROW;
    g.font = FONT; (g as unknown as { letterSpacing: string }).letterSpacing = `${EM * 0.1}px`; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    for (const [name, px, py] of at) g.fillText(name, px + 12, py + ROW * 0.76);
    const d = g.getImageData(0, 0, SHEET, c.height).data, one = new Uint8Array(SHEET * c.height); for (let i = 0; i < one.length; i++) one[i] = d[i * 4 + 3];
    const t = new THREE.DataTexture(one, SHEET, c.height, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    this.text?.dispose(); this.text = t; this.mat.uniforms.uText.value = t; this.lands = new Map(); // every name lies elsewhere on the new sheet
    this.changed(); while (this.todo.size) this.lay(); // the first time all of them
    this.mesh.visible = true; this.onChange();
  }

  /** Land changed hands: find whose, and lay those names again (one a frame). */
  changed() {
    if (!this.text) return;
    const now = new Map<string, Province[]>();
    for (const p of this.provinces) if (!p.isSea && p.nationId) { const l = now.get(p.nationId); if (l) l.push(p); else now.set(p.nationId, [p]); }
    for (const n of this.nations) { const a = this.lands.get(n.id), b = now.get(n.id); if (!a && !b) continue; if (!a || !b || a.length !== b.length || a[0] !== b[0] || a[a.length - 1] !== b[b.length - 1]) this.todo.add(n.id); }
    this.lands = now;
  }

  private lay() {
    const id = this.todo.values().next().value as string | undefined; if (!id) return;
    this.todo.delete(id);
    const land = this.lands.get(id), w = this.written.get(id), s = this.slot.get(id)!, per = (STEPS + 1) * 2;
    this.size.fill(0, s * per, (s + 1) * per); this.laid.delete(id);
    const done = () => { for (const k of ['position', 'aMid', 'aUv', 'aSize']) (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true; };
    if (!land?.length || !w) return done();
    // the largest piece of its land that hangs together
    const mine = new Map(land.map((p) => [p.id, p])), seen = new Set<number>(); let best: Province[] = [], bestArea = 0;
    for (const p of land) {
      if (seen.has(p.id)) continue; const part: Province[] = [], q = [p.id]; let area = 0; seen.add(p.id);
      while (q.length) { const x = mine.get(q.pop()!)!; part.push(x); area += x.data.area || 1e-6; for (const y of neighbours(x.id)) if (mine.has(y) && !seen.has(y)) { seen.add(y); q.push(y); } }
      if (area > bestArea) { best = part; bestArea = area; }
    }
    const mid = new THREE.Vector3(), one = new THREE.Vector3(); for (const p of best) mid.addScaledVector(one.set(...spherifyPoint(p.centroid[0], p.centroid[1], 1)), p.data.area || 1e-6); mid.normalize();
    const east = new THREE.Vector3(0, 1, 0).cross(mid).normalize(), north = new THREE.Vector3().crossVectors(mid, east);
    const fit = this.fit(new Set(best.map((p) => p.id)), best, mid, east, north, w.w / EM, Math.sqrt(bestArea));
    const { ux, uy, centre, letter, A, B, C, len } = fit, wide = (letter * w.w) / EM, tall = (letter * ROW) / EM; const lift = 1 + (tall * tall + (wide / STEPS) ** 2) / 8; // the strip is flat between its corners: it is raised by as much as the globe bulges under it, or large letters sink in
    const H = SHEET, T = (this.text!.image as { height: number }).height;
    const at = (u: number, v: number, out: THREE.Vector3) => { const x = fit.x + u * ux - v * uy, y = fit.y + u * uy + v * ux; return out.copy(mid).multiplyScalar(Math.sqrt(Math.max(0, 1 - x * x - y * y))).addScaledVector(east, x).addScaledVector(north, y).normalize().multiplyScalar(R); };
    const mark = at(centre, A, new THREE.Vector3()), p = new THREE.Vector3(), line: THREE.Vector3[] = [];
    for (let k = 0; k <= STEPS; k++) {
      const u = centre + (k / STEPS - 0.5) * wide, r = u / len, v = A + B * r + C * r * r, slope = (B + 2 * C * r) / len, q = 1 / Math.hypot(1, slope);
      if (k % 2) line.push(at(u, v, new THREE.Vector3()));
      for (const side of [0, 1]) {
        const o = s * per + k * 2 + side, d = (side ? 0.5 : -0.5) * tall;
        at(u - slope * q * d, v + q * d, p).multiplyScalar(lift); this.pos.set([p.x, p.y, p.z], o * 3); this.mid.set([mark.x, mark.y, mark.z], o * 3);
        this.uv.set([(w.x + (k / STEPS) * w.w) / H, (w.y + (side ? 0 : ROW)) / T], o * 2); this.size[o] = letter * 0.72;
      }
    }
    this.laid.set(id, { line, mark, letter: letter * 0.72, step: (wide / STEPS) * 2 });
    done();
  }

  /** The parts of the screen that names cover now, so the cities can keep clear. `px` as in render. */
  covers(px: number, project: (p: THREE.Vector3, out: { x: number; y: number }) => boolean, w: number, h: number) {
    const out: { x: number; y: number; w: number; h: number }[] = [], q = { x: 0, y: 0 }, p = new THREE.Vector3();
    if (!this.mesh.visible) return out;
    for (const n of this.laid.values()) {
      const full = n.letter / px; if (full < LOOK.names.least + 1 || full > LOOK.names.gone * 0.8) continue;
      const k = Math.min(1, LOOK.names.most / full), letter = full * k, wide = Math.max(letter, (n.step / px) * k);
      for (const p0 of n.line) if (project(p.lerpVectors(n.mark, p0, k), q) && q.x > -wide && q.x < w + wide && q.y > -wide && q.y < h + wide) out.push({ x: q.x, y: q.y, w: wide * 1.05, h: Math.max(letter * 1.15, wide * 0.6) });
    }
    return out;
  }

  /**
   * Where the name fits best: its country is copied onto a small flat sheet, and lines at several slants are laid through the deepest parts
   * of it. The one that takes the largest letters wins (a level one before a steep one); then it is bent to run through the middle of the land.
   */
  private fit(ids: Set<number>, best: Province[], mid: THREE.Vector3, east: THREE.Vector3, north: THREE.Vector3, aspect: number, side: number) {
    const N = 72, v = new THREE.Vector3(); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of best) { v.set(...spherifyPoint(p.centroid[0], p.centroid[1], 1)); const x = v.dot(east), y = v.dot(north), r = Math.sqrt(p.data.area || 1e-6) * 0.8; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
    const s = Math.max(x1 - x0, y1 - y0) / N, W = Math.ceil((x1 - x0) / s) + 2, H = Math.ceil((y1 - y0) / s) + 2, on = new Uint8Array(W * H); let any = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i - 0.5) * s, y = y0 + (j - 0.5) * s, z2 = 1 - x * x - y * y; if (z2 <= 0) continue;
      v.copy(mid).multiplyScalar(Math.sqrt(z2)).addScaledVector(east, x).addScaledVector(north, y);
      if (ids.has(this.grid[Math.min(GH - 1, Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, v.y))) / Math.PI) * GH)) * GW + Math.min(GW - 1, Math.floor((Math.atan2(v.x, v.z) / (2 * Math.PI) + 0.5) * GW))])) { on[j * W + i] = 1; any++; }
    }
    const plain = { x: 0, y: 0, ux: 1, uy: 0, centre: 0, letter: Math.min(side * 0.42, (side * 1.5) / aspect), A: 0, B: 0, C: 0, len: 1 };
    if (any < 30) return plain; // a speck: level, over the middle
    const land = (x: number, y: number) => { const i = Math.round(x), j = Math.round(y); return i >= 0 && j >= 0 && i < W && j < H && on[j * W + i] === 1; };
    // how deep inside each spot lies (steps to the edge)
    const deep = new Uint8Array(on); for (let k = 1; k < 40; k++) { let more = false; for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const o = j * W + i; if (deep[o] === k && deep[o - 1] >= k && deep[o + 1] >= k && deep[o - W] >= k && deep[o + W] >= k) { deep[o] = k + 1; more = true; } } if (!more) break; }
    const spots = [...deep.keys()].filter((o) => deep[o] > 0 && (o % W) % 3 === 0 && Math.floor(o / W) % 3 === 0).sort((p, q) => deep[q] - deep[p]).slice(0, 70);
    const run = (x: number, y: number, dx: number, dy: number) => { let k = 0, out = 0; while (k < 120) { k++; if (!land(x + dx * k, y + dy * k)) { if (++out > 1) return k - 2; } else out = 0; } return k; };
    let win = { score: -1, x: 0, y: 0, ux: 1, uy: 0, letter: 0, len: 1 };
    for (const slant of [0, 0.16, -0.16, 0.34, -0.34, 0.55, -0.55, 0.85, -0.85, 1.2, -1.2]) {
      const ux = Math.cos(slant), uy = Math.sin(slant), cost = 1 - Math.abs(slant) * 0.42;
      for (const o of spots) {
        const x = o % W, y = Math.floor(o / W), ahead = run(x, y, ux, uy), back = run(x, y, -ux, -uy), len = ahead + back, cx = x + (ux * (ahead - back)) / 2, cy = y + (uy * (ahead - back)) / 2;
        const top = (len * 0.88) / aspect; if (top * cost <= win.score) continue;
        // the letters must fit between the borders along most of it
        const rooms: number[] = []; for (let k = -4; k <= 4; k++) { const r = (k / 4) * len * 0.42, px = cx + ux * r, py = cy + uy * r; rooms.push(2 * Math.min(run(px, py, -uy, ux), run(px, py, uy, -ux)) + 1); }
        rooms.sort((p, q) => p - q); const letter = Math.min(top, rooms[2] * 0.62, len * 0.3), score = letter * cost;
        if (score > win.score) win = { score, x: cx, y: cy, ux, uy, letter, len };
      }
    }
    if (win.score <= 0) return plain;
    // through the middle of the land, bent only gently
    let s0 = 0, s2 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0; const span = (win.letter * aspect) / 2, room = win.letter * 0.8;
    for (let k = -6; k <= 6; k++) { const r = k / 6, px = win.x + win.ux * r * span, py = win.y + win.uy * r * span; if (!land(px, py)) continue; const m = Math.max(-room, Math.min(room, (run(px, py, -win.uy, win.ux) - run(px, py, win.uy, -win.ux)) / 2)); s0++; s2 += r * r; s4 += r ** 4; t0 += m; t1 += m * r; t2 += m * r * r; }
    const det = s0 * s4 - s2 * s2, C0 = det ? (s0 * t2 - s2 * t0) / det : 0, A0 = det ? (t0 * s4 - s2 * t2) / det : 0, B0 = s2 ? t1 / s2 : 0, lim = (q: number, m: number) => Math.max(-m, Math.min(m, q));
    return { x: x0 + (win.x - 0.5) * s, y: y0 + (win.y - 0.5) * s, ux: win.ux, uy: win.uy, centre: 0, letter: win.letter * s, A: lim(A0, room) * s, B: lim(B0, span * 0.2) * s, C: lim(C0, span * 0.28) * s, len: span * s };
  }

  render(px: number, show: boolean) {
    if (this.todo.size) this.lay();
    this.mat.uniforms.uPx.value = px; this.mesh.visible = show && !!this.text;
  }
  dispose() { this.dead = true; this.geo.dispose(); this.mat.dispose(); this.text?.dispose(); }
}
