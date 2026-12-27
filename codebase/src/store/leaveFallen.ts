/** What stood on ground the enemy took and cannot hold it: aircraft fly out to the nearest base of ours, batteries are lifted out after them, ships put to sea, and
 *  what still forms goes to another base. Some of it is lost on the way; with nowhere to go all of it is.
 *  (The owner's save, turn 154: our fighters, launchers and air defence stood at full strength in Lahore, weeks after India took it.) */
import { COMBAT } from '@/config/combat';
import { INSTALLATION_LABEL, RAISED_AT } from '@/config/installations';
import { useWorldStore } from '@/store/worldStore';
import { distanceKm } from '@/sim/movement';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { gameDate } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { berthsFree, controllerOf, leaveBase, mapEnemies, usableBases, useUnitStore } from '@/store/unitStore';

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const LOST: Partial<Record<ReturnType<typeof domainOfType>, number>> = { air: COMBAT.leaves.aircraft, drone: COMBAT.leaves.aircraft, recon: COMBAT.leaves.aircraft, missile: COMBAT.leaves.batteries };
/** Still being raised: it has nothing to fly or drive yet, so its people and arms go to another base at once. */
function moveCamp(u: Unit): Unit | null {
  const kind = RAISED_AT[domainOfType(u.type)], to = usableBases(u.nation, kind).filter((i) => i.province !== u.location && !mapEnemies(controllerOf(i.province), u.nation) && (kind === 'ACADEMY' || berthsFree(i, u.nation) > 0)).sort((a, b) => distanceKm(u.location, a.province) - distanceKm(u.location, b.province) || a.province - b.province)[0];
  return to ? { ...u, location: to.province, zone: undefined } : null;
}
export function leaveFallen(h: number): void {
  const S = useUnitStore, me = playerActor() ?? '', told = new Map<number, { out: Unit[]; to: Set<string>; lost: Unit[] }>(), control = S.getState().control;
  const caught = S.getState().units.filter((u) => control[u.location] !== undefined && !u.carrier && (!isActive(u) || (domainOfType(u.type) !== 'land' && u.strength > 0)) && u.order?.kind !== 'TRANSFER' && u.order?.kind !== 'LANDING' && mapEnemies(controllerOf(u.location), u.nation));
  for (const u of caught) {
    const next = isActive(u) ? leaveBase({ ...u, order: undefined }, true) : moveCamp(u), part = isActive(u) ? LOST[domainOfType(u.type)] ?? 0 : 0;
    // one at a time: the next one sees which places are taken
    S.setState((s) => ({ units: next ? s.units.map((x) => (x.id === u.id ? { ...next, zone: undefined, strength: next.strength * (1 - part) } : x)) : s.units.filter((x) => x.id !== u.id), rev: s.rev + 1 }));
    if (u.nation !== me) continue;
    const t = told.get(u.location) ?? { out: [], to: new Set<string>(), lost: [] };
    if (next) { t.out.push(u); t.to.add(provinceName(next.order?.kind === 'TRANSFER' ? next.order.dest : next.location)); } else t.lost.push(u);
    told.set(u.location, t);
  }
  for (const [pid, t] of told) {
    const names = (l: Unit[]) => (l.length <= 3 ? l.map(unitName).join(', ') : `${l.slice(0, 2).map(unitName).join(', ')} and ${l.length - 2} more`), places = [...t.to];
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', severity: t.lost.length ? 'CRITICAL' : 'HIGH', headline: t.lost.length ? `${t.lost.length} of our units ${t.lost.length === 1 ? 'is' : 'are'} lost with ${provinceName(pid)}` : `Our aircraft and batteries leave ${provinceName(pid)}`,
      detail: [t.lost.length ? `Lost: ${names(t.lost)}. No ${INSTALLATION_LABEL[RAISED_AT[domainOfType(t.lost[0].type)]].toLowerCase()} of ours was in reach.` : '', t.out.length ? `Out in time: ${names(t.out)}, to ${places.length <= 3 ? places.join(', ') : `${places.slice(0, 2).join(', ')} and ${places.length - 2} more places`}. Some of it was left behind.` : ''].filter(Boolean).join(' ') });
  }
}
