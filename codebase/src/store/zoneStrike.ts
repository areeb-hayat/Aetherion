/**
 * Strikes on a zone (docs/SPEC_LIVING_MAP.md 4). Aircraft, missiles and guns are aimed at one zone and everything on it is hit: the units, the building, the base, the road. It happens when it is
 * ordered, once a turn for each striker, and it is final: the same strike has the same result however often a save is loaded. Every country's strikes go through here.
 *   zoneReach     how far a striker reaches, and which zones are in it
 *   planStrike    what it would do, cost and meet on the way: nothing changes
 *   strikeZone    the strike
 */
import { TERRAIN_NAMES } from '@/config/terrain';
import { zonePeople } from '@/store/census';
import { firedAt } from '@/store/warLosses';
import { airRoleOf, craftIn, jobOf } from '@/config/unitJobs';
import type { GameEvent } from '@/types';
import { wellAimed } from '@/store/agentState';
import { AIR, MISSILE, MISSILE_RANGE_KM } from '@/config/air';
import { AIR_WAR, COMPETENCE, WAR_SCORE, type Skill } from '@/config/combatDictionary';
import { MISSILES } from '@/config/armsDictionary';
import { INSTALLATION_LABEL, WORKS_AS, type InstallationKind } from '@/config/installations';
import { NAVAL, GUN_SHIPS } from '@/config/naval';
import { RAID, STRIKE, STRIKES, STRIKER_OF, type Striker, type StrikeRow } from '@/config/strikes';
import { TURN_DAYS, type Bag } from '@/config/stockpiles';
import { ORBAT, UNIT_TYPES } from '@/config/units';
import { specOf } from '@/config/unitSpecs';
import { SORTIES, STOCKS } from '@/config/warfare';
import { DIG } from '@/config/hardWar';
import { COMBAT } from '@/config/combat';
import { meetSalvo } from '@/sim/airFight';
import { classOf } from '@/sim/specFire';
import { digIn, stoodDays } from '@/sim/hold';
import { learn } from '@/sim/competence';
import { roll } from '@/sim/luck';
import { distanceKm } from '@/sim/movement';
import { isSea, portCell } from '@/sim/naval';
import { kmApart as apart, missileOf, reachKm } from '@/sim/reach';
import { groundOf } from '@/sim/terrain';
import { domainOfType, effectiveness, isActive, unitName, type Unit } from '@/sim/units';
import { struckBy } from '@/sim/dams';
import { isLake, isTown as grownTown, landZones, linkZones, zoneById, type Zone, zoneName } from '@/sim/zones';
import { leasesAt } from '@/sim/leaseChannel';
import { oilRefusal } from '@/sim/stockChannel';
import { baseZones } from '@/store/baseZones';
import { HEALTH } from '@/config/health';
import { hitBase } from '@/store/baseHealth';
import { developmentsAt, HIT_WORDS, hitBuilding, nextHit, slotLayout, type HitResult } from '@/store/buildings';
import { BUILDING_BY_CODE, SLOT_KIND, shownKind } from '@/config/buildings';
import { canFly, defenceOver, missileShield, onNeutralGround, raidOver, trained } from '@/store/airWar';
import { flyRaid, missileChance, raidOdds } from '@/sim/airRaid';
import { depositOn } from '@/store/deposits';
import { groundHurt, strikeGround, UNSTRUCK, zoneGives, zoneless } from '@/store/groundHurt';
import { noteStrike } from '@/store/strikeBook';
import { amountOf } from '@/lib/amount';
import { STOCKS as STOCK_ROWS } from '@/config/stockpiles';
import { playerActor } from '@/store/diplomacyStore';
import { score, seenBy } from '@/store/landWar';
import { inView } from '@/store/sight';
import { useNotificationStore } from '@/store/notificationStore';
import { useRoadStore } from '@/store/roadStore';
import { baseSite, loseBaseSite, nextBaseHit } from '@/store/baseHealth';
import { useEconomyStore } from '@/store/economyStore';
import { shelterOf } from '@/store/bunkers';
import { lineOf } from '@/config/levels';
import { hitShield, isShieldCode, rocketsFired, isShieldUnit, shields, shieldUnits, SHIELD_ID } from '@/store/shields';
import { cityShelled } from '@/store/siegeWar';
import { doneFiring, fireSalvo, isSilo, launcherById, loads, salvoOf } from '@/store/silos';
import { useSimStore } from '@/store/simStore';
import { bagShort, spendBag, strikeBag } from '@/store/stockpiles';
import { useStatsStore } from '@/store/statsStore';
import { recordStrike } from '@/store/strikeStore';
import { controllerOf, gunsQuiet, mapEnemies, publishInfra, strikeWhyNot, unitsIn, useUnitStore, QUIET } from '@/store/unitStore';
import { civilianHarm, harmOf, roundsOf, spendStock, useShots } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { mainZone } from '@/store/zonePlace';
import { ZONE_WAR } from '@/config/zoneWar';
import { hurtTown, isTown } from '@/store/townHealth';
import { gameDate } from '@/lib/format';
import type { StrikeKind } from '@/store/strikeStore';

const TURN_H = TURN_DAYS * 24;
const now = () => useSimStore.getState().gameHours;
export const turnAt = (h: number) => Math.floor(h / TURN_H);
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.max(lo, Math.min(hi, v));

/** What kind of striker it is; null: it strikes nothing. A warship at sea shells the coast with its guns, or sends missiles. */
export function strikerOf(u: Unit): Striker | null {
  if (domainOfType(u.type) === 'naval' && u.type !== 'CARRIER') return MISSILE_RANGE_KM[u.type] !== undefined ? 'missile' : GUN_SHIPS.includes(u.type) ? 'guns' : null;
  const k = STRIKER_OF[u.type];
  return k && (k !== 'fighter' || (airRoleOf(u)?.airToGround ?? 0) > 0) ? k : null;
}
export const struckThisTurn = (u: Pick<Unit, 'struckAt'>, h = now()): boolean => u.struckAt !== undefined && turnAt(u.struckAt) === turnAt(h);

/** Why it cannot strike at all today, or null. */
export function strikerWhyNot(u: Unit, sea = false): string | null {
  const k = strikerOf(u);
  if (!k) return 'It carries nothing to strike with';
  if (struckThisTurn(u)) return 'It has struck this turn. It can again next turn';
  if (isSilo(u)) return (u.salvos ?? 0) < 1 ? 'Still reloading' : !u.loaded ? 'It is empty: open it and load missiles' : null;
  if (!isActive(u) || u.strength <= 0) return 'Not ready yet';
  if (u.order?.kind === 'MISSION') return 'It is flying another task. Call it off first';
  if (u.order) return k === 'guns' ? 'Guns cannot fire in the turn they march' : 'Already under orders';
  if (domainOfType(u.type) === 'naval' && k === 'guns' && !isSea(u.location)) return 'It is in port: its guns fire from the sea';
  if (k === 'missile') return (u.salvos ?? MISSILE.stock) < 1 ? 'Out of missiles: the next are being brought up' : sea ? (loads(u).some((x) => x.held > 0 && MISSILES[x.id].ships > 0) ? null : 'We have no missiles that hit ships: a missile factory makes them') : roundsOf(u.nation)[missileOf(u)] <= 0 ? `We have none left: ${MISSILES[missileOf(u)].name.toLowerCase()}s` : null;
  if (k === 'guns') return null;
  if (u.strength < AIR.groundAt) return 'Too few aircraft left to fly';
  const dry = oilRefusal(u.nation);
  if (dry) return dry;
  return canFly(u) ? null : u.carrier ? 'The flight deck is out until the ship is mended' : 'Its base is out of work: repair the base first';
}

/* -- where it reaches ---------------------------------------------------------------------------------------------------------- */

/** Where a striker stands: the middle of its zone, or of its province or sea cell. */
export function placeOf(u: Unit): readonly [number, number] | undefined {
  const z = u.zone === undefined ? undefined : zoneById(u.zone);
  return z && z.p === u.location ? z.c : useWorldStore.getState().provinces.get(u.location)?.centroid;
}
export interface ZoneReach { km: number; has: (z: Zone) => boolean }
export function zoneReach(u: Unit): ZoneReach {
  const at = placeOf(u), k = strikerOf(u), own = u.zone === undefined ? undefined : zoneById(u.zone);
  if (!at || !k) return { km: 0, has: () => false };
  const ship = domainOfType(u.type) === 'naval' && k === 'guns', km = ship ? 0 : k === 'guns' ? Math.max(STRIKE.gunsKm, reachKm(u)) : reachKm(u);
  if (ship) return { km, has: (z) => z.g.includes('coast') && portCell(z.p) === u.location };
  const beside = new Set(k === 'guns' ? own?.nb ?? [] : []);
  return { km, has: (z) => !isLake(z) && (beside.has(z.id) || apart(at, z.c) <= km) };
}

const foesIn = (pid: number, side: string): Unit[] => unitsIn(pid).filter((u) => u.strength > 0 && isActive(u) && mapEnemies(u.nation, side));
const foesOn = (z: Zone, side: string, there = foesIn(z.p, side), bases = there.length ? baseZones(z.p) : []): Unit[] => there.filter((u) => standsOn(u, z, bases));
/** Whether a unit is on this zone: brigades on theirs, aircraft at their air base, ships in the port. */
export function standsOn(u: Unit, z: Zone, bases?: ReturnType<typeof baseZones>): boolean {
  const d = domainOfType(u.type);
  // (brigades on the march stand where the last turn left them, and can be hit there; aircraft and ships under way are not at home)
  if (u.carrier || u.order?.kind === 'SAIL' || (u.order?.kind === 'MOVE' && d !== 'land')) return false;
  if (d === 'naval' || (d === 'air' && u.type !== 'HELICOPTER')) {
    if (u.order?.kind === 'MISSION' && u.order.mission !== 'STRIKE') return false;
    const home = (bases ?? baseZones(z.p)).find((b) => b.kind === (d === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE'));
    return home ? home.zone === z.id : u.zone === z.id;
  }
  return (u.zone ?? mainZone(u.location)) === z.id; // (on the way through a province a brigade is by its main zone, as in a fight)
}
/** Whose the zone is in the eyes of a striker: the enemy that holds it or stands on it; null when there is nothing of an enemy's there. */
export function enemyAt(z: Zone, side: string): string | null {
  const holder = controllerOf(z.p);
  if (mapEnemies(holder, side)) return holder;
  return foesOn(z, side)[0]?.nation ?? leasesAt(z.p).find((l) => l.zone === z.id && mapEnemies(l.owner, side))?.owner ?? null;
}
/** Which of their units in a province a side knows of, by the map's own rule: scouted, or on ground in plain view of us. What the map draws, a strike counts. */
function knows(side: string, pid: number): (u: Unit) => boolean {
  const seen = seenBy(side), plain = !seen || inView(pid, side);
  return (u) => plain || domainOfType(u.type) !== 'land' || seen!.has(u.id);
}
/** Whether anything of theirs is known to be there: a unit we have seen, a base, a building that works. */
export function knownOn(z: Zone, side: string): boolean {
  const on = whatIsOn(z, side, HEALTH.blow);
  return !!on.base || !!on.rising || !!on.site?.next || on.shares.some((x) => x.next) || on.units.some(knows(side, z.p));
}
/** Every zone of a province this striker could be aimed at. */
export function zonesFor(u: Unit, pid: number, r = zoneReach(u)): Zone[] {
  if (!mapEnemies(controllerOf(pid), u.nation) && !useUnitStore.getState().units.some((x) => x.location === pid && mapEnemies(x.nation, u.nation)) && !leasesAt(pid).some((l) => mapEnemies(l.owner, u.nation))) return [];
  return landZones(pid).filter((z) => r.has(z) && enemyAt(z, u.nation) !== null);
}

/* -- what is on a zone ----------------------------------------------------------------------------------------------------------- */

interface Site { id: string; name: string; code: string | null; intact: boolean; /** What a hit would do to it now. */ next: HitResult | null }
/** `shares`: air defence and bunkers that share the zone with the building. */
interface OnZone { units: Unit[]; site?: Site; shares: Site[]; base?: { kind: InstallationKind; nation: string }; /** A base being built there. */ rising?: InstallationKind; road: boolean }
function roadIn(z: Zone): boolean {
  for (const k of Object.keys(useRoadStore.getState().links)) { const [a, b] = k.split('|').map(Number); if ((a === z.p || b === z.p) && linkZones(a, b).includes(z.id)) return true; }
  return false;
}
/** What a building cost, to choose between several on one zone (a town holds more than one). */
const worthOf = (code: string | null) => (code ? BUILDING_BY_CODE.get(code)?.cost ?? 0 : 1e9);
function whatIsOn(z: Zone, side: string, loss: number): OnZone {
  const all = mapEnemies(controllerOf(z.p), side) ? developmentsAt(z.p).filter((x) => x.zone === z.id).map((x) => ({ id: x.id, name: shownKind(x.kind), code: x.code, intact: x.state === 'intact', health: x.health ?? 1, next: nextHit(x, loss) })) : [];
  // the first level of a district's own works is a site like any other while it is being built
  if (mapEnemies(controllerOf(z.p), side)) for (const x of useEconomyStore.getState().projects) if (x.provinceId === z.p && slotLayout(z.p)[SLOT_KIND[x.slotId]] === z.id && !all.some((y) => y.id === `${z.p}:${SLOT_KIND[x.slotId]}`)) all.push({ id: `${z.p}:${SLOT_KIND[x.slotId]}`, name: SLOT_KIND[x.slotId], code: null, intact: false, health: 1, next: 'lost' });
  const shares = all.filter((x) => x.code && lineOf(x.code)), d = all.filter((x) => !shares.includes(x)).sort((a, b) => Number(b.intact) - Number(a.intact) || Number(b.next !== null) - Number(a.next !== null) || worthOf(b.code) - worthOf(a.code))[0];
  const b = baseZones(z.p).find((x) => x.zone === z.id && mapEnemies(x.nation, side));
  return { units: foesOn(z, side), site: d, shares, base: b && { kind: b.kind, nation: b.nation }, rising: (mapEnemies(controllerOf(z.p), side) && baseSite(z.p, z.id)) || undefined, road: roadIn(z) };
}
/** Which way it lies from the town. */
function zoneSide(z: Zone): string {
  const m = zoneById(mainZone(z.p)); if (!m || m.id === z.id) return 'around'; const x = z.c[0] - m.c[0], y = z.c[1] - m.c[1];
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'east of' : 'west of') : y > 0 ? 'north of' : 'south of';
}
/** "Amritsar", "the air base in Amritsar", "Ajnala, Amritsar", "the farmland north of Amritsar". */
export function zoneWords(z: Zone, side?: string): string {
  const name = useWorldStore.getState().provinces.get(z.p)?.name ?? 'there', b = baseZones(z.p).find((x) => x.zone === z.id);
  const here = b || z.n ? [] : developmentsAt(z.p).filter((x) => x.zone === z.id), d = here.find((x) => !x.level) ?? here[0];
  void side;
  const n = zoneName(z); return b ? `the ${INSTALLATION_LABEL[b.kind].toLowerCase()} in ${name}` : d ? `the ${shownKind(d.kind).toLowerCase()} in ${name}` : n ? (n === name ? name : `${n}, ${name}`) : `the ${TERRAIN_NAMES[z.t]?.toLowerCase() ?? 'land'} ${zoneSide(z)} ${name}`;
}

/* -- the sums -------------------------------------------------------------------------------------------------------------------- */

export const airborne = (k: Striker) => k !== 'guns' && k !== 'missile';
/** The gear, training and state of a striker against the plain unit of its kind. */
function qualityOf(u: Unit, h: number): number {
  const own = specOf(u)?.dmg, plain = specOf({ type: u.type })?.dmg, best = (d?: Partial<Record<string, number>>) => Math.max(0, d?.soft ?? 0, d?.armour ?? 0, d?.structure ?? 0);
  const gear = best(own) > 0 && best(plain) > 0 ? best(own) / best(plain) : 1;
  return clamp(gear * (isSilo(u) ? 1 : effectiveness(u) * trained(u, 'airToGround', h)), STRIKE.quality) * Math.min(1, u.strength);
}
/** How well its weapon suits a target: 1 for what it is made for. */
function fitOf(u: Unit, t: Unit): number {
  const d = specOf(u)?.dmg;
  if (!d) return 1;
  const cls = classOf(t, { grounded: true, inPort: true }), top = Math.max(d.soft ?? 0, d.armour ?? 0, 1);
  return cls === 'ship' && (d.ship ?? 0) > 0 ? 1 : clamp((cls === 'ship' ? d.structure ?? 0 : d[cls] ?? 0) / top, [STRIKE.unfit, 1]);
}
/** 0 in the open, 1 dug in or in the city. */
function coverOf(t: Unit, z: Zone, h: number): number {
  const d = domainOfType(t.type);
  if (d === 'air' || d === 'naval') return STRIKE.sheltered;
  return z.g.includes('urban') ? 1 : Math.max(shelterOf(t)?.cover ?? 0, Math.min(1, digIn(stoodDays(t, h), t.posture, groundOf(t.location).scores.building) / DIG.max));
}
export const between = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x;
/** The share a row takes off this unit, at its least (0) or most (1). */
const shareOf = (row: StrikeRow, cover: number, x: number) => between(row.open, x) * (1 - cover) + between(row.dug, x) * cover;

interface Sums { row: Striker; who: Unit[]; escorts: Unit[]; foe: string; z: Zone; on: OnZone; /** Share of the strikers that arrive, 0 to 1. */ through: number; units: { t: Unit; loss: number; cover: number }[] }
/** A strike that hits does at least this much of its full harm to the units there, however few got through. */
export const weightOf = (through: number) => 0.6 + 0.4 * Math.min(1, through);
/** Off each unit when it hits; x: 0 the least, 1 the most, by unit. */
function hits(s: Omit<Sums, 'units'>, h: number, x: (id: string) => number): Sums['units'] {
  const list = [...s.on.units].sort((a, b) => UNIT_TYPES[b.type].weight * b.strength - UNIT_TYPES[a.type].weight * a.strength || (a.id < b.id ? -1 : 1));
  const known = s.who.length ? wellAimed(s.who[0].nation, s.foe) : 1; // our agents have told where everything stands
  return list.map((t, i) => {
    const cover = coverOf(t, s.z, h), shelter = domainOfType(t.type) === 'land' ? 1 - (shelterOf(t)?.saves ?? 0) : 1;
    const left = s.who.reduce((keep, u) => { const row = STRIKES[s.row]; return keep * (1 - Math.min(0.9, shareOf(row, cover, x(t.id)) * (i ? row.others : 1) * qualityOf(u, h) * fitOf(u, t) * weightOf(s.through) * known)); }, 1);
    return { t, loss: (1 - left) * shelter, cover };
  });
}

export interface Meet { id: string; name: string; what: 'fighter' | 'site' | 'ship'; pid: number; zone?: number }
/** What stands in the way of a raid or a salvo, as the plan and the map show it. */
export const meetOf = (u: Unit): Meet => ({ id: u.id, what: u.type === 'FIGHTER' ? 'fighter' : domainOfType(u.type) === 'naval' ? 'ship' : 'site', name: isShieldUnit(u) ? shields(u.nation).find((x) => SHIELD_ID + x.id === u.id)?.name ?? 'Air defence site' : unitName(u), pid: u.location, zone: u.zone });
/** Civilians a strike on this zone kills, by what it does to the target. */
const civiliansAt = (z: Zone, kind: Striker, loss: number): number => Math.min(zonePeople(z.id), harmOf(z.p, kind === 'missile' ? 'missile' : 'air', loss * 0.25 * (grownTown(z) ? STRIKE.people.city : STRIKE.people.land)));
export interface StrikePlan {
  ok: boolean; reason?: string;
  zone: Zone; where: string; foe?: string; strikers: string[]; escorts: string[];
  /** Units we know of on the zone, with what they would lose. */
  units: { id: string; name: string; lo: number; hi: number; dug: boolean }[];
  /** The chance that it hits. A hit knocks out everything that is built there. */
  chance: number;
  /** What is built there and works: all of it is out of work after a hit, until it is repaired. */
  building?: { name: string; next: HitResult }; /** Air defence and bunkers there, hit along with the rest. */ shares?: { name: string; next: HitResult }[]; base?: { name: string; health: number; next: HitResult }; /** A base being built there: a hit ends it. */ rising?: string; /** The raw ground there and what it gives a turn. */ ground?: string; road: boolean;
  /** Aircraft we may lose, of how many; missiles stopped of those fired. */
  /** Civilians who may die, least and most. */ civilians?: [number, number]; /** What rises or shoots on the way, by unit or site. */ meets?: Meet[];
  aircraft?: { lost: number; of: number }; missiles?: { fired: number; stopped: number };
  /** In the way. */
  sites: number; fighters: number; through: number; /** Share of the raid their fighters stop, and share of the rest their sites do. */ stopped?: { fighters: number; sites: number }; bag: Bag; answer: boolean;
}

/** Fighters of ours that could fly with these to a zone: nearest first, one for each striker and at least two. */
export function escortFor(ids: readonly string[], z: Zone): string[] {
  const first = launcherById(ids[0]);
  if (!first || strikerOf(first) === 'fighter') return [];
  return useUnitStore.getState().units.filter((u) => u.type === 'FIGHTER' && u.nation === first.nation && !ids.includes(u.id) && !strikerWhyNot(u) && zoneReach(u).has(z))
    .sort((a, b) => distanceKm(a.location, z.p) - distanceKm(b.location, z.p) || (a.id < b.id ? -1 : 1)).slice(0, Math.max(2, ids.length)).map((u) => u.id);
}
/** The strikers of one kind among `ids` (the first one's), with fighters flying cover for bombers. */
export function party(ids: readonly string[], sea = false): { row: Striker; who: Unit[]; escorts: Unit[] } | string {
  const all = ids.map((id) => launcherById(id)).filter((u): u is Unit => !!u);
  if (!all.length) return 'Nobody to strike with';
  const hard = all.find((u) => { const k = strikerOf(u); return k && k !== 'fighter'; }) ?? all[0], row = strikerOf(hard);
  if (!row) return 'It carries nothing to strike with';
  const same = all.filter((u) => u.nation === hard.nation && strikerOf(u) === row), escorts = airborne(row) && row !== 'fighter' ? all.filter((u) => u.type === 'FIGHTER') : [];
  const why = same.map((u) => strikerWhyNot(u, sea)), fit = same.filter((_, i) => !why[i]);
  return fit.length ? { row, who: fit, escorts: escorts.filter((u) => !strikerWhyNot(u)) } : why[0]!;
}

/** A mixed group strikes one kind after the other: missiles and guns open the way, then the aircraft go, fighters with the bombers if there are any. */
export function waves(ids: readonly string[]): string[][] {
  const by = new Map<Striker, string[]>();
  for (const id of ids) { const u = launcherById(id), k = u && strikerOf(u); if (k) (by.get(k) ?? by.set(k, []).get(k)!).push(id); }
  const bombers = [...by.keys()].find((k) => airborne(k) && k !== 'fighter'), cover = by.get('fighter');
  if (bombers && cover) { by.get(bombers)!.push(...cover); by.delete('fighter'); }
  const out = [...by].sort((a, b) => Number(airborne(a[0])) - Number(airborne(b[0]))).map(([, l]) => l);
  return out.length ? out : [[...ids]];
}

function work(ids: readonly string[], zone: number, h: number): Omit<Sums, 'units' | 'through'> & { fail?: undefined } | { fail: string } {
  const z = zoneById(zone), p = party(ids);
  if (typeof p === 'string') return { fail: p };
  if (!z || isLake(z)) return { fail: 'Nothing there to strike' };
  const side = p.who[0].nation, foe = enemyAt(z, side);
  if (!foe) return { fail: "Nothing of the enemy's there to strike" };
  if (gunsQuiet(controllerOf(z.p), side)) return { fail: QUIET };
  const who = p.who.filter((u) => zoneReach(u).has(z));
  if (!who.length) return { fail: p.row === 'guns' ? 'Out of range of the guns. Move them closer first' : 'Out of range' };
  if (p.row !== 'guns') { const why = strikeWhyNot(who[0], 'STRIKE', z.p, 'AUTO'); if (why) return { fail: why }; }
  void h;
  return { row: p.row, who, escorts: p.escorts.filter((u) => zoneReach(u).has(z)), foe, z, on: whatIsOn(z, side, STRIKES[p.row].wears) };
}
export const priceOf = (who: readonly Unit[]): Bag => { const bag: Bag = {}; for (const u of who) for (const [k, v] of Object.entries(isSilo(u) ? {} : strikeBag(u))) bag[k as keyof Bag] = (bag[k as keyof Bag] ?? 0) + v!; return bag; };
export const everyone = () => [...useUnitStore.getState().units, ...shieldUnits()];
/** Chance that one aircraft or missile of its that gets there hits. */
export const aimOf = (u: Unit, h: number) => RAID.aim[strikerOf(u) ?? 'strike'] * qualityOf({ ...u, strength: 1 }, h);
/** Guns have nobody in their way: a battery's week of shelling hits or it does not. */
const gunChance = (who: readonly Unit[], h: number) => Math.min(RAID.sure, 1 - who.reduce((k, u) => k * (1 - Math.min(0.95, RAID.aim.guns * qualityOf(u, h))), 1));

export function planStrike(ids: readonly string[], zone: number): StrikePlan {
  const h = now(), w = work(ids, zone, h), z = zoneById(zone)!;
  const none = { zone: z, where: z ? zoneWords(z) : 'there', strikers: [], escorts: [], units: [], chance: 0, road: false, sites: 0, fighters: 0, through: 0, bag: {}, answer: false };
  if (w.fail !== undefined) return { ok: false, reason: w.fail, ...none };
  const side = w.who[0].nation, bag = priceOf([...w.who, ...w.escorts]), lack = bagShort(side, bag);
  const units = everyone(), known = knows(side, z.p);
  let through = 1, chance = w.row === 'guns' ? gunChance(w.who, h) : 0, sites = 0, fighters = 0, aircraft: StrikePlan['aircraft'], missiles: StrikePlan['missiles'], stopped: StrikePlan['stopped'], meets: Meet[] = [];
  if (airborne(w.row)) {
    const r = raidOver(units, { side, target: z.p, zone: z.id, strikers: w.who, escorts: w.escorts, aim: (u) => aimOf(u, h) }, w.foe, h), o = raidOdds(r.raid);
    through = o.craft > 0 ? o.arrive / o.craft : 0; chance = o.chance; sites = r.raid.sites.length; fighters = r.met.length; const inWay = new Set(r.raid.sites.map((x) => x.id)); meets = [...r.met, ...[...r.route.map((x) => x.u), ...r.sams].filter((u, i, l) => inWay.has(u.id) && l.findIndex((q) => q.id === u.id) === i)].map(meetOf); stopped = { fighters: o.byFighters, sites: o.bySites };
    aircraft = { lost: [...w.who, ...w.escorts].reduce((n, u) => n + (o.lost.get(u.id) ?? 0), 0), of: [...w.who, ...w.escorts].reduce((n, u) => n + Math.round(u.strength * craftIn(u)), 0) };
  } else if (w.row === 'missile') {
    const type = MISSILES[missileOf(w.who[0])], d = defenceOver(units, w.foe, z.p, 'AUTO', side, z.id), fired = salvoOf(w.who, missileOf(w.who[0]));
    const line = missileShield(w.foe, z.p, d.sams, type, turnAt(h), h);
    let left = fired; for (const x of line) left -= Math.min(left, Math.max(0, Math.floor(x.shots))) * Math.min(1, x.chance) * AIR_WAR.slips.plain;
    const shot = Math.min(fired * MISSILE.interceptCap, fired - left);
    through = fired > 0 ? (fired - shot) / fired : 0; chance = missileChance(fired - shot, aimOf(w.who[0], h)); sites = d.sams.length; meets = d.sams.map(meetOf); missiles = { fired, stopped: Math.round(shot) };
  }
  const s = { ...w, through }, lo = hits(s, h, () => 0), hi = hits(s, h, () => 1), gives = groundOn(z, side);
  return {
    ok: !lack, reason: lack ? `Cannot supply it. ${lack}` : undefined, zone: z, where: zoneWords(z), foe: w.foe, strikers: w.who.map((u) => u.id), escorts: w.escorts.map((u) => u.id),
    units: lo.flatMap((x, i) => (!known(x.t) ? [] : [{ id: x.t.id, name: unitName(x.t), lo: x.loss, hi: hi[i].loss, dug: x.cover > 0.5 }])),
    chance, stopped, building: w.on.site?.next ? { name: w.on.site.name, next: w.on.site.next } : undefined, rising: w.on.rising && INSTALLATION_LABEL[w.on.rising], ground: gives ? `${gives}${zoneless(z.p).length ? ', and part of what else the province grows or digs' : ''}` : undefined,
    shares: w.on.shares.flatMap((x) => (x.next ? [{ name: x.name, next: x.next }] : [])),
    base: w.on.base && { name: INSTALLATION_LABEL[w.on.base.kind], health: useUnitStore.getState().infra[`${z.p}:${WORKS_AS[w.on.base.kind]}`]?.health ?? 1, next: nextBaseHit(z.p, w.on.base.kind, STRIKES[w.row].wears) },
    civilians: [civiliansAt(z, w.row, lo[0]?.loss ?? 0.02), civiliansAt(z, w.row, hi[0]?.loss ?? 0.1)], meets, road: w.on.road, aircraft, missiles, sites, fighters, through, bag, answer: w.row === 'guns' && answering(units, w.who[0], z).length > 0,
  };
}
/** The raw ground of a zone, if it gives its holder something today: "Oil, 12 thousand barrels a turn". */
function groundOn(z: Zone, side: string): string | null {
  if (!mapEnemies(controllerOf(z.p), side) || groundHurt(z.id) || depositOn(z.p, z.id)?.res === UNSTRUCK) return null;
  const g = zoneGives(z.p, z.id); return g && g.itself + g.works > 0 ? `${STOCK_ROWS[g.id].label}, ${amountOf(g.id, g.itself + g.works)} a turn` : null;
}
/** Their guns that could answer ours: within reach of the battery, or next to the zone that is shelled. */
function answering(units: readonly Unit[], gun: Unit, z: Zone): Unit[] {
  return units.filter((u) => u.type === 'ARTILLERY' && u.strength > 0.2 && isActive(u) && u.order?.kind !== 'MOVE' && mapEnemies(u.nation, gun.nation) && !!seenBy(u.nation)?.has(gun.id) && (u.location === z.p || distanceKm(u.location, gun.location) <= STRIKE.gunsKm * 2) && zoneReach(u).has(zoneById(gun.zone ?? -1) ?? z));
}

/* -- the strike ------------------------------------------------------------------------------------------------------------------ */

export const tell = (severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL', headline: string, detail: string, folds?: boolean, struck?: GameEvent['struck']) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity, headline, detail, folds, ...(struck ? { struck, kind: 'strikes', topic: 'army.strikes', about: [playerActor() ?? ''] } : {}) });

/** A unit after a strike it flew, fired, met or suffered: strength, record, training, wear. */
export function afterStrike(u: Unit, o: { loss?: number; /** Aircraft or missiles it brought down. */ credit?: number; ours: boolean; kind: Striker; h: number; floor?: number; skill: Skill }): Unit {
  let v: Unit = { ...u };
  if (o.loss) v.strength = Math.max(o.floor ?? 0, v.strength * (1 - o.loss));
  if (o.credit) v.record = domainOfType(u.type) === 'air' ? { ...v.record, aircraftDowned: v.record.aircraftDowned + o.credit } : { ...v.record, intercepts: v.record.intercepts + o.credit };
  if (o.ours || o.loss) v.record = { ...v.record, engagements: v.record.engagements + 1, lastCombat: o.h };
  if (o.ours) {
    v.struckAt = o.h;
    v = { ...v, ...learn(v, [o.skill], COMPETENCE.perBattleDay * 2, o.h) };
    if (airborne(o.kind)) v.readiness = Math.max(0, (v.readiness ?? 1) - SORTIES.tire * 2);
    if (o.kind === 'missile') v.salvos = Math.max(0, (v.salvos ?? MISSILE.stock) - 1);
  }
  return v;
}

export interface StrikeResult { ok: boolean; reason?: string; says?: string; /** It got there and hit. */ hit?: boolean; /** Share of the first unit there that was lost. */ hurt?: number }
export function strikeZone(ids: readonly string[], zone: number, h = now()): StrikeResult {
  const w = work(ids, zone, h);
  if (w.fail !== undefined) return { ok: false, reason: w.fail };
  const { z, foe, row: kind } = w, side = w.who[0].nation, me = playerActor(), row = STRIKES[kind], pid = z.p, crew = [...w.who, ...w.escorts];
  const bag = priceOf(crew), lack = bagShort(side, bag);
  if (lack) return { ok: false, reason: `Cannot supply it. ${lack}` };
  spendBag(side, bag, 'Strikes and attacks');
  const units = everyone(), where = zoneWords(z), name = useWorldStore.getState().provinces.get(pid)?.name ?? '';
  const seed = `${turnAt(h)}|${side}|${zone}|${w.who.map((u) => u.id).join()}`, dice = (what: string) => roll(`${seed}|${what}`);
  const loss = new Map<string, number>(), add = (id: string, l: number) => { if (l > 0) loss.set(id, 1 - (1 - (loss.get(id) ?? 0)) * (1 - Math.min(1, l))); };
  const downed = new Map<string, number>(), notes: string[] = [];
  let through = 1, hit = false, ourLoss = 0, theirLoss = 0, outcome: 'hit' | 'repelled' | 'intercepted' | 'miss' = 'hit';

  /* what the defences stop */
  if (airborne(kind)) {
    const r = raidOver(units, { side, target: pid, zone: z.id, strikers: w.who, escorts: w.escorts, aim: (u) => aimOf(u, h) }, foe, h, seed), o = flyRaid(r.raid, seed);
    through = o.craft > 0 ? o.arrive / o.craft : 0; hit = o.hit; notes.push(...r.notes);
    const wing = new Map([...crew, ...r.met].map((u) => [u.id, u]));
    for (const [id, n] of o.lost) { const u = wing.get(id); if (u) add(id, n / (u.strength * craftIn(u))); }
    for (const u of w.who) add(u.id, jobOf(u)?.swarm?.spent ?? 0); // what flew into its target does not come home
    // only what was really brought down is written on anybody's record
    const lostOf = (us: readonly Unit[]) => us.reduce((n, u) => n + (o.lost.get(u.id) ?? 0), 0), credited = [...o.by.values()].reduce((n, v) => n + v, 0);
    ourLoss = lostOf(crew); theirLoss = lostOf(r.met);
    for (const [id, n] of o.by) if (credited > 0) downed.set(id, (n / credited) * (ourLoss + theirLoss));
    const used = new Map(o.shots); for (const u of r.met) used.set(u.id, 1); useShots(turnAt(h), used);
    if (o.shots.size) spendStock(foe, 'interceptor', rocketsFired(o.shots.keys()) * STOCKS.perEngagement);
    if (r.met.length && o.byFighters >= 0.15) notes.push(`Their fighters stopped ${Math.round(o.byFighters * 100)}% of the raid.`); if (o.bySites >= 0.1) notes.push(`Air defence on the ground stopped ${Math.round((1 - o.byFighters) * o.bySites * 100)}% of it.`);
    outcome = hit ? 'hit' : through < 0.35 ? 'repelled' : 'miss';
  } else if (kind === 'missile') {
    const id = missileOf(w.who[0]), type = MISSILES[id], d = defenceOver(units, foe, pid, 'AUTO', side, z.id), fired = fireSalvo(w.who, id); firedAt(side, foe, id, fired);
    if (fired <= 0) return { ok: false, reason: `We have none left: ${type.name.toLowerCase()}s` };
    const met = meetSalvo(fired, missileShield(foe, pid, d.sams, type, turnAt(h), h), seed), stopped = Math.min(MISSILE.interceptCap, met.stopped / fired);
    useShots(turnAt(h), met.spent);
    if (met.spent.size) spendStock(foe, 'interceptor', rocketsFired(met.spent.keys()) * STOCKS.perEngagement);
    for (const [sid, n] of met.stoppedBy) downed.set(sid, n);
    through = (1 - stopped) * Math.min(1, fired / (w.who.length * MISSILE.salvo));
    hit = roll(`${seed}|hit`) < missileChance(fired * (1 - stopped), aimOf(w.who[0], h));
    notes.push(`${Math.round(stopped * fired)} of ${fired} missiles stopped.`);
    outcome = hit ? 'hit' : stopped >= 0.5 ? 'intercepted' : 'miss';
  } else { hit = dice('hit') < gunChance(w.who, h); outcome = hit ? 'hit' : 'miss'; }

  /* what it does there */
  const s: Omit<Sums, 'units'> = { ...w, through }, done: string[] = [];
  const hurt = hit ? hits(s, h, (id) => dice(id)) : [];
  for (const x of hurt) add(x.t.id, x.loss);
  let points = 0;
  const site = w.on.site;
  // a hit puts everything that is built there out of work, and the raw ground with it, until it is repaired
  if (hit) {
    for (const x of [site, ...w.on.shares]) { const did = x && struckBy(side, () => hitBuilding(x.id, 'strike', h, row.wears * (x === site ? 1 : 0.6))); if (x && did) { done.push(`${x.name} ${HIT_WORDS[did]}`); if (did !== 'worse') points++; } }
    if (w.on.rising && loseBaseSite(pid)) { done.push(`${INSTALLATION_LABEL[w.on.rising]} ${HIT_WORDS.lost}`); points++; }
    const raw = groundOn(z, side); if (raw && strikeGround(zone, 'strike', h)) { done.push(`${raw.split(',')[0]} ground struck flat (${raw.split(', ')[1]})`); points++; }
  }
  if (w.on.base && hit) {
    const b = hitBase(pid, w.on.base.kind, row.wears), what = INSTALLATION_LABEL[w.on.base.kind];
    done.push(`${what} ${HIT_WORDS[b.did]}`);
    if (b.did !== 'worse') points++;
  }
  if (w.on.road && hit) {
    const infra = { ...useUnitStore.getState().infra }, k = `${pid}:RAIL`, cur = infra[k] ?? { health: 1 }, health = Math.max(0, cur.health - row.wears), out = health <= 0.5 && cur.until === undefined;
    infra[k] = { health, until: out ? h + 14 * 24 : cur.until };
    useUnitStore.setState((st) => ({ infra, rev: st.rev + 1 })); publishInfra(infra);
    if (out) done.push('the road there is cut');
  }
  if (grownTown(z)) cityShelled(pid, h);
  if (hit && isTown(pid, zone) && mapEnemies(side, controllerOf(pid))) { const left = hurtTown(pid, side, (ZONE_WAR.town.strike[kind] ?? 0.1) * weightOf(through), h); done.push(`the town is at ${Math.round(left * 100)}% health`); }
  onNeutralGround(side, pid);
  civilianHarm(side, foe, pid, kind === 'missile' ? 'missile' : 'air', (hurt[0]?.loss ?? (hit ? 0.1 : 0.02)) * 0.25 * (z.g.includes('urban') ? STRIKE.people.city : STRIKE.people.land), z.id);

  /* their guns answer */
  if (kind === 'guns') {
    const back = answering(units, w.who[0], z);
    if (back.length) { const l = between(STRIKE.answer, dice('answer')) * Math.min(2, back.reduce((n, u) => n + u.strength, 0) / Math.max(0.2, w.who.reduce((n, u) => n + u.strength, 0))); for (const u of w.who) add(u.id, l); notes.push('Their guns answered.'); }
    useStatsStore.getState().addMany({ [side]: { shells: w.who.length } });
  }

  /* write it down */
  // nobody runs from aircraft, missiles or shells: they lose strength where they stand, and what is worn to nothing is gone (docs/SPEC_DOMINATION.md 5)
  const words: string[] = [], lost: Unit[] = [];
  for (const { t } of hurt) {
    if ((loss.get(t.id) ?? 0) >= 0.005) words.push(`${unitName(t)} -${Math.max(1, Math.round((loss.get(t.id) ?? 0) * t.strength * 100))}% strength`);
  }
  const mine = new Set(crew.map((u) => u.id));
  for (const x of units) if (isShieldUnit(x) && (loss.get(x.id) ?? 0) > 0) hitShield(x.id.slice(SHIELD_ID.length), loss.get(x.id)!, h);
  doneFiring(w.who, h);
  const next: Unit[] = [];
  for (const u of useUnitStore.getState().units) {
    const l = loss.get(u.id), c = downed.get(u.id), ours = mine.has(u.id);
    if (l === undefined && c === undefined && !ours) { next.push(u); continue; }
    const d = domainOfType(u.type);
    let v = afterStrike(u, { loss: l, credit: c, ours, kind, h, skill: u.type === 'FIGHTER' ? 'airToAir' : 'airToGround' });
    if (!ours && l && d === 'land') v.stoodSince = h; // shelled troops cannot dig
    if (isActive(v) && l && v.strength < (d === 'naval' ? NAVAL.sunkAt : d === 'land' ? COMBAT.wreckAt : 0.05)) { lost.push(u); continue; }
    next.push(v);
  }
  useUnitStore.setState((st) => ({ units: next, rev: st.rev + 1 }));
  score(side, foe, 'strike', points * WAR_SCORE.knockedOut + (theirLoss / ORBAT.squadron) * WAR_SCORE.squadronDowned);
  score(foe, side, 'strike', (ourLoss / ORBAT.squadron) * WAR_SCORE.squadronDowned);
  for (const u of lost) words.push(`${unitName(u)} is destroyed`);

  const result = [...words, ...done], says = outcome === 'repelled' ? 'It was turned back before the target.' : outcome === 'intercepted' ? 'Their air defence stopped it.' : outcome === 'miss' ? 'It missed.' : result.length ? `A hit. ${result.slice(0, 5).join('; ')}.` : 'A hit, but nothing stood there.';
  const air = airborne(kind) ? ` ${ourLoss < 0.5 ? 'No aircraft lost' : `${Math.round(ourLoss)} aircraft lost`}${theirLoss >= 0.5 ? `, ${Math.round(theirLoss)} of theirs shot down` : ''}.` : '';
  const how: StrikeKind = domainOfType(w.who[0].type) === 'naval' && kind === 'guns' ? 'naval' : kind === 'guns' ? 'ground' : kind === 'missile' ? 'missile' : 'air';
  recordStrike({ kind: how, side, against: foe, fromPid: w.who[0].location, targetPid: pid, targetZone: zone, unitType: w.who[0].type, model: w.who[0].model, at: h, outcome,
    losses: { side: ourLoss, against: theirLoss }, note: `${says}` });
  const tail = notes.length ? ` ${notes.join(' ')}` : '';
  const got = { by: side, bases: Number(hit && !!w.on.base), works: hit ? [site, ...w.on.shares].filter((x) => x && done.some((d) => d.startsWith(`${x.name} `))).length : 0, units: words.length };
  if (side === me) tell('MEDIUM', `We struck ${where}`, `${says}${air}${tail}`, false, got);
  else if (foe === me || hurt.some((x) => x.t.nation === me)) tell(points || words.length ? 'HIGH' : 'MEDIUM', `${useWorldStore.getState().nations.get(side)?.name ?? 'The enemy'} struck ${where}`, `${says}${air && Math.round(ourLoss) > 0 ? ` We shot down ${Math.round(ourLoss)} of theirs.` : ''}${tail}`, true, got);
  void COMBAT; void name;
  noteStrike({ side, foe, pid, zone, where, kind: how, with: w.who.map(unitName), at: h, outcome, says, lost: Math.round(ourLoss), downed: Math.round(theirLoss), notes });
  return { ok: true, hit, says: `${says}${air}${tail}`, hurt: hurt[0]?.loss };
}

/* -- where to aim ---------------------------------------------------------------------------------------------------------------- */

/** The zone of a province most worth a strike: what is seen standing there, the base, the building. `aim` narrows it to one kind of thing. */
export function bestZone(u: Unit, pid: number, aim?: 'AIR_DEFENCE' | 'AIRBASE' | 'UNITS', r = zoneReach(u)): Zone | null {
  const known = knows(u.nation, pid), h = now(), row = STRIKES[strikerOf(u) ?? 'strike'], held = mapEnemies(controllerOf(pid), u.nation);
  const works = new Map<number, number>();
  if (held && aim !== 'UNITS') for (const d of developmentsAt(pid)) if (d.zone !== null && d.state !== 'pillaged') works.set(d.zone, Math.max(works.get(d.zone) ?? 0, d.state !== 'intact' ? 0.35 : isShieldCode(d.code ?? '') ? (aim === 'AIR_DEFENCE' ? 5 : 0.6) : lineOf(d.code ?? '') ? 0.2 : 0.5));
  if (aim !== 'UNITS') for (const b of baseZones(pid)) if (mapEnemies(b.nation, u.nation)) works.set(b.zone, (works.get(b.zone) ?? 0) + (b.kind === 'AIR_BASE' ? (aim === 'AIRBASE' ? 5 : 0.9) : 0.6));
  let best: Zone | null = null, top = 0;
  const there = foesIn(pid, u.nation), bases = baseZones(pid);
  for (const z of zonesFor(u, pid, r)) {
    let v = works.get(z.id) ?? 0;
    foesOn(z, u.nation, there, bases).forEach((t, i) => { if (known(t)) v += UNIT_TYPES[t.type].weight * t.strength * shareOf(row, coverOf(t, z, h), 0.5) * (i ? row.others : 1) * fitOf(u, t) * (aim === 'AIR_DEFENCE' && /^SAM/.test(t.type) ? 8 : aim === 'AIRBASE' && domainOfType(t.type) !== 'air' ? 1 : 4); });
    if (v > top || (v === top && best && z.id < best.id)) { top = v; best = z; }
  }
  return best;
}
