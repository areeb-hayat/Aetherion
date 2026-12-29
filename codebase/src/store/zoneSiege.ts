/** What stands on a zone has to be beaten down before the ground is taken (docs/SPEC_DOMINATION.md 4.1): troops on an enemy's zone wear down what is built there, turn by turn, and hold the zone once nothing of it is left. The town is another matter (store/townHealth): with it the rest of the province comes over as it stands. */
import { struckBy } from '@/sim/dams';
import { HEALTH } from '@/config/health';
import { ROLES } from '@/config/combat';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { shownKind } from '@/config/buildings';
import { standing } from '@/sim/buildingChannel';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { baseState, hitBase } from '@/store/baseHealth';
import { baseZones } from '@/store/baseZones';
import { developmentsAt, hitBuilding, HIT_WORDS, useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { coBelligerents, controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { mainZone } from '@/store/zonePlace';
import { gameDate } from '@/lib/format';
import { useWorldStore } from '@/store/worldStore';

export interface Standing { id: string; name: string; health: number; base?: InstallationKind }
/** Everything on a zone that has health, the strongest last. */
export function standingOn(pid: number, zone: number): Standing[] {
  const out: Standing[] = developmentsAt(pid).filter((d) => d.zone === zone && !d.gone && d.state !== 'building').map((d) => ({ id: d.id, name: shownKind(d.kind), health: d.health ?? 1 }));
  for (const b of baseZones(pid)) if (b.zone === zone) out.push({ id: `base:${b.kind}`, name: INSTALLATION_LABEL[b.kind], health: baseState(pid, b.kind).health, base: b.kind });
  return out;
}
/** All of it as one figure: 1 whole, 0 bare ground. */
export const zoneHealth = (pid: number, zone: number): number => { const l = standingOn(pid, zone); return l.length ? l.reduce((n, x) => n + x.health, 0) / l.length : 0; };
standing.on = (pid, zone) => zone !== mainZone(pid) && standingOn(pid, zone).length > 0;
standing.mark = () => [useBuildingStore.getState().hurt, useBuildingStore.getState().sites, useUnitStore.getState().infra, useUnitStore.getState().installations];

/** Zones where an enemy stands alone among what is built: whoever does it, and with how much. */
export function besiegedZones(): { pid: number; zone: number; by: string; force: number }[] {
  const on = new Map<number, Unit[]>();
  for (const u of useUnitStore.getState().units) if (u.zone !== undefined && u.strength > 0 && isActive(u) && u.order?.kind !== 'MOVE' && domainOfType(u.type) === 'land') { const l = on.get(u.zone); if (l) l.push(u); else on.set(u.zone, [u]); }
  const out: { pid: number; zone: number; by: string; force: number }[] = [];
  for (const [zone, here] of on) {
    const pid = here[0].location, holder = controllerOf(pid), foes = here.filter((u) => ROLES[u.type]?.holds && mapEnemies(u.nation, holder));
    if (!foes.length || here.some((u) => u.nation === holder || coBelligerents(u.nation, holder)) || !standing.on(pid, zone)) continue;
    out.push({ pid, zone, by: foes[0].nation, force: foes.reduce((n, u) => n + u.strength, 0) });
  }
  return out;
}
/** What stands in a town shares its fate: with every part of its health that goes, one more of its buildings is out of work (docs/SPEC_DOMINATION.md 4.1). */
function wearTowns(h: number): void {
  for (const [key, c] of Object.entries(useUnitStore.getState().contest)) {
    const pid = Number(key), town = mainZone(pid), all = developmentsAt(pid).filter((d) => d.zone === town && !d.gone && d.state !== 'building').sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const d of all.slice(0, Math.floor(Math.max(0, c.p) * (all.length + 1)))) if ((d.health ?? 1) >= HEALTH.stops) hitBuilding(d.id, 'raid', h, 0.6);
  }
}
/** Once a turn. */
export function wearZones(h: number): void {
  wearTowns(h);
  const me = playerActor();
  for (const { pid, zone, by, force } of besiegedZones()) {
    const list = standingOn(pid, zone), loss = HEALTH.troops * Math.min(2, force), holder = controllerOf(pid), done: string[] = [];
    for (const x of list) { const did = x.base ? hitBase(pid, x.base, loss).did : struckBy(by, () => hitBuilding(x.id, 'raid', h, loss)); if (did === 'destroyed') done.push(x.name); }
    if (!done.length || (by !== me && holder !== me)) continue;
    const place = useWorldStore.getState().provinces.get(pid)?.name ?? '', free = !standing.on(pid, zone);
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', severity: 'MEDIUM', headline: `${done[0]} in ${place} ${HIT_WORDS.destroyed}`, detail: `${by === me ? 'Our' : 'Their'} troops beat it down.${free ? ` The zone is ${by === me ? 'ours' : 'theirs'}.` : ''}` });
  }
}
