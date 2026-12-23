/**
 * PaperRivers — rivers as smooth strips with a thin bank edge,
 * width by river size. Widths are screen pixels, so a great river
 * reads broad and a tributary fine at any zoom. The lines are the zones' own rivers (rivers_zone.bin, on zone borders),
 * so ports and dams stand on water that is drawn.
 * Every bank is drawn before any water, so confluences join cleanly.
 */
import * as THREE from 'three';
import { wholeGlobe } from '@/map/core/whole';
import { LOOK } from '@/config/mapLook';
import { spherifyPoint } from '@/map/data/sphere';
import { allWaterZones } from '@/sim/waterZones';

const RADIUS = 1.00068;

const vert = /* glsl */ `
  attribute vec3 aMiter;  // unit offset across the river (longer on a turn: a mitre)
  attribute float aPx;    // half width, CSS px, before the zoom scale
  attribute float aSize;  // 0 tributary … 1 great river
  uniform float uScale, uExtra, uPx, uAlt;
  varying float vSeen;
  void main() {
    float far = mix(${LOOK.river.minor.toFixed(3)}, ${LOOK.river.major.toFixed(3)}, aSize);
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

/* -- picking: each province's river zone is its half of the drawn line ----------- */
const pickVert = vert.replace('varying float vSeen;', 'varying float vSeen;\n  attribute vec3 aPick; varying vec3 vPick;').replace('gl_Position =', 'vPick = aPick;\n    gl_Position =');
const pickFrag = /* glsl */ `
  varying vec3 vPick;
  varying float vSeen;
  void main() {
    if (vSeen < 0.01 || vPick.x + vPick.y + vPick.z == 0.0) discard;
    gl_FragColor = vec4(vPick, 1.0);
  }
`;

/** The same line with its corners rounded: each turn is cut three times, the ends (where rivers meet) stay where they are. */
function curved(line: [number, number][]) {
  for (let pass = 0; pass < 3; pass++) {
    const out: [number, number][] = [line[0]];
    for (let k = 1; k < line.length; k++) {
      const [ax, ay] = line[k - 1], [bx, by] = line[k];
      if (k > 1) out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      if (k < line.length - 1) out.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(line[line.length - 1]); line = out;
  }
  return line;
}

export class PaperRivers {
  readonly group = new THREE.Group();
  /** Added to the pick scene: the river's own ids, a little wider than drawn. */
  readonly pick = new THREE.Group();
  private hit: THREE.ShaderMaterial;
  private water: THREE.ShaderMaterial;
  private bank: THREE.ShaderMaterial;
  private geo?: THREE.BufferGeometry;
  private pickGeo?: THREE.BufferGeometry;
  private dead = false;

  constructor(onChange: () => void) {
    const make = (extra: number) => new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag,
      uniforms: { uColor: { value: new THREE.Vector3() }, uScale: { value: 1 }, uExtra: { value: extra }, uPx: { value: 0.001 }, uAlt: { value: 1 } },
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    });
    this.bank = make(LOOK.river.bankPx);
    this.water = make(0);
    this.hit = make(6);
    this.hit.vertexShader = pickVert;
    this.hit.fragmentShader = pickFrag;
    this.hit.transparent = false;
    void this.load(onChange);
  }

  setColors(water: THREE.Vector3, bank: THREE.Vector3) {
    (this.water.uniforms.uColor.value as THREE.Vector3).copy(water);
    (this.bank.uniforms.uColor.value as THREE.Vector3).copy(bank);
  }

  update(camera: THREE.PerspectiveCamera, alt: number, height: number) {
    const R = LOOK.river;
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
    const R = LOOK.river;
    const pos: number[] = [], miter: number[] = [], px: number[] = [], size: number[] = [], idx: number[] = [];
    const at = (x: number, y: number) => new THREE.Vector3(...spherifyPoint(x, y, RADIUS));
    for (let i = 0; i + 2 <= data.length;) {
      const n = data[i], imp = data[i + 1];
      if (!(n >= 2)) break;
      i += 2;
      // long straight runs are split so the strip follows the globe instead of cutting under it
      const line = curved(Array.from({ length: n }, (_, k) => [data[i + k * 2], data[i + k * 2 + 1]] as [number, number]));
      const pts: THREE.Vector3[] = [at(...line[0])];
      for (let k = 1; k < line.length; k++) {
        const [ax, ay] = line[k - 1], [bx, by] = line[k];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.01));
        for (let s = 1; s <= steps; s++) pts.push(at(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps));
      }
      i += n * 2;
      const t = Math.max(0, Math.min(1, (imp - R.least) / (1 - R.least)));
      const half = (LOOK.river.px[0] + (LOOK.river.px[1] - LOOK.river.px[0]) * t ** R.curve) / 2;
      const side = pts.slice(1).map((p, k) => new THREE.Vector3().crossVectors(p, new THREE.Vector3().subVectors(p, pts[k])).normalize());
      const base = pos.length / 3;
      pts.forEach((p, k) => {
        const a = side[Math.max(0, k - 1)], b = side[Math.min(side.length - 1, k)];
        const m = new THREE.Vector3().addVectors(a, b).normalize();
        m.multiplyScalar(1 / Math.max(0.5, m.dot(a)));
        for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); miter.push(m.x * s, m.y * s, m.z * s); px.push(half); size.push(t); }
        if (k) { const q = base + (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMiter', new THREE.Float32BufferAttribute(miter, 3));
    g.setAttribute('aPx', new THREE.Float32BufferAttribute(px, 1));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setIndex(idx);
    g.boundingSphere = wholeGlobe();
    this.geo = g;
    [this.bank, this.water].forEach((m, k) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 3 + k * 0.01;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    });
    this.addPick();
    onChange();
  }

  /** The pick ribbons: per river zone, on its own side of the line (both when it owns both banks). */
  private addPick() {
    const R = LOOK.river;
    const pos: number[] = [], miter: number[] = [], px: number[] = [], size: number[] = [], pick: number[] = [], idx: number[] = [];
    for (const [id, z] of allWaterZones()) {
      const t = Math.max(0, Math.min(1, (z.imp - R.least) / (1 - R.least)));
      const half = (LOOK.river.px[0] + (LOOK.river.px[1] - LOOK.river.px[0]) * t ** R.curve) / 2;
      for (const strip of z.strips) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i + 1 < strip.pts.length; i += 2) pts.push(new THREE.Vector3(...spherifyPoint(strip.pts[i], strip.pts[i + 1], RADIUS)));
        const side = pts.slice(1).map((p, k) => new THREE.Vector3().crossVectors(p, new THREE.Vector3().subVectors(p, pts[k])).normalize());
        const base = pos.length / 3;
        // +1 is left of the line as it runs
        const offsets = strip.s === 0 ? [-1, 1] : strip.s === 1 ? [0, 1] : [-1, 0];
        pts.forEach((p, k) => {
          const m = new THREE.Vector3().addVectors(side[Math.max(0, k - 1)], side[Math.min(side.length - 1, k)]).normalize();
          for (const s of offsets) { pos.push(p.x, p.y, p.z); miter.push(m.x * s, m.y * s, m.z * s); px.push(half); size.push(t); pick.push((id & 255) / 255, ((id >> 8) & 255) / 255, ((id >> 16) & 255) / 255); }
          if (k) { const q = base + (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
        });
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMiter', new THREE.Float32BufferAttribute(miter, 3));
    g.setAttribute('aPx', new THREE.Float32BufferAttribute(px, 1));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute('aPick', new THREE.Float32BufferAttribute(pick, 3));
    g.setIndex(idx);
    g.boundingSphere = wholeGlobe();
    this.pickGeo = g;
    const hit = new THREE.Mesh(g, this.hit);
    hit.renderOrder = 4;
    hit.frustumCulled = false;
    this.pick.add(hit);
  }

  dispose() {
    this.dead = true;
    this.geo?.dispose(); this.pickGeo?.dispose(); this.water.dispose(); this.bank.dispose(); this.hit.dispose();
  }
}
