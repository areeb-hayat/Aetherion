/**
 * PaperRivers — rivers as angular cut-paper strips: straight runs, mitred turns, a thin bank edge,
 * width by river size and narrowing toward the source. Widths are screen pixels, so a great river
 * reads broad and a tributary fine at any zoom. Lines are baked by scripts/art/build-contours.mjs.
 * Every bank is drawn before any water, so confluences join cleanly.
 */
import * as THREE from 'three';
import { CONTOUR } from '@/config/mapArt';

const RADIUS = 1.00068;
const KM = 6371;

const vert = /* glsl */ `
  attribute vec3 aMiter;  // unit offset across the river (longer on a turn: a mitre)
  attribute float aPx;    // half width, CSS px, before the zoom scale
  attribute float aSize;  // 0 tributary … 1 great river
  uniform float uScale, uExtra, uPx, uAlt;
  varying float vSeen;
  void main() {
    float far = mix(${CONTOUR.river.showMinor.toFixed(3)}, ${CONTOUR.river.showMajor.toFixed(3)}, aSize);
    vSeen = 1.0 - smoothstep(far * 0.8, far, uAlt);
    float depth = -(modelViewMatrix * vec4(position, 1.0)).z;
    vec3 p = position + aMiter * (aPx * uScale + uExtra) * uPx * depth;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const frag = /* glsl */ `
  uniform vec3 uColor;
  varying float vSeen;
  void main() {
    if (vSeen < 0.01) discard;
    gl_FragColor = vec4(uColor, vSeen);
  }
`;

export class PaperRivers {
  readonly group = new THREE.Group();
  private water: THREE.ShaderMaterial;
  private bank: THREE.ShaderMaterial;
  private geo?: THREE.BufferGeometry;
  private dead = false;

  constructor(onChange: () => void) {
    const make = (extra: number) => new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag,
      uniforms: { uColor: { value: new THREE.Vector3() }, uScale: { value: 1 }, uExtra: { value: extra }, uPx: { value: 0.001 }, uAlt: { value: 1 } },
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    });
    this.bank = make(CONTOUR.river.bankPx);
    this.water = make(0);
    void this.load(onChange);
  }

  setColors(water: THREE.Vector3, bank: THREE.Vector3) {
    (this.water.uniforms.uColor.value as THREE.Vector3).copy(water);
    (this.bank.uniforms.uColor.value as THREE.Vector3).copy(bank);
  }

  update(camera: THREE.PerspectiveCamera, alt: number, height: number) {
    const R = CONTOUR.river;
    for (const m of [this.water, this.bank]) {
      m.uniforms.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height);
      m.uniforms.uAlt.value = alt;
      m.uniforms.uScale.value = Math.max(R.scale[0], Math.min(R.scale[1], R.scaleAt / (alt + 0.1)));
    }
  }

  private async load(onChange: () => void) {
    const res = await fetch('/data/map/rivers_paper.bin');
    const data = new Float32Array(await res.arrayBuffer());
    if (this.dead) return;
    const R = CONTOUR.river, G = CONTOUR.grid;
    const pos: number[] = [], miter: number[] = [], px: number[] = [], size: number[] = [], idx: number[] = [];
    const at = (x: number, y: number) => {
      const lng = (x - 0.5) * 2 * Math.PI, lat = (0.5 - y) * Math.PI;
      return new THREE.Vector3(Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng)).multiplyScalar(RADIUS);
    };
    for (let i = 0; i + 3 <= data.length;) {
      const n = data[i], imp = data[i + 1], head = data[i + 2];
      i += 3;
      // long straight runs are split so the strip follows the globe instead of cutting under it
      const pts: THREE.Vector3[] = [at(data[i], data[i + 1])];
      for (let k = 1; k < n; k++) {
        const ax = data[i + k * 2 - 2], ay = data[i + k * 2 - 1], bx = data[i + k * 2], by = data[i + k * 2 + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot((bx - ax) * G.w, (by - ay) * G.h) / 8));
        for (let s = 1; s <= steps; s++) pts.push(at(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps));
      }
      i += n * 2;
      const t = Math.max(0, Math.min(1, (imp - R.minImportance) / (1 - R.minImportance)));
      const half = (R.widthPx[0] + (R.widthPx[1] - R.widthPx[0]) * t ** R.curve) / 2;
      const side = pts.slice(1).map((p, k) => new THREE.Vector3().crossVectors(p, new THREE.Vector3().subVectors(p, pts[k])).normalize());
      let km = 0;
      const base = pos.length / 3;
      pts.forEach((p, k) => {
        if (k) km += p.distanceTo(pts[k - 1]) * KM;
        const a = side[Math.max(0, k - 1)], b = side[Math.min(side.length - 1, k)];
        const m = new THREE.Vector3().addVectors(a, b).normalize();
        m.multiplyScalar(1 / Math.max(0.5, m.dot(a)));
        const w = half * (head ? Math.min(1, R.headWidth + km / R.taperKm) : 1);
        for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); miter.push(m.x * s, m.y * s, m.z * s); px.push(w); size.push(t); }
        if (k) { const q = base + (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMiter', new THREE.Float32BufferAttribute(miter, 3));
    g.setAttribute('aPx', new THREE.Float32BufferAttribute(px, 1));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setIndex(idx);
    this.geo = g;
    [this.bank, this.water].forEach((m, k) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 3 + k * 0.01;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    });
    onChange();
  }

  dispose() {
    this.dead = true;
    this.geo?.dispose(); this.water.dispose(); this.bank.dispose();
  }
}
