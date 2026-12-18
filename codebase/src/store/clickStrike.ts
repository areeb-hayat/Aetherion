/**
 * Strikes by click. Pick a squadron, a drone, a missile battery (or a ship that fires missiles): the map shows how far it reaches
 * (features/map/RangeRings). Click a province inside the ring that holds the enemy, or enemy units, and the strike is ordered:
 * no target menu. It hits whatever stands there, each target on its own account (a unit loses strength, a development is
 * damaged; damage is not shared between them) and every strike reports back (store/airWar). A click anywhere else is the old
 * click: it selects that province.
 */
import { useUnitStore, mapEnemies, controllerOf } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore, setMapClickHook } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { playerActor } from '@/store/diplomacyStore';
import { reach } from '@/store/reach';
import { forecastStrike } from '@/store/airWar';
import { distanceKm } from '@/sim/movement';
import { unitName } from '@/sim/units';
import { AIR_ROLE, MISSILE_RANGE_KM, RADIUS_KM } from '@/config/air';
import { gameDate } from '@/lib/format';
import { portCell } from '@/sim/naval';
import { GUN_SHIPS } from '@/config/naval';

const say = (severity: 'INFO' | 'HIGH', headline: string, detail?: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity, headline, detail });

/** Can this unit strike a province by click at all? */
export const strikesByClick = (type: string): boolean =>
  (RADIUS_KM[type as keyof typeof RADIUS_KM] !== undefined && !!AIR_ROLE[type as keyof typeof AIR_ROLE]?.airToGround) || MISSILE_RANGE_KM[type as keyof typeof MISSILE_RANGE_KM] !== undefined;

/** A gun ship at sea shells the enemy coast beside it by click. */
export const shellsByClick = (type: string): boolean => GUN_SHIPS.includes(type);

export function clickStrike(unitId: string, pid: number): { handled: boolean; ok?: boolean; reason?: string } {
  const me = playerActor();
  const store = useUnitStore.getState();
  const u = store.units.find((x) => x.id === unitId);
  if (!u || u.nation !== me) return { handled: false };
  const shore = useWorldStore.getState().provinces.get(pid);
  if (shellsByClick(u.type) && shore && !shore.isSea && portCell(pid) === u.location
    && (mapEnemies(controllerOf(pid), me) || store.units.some((x) => x.location === pid && mapEnemies(x.nation, me)))) {
    const r = store.fire(unitId, pid);
    if (!r.ok) { say('HIGH', `${unitName(u)} cannot shell ${shore.name}`, r.reason); return { handled: true, ok: false, reason: r.reason }; }
    say('INFO', `${unitName(u)} shells ${shore.name}`, 'Its guns open on the coast: units there lose strength and developments are damaged, each on its own; a report follows each day it fires.');
    return { handled: true, ok: true };
  }
  if (!strikesByClick(u.type)) return { handled: false };
  const r = reach(unitId);
  const p = useWorldStore.getState().provinces.get(pid);
  if (!r || !p) return { handled: false };
  const inRange = p.isSea ? distanceKm(u.location, pid) <= r.extendedKm : r.provinces.includes(pid);
  const foe = mapEnemies(controllerOf(pid), me) || store.units.some((x) => x.location === pid && mapEnemies(x.nation, me));
  if (!inRange || !foe) return { handled: false };
  const strike = p.isSea ? 'SHIPS' : 'AUTO';
  const res = store.fly(unitId, 'STRIKE', pid, strike);
  if (!res.ok) { say('HIGH', `${unitName(u)} cannot strike ${p.name}`, res.reason); return { handled: true, ok: false, reason: res.reason }; }
  const f = forecastStrike([unitId], [], pid, strike);
  say('INFO', `${unitName(u)} ordered on ${p.name}`, f
    ? `Expect about ${Math.round(f.targetLoss * 100)}% of what stands there hit (${f.targets} unit${f.targets === 1 ? '' : 's'} in view, developments separately) and ${f.lostAircraft.toFixed(1)} aircraft lost to ${f.interceptors + f.sams} defences. The result is reported when it is flown.`
    : 'The result is reported when it is flown.');
  return { handled: true, ok: true };
}

// a click on the map while one of these is picked strikes; anything else falls through to selecting the province
setMapClickHook((pid) => { const sel = useUnitMarkerStore.getState().selectedUnit; return sel ? clickStrike(sel, pid).handled : false; });
void useUIStore;
