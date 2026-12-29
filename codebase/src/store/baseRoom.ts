/** ROOM ON THE GROUND (docs/SPEC_DOMINATION.md 7.1): how many units a zone holds, where a base stands, and who takes its places.
 *  A zone holds three units; the zone of an army base one more for every level above the first. A new unit forms on the base that recruited it. */
import { ZONE_CAP } from '@/config/combatDictionary';
import type { Installation } from '@/sim/orbat';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { zoneProvince } from '@/sim/zones';
import { baseZones } from '@/store/baseZones';
import { useBuildingStore } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { mainZone } from '@/store/zonePlace';

const AIRPORT = 'LIF-05';
/** A base does not wander: its zone is asked for once. */
const known = new WeakMap<Installation, number>();
export function zoneOfBase(i: Installation): number {
  if (i.zone !== undefined) return i.zone;
  let z = known.get(i); if (z === undefined) known.set(i, (z = baseZones(i.province).find((b) => b.kind === i.kind)?.zone ?? mainZone(i.province)));
  return z;
}
let camps: { of: unknown; at: Map<number, Installation> } = { of: null, at: new Map() };
function campAt(pid: number): Installation | undefined {
  const list = useUnitStore.getState().installations;
  if (camps.of !== list) camps = { of: list, at: new Map(list.filter((i) => i.kind === 'ACADEMY' && !i.lease && i.level > 1).map((i) => [i.province, i])) };
  return camps.at.get(pid);
}
/** Units of one country this zone holds. */
export function capOn(zone: number): number { const c = campAt(zoneProvince(zone)); return c && zoneOfBase(c) === zone ? ZONE_CAP + c.level - 1 : ZONE_CAP; }

/** Which places of a base a unit takes: an air base has some for squadrons and some for batteries. */
export type BasePlaces = 'squadrons' | 'batteries';
export const placesFor = (type: Unit['type']): BasePlaces => (domainOfType(type) === 'missile' ? 'batteries' : 'squadrons');
/** It stands on this base, or is forming there. */
export const standsAtBase = (u: Unit, i: Installation, zone = zoneOfBase(i)): boolean => u.location === i.province && u.order?.kind !== 'MOVE' && !(u.order?.kind === 'FORMING' && u.order.rest) && !u.carrier && (u.zone === zone || (!isActive(u) && u.zone === undefined));

/** Every finished civil airport where no air base stands. */
let fields: { of: unknown; bases: unknown; day: number; list: Installation[] } = { of: null, bases: null, day: -1, list: [] };
export function airports(): readonly Installation[] {
  const { sites } = useBuildingStore.getState(), { installations } = useUnitStore.getState(), t = useSimStore.getState().gameHours, day = Math.floor(t / 24);
  if (fields.of === sites && fields.bases === installations && fields.day === day) return fields.list;
  const has = new Set<number>(), list: Installation[] = [];
  for (const pid in sites) for (const s of sites[pid]) if (s.code === AIRPORT && s.doneAt <= t) {
    if (!has.size) for (const i of installations) if (i.kind === 'AIR_BASE') has.add(i.province);
    if (!has.has(s.pid)) list.push({ id: `airport:${s.id}`, nation: s.nation, province: s.pid, kind: 'AIR_BASE', level: 1, zone: s.zone, civil: true });
  }
  fields = { of: sites, bases: installations, day, list };
  return list;
}
