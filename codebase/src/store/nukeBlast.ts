/** What a nuclear weapon does where it falls: the zone it is aimed at and those round it, whoever holds them and whichever province or country they are in. Nothing that was built there is left to
 *  repair: it has to be built again, once the ground can be worked. Who may fire, and what the world answers, is store/nuclearStore. */
import { FIRST_USE, NUKE_BLAST, type StrikeKind } from '@/config/nuclear';
import { INSTALLATION_LABEL, WORKS_AS } from '@/config/installations';
import { STRIKE } from '@/config/strikes';
import { isLake, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { strikeTargets } from '@/sim/nuclear';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { baseZones } from '@/store/baseZones';
import { developmentsAt, ruin } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { cityShelled } from '@/store/siegeWar';
import { isSilo, launcherById, siloUnits } from '@/store/silos';
import { controllerOf, mapEnemies, publishInfra, useUnitStore } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { gameDate } from '@/lib/format';
import { shelterOf } from '@/store/bunkers';
import { standsOn, strikerOf, zoneReach } from '@/store/zoneStrike';

const far = (a: Zone, b: Zone) => Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]);
/** The zone and those round it that one blow takes, the nearest first; borders do not matter. */
export function blastZones(kind: StrikeKind, zone: Zone, most: number = NUKE_BLAST[kind].zones): Zone[] {
  return [zone, ...zone.nb.map((id) => zoneById(id)).filter((z): z is Zone => !!z && !isLake(z)).sort((a, b) => far(zone, a) - far(zone, b) || a.id - b.id).slice(0, most - 1)];
}
/** The share of a province's people who live on one of its zones. */
export function peopleShare(z: Zone): number {
  const all = zonesOf(z.p).filter((x) => !isLake(x)), city = all.filter((x) => x.g.includes('urban')).length, inCity = z.g.includes('urban');
  if (!city || city === all.length) return 1 / Math.max(1, all.length);
  return inCity ? STRIKE.people.city / city : (1 - STRIKE.people.city) / (all.length - city);
}
const peopleOf = (z: Zone) => (useWorldStore.getState().provinces.get(z.p)?.data.population ?? 0) * peopleShare(z);
const there = (z: Zone): Unit[] => useUnitStore.getState().units.filter((u) => u.location === z.p && u.strength > 0 && isActive(u) && standsOn(u, z));

export interface BlastPlan { zones: Zone[]; dead: number; provinces: number; units: number; ours: number; buildings: number; bases: string[]; /** Other countries it falls on, that are not our enemies. */ others: string[] }
/** What a blow at a zone would do, for whoever is about to give the order. */
export function blastPlan(by: string, kind: StrikeKind, zone: Zone): BlastPlan {
  const zones = blastZones(kind, zone), us = zones.flatMap(there);
  return {
    zones, dead: Math.round(zones.reduce((n, z, i) => n + peopleOf(z) * NUKE_BLAST[kind].dead[i ? 1 : 0], 0)), provinces: new Set(zones.map((z) => z.p)).size,
    units: us.filter((u) => mapEnemies(u.nation, by)).length, ours: us.filter((u) => u.nation === by).length,
    buildings: zones.reduce((n, z) => n + developmentsAt(z.p).filter((d) => d.zone === z.id).length, 0), bases: zones.flatMap((z) => baseZones(z.p).filter((b) => b.zone === z.id).map((b) => INSTALLATION_LABEL[b.kind])),
    others: [...new Set(zones.map((z) => controllerOf(z.p) ?? '').filter((n) => n && n !== by && !mapEnemies(n, by)))],
  };
}

/** What of ours can carry a warhead: missiles, bombers and strike aircraft, submarines, silos. */
const CARRIERS: readonly Unit['type'][] = ['BALLISTIC', 'CRUISE', 'BOMBER', 'STRIKE'];
export function warheadCarriers(nation: string): Unit[] {
  return [...useUnitStore.getState().units.filter((u) => u.nation === nation && u.strength > 0 && isActive(u) && (CARRIERS.includes(u.type) || (domainOfType(u.type) === 'naval' && strikerOf(u) === 'missile'))),
    ...siloUnits(nation).map((s) => launcherById(s.id)).filter((u): u is Unit => !!u && isSilo(u))];
}
/** Whether something that can carry a warhead reaches a zone. */
export const nukeReaches = (nation: string, zone: Zone, us = warheadCarriers(nation)): boolean => us.some((u) => zoneReach(u).has(zone));

/** Where the weapons of a government that names no zone fall: its army's nearest provinces, or the capital, on the zone where most of the enemy is. */
export function aimsOf(by: string, kind: StrikeKind, victim: string, facing: string): Zone[] {
  return strikeTargets(kind, victim, facing).map((pid) => {
    const zones = zonesOf(pid).filter((z) => !isLake(z)), worth = (z: Zone) => (kind === 'STRATEGIC' ? (z.g.includes('urban') ? 100 : 0) + peopleShare(z) : there(z).filter((u) => mapEnemies(u.nation, by)).reduce((n, u) => n + UNIT_TYPES[u.type].weight * u.strength, 0) + (z.g.includes('urban') ? 0.001 : 0));
    return [...zones].sort((a, b) => worth(b) - worth(a) || a.id - b.id)[0];
  }).filter((z): z is Zone => !!z);
}

/** It falls. Says who died, by province. */
export function applyBlast(by: string, kind: StrikeKind, zones: readonly Zone[], h: number): Map<number, number> {
  const dead = new Map<number, number>(), hurt = new Map<string, number>(), B = NUKE_BLAST[kind], me = playerActor(), lostBases = new Set<string>();
  let infra = { ...useUnitStore.getState().infra };
  zones.forEach((z, i) => {
    dead.set(z.p, (dead.get(z.p) ?? 0) + Math.round(peopleOf(z) * B.dead[i ? 1 : 0]));
    for (const u of there(z)) hurt.set(u.id, Math.max(hurt.get(u.id) ?? 0, B.units[i ? 1 : 0] * (1 - (shelterOf(u)?.saves ?? 0))));
    for (const b of baseZones(z.p)) if (b.zone === z.id) { lostBases.add(`${z.p}:${b.kind}`); delete infra[`${z.p}:${WORKS_AS[b.kind]}`]; }
    infra = { ...infra, [`${z.p}:RAIL`]: { health: 0, until: h + FIRST_USE.roadDays * 24 } };
  });
  // the buildings go before the bases do: a base decides which zone it stands on by what is beside it
  for (const z of zones) for (const d of developmentsAt(z.p)) if (d.zone === z.id) ruin(d.id, h);
  const gone: string[] = [];
  useUnitStore.setState((s) => ({
    infra, rev: s.rev + 1,
    installations: s.installations.filter((x) => !lostBases.has(`${x.province}:${x.kind}`)),
    units: s.units.flatMap((u) => {
      const l = hurt.get(u.id);
      if (!l) return [u];
      const left = u.strength * (1 - l);
      if (left < NUKE_BLAST.nothingLeft) { if (u.nation === me) gone.push(unitName(u)); return []; }
      return [{ ...u, strength: left, order: undefined, stoodSince: h, shaken: domainOfType(u.type) === 'land' ? h + STRIKE.shakenDays * 24 : u.shaken, record: { ...u.record, engagements: u.record.engagements + 1, lastCombat: h } }];
    }),
  }));
  publishInfra(infra);
  for (const z of zones) if (z.g.includes('urban')) cityShelled(z.p, h);
  if (gone.length) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', severity: 'CRITICAL', headline: `${gone.length === 1 ? gone[0] : `${gone.length} of our units`} ${gone.length === 1 ? 'is' : 'are'} gone`, detail: 'Nothing is left of what stood where the bomb fell.' });
  void by;
  return dead;
}
