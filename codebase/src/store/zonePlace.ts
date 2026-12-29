/** Everything ashore stands on a zone of its province, at most `cap` units of one nation to a zone; what is marching is between them. */
import { isLake, landZones, zoneById, zoneProvince, type Zone } from '@/sim/zones';
import { centreOf } from '@/sim/centre';
import { ROLES } from '@/config/combat';
import { domainOfType, drives, isActive, takesGround, type Unit } from '@/sim/units';
import { useWorldStore } from '@/store/worldStore';
import { controllerOf, mapEnemies } from '@/store/unitStore';

const mains = new WeakMap<readonly Zone[], number>();
/** The main zone of a province: its town, or the zone at its middle where there is none. Whoever takes it takes the province. A stand-in (below zero) where the map of zones is not loaded. */
export function mainZone(pid: number): number {
  const list = landZones(pid); if (!list.length) return -1 - pid;
  let m = mains.get(list);
  if (m === undefined) { const c = useWorldStore.getState().provinces.get(pid)?.centroid; m = (c ? centreOf(pid, c)?.id : undefined) ?? [...list].sort((a, b) => b.a - a.a || a.id - b.id)[0].id; if (c) mains.set(list, m); }
  return m;
}
/** The zone it attacks, or undefined. */
export const aimOf = (u: Unit): number | undefined => (u.aim !== undefined && (u.aim < 0 ? -1 - u.aim : zoneProvince(u.aim)) === u.location ? u.aim : undefined);
/** Does it stand on this zone of its province, to defend it? Whoever is on the road stands on the way to the town; whoever attacks the zone does not hold it. */
export const standsOn = (u: Unit, zone: number): boolean => u.strength > 0 && (u.zone ?? mainZone(u.location)) === zone && aimOf(u) !== zone && domainOfType(u.type) === 'land' && isActive(u);
/** The enemy's brigades on a zone. */
export const foesOn = (units: readonly Unit[], nation: string, pid: number, zone: number): Unit[] => units.filter((x) => x.location === pid && x.nation !== nation && standsOn(x, zone) && mapEnemies(x.nation, nation));
/** Where a unit that comes into a province ends up: on the zone it was sent to if nobody holds it and there is room, or beside it, to attack it. On the enemy's ground it goes for the main zone if it was sent nowhere else. */
export function arrive(units: readonly Unit[], u: Unit, pid: number, want: number | undefined, cap: (zone: number) => number): { zone: number | undefined; aim: number | undefined } {
  const theirs = mapEnemies(controllerOf(pid), u.nation), zone = want !== undefined && zoneProvince(want) === pid ? want : theirs ? mainZone(pid) : undefined;
  if (zone === undefined || !drives(u.type) || (theirs && !ROLES[u.type]?.holds)) return { zone: undefined, aim: undefined };
  if (foesOn(units, u.nation, pid, zone).length) return { zone: undefined, aim: zone };
  return { zone: zone >= 0 && units.filter((x) => x.id !== u.id && x.nation === u.nation && x.strength > 0 && x.zone === zone && x.order?.kind !== 'MOVE').length < cap(zone) ? zone : undefined, aim: undefined };
}

/** The province's zones in the order they fill: in peace the biggest first and the town last; in a war the town first, for whoever holds it holds the province. */
function inOrder(pid: number, townFirst: boolean): readonly Zone[] {
  const centre = mainZone(pid), way = townFirst ? -1 : 1;
  return [...landZones(pid)].sort((a, b) => way * (Number(a.id === centre) - Number(b.id === centre)) || b.a - a.a || a.id - b.id);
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
    if (u.location !== o.location || u.zone !== o.zone || u.aim !== o.aim || u.nation !== o.nation || stands(u) !== stands(o)) at.add(u.location).add(o.location);
  }
  return at;
}

/** The units with every standing brigade on a zone with room, or null when nothing had to change. */
export function settleOnZones(units: readonly Unit[], cap: (zone: number) => number, where: ReadonlySet<number> | 'all' = 'all', /** Who is at war: they hold the towns, and keep clear of the enemy's zones. */ war: (nation: string) => boolean = () => false): Unit[] | null {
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
    if (n < cap(u.zone!)) taken.set(key, n + 1); else loose.push(u);
  }
  if (!loose.length) return null;
  // brigades choose first, and the city is theirs to hold: the rest stands there only when nothing else is left
  loose.sort((a, b) => Number(domainOfType(a.type) !== 'land') - Number(domainOfType(b.type) !== 'land'));
  const to = new Map<string, number | undefined>();
  const orders = new Map<string, readonly Zone[]>(), foes = new Map<number, Unit[]>();
  if (loose.some((u) => war(u.nation))) { for (const u of loose) foes.set(u.location, []); for (const u of units) if (u.strength > 0 && domainOfType(u.type) === 'land') foes.get(u.location)?.push(u); }
  for (const u of loose) {
    const fights = war(u.nation), ours = fights && !mapEnemies(controllerOf(u.location), u.nation), k = `${u.location}${ours ? '!' : ''}`;
    let zones = orders.get(k);
    if (!zones) orders.set(k, (zones = inOrder(u.location, ours)));
    const room = (x: Zone) => (taken.get(at(u.nation, x.id)) ?? 0) < cap(x.id), near = fights ? foes.get(u.location)!.filter((x) => mapEnemies(x.nation, u.nation)) : [];
    const z = (near.length ? zones.find((x) => room(x) && !near.some((f) => standsOn(f, x.id))) : undefined) ?? zones.find(room);
    if (z) taken.set(at(u.nation, z.id), (taken.get(at(u.nation, z.id)) ?? 0) + 1);
    if (z?.id !== u.zone) to.set(u.id, z?.id);
  }
  return to.size ? units.map((u) => (to.has(u.id) ? { ...u, zone: to.get(u.id) } : u)) : null;
}
