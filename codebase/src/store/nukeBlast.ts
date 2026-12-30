/** What a nuclear weapon does where it falls: the zone it is aimed at and those round it, whoever holds them and whichever province or country they are in. Nothing that was built there is left to
 *  repair: it has to be built again, once the ground can be worked. Who may fire, and what the world answers, is store/nuclearStore. */
import { FIRST_USE, NUKE_BLAST, type StrikeKind } from '@/config/nuclear';
import { INSTALLATION_LABEL, WORKS_AS } from '@/config/installations';
import { STRIKE } from '@/config/strikes';
import { struckBy } from '@/sim/dams';
import { isLake, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { baseZones } from '@/store/baseZones';
import { developmentsAt, ruin } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { cityShelled } from '@/store/siegeWar';
import { siloUnits } from '@/store/silos';
import { controllerOf, mapEnemies, publishInfra, useUnitStore } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { gameDate } from '@/lib/format';
import { shelterOf } from '@/store/bunkers';
import { standsOn } from '@/store/zoneStrike';

const landRound = (z: Zone): Zone[] => z.nb.map((id) => zoneById(id)).filter((x): x is Zone => !!x && !isLake(x));
/** The zone it falls on, and ring by ring those round it that it takes; borders do not matter. */
export function blastRings(kind: StrikeKind, zone: Zone): Zone[][] {
  const rings = [[zone]], seen = new Set([zone.id]);
  for (let r = 1; r <= NUKE_BLAST[kind].ring; r++) rings.push(rings[r - 1].flatMap(landRound).filter((z) => !seen.has(z.id) && !!seen.add(z.id)));
  return rings;
}
export const blastZones = (kind: StrikeKind, zone: Zone): Zone[] => blastRings(kind, zone).flat();
/** Where the wind carries the ash: eastward, and westward near the equator, a chain of zones beyond the blast. */
export function downwind(kind: StrikeKind, zone: Zone): Zone[] {
  const hit = new Set(blastZones(kind, zone).map((z) => z.id)), dir = Math.abs(zone.c[1]) < 0.45 ? -1 : 1, out: Zone[] = [];
  let at = zone;
  for (let i = 0; i < 40 && out.length < NUKE_BLAST[kind].wind; i++) {
    const next = landRound(at).filter((z) => !out.includes(z) && (z.c[0] - at.c[0]) * dir > 0).sort((a, b) => (b.c[0] - a.c[0]) * dir - Math.abs(b.c[1] - zone.c[1]) + Math.abs(a.c[1] - zone.c[1]) || a.id - b.id)[0];
    if (!next) break;
    at = next; if (!hit.has(next.id)) out.push(next);
  }
  return out;
}
/** The share of a province's people who live on one of its zones. */
export function peopleShare(z: Zone): number {
  const all = zonesOf(z.p).filter((x) => !isLake(x)), city = all.filter((x) => x.g.includes('urban')).length, inCity = z.g.includes('urban');
  if (!city || city === all.length) return 1 / Math.max(1, all.length);
  return inCity ? STRIKE.people.city / city : (1 - STRIKE.people.city) / (all.length - city);
}
const peopleOf = (z: Zone) => (useWorldStore.getState().provinces.get(z.p)?.data.population ?? 0) * peopleShare(z);
const there = (z: Zone): Unit[] => useUnitStore.getState().units.filter((u) => u.location === z.p && u.strength > 0 && isActive(u) && standsOn(u, z));

export interface BlastPlan { zones: Zone[]; /** Poisoned by the wind, not hit. */ wind: Zone[]; /** A town is among them. */ town: boolean; dead: number; provinces: number; units: number; ours: number; buildings: number; bases: string[]; /** Other countries it falls on, that are not our enemies. */ others: string[] }
/** What a blow at a zone would do, for whoever is about to give the order. */
export function blastPlan(by: string, kind: StrikeKind, zone: Zone): BlastPlan {
  const rings = blastRings(kind, zone), zones = rings.flat(), us = zones.flatMap(there), B = NUKE_BLAST[kind];
  return {
    zones, wind: downwind(kind, zone), town: zones.some((z) => z.g.includes('urban')), dead: Math.round(rings.reduce((n, l, r) => n + l.reduce((k, z) => k + peopleOf(z), 0) * B.dead[r], 0)), provinces: new Set(zones.map((z) => z.p)).size,
    units: us.filter((u) => mapEnemies(u.nation, by)).length, ours: us.filter((u) => u.nation === by).length,
    buildings: zones.reduce((n, z) => n + developmentsAt(z.p).filter((d) => d.zone === z.id).length, 0), bases: zones.flatMap((z) => baseZones(z.p).filter((b) => b.zone === z.id).map((b) => INSTALLATION_LABEL[b.kind])),
    others: [...new Set(zones.map((z) => controllerOf(z.p) ?? '').filter((n) => n && n !== by && !mapEnemies(n, by)))],
  };
}

/** What a government that names no zone aims at. An army: the enemy's troops, on our own land before anywhere else. An answer: its silos, its capital, its towns. Only what `reach` lets through. */
export function aimsAt(by: string, victim: string, what: 'army' | 'answer', reach: (z: Zone) => boolean, n = 1): Zone[] {
  const out: Zone[] = [], add = (z: Zone | undefined) => { if (z && !isLake(z) && out.length < n && !out.includes(z) && reach(z)) out.push(z); };
  if (what === 'army') {
    const at = new Map<number, number>();
    for (const u of useUnitStore.getState().units) if (u.nation === victim && u.strength > 0 && isActive(u) && u.zone !== undefined && domainOfType(u.type) === 'land') { const z = zoneById(u.zone); if (z && !isLake(z)) at.set(z.id, (at.get(z.id) ?? 0) + UNIT_TYPES[u.type].weight * u.strength * (useWorldStore.getState().provinces.get(z.p)?.nationId === by ? 1.5 : 1)); }
    for (const [id] of [...at].sort((a, b) => b[1] - a[1] || a[0] - b[0])) add(zoneById(id));
    return out;
  }
  for (const s of siloUnits(victim)) if (s.zone !== undefined) add(zoneById(s.zone));
  const { provinces } = useWorldStore.getState(), cap = capitalProvinceOf(victim);
  const town = (pid: number) => zonesOf(pid).find((z) => z.g.includes('urban'));
  if (cap !== null) add(town(cap));
  for (const p of provincesOf(victim).map((id) => provinces.get(id)!).filter((p) => !p.isSea && controllerOf(p.id) === victim).sort((a, b) => b.data.population - a.data.population || a.id - b.id)) { if (out.length >= n) break; add(town(p.id)); }
  return out;
}

/** It falls. Says who died, by province. */
export function applyBlast(by: string, kind: StrikeKind, rings: readonly (readonly Zone[])[], h: number): Map<number, number> {
  const dead = new Map<number, number>(), hurt = new Map<string, number>(), B = NUKE_BLAST[kind], me = playerActor(), lostBases = new Set<string>();
  const zones = rings.flat(), ringOf = new Map(rings.flatMap((l, r) => l.map((z) => [z.id, r] as const)));
  let infra = { ...useUnitStore.getState().infra };
  zones.forEach((z) => {
    const r = ringOf.get(z.id)!;
    dead.set(z.p, (dead.get(z.p) ?? 0) + Math.round(peopleOf(z) * B.dead[r]));
    for (const u of there(z)) hurt.set(u.id, Math.max(hurt.get(u.id) ?? 0, B.units[r] * (1 - (shelterOf(u)?.saves ?? 0))));
    for (const b of baseZones(z.p)) if (b.zone === z.id) { lostBases.add(`${z.p}:${b.kind}`); delete infra[`${z.p}:${WORKS_AS[b.kind]}`]; }
    infra = { ...infra, [`${z.p}:RAIL`]: { health: 0, until: h + FIRST_USE.roadDays * 24 } };
  });
  // the buildings go before the bases do: a base decides which zone it stands on by what is beside it
  for (const z of zones) for (const d of developmentsAt(z.p)) if (d.zone === z.id) struckBy(by, () => ruin(d.id, h));
  const gone: string[] = [];
  useUnitStore.setState((s) => ({
    infra, rev: s.rev + 1,
    installations: s.installations.filter((x) => !lostBases.has(`${x.province}:${x.kind}`)),
    units: s.units.flatMap((u) => {
      const l = hurt.get(u.id);
      if (!l) return [u];
      const left = u.strength * (1 - l);
      if (left < NUKE_BLAST.nothingLeft) { if (u.nation === me) gone.push(unitName(u)); return []; }
      return [{ ...u, strength: left, order: undefined, stoodSince: h, record: { ...u.record, engagements: u.record.engagements + 1, lastCombat: h } }];
    }),
  }));
  publishInfra(infra);
  for (const z of zones) if (z.g.includes('urban')) cityShelled(z.p, h);
  if (gone.length) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', severity: 'CRITICAL', headline: `${gone.length === 1 ? gone[0] : `${gone.length} of our units`} ${gone.length === 1 ? 'is' : 'are'} gone`, detail: 'Nothing is left of what stood where the bomb fell.' });
  void by;
  return dead;
}
