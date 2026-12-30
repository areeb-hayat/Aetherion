/**
 * Pillage (docs/SPEC_DOMINATION.md 5.3): soldiers standing on a zone of the enemy's take what is there, once. Money and goods now; the works stand still until somebody repairs them, people die, our
 * name suffers and the place hates us. The same rules for every army.
 */
import { die, zonePeople } from '@/store/census';
import { PILLAGE } from '@/config/govern';
import type { Bag, StockId } from '@/config/stockpiles';
import { money, gameDate } from '@/lib/format';
import { zoneById, zoneProvince } from '@/sim/zones';
import type { Unit } from '@/sim/units';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiReceive } from '@/store/aiTreasury';
import { developmentsAt, loot, lootWorth } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { groundHurt, strikeGround, zoneGives } from '@/store/groundHurt';
import { useNotificationStore } from '@/store/notificationStore';
import { bumpAnger, useOccupation } from '@/store/occupation';
import { losePrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { addInfamy } from '@/store/statecraft';
import { flowsNow, spendBag, stockOf } from '@/store/stockpiles';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { civiliansKilled } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { mainZone, standsOn } from '@/store/zonePlace';
import { zoneWords } from '@/store/zoneStrike';

export interface Loot { ok: boolean; reason?: string; /** What there is to take, by name. */ what: string[]; town: boolean; money: number; bag: Bag; dead: number; anger: number; infamy: number; prestige: number }
const W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, nm = (n: string) => W().nations.get(n)?.name ?? n;
/** What stands on this zone of ours to take, whoever holds it. */
const worksOn = (pid: number, zone: number) => developmentsAt(pid).filter((d) => d.state === 'intact' && (d.zone ?? mainZone(pid)) === zone);

/** What soldiers of `by` would get out of this zone, and what it would cost everybody. */
export function lootOf(zone: number, by = playerActor() ?? ''): Loot {
  const pid = zoneProvince(zone), p = W().provinces.get(pid), owner = p?.nationId ?? '', town = mainZone(pid) === zone, works = worksOn(pid, zone), P = PILLAGE, bag: Bag = {};
  const add = (id: StockId, n: number) => { const v = Math.round(Math.min(n, stockOf(owner, id)) * 10) / 10; if (v > 0) bag[id] = Math.round(((bag[id] ?? 0) + v) * 10) / 10; };
  let cash = 0, dead = 0;
  for (const d of works) { const v = lootWorth(d.id); cash += v.cost * P.cash; for (const [id, n] of Object.entries(v.bag)) add(id as StockId, n! * P.goods); }
  const g = groundHurt(zone) ? null : zoneGives(pid, zone); if (g) add(g.id, (g.itself + g.works) * P.turns);
  const people = zonePeople(zone);
  if (town) {
    const f = flowsNow().get(owner), gdp = p?.data.economy.gdp ?? 0; cash += (gdp / 52) * P.town.weeks * P.town.cash;
    if (f) { let all = 0; for (const x of W().provinces.values()) if (x.nationId === owner && !x.isSea) all += x.data.economy.gdp; const share = all > 0 ? gdp / all : 0; for (const id of ['FOOD', 'OIL', 'METAL'] as const) add(id, stockOf(owner, id) * share * P.town.stock); }
    dead += Math.min(P.town.most, people * P.town.dead);
  } else dead += works.length || g ? Math.min(people, P.most, P.least + people * P.dead) : 0;
  const what = [...(town ? ['The town'] : []), ...(town ? [] : works.map((d) => d.kind)), ...(g ? ['What the ground gives'] : [])], k = town ? P.town : P;
  const out: Loot = { ok: true, what, town, money: Math.round(cash), bag, dead: Math.round(dead), anger: k.anger, infamy: k.infamy, prestige: k.prestige };
  const no = (reason: string): Loot => ({ ...out, ok: false, reason });
  if (!p || p.isSea || owner === by) return no('It is our own land');
  if (!mapEnemies(owner, by)) return no('We are not at war with them');
  if (!useUnitStore.getState().units.some((u) => soldier(u, by, zone))) return no('Soldiers of ours have to stand on it');
  const last = useOccupation.getState().looted[zone]; if (town && last !== undefined && now() - last < P.town.restTurns * 168) return no('There is nothing left to take');
  if (!town && !works.length && !g) return no(last !== undefined ? 'There is nothing left to take' : 'There is nothing here worth taking');
  return out;
}
const soldier = (u: Unit, by: string, zone: number) => u.nation === by && u.location === zoneProvince(zone) && u.order?.kind !== 'MOVE' && standsOn(u, zone);

export function pillageZone(zone: number, by = playerActor() ?? ''): Loot {
  const l = lootOf(zone, by); if (!l.ok) return l;
  const pid = zoneProvince(zone), owner = W().provinces.get(pid)!.nationId, me = playerActor(), h = now(), minus: Bag = {};
  for (const [k, v] of Object.entries(l.bag)) minus[k as StockId] = -v!;
  spendBag(owner, l.bag, 'Taken by an army on our land'); spendBag(by, minus, 'Pillaged');
  if (by === me) spendTreasury(-l.money, 'seized'); else aiReceive(by, l.money);
  for (const d of worksOn(pid, zone).slice(0, l.town ? PILLAGE.town.works : undefined)) loot(d.id, h);
  if (!l.town && zoneGives(pid, zone)) strikeGround(zone, 'raid', h);
  l.dead = die(pid, l.dead, 'pillage', zone); civiliansKilled(by, owner, l.dead); addInfamy(by, l.infamy); if (by === me) losePrestige(l.prestige, `pillaged ${zoneWords(zoneById(zone)!)}`);
  bumpAnger(pid, by, l.anger); useOccupation.setState((s) => ({ looted: { ...s.looted, [zone]: h } }));
  if (owner === me) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', severity: 'HIGH', headline: `${nm(by)} pillages ${zoneWords(zoneById(zone)!)}`, detail: `${money(l.money)} and what lay in store are gone, and ${l.dead.toLocaleString('en-US')} of our people are dead.`, provinceId: pid } as never);
  return l;
}
/** What an army short of money goes for in a province it holds: the zone that gives most, if soldiers stand on one. */
export function pillageBest(pid: number, by: string): Loot | null {
  if (controllerOf(pid) !== by) return null;
  const zones = new Set(useUnitStore.getState().units.filter((u) => u.nation === by && u.location === pid && u.strength > 0).map((u) => u.zone ?? mainZone(pid)));
  const best = [...zones].map((z) => ({ z, l: lootOf(z, by) })).filter((x) => x.l.ok).sort((a, b) => b.l.money - a.l.money || a.z - b.z)[0];
  return best ? pillageZone(best.z, by) : null;
}
