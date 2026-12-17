/**
 * PaperRivers — rivers as angular cut-paper strips: straight runs, mitred turns, a thin bank edge,
 * width by river size. Widths are screen pixels, so a great river
 * reads broad and a tributary fine at any zoom. The lines are the zones' own rivers (rivers_zone.bin, on zone borders),
 * so ports and dams stand on water that is drawn.
 * Every bank is drawn before any water, so confluences join cleanly.
 */
import * as THREE from 'three';
import { CONTOUR } from '@/config/mapArt';
import { spherifyPoint } from '@/map/data/sphere';
import { allReaches } from '@/sim/reaches';
import { useUIStore } from '@/store/uiStore';

const RADIUS = 1.00068;

const vert = /* glsl */ `
  attribute vec3 aMiter;  // unit offset across the river (longer on a turn: a mitre)
  attribute float aPx;    // half width, CSS px, before the zoom scale
  attribute float aSize;  // 0 tributary … 1 great river
  uniform float uScale, uExtra, uPx, uAlt, uSel;
  attribute float aReach;
  varying float vSel;
  varying float vSeen;
  void main() {
    float far = mix(${CONTOUR.river.showMinor.toFixed(3)}, ${CONTOUR.river.showMajor.toFixed(3)}, aSize);
    vSeen = 1.0 - smoothstep(far * 0.8, far, uAlt);
    float depth = -(modelViewMatrix * vec4(position, 1.0)).z;
    vec3 p = position + aMiter * (aPx * uScale + uExtra) * uPx * depth;
    vSel = step(abs(aReach - uSel), 0.5);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const frag = /* glsl */ `
  uniform vec3 uColor;
  varying float vSeen, vSel;
  void main() {
    if (vSeen < 0.01) discard;
    gl_FragColor = vec4(mix(uColor, vec3(0.85, 0.64, 0.23), vSel), vSeen);
  }
`;

/* -- picking: the drawn line near a navigable stretch selects that stretch ------ */
const NEAR = 0.012, CELL = 0.02; // map units, about 40 km
const cellOf = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
function reachFinder(): (x: number, y: number) => number {
  const grid = new Map<string, [number, number, number][]>();
  for (const r of allReaches()) for (let i = 0; i + 1 < r.pts.length; i += 2) {
    const k = cellOf(r.pts[i], r.pts[i + 1]);
    const list = grid.get(k);
    if (list) list.push([r.pts[i], r.pts[i + 1], r.id]); else grid.set(k, [[r.pts[i], r.pts[i + 1], r.id]]);
  }
  return (x, y) => {
    let id = 0, best = NEAR;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const [px, py, rid] of grid.get(cellOf(x + i * CELL, y + j * CELL)) ?? []) {
        const d = Math.hypot(px - x, py - y);
        if (d < best) { best = d; id = rid; }
      }
    }
    return id;
  };
}
const pickVert = vert.replace('varying float vSeen;', 'varying float vSeen;\n  attribute vec3 aPick; varying vec3 vPick;').replace('gl_Position =', 'vPick = aPick;\n    gl_Position =');
const pickFrag = /* glsl */ `
  varying vec3 vPick;
  varying float vSeen;
  void main() {
    if (vSeen < 0.01 || vPick.x + vPick.y + vPick.z == 0.0) discard;
    gl_FragColor = vec4(vPick, 1.0);
  }
`;

export class PaperRivers {
  readonly group = new THREE.Group();
  /** Added to the pick scene: the river's own ids, a little wider than drawn. */
  readonly pick = new THREE.Group();
  private hit: THREE.ShaderMaterial;
  private water: THREE.ShaderMaterial;
  private bank: THREE.ShaderMaterial;
  private geo?: THREE.BufferGeometry;
  private dead = false;
  private unwatch: () => void;

  constructor(onChange: () => void) {
    const make = (extra: number) => new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag,
      uniforms: { uColor: { value: new THREE.Vector3() }, uScale: { value: 1 }, uExtra: { value: extra }, uPx: { value: 0.001 }, uAlt: { value: 1 }, uSel: { value: -1 } },
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    });
    this.bank = make(CONTOUR.river.bankPx);
    this.water = make(0);
    this.hit = make(3);
    this.hit.vertexShader = pickVert;
    this.hit.fragmentShader = pickFrag;
    this.hit.transparent = false;
    this.unwatch = useUIStore.subscribe((s) => {
      const sel = s.selectedProvinceId ?? -1;
      if (this.water.uniforms.uSel.value === sel) return;
      this.water.uniforms.uSel.value = sel;
      onChange();
    });
    void this.load(onChange);
  }

  setColors(water: THREE.Vector3, bank: THREE.Vector3) {
    (this.water.uniforms.uColor.value as THREE.Vector3).copy(water);
    (this.bank.uniforms.uColor.value as THREE.Vector3).copy(bank);
  }

  update(camera: THREE.PerspectiveCamera, alt: number, height: number) {
    const R = CONTOUR.river;
    for (const m of [this.water, this.bank, this.hit]) {
      m.uniforms.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height);
      m.uniforms.uAlt.value = alt;
      m.uniforms.uScale.value = Math.max(R.scale[0], Math.min(R.scale[1], R.scaleAt / (alt + 0.1)));
    }
  }

  private async load(onChange: () => void) {
    const res = await fetch('/data/map/rivers_zone.bin');
    const data = new Float32Array(await res.arrayBuffer());
    if (this.dead) return;
    const R = CONTOUR.river;
    const pos: number[] = [], miter: number[] = [], px: number[] = [], size: number[] = [], idx: number[] = [], pick: number[] = [], reach: number[] = [];
    const reachNear = reachFinder();
    const at = (x: number, y: number) => new THREE.Vector3(...spherifyPoint(x, y, RADIUS));
    for (let i = 0; i + 2 <= data.length;) {
      const n = data[i], imp = data[i + 1];
      if (!(n >= 2)) break;
      i += 2;
      // long straight runs are split so the strip follows the globe instead of cutting under it
      const pts: THREE.Vector3[] = [at(data[i], data[i + 1])];
      const ids: number[] = [reachNear(data[i], data[i + 1])];
      for (let k = 1; k < n; k++) {
        const ax = data[i + k * 2 - 2], ay = data[i + k * 2 - 1], bx = data[i + k * 2], by = data[i + k * 2 + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.01));
        for (let s = 1; s <= steps; s++) {
          const x = ax + ((bx - ax) * s) / steps, y = ay + ((by - ay) * s) / steps;
          pts.push(at(x, y));
          ids.push(reachNear(x, y));
        }
      }
      i += n * 2;
      const t = Math.max(0, Math.min(1, (imp - R.minImportance) / (1 - R.minImportance)));
      const half = (R.widthPx[0] + (R.widthPx[1] - R.widthPx[0]) * t ** R.curve) / 2;
      const side = pts.slice(1).map((p, k) => new THREE.Vector3().crossVectors(p, new THREE.Vector3().subVectors(p, pts[k])).normalize());
      const base = pos.length / 3;
      pts.forEach((p, k) => {
        const a = side[Math.max(0, k - 1)], b = side[Math.min(side.length - 1, k)];
        const m = new THREE.Vector3().addVectors(a, b).normalize();
        m.multiplyScalar(1 / Math.max(0.5, m.dot(a)));
        for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); miter.push(m.x * s, m.y * s, m.z * s); px.push(half); size.push(t); reach.push(ids[k] || -2); pick.push((ids[k] & 255) / 255, ((ids[k] >> 8) & 255) / 255, ((ids[k] >> 16) & 255) / 255); }
        if (k) { const q = base + (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMiter', new THREE.Float32BufferAttribute(miter, 3));
    g.setAttribute('aPx', new THREE.Float32BufferAttribute(px, 1));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aReach', new THREE.Float32BufferAttribute(reach, 1));
    g.setAttribute('aPick', new THREE.Float32BufferAttribute(pick, 3));
    g.setIndex(idx);
    this.geo = g;
    [this.bank, this.water].forEach((m, k) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 3 + k * 0.01;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    });
    const hit = new THREE.Mesh(g, this.hit);
    hit.renderOrder = 4;
    hit.frustumCulled = false;
    this.pick.add(hit);
    onChange();
  }

  dispose() {
    this.dead = true;
    this.unwatch();
    this.geo?.dispose(); this.water.dispose(); this.bank.dispose(); this.hit.dispose();
  }
}
