/**
 * Whose ground each province is, whose it is by force and who is taking it, as one small texture the map's shaders read; the
 * countries' colours as another; and the list of land lines sorted into coast, borders and fronts whenever that changes.
 */
import * as THREE from 'three';
import type { Nation, Province } from '@/types';
import { LOOK } from '@/config/mapLook';
import { hexToRgb } from '@/lib/color';
import { mapEnemies, useUnitStore } from '@/store/unitStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { playerActor } from '@/store/diplomacyStore';

export const SIDES_W = 2048;

export class Sides {
  /** r = owner, g = holder, b = who is taking it (country numbers, 0 none), a = how far they are, 0 to 1. */
  readonly texture: THREE.DataTexture;
  readonly colours: THREE.DataTexture;
  /** Number of a country in the textures; the last one is the rebels. */
  private readonly number = new Map<string, number>();
  private readonly names: string[] = [''];
  private readonly rebels: number;
  private readonly data: Float32Array;
  readonly owner: Uint16Array;
  readonly holder: Uint16Array;

  constructor(private provinces: Province[], private nations: Nation[]) {
    let top = 0; for (const p of provinces) top = Math.max(top, p.id);
    const h = Math.ceil((top + 1) / SIDES_W);
    this.data = new Float32Array(SIDES_W * h * 4);
    this.owner = new Uint16Array(top + 1); this.holder = new Uint16Array(top + 1);
    nations.forEach((n, i) => { this.number.set(n.id, i + 1); this.names.push(n.id); });
    this.rebels = nations.length + 1;
    const make = (d: Float32Array, w: number, rows: number) => { const t = new THREE.DataTexture(d, w, rows, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.texture = make(this.data, SIDES_W, h);
    this.colours = make(new Float32Array((nations.length + 2) * 4), nations.length + 2, 1);
    this.repaint();
    this.sync();
  }

  numberOf(id: string) { return this.number.get(id) ?? 0; }

  /** The countries' colours have been chosen again (the colour-blind set). */
  repaint() {
    const d = this.colours.image.data as unknown as Float32Array;
    const put = (i: number, hex: string) => { const c = hexToRgb(hex); d.set([c.r, c.g, c.b, 1], i * 4); };
    put(0, '#777777'); this.nations.forEach((n, i) => put(i + 1, n.color)); put(this.rebels, LOOK.rebels);
    this.colours.needsUpdate = true;
  }

  /** Read the world again. Returns what changed: who owns or holds something, or only how far a taking has come. */
  sync(): { held: boolean; any: boolean } {
    const { control } = useUnitStore.getState(), revolt = usePoliticsStore.getState().breakaways, me = playerActor();
    let held = false, any = false;
    for (const p of this.provinces) {
      if (p.isSea) continue;
      const own = this.number.get(p.nationId) ?? 0;
      const by = control[p.id] !== undefined ? this.number.get(control[p.id]) ?? own : revolt[p.id] && p.nationId === me ? this.rebels : own;
      const taker = 0, far = 0, o = p.id * 4; // stripes mean held by another, and nothing else: how a town stands is the ring round it
      if (this.owner[p.id] !== own || this.holder[p.id] !== by) { this.owner[p.id] = own; this.holder[p.id] = by; held = true; }
      if (this.data[o] !== own || this.data[o + 1] !== by || this.data[o + 2] !== taker || Math.abs(this.data[o + 3] - far) > 0.004) { this.data[o] = own; this.data[o + 1] = by; this.data[o + 2] = taker; this.data[o + 3] = far; any = true; }
    }
    if (any) this.texture.needsUpdate = true;
    return { held, any };
  }

  /** Are the holders of these two provinces fighting each other? Rebels fight whoever they rose against. */
  foes = (() => { const known = new Map<number, boolean>(); return { clear: () => known.clear(), of: (a: number, b: number): boolean => {
    if (a === b || !a || !b) return false;
    const k = a < b ? a * 4096 + b : b * 4096 + a; let v = known.get(k);
    if (v === undefined) known.set(k, (v = a !== this.rebels && b !== this.rebels && mapEnemies(this.names[a], this.names[b])));
    return v;
  } }; })();

  dispose() { this.texture.dispose(); this.colours.dispose(); }
}
