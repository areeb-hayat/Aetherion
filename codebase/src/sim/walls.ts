/** Which borders an army cannot cross, and by what road it can (spec 5.3 and 5.4; config/crossings). Asked on every step of every march, so it is worked out once a map. */
import { ON_FOOT, WALLS, type Pass, type Wall } from '@/config/crossings';
import { neighbours } from '@/sim/graph';
import { linkTier } from '@/sim/roadChannel';
import { useWorldStore } from '@/store/worldStore';
import type { UnitType } from '@/config/units';

interface Barrier { wall: Wall; pass?: Pass }
let made: { at: number; at2: number; of: Map<number, Barrier>; near: Uint8Array } | null = null;
const key = (a: number, b: number) => (a < b ? a * 65536 + b : b * 65536 + a);
function barriers() {
  const w = useWorldStore.getState();
  if (made && made.at === w.provinceCount && made.at2 === w.home.size) return made;
  const of = new Map<number, Barrier>(), near = new Uint8Array(65536), home = (p: number) => w.home.get(p) ?? w.provinces.get(p)?.nationId ?? '';
  for (const wall of WALLS) {
    const one = new Set(wall.one), other = new Set(wall.other), along = wall.along && new Set(wall.along);
    for (const p of w.provinces.values()) {
      if (p.isSea || !one.has(home(p.id)) || (along && !along.has(p.id))) continue;
      for (const n of neighbours(p.id)) if (other.has(home(n))) { of.set(key(p.id, n), { wall, pass: wall.passes.find((x) => key(x.a, x.b) === key(p.id, n)) }); near[p.id] = near[n] = 1; }
    }
  }
  return (made = { at: w.provinceCount, at2: w.home.size, of, near });
}
/** The barrier between two provinces, if there is one. */
export const barrierAt = (a: number, b: number): Barrier | undefined => { const m = barriers(); return m.near[a] && m.near[b] ? m.of.get(key(a, b)) : undefined; };
/** Is this step closed to this kind of unit? A road laid over it opens it to all. */
let lifted = false;
/** Ask something as if no wall stood: to tell a way that is only barred from one that is not there. */
export function asIfOpen<T>(ask: () => T): T { lifted = true; try { return ask(); } finally { lifted = false; } }
export function walled(type: UnitType, a: number, b: number): boolean {
  if (lifted) return false;
  const m = made && made.at === useWorldStore.getState().provinceCount ? made : barriers();
  if (!m.near[a] || !m.near[b]) return false;
  const x = m.of.get(key(a, b));
  if (!x || linkTier(a, b) > 0) return false;
  const foot = ON_FOOT.includes(type);
  return foot ? !x.wall.foot && !x.pass : !x.pass?.road;
}
/** Why a way over land that would otherwise be there is barred to this kind of unit, in plain words. */
export function wallWhy(type: UnitType, path: readonly number[]): string | null {
  for (let i = 1; i < path.length; i++) if (walled(type, path[i - 1], path[i])) {
    const x = barrierAt(path[i - 1], path[i])!, name = x.wall.name;
    return ON_FOOT.includes(type) ? `No road or pass crosses ${name} there` : `Vehicles cannot cross ${name} without a road`;
  }
  return null;
}
