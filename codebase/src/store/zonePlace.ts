/** Everything ashore stands on a zone of its province, at most `cap` units of one nation to a zone; what is marching is between them. */
import { isLake, landZones, zoneById, type Zone } from '@/sim/zones';
import { centreOf } from '@/sim/centre';
import { domainOfType, takesGround, type Unit } from '@/sim/units';
import { useWorldStore } from '@/store/worldStore';

/** The province's zones in the order they fill: the biggest first, the city centre last, so that holding the city stays a choice the player makes. */
function inOrder(pid: number): readonly Zone[] {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  const centre = c ? centreOf(pid, c)?.id : undefined;
  return [...landZones(pid)].sort((a, b) => Number(a.id === centre) - Number(b.id === centre) || b.a - a.a || a.id - b.id);
}

const stands = (u: Unit) => u.strength > 0 && u.order?.kind !== 'MOVE' && takesGround(u);
/** The provinces where the ground is stood on differently in the second list: only they need placing. 'all' when units came or went. */
export function changedGround(a: readonly Unit[], b: readonly Unit[]): Set<number> | 'all' {
  if (a.length !== b.length) return 'all';
  const at = new Set<number>();
  for (let i = 0; i < a.length; i++) {
    const u = a[i], o = b[i];
    if (u === o) continue;
    if (u.id !== o.id) return 'all';
    if (u.location !== o.location || u.zone !== o.zone || u.nation !== o.nation || stands(u) !== stands(o)) at.add(u.location).add(o.location);
  }
  return at;
}

/** The units with every standing brigade on a zone with room, or null when nothing had to change. */
export function settleOnZones(units: readonly Unit[], cap: number, where: ReadonlySet<number> | 'all' = 'all'): Unit[] | null {
  // counted by zone and country as one number: this runs on every change to any unit
  const taken = new Map<number, number>(), countries = new Map<string, number>();
  const at = (nation: string, zone: number) => { let n = countries.get(nation); if (n === undefined) countries.set(nation, (n = countries.size)); return zone * 1024 + n; };
  const loose: Unit[] = [];
  // whoever is already well placed keeps their ground
  for (const u of units) {
    if ((where !== 'all' && !where.has(u.location)) || !stands(u)) continue;
    const z = u.zone === undefined ? undefined : zoneById(u.zone);
    if (!z || z.p !== u.location || isLake(z)) { loose.push(u); continue; }
    const key = at(u.nation, u.zone!), n = taken.get(key) ?? 0;
    if (n < cap) taken.set(key, n + 1); else loose.push(u);
  }
  if (!loose.length) return null;
  // brigades choose first, and the city is theirs to hold: the rest stands there only when nothing else is left
  loose.sort((a, b) => Number(domainOfType(a.type) !== 'land') - Number(domainOfType(b.type) !== 'land'));
  const to = new Map<string, number | undefined>();
  const orders = new Map<number, readonly Zone[]>();
  for (const u of loose) {
    let zones = orders.get(u.location);
    if (!zones) orders.set(u.location, (zones = inOrder(u.location)));
    const z = zones.find((x) => (taken.get(at(u.nation, x.id)) ?? 0) < cap);
    if (z) taken.set(at(u.nation, z.id), (taken.get(at(u.nation, z.id)) ?? 0) + 1);
    if (z?.id !== u.zone) to.set(u.id, z?.id);
  }
  return to.size ? units.map((u) => (to.has(u.id) ? { ...u, zone: to.get(u.id) } : u)) : null;
}
