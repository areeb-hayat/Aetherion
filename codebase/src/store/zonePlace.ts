/** Every brigade stands on a zone of its province, at most `cap` of one nation to a zone; one that is marching is between them. */
import { zonesOf, zoneById, type Zone } from '@/sim/zones';
import { centreOf } from '@/sim/centre';
import { domainOfType, type Unit } from '@/sim/units';
import { useWorldStore } from '@/store/worldStore';

/** The province's zones in the order they fill: the biggest first, the city centre last, so that holding the city stays a choice the player makes. */
function inOrder(pid: number): readonly Zone[] {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  const centre = c ? centreOf(pid, c)?.id : undefined;
  return [...zonesOf(pid)].sort((a, b) => Number(a.id === centre) - Number(b.id === centre) || b.a - a.a || a.id - b.id);
}

/** The units with every standing brigade on a zone with room, or null when nothing had to change. */
export function settleOnZones(units: readonly Unit[], cap: number): Unit[] | null {
  const taken = new Map<string, number>();
  const stands = (u: Unit) => u.strength > 0 && u.order?.kind !== 'MOVE' && domainOfType(u.type) === 'land';
  const loose: Unit[] = [];
  // whoever is already well placed keeps their ground
  for (const u of units) {
    if (!stands(u)) continue;
    const z = u.zone === undefined ? undefined : zoneById(u.zone);
    const key = `${u.nation}|${u.zone}`;
    if (z && z.p === u.location && (taken.get(key) ?? 0) < cap) taken.set(key, (taken.get(key) ?? 0) + 1);
    else loose.push(u);
  }
  if (!loose.length) return null;
  const to = new Map<string, number | undefined>();
  const orders = new Map<number, readonly Zone[]>();
  for (const u of loose) {
    let zones = orders.get(u.location);
    if (!zones) orders.set(u.location, (zones = inOrder(u.location)));
    const z = zones.find((x) => (taken.get(`${u.nation}|${x.id}`) ?? 0) < cap);
    if (z) taken.set(`${u.nation}|${z.id}`, (taken.get(`${u.nation}|${z.id}`) ?? 0) + 1);
    if (z?.id !== u.zone) to.set(u.id, z?.id);
  }
  return to.size ? units.map((u) => (to.has(u.id) ? { ...u, zone: to.get(u.id) } : u)) : null;
}
