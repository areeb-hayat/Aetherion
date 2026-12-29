/**
 * WHO HOLDS A ZONE. A province is held whole by whoever has its city; but a brigade that stands alone on an enemy's zone holds that zone, and what the zone gives
 * (its oil, its mine, its factory, its wonder) goes to the country the brigade fights for, for as long as it stands there.
 * At sea a rig is held by whoever's warships lie at it with nobody of the owner's side to stop them.
 */
import { ROLES } from '@/config/combat';
import { OCCUPIED } from '@/config/hardWar';
import { zoneProvince } from '@/config/zones';
import { angryYield, newLandAt } from '@/sim/homeChannel';
import { standing } from '@/sim/buildingChannel';
import { zoneById } from '@/sim/zones';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { coBelligerents, controllerOf, mapEnemies, onTheMap, takesFor, useUnitStore } from '@/store/unitStore';
import { depositsOf } from '@/store/deposits';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

let kept: { stand: readonly unknown[]; units: unknown; control: unknown; wars: unknown; owners: number; zones: Map<number, string>; sea: Map<number, string>; key: string } | null = null;
const NOBODY: ReadonlyMap<number, string> = new Map();

function now() {
  const { units, control } = useUnitStore.getState(), { wars } = useDiplomacyStore.getState(), w = useWorldStore.getState();
  const stand = standing.mark();
  if (kept && kept.stand.every((x, i) => x === stand[i]) && kept.units === units && kept.control === control && kept.wars === wars && kept.owners === w.sovereigntyRev) return kept;
  const on = new Map<number, Unit[]>(), ships = new Map<number, Unit[]>(), push = (m: Map<number, Unit[]>, k: number, u: Unit) => { const l = m.get(k); if (l) l.push(u); else m.set(k, [u]); };
  // only ground where a stranger stands is worth a look
  const strange = new Set<number>(), war = new Map<string, boolean>(), fights = (n: string) => { let v = war.get(n); if (v === undefined) war.set(n, (v = onTheMap(n))); return v; };
  for (const u of units) {
    if (!(u.strength > 0) || !fights(u.nation) || !isActive(u) || u.order?.kind === 'MOVE') continue; // in peace nobody holds what is another's
    const d = domainOfType(u.type);
    if (d === 'naval') { if (w.provinces.get(u.location)?.isSea) push(ships, u.location, u); continue; }
    if (d === 'land' && u.zone !== undefined && ROLES[u.type]?.holds && mapEnemies(u.nation, controllerOf(u.location))) strange.add(u.zone);
  }
  if (strange.size) for (const u of units) if (u.zone !== undefined && strange.has(u.zone) && u.strength > 0 && isActive(u) && u.order?.kind !== 'MOVE' && domainOfType(u.type) === 'land') push(on, u.zone, u);
  const zones = new Map<number, string>();
  for (const [zone, here] of on) {
    if (!zoneById(zone)) continue;
    const holder = controllerOf(zoneProvince(zone));
    // whoever still has a soldier of the holder's side beside him holds nothing yet
    if (here.some((u) => u.nation === holder || coBelligerents(u.nation, holder))) continue;
    // what is built there is beaten down first
    if (standing.on(zoneProvince(zone), zone)) continue;
    const by = new Map<string, number>();
    for (const u of here) if (ROLES[u.type]?.holds && mapEnemies(u.nation, holder)) by.set(u.nation, (by.get(u.nation) ?? 0) + u.strength);
    const best = [...by].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    if (best) zones.set(zone, takesFor(w.provinces.get(zoneProvince(zone))?.nationId ?? '', best[0], holder)); // the oil goes with the ground: to whoever's war it is
  }
  const sea = new Map<number, string>();
  for (const [cell, here] of ships) {
    const owner = w.provinces.get(cell)?.nationId;
    if (!owner || here.some((u) => u.nation === owner || coBelligerents(u.nation, owner))) continue;
    const foe = here.filter((u) => mapEnemies(u.nation, owner)).sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1))[0];
    if (foe) sea.set(cell, takesFor(owner, foe.nation, owner));
  }
  return (kept = { stand, units, control, wars, owners: w.sovereigntyRev, zones, sea, key: `${[...zones].sort((a, b) => a[0] - b[0]).join(';')}|${[...sea].sort((a, b) => a[0] - b[0]).join(';')}` });
}
/** Zones an enemy brigade holds inside a province that is still its holder's. */
export const heldZones = (): ReadonlyMap<number, string> => (useUnitStore.getState().units.length ? now().zones : NOBODY);
/** Waters whose owner has lost them to enemy warships. */
export const heldWaters = (): ReadonlyMap<number, string> => (useUnitStore.getState().units.length ? now().sea : NOBODY);
/** Moves only when a zone or a water changes hands: what is reckoned from who holds what keys on it. */
export const holdKey = (): string => (useUnitStore.getState().units.length ? now().key : '|');
/** Whoever a zone works for today. */
export const zoneHolder = (zone: number): string => heldZones().get(zone) ?? controllerOf(zoneProvince(zone));
/** Whoever earns from what stands in a province (on this zone of it), or in these waters. */
export const earnerOf = (pid: number, zone?: number): string =>
  holdKey() === '|' ? controllerOf(pid) : useWorldStore.getState().provinces.get(pid)?.isSea ? heldWaters().get(pid) ?? controllerOf(pid) : (zone === undefined ? undefined : heldZones().get(zone)) ?? controllerOf(pid);
/** The part of it he gets: the owner all of it, an occupier what the people there let him have. */
export const takenShare = (pid: number, holder: string): number => (useWorldStore.getState().provinces.get(pid)?.nationId === holder ? newLandAt(pid)?.gives ?? 1 : OCCUPIED.yield * angryYield(pid));
/** Has he ground of his own, or taken, with this under it, where it can be dug? `dug` false: whether any of a zone is laid out for it or not (three countries have uranium and no zone of it). */
export function holdsGround(nation: string, res: string, dug = true): boolean {
  const w = useWorldStore.getState().provinces, has = (p: number) => { const x = w.get(p); return !!x && !x.isSea && (x.data.resources?.[res] ?? 0) > 0 && controllerOf(p) === nation && (!dug || depositsOf(p).some((d) => d.res === res)); };
  return provincesOf(nation).some(has) || Object.entries(useUnitStore.getState().control).some(([p, n]) => n === nation && has(Number(p)));
}
