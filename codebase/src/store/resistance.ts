/**
 * What an occupied people does about it (docs/SPEC_DOMINATION.md 5.4): something is blown up from OCCUPY.sabotageFrom on, and from OCCUPY.revoltFrom on armed people come out on a zone of the province and
 * fight for its town like any other brigade of their country. When the province is free, or the war is over, they go home. Once a turn, after store/occupation.
 */
import { INFRA_TARGETS, repairDays } from '@/config/air';
import { OCCUPY } from '@/config/govern';
import { turnWord } from '@/lib/turnText';
import { gameDate } from '@/lib/format';
import { isKnockedOut } from '@/sim/damageChannel';
import { unit } from '@/sim/people';
import { freshRecord, type Unit } from '@/sim/units';
import { landZones } from '@/sim/zones';
import { developmentsAt, hitBuilding } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { bumpAnger, revoltChance, sabotageChance, useOccupation } from '@/store/occupation';
import { spendBag, stockOf } from '@/store/stockpiles';
import { gunsQuiet, mapEnemies, publishInfra, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { mainZone } from '@/store/zonePlace';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'the province', nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const tell = (severity: 'HIGH' | 'MEDIUM', headline: string, detail: string, h: number, pid: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', severity, headline, detail, provinceId: pid } as never);

/** A band of armed people of `owner` on this zone. */
export function rebelUnit(owner: string, pid: number, zone: number, strength: number, h: number, units: readonly Unit[]): Unit {
  const number = 1 + Math.max(0, ...units.filter((u) => u.nation === owner && u.type === 'INFANTRY').map((u) => u.number));
  return { id: `${owner}:REBEL:${number}@${h}`, nation: owner, type: 'INFANTRY', model: 'INF-05', number, customName: `Resistance of ${place(pid)}`, location: pid, zone, strength, born: h, stoodSince: h, rebel: true, record: freshRecord(h), awards: [] };
}

function blowUp(pid: number, by: string, week: number, h: number): string | null {
  const sites = developmentsAt(pid).filter((d) => d.state === 'intact' && d.code !== null), pick = unit('sabotage-what', pid, week);
  if (pick < 0.4 && !isKnockedOut(pid, 'RAIL')) {
    const infra = { ...useUnitStore.getState().infra, [`${pid}:RAIL`]: { health: 0, until: h + repairDays('RAIL') * 24 } }; useUnitStore.setState({ infra }); publishInfra(infra);
    return `The railway is broken: ${INFRA_TARGETS.RAIL.effect}, for ${turnWord(repairDays('RAIL'))}.`;
  }
  if (pick < 0.65 || !sites.length) { const bag = { AMMO: Math.round(stockOf(by, 'AMMO') * 0.02), OIL: Math.round(stockOf(by, 'OIL') * 0.02) }; if (!bag.AMMO && !bag.OIL) return null; spendBag(by, bag, 'Saboteurs'); return `A depot burns: 2% of the ${by === playerActor() ? 'ammunition and oil we hold' : 'ammunition and oil they hold'} is gone.`; }
  const d = sites[Math.floor(unit('sabotage-site', pid, week) * sites.length)]; hitBuilding(d.id, 'sabotage', h); return `${d.kind} stands still until it is repaired.`;
}

export function resistanceWeek(h: number): void {
  const week = Math.floor(h / 168);
  const land = useOccupation.getState().land, us = playerActor(), { control, units } = useUnitStore.getState(), R = OCCUPY.rebels, fresh: Unit[] = [];
  const over = (u: Unit) => !!u.rebel && (control[u.location] === undefined || control[u.location] === u.nation);
  const home = units.filter(over);
  for (const [k, held] of Object.entries(land).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const pid = Number(k), owner = useWorldStore.getState().provinces.get(pid)?.nationId ?? ''; if (!owner || !mapEnemies(owner, held.by) || gunsQuiet(owner, held.by)) continue;
    if (unit('sabotage', pid, week) < sabotageChance(held.anger)) { const says = blowUp(pid, held.by, week, h); if (says && held.by === us) tell('MEDIUM', `Sabotage in ${place(pid)}`, `${says} Fewer would help them if the place were calmer.`, h, pid); }
    if (units.filter((u) => u.rebel && u.location === pid && u.strength > 0.02).length >= R.most || unit('rebels', pid, week) >= revoltChance(held.anger)) continue;
    const taken = new Set(units.filter((u) => u.location === pid && u.strength > 0).map((u) => u.zone ?? mainZone(pid))), open = landZones(pid).filter((z) => !taken.has(z.id)); if (!open.length) continue;
    const zone = open[Math.floor(unit('rebels-where', pid, week) * open.length)].id;
    fresh.push(rebelUnit(owner, pid, zone, R.strength[0] + (R.strength[1] - R.strength[0]) * ((held.anger - OCCUPY.revoltFrom) / (100 - OCCUPY.revoltFrom)), h, [...units, ...fresh])); bumpAnger(pid, held.by, -R.spent);
    if (held.by === us) tell('HIGH', `Armed rebels in ${place(pid)}`, 'They hold a zone and will go for the town. Send soldiers, or shell them.', h, pid);
    else if (owner === us) tell('HIGH', `Our people rise in ${place(pid)}`, `They have taken up arms against ${nm(held.by)} and take orders from us.`, h, pid);
  }
  if (fresh.length || home.length) { const go = new Set(home.map((u) => u.id)); useUnitStore.setState((s) => ({ units: [...s.units.filter((u) => !go.has(u.id)), ...fresh], rev: s.rev + 1 })); }
}
