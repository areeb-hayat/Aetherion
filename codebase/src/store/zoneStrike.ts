/**
 * Strikes on a zone (docs/SPEC_LIVING_MAP.md 4). Aircraft, missiles and guns are aimed at one zone and everything on it is hit: the units, the building, the base, the road. It happens when it is
 * ordered, once a turn for each striker, and it is final: the same strike has the same result however often a save is loaded. Every country's strikes go through here.
 *   zoneReach     how far a striker reaches, and which zones are in it
 *   planStrike    what it would do, cost and meet on the way: nothing changes
 *   strikeZone    the strike
 */
import { AIR, AIR_ROLE, MISSILE, MISSILE_RANGE_KM } from '@/config/air';
import { AIR_WAR, COMPETENCE, WAR_SCORE } from '@/config/combatDictionary';
import { MISSILES } from '@/config/armsDictionary';
import { roundAt } from '@/map/data/sphere';
import { INSTALLATION_LABEL, WORKS_AS, type InstallationKind } from '@/config/installations';
import { NAVAL, GUN_SHIPS } from '@/config/naval';
import { STRIKE, STRIKES, STRIKER_OF, type Striker, type StrikeRow } from '@/config/strikes';
import { TURN_DAYS, type Bag } from '@/config/stockpiles';
import { KM_PER_UNIT, ORBAT, UNIT_TYPES } from '@/config/units';
import { specOf } from '@/config/unitSpecs';
import { SORTIES, STOCKS } from '@/config/warfare';
import { DIG } from '@/config/hardWar';
import { COMBAT, ROLES } from '@/config/combat';
import { meetSalvo } from '@/sim/airFight';
import { classOf } from '@/sim/specFire';
import { digIn, stoodDays } from '@/sim/hold';
import { learn } from '@/sim/competence';
import { roll } from '@/sim/luck';
import { distanceKm } from '@/sim/movement';
import { isSea, portCell } from '@/sim/naval';
import { missileOf, reachKm } from '@/sim/reach';
import { groundOf } from '@/sim/terrain';
import { domainOfType, effectiveness, isActive, unitName, type Unit } from '@/sim/units';
import { isLake, landZones, linkZones, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { leasesAt } from '@/sim/leaseChannel';
import { neighbours } from '@/sim/graph';
import { oilRefusal } from '@/sim/stockChannel';
import { baseZones } from '@/store/baseZones';
import { hitBase } from '@/store/baseHealth';
import { ruin, developmentsAt, pillageAt } from '@/store/buildings';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { canFly, defenceOver, missileShield, onNeutralGround, resolve, trained } from '@/store/airWar';
import { playerActor } from '@/store/diplomacyStore';
import { score, seenBy } from '@/store/landWar';
import { inView } from '@/store/sight';
import { useNotificationStore } from '@/store/notificationStore';
import { useRoadStore } from '@/store/roadStore';
import { shelterOf } from '@/store/bunkers';
import { BUNKER, lineOf } from '@/config/levels';
import { hitShield, isShieldCode, isShieldUnit, shieldUnits, SHIELD_ID } from '@/store/shields';
import { cityShelled } from '@/store/siegeWar';
import { doneFiring, isSilo, launcherById } from '@/store/silos';
import { useSimStore } from '@/store/simStore';
import { bagShort, spendBag, strikeBag } from '@/store/stockpiles';
import { useStatsStore } from '@/store/statsStore';
import { recordStrike } from '@/store/strikeStore';
import { controllerOf, gunsQuiet, mapEnemies, onZone, publishInfra, strikeWhyNot, useUnitStore, QUIET } from '@/store/unitStore';
import { civilianHarm, roundsOf, spendStock, useShots } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { ZONE_CAP } from '@/config/combatDictionary';
import { gameDate } from '@/lib/format';
import type { StrikeKind } from '@/store/strikeStore';

const TURN_H = TURN_DAYS * 24;
const now = () => useSimStore.getState().gameHours;
const turnAt = (h: number) => Math.floor(h / TURN_H);
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.max(lo, Math.min(hi, v));

/** What kind of striker it is; null: it strikes nothing. A warship at sea shells the coast with its guns, or sends missiles. */
export function strikerOf(u: Unit): Striker | null {
  if (domainOfType(u.type) === 'naval' && u.type !== 'CARRIER') return MISSILE_RANGE_KM[u.type] !== undefined ? 'missile' : GUN_SHIPS.includes(u.type) ? 'guns' : null;
  const k = STRIKER_OF[u.type];
  return k && (k !== 'fighter' || AIR_ROLE.FIGHTER) ? k : null;
}
export const struckThisTurn = (u: Pick<Unit, 'struckAt'>, h = now()): boolean => u.struckAt !== undefined && turnAt(u.struckAt) === turnAt(h);

/** Why it cannot strike at all today, or null. */
export function strikerWhyNot(u: Unit): string | null {
  const k = strikerOf(u);
  if (!k) return 'It carries nothing to strike with';
  if (struckThisTurn(u)) return 'It has struck this turn. It can again next turn';
  if (isSilo(u)) return (u.salvos ?? 0) < 1 ? 'Still reloading' : null;
  if (!isActive(u) || u.strength <= 0) return 'Not ready yet';
  if (u.order?.kind === 'MISSION') return 'It is flying another task. Call it off first';
  if (u.order) return k === 'guns' ? 'Guns cannot fire in the turn they march' : 'Already under orders';
  if (domainOfType(u.type) === 'naval') { if (!isSea(u.location)) return 'It is in port: it strikes from the sea'; }
  if (k === 'missile') return (u.salvos ?? MISSILE.stock) < 1 ? 'Out of missiles: the next are being brought up' : roundsOf(u.nation)[missileOf(u)] <= 0 ? `We have none left: ${MISSILES[missileOf(u)].name.toLowerCase()}s` : null;
  if (k === 'guns') return null;
  if (u.strength < AIR.groundAt) return 'Too few aircraft left to fly';
  const dry = oilRefusal(u.nation);
  if (dry) return dry;
  return canFly(u) ? null : u.carrier ? 'The flight deck is out until the ship is mended' : 'Its base is out of work: repair the base first';
}

/* -- where it reaches ---------------------------------------------------------------------------------------------------------- */

/** Where a striker stands: the middle of its zone, or of its province or sea cell. */
function placeOf(u: Unit): readonly [number, number] | undefined {
  const z = u.zone === undefined ? undefined : zoneById(u.zone);
  return z && z.p === u.location ? z.c : useWorldStore.getState().provinces.get(u.location)?.centroid;
}
const apart = (a: readonly [number, number], b: readonly [number, number]) => { const dx = Math.abs(a[0] - b[0]); return Math.hypot(Math.min(dx, Math.abs(roundAt((a[1] + b[1]) / 2) - dx)), a[1] - b[1]) * KM_PER_UNIT; };
export interface ZoneReach { km: number; has: (z: Zone) => boolean }
export function zoneReach(u: Unit): ZoneReach {
  const at = placeOf(u), k = strikerOf(u), own = u.zone === undefined ? undefined : zoneById(u.zone);
  if (!at || !k) return { km: 0, has: () => false };
  const ship = domainOfType(u.type) === 'naval' && k === 'guns', km = ship ? 0 : k === 'guns' ? Math.max(STRIKE.gunsKm, reachKm([], u)) : reachKm(useUnitStore.getState().units, u);
  if (ship) return { km, has: (z) => z.g.includes('coast') && portCell(z.p) === u.location };
  const beside = new Set(k === 'guns' ? own?.nb ?? [] : []);
  return { km, has: (z) => !isLake(z) && (beside.has(z.id) || apart(at, z.c) <= km) };
}

const foesIn = (pid: number, side: string): Unit[] => useUnitStore.getState().units.filter((u) => u.location === pid && u.strength > 0 && isActive(u) && mapEnemies(u.nation, side));
const foesOn = (z: Zone, side: string, there = foesIn(z.p, side)): Unit[] => there.filter((u) => standsOn(u, z));
/** Whether a unit is on this zone: brigades on theirs, aircraft at their air base, ships in the port. */
export function standsOn(u: Unit, z: Zone): boolean {
  const d = domainOfType(u.type);
  if (u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL' || u.carrier) return false;
  if (d === 'naval' || (d === 'air' && u.type !== 'HELICOPTER')) {
    if (u.order?.kind === 'MISSION' && u.order.mission !== 'STRIKE') return false;
    const home = baseZones(z.p).find((b) => b.kind === (d === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE'));
    return home ? home.zone === z.id : u.zone === z.id;
  }
  return u.zone === z.id;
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
  const on = whatIsOn(z, side);
  return !!on.base || !!on.site?.intact || on.shares.some((x) => x.intact) || on.units.some(knows(side, z.p));
}
/** Every zone of a province this striker could be aimed at. */
export function zonesFor(u: Unit, pid: number, r = zoneReach(u)): Zone[] {
  if (!mapEnemies(controllerOf(pid), u.nation) && !useUnitStore.getState().units.some((x) => x.location === pid && mapEnemies(x.nation, u.nation)) && !leasesAt(pid).some((l) => mapEnemies(l.owner, u.nation))) return [];
  return landZones(pid).filter((z) => r.has(z) && enemyAt(z, u.nation) !== null);
}

/* -- what is on a zone ----------------------------------------------------------------------------------------------------------- */

interface Site { id: string; name: string; code: string | null; intact: boolean }
/** `shares`: air defence and bunkers that share the zone with the building. */
interface OnZone { units: Unit[]; site?: Site; shares: Site[]; base?: { kind: InstallationKind; nation: string }; road: boolean }
function roadIn(z: Zone): boolean {
  for (const k of Object.keys(useRoadStore.getState().links)) { const [a, b] = k.split('|').map(Number); if ((a === z.p || b === z.p) && linkZones(a, b).includes(z.id)) return true; }
  return false;
}
/** What a building cost, to choose between several on one zone (a town holds more than one). */
const worthOf = (code: string | null) => (code ? BUILDING_BY_CODE.get(code)?.cost ?? 0 : 1e9);
function whatIsOn(z: Zone, side: string): OnZone {
  const all = mapEnemies(controllerOf(z.p), side) ? developmentsAt(z.p).filter((x) => x.zone === z.id && x.state !== 'building').map((x) => ({ id: x.id, name: x.kind, code: x.code, intact: x.state === 'intact' })) : [];
  const shares = all.filter((x) => x.code && lineOf(x.code)), d = all.filter((x) => !shares.includes(x)).sort((a, b) => Number(b.intact) - Number(a.intact) || worthOf(b.code) - worthOf(a.code))[0];
  const b = baseZones(z.p).find((x) => x.zone === z.id && mapEnemies(x.nation, side));
  return { units: foesOn(z, side), site: d, shares, base: b && { kind: b.kind, nation: b.nation }, road: roadIn(z) };
}
/** "Amritsar", "the air base in Amritsar", "zone 3 of Amritsar". */
export function zoneWords(z: Zone, side?: string): string {
  const name = useWorldStore.getState().provinces.get(z.p)?.name ?? 'there', b = baseZones(z.p).find((x) => x.zone === z.id);
  const here = b || z.n ? [] : developmentsAt(z.p).filter((x) => x.zone === z.id), d = here.find((x) => !x.level) ?? here[0];
  void side;
  return b ? `the ${INSTALLATION_LABEL[b.kind].toLowerCase()} in ${name}` : d ? `the ${d.kind.toLowerCase()} in ${name}` : z.n ? (z.n === name ? name : `${z.n}, ${name}`) : `zone ${zonesOf(z.p).findIndex((x) => x.id === z.id) + 1} of ${name}`;
}

/* -- the sums -------------------------------------------------------------------------------------------------------------------- */

const airborne = (k: Striker) => k !== 'guns' && k !== 'missile';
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
const between = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x;
/** The share a row takes off this unit, at its least (0) or most (1). */
const shareOf = (row: StrikeRow, cover: number, x: number) => between(row.open, x) * (1 - cover) + between(row.dug, x) * cover;

interface Sums { row: Striker; who: Unit[]; escorts: Unit[]; foe: string; z: Zone; on: OnZone; /** What gets past the defences, 0 to 1. */ through: number; push: number; units: { t: Unit; loss: number; cover: number }[] }
/** Off each unit when `through` of it arrives; x: 0 the least, 1 the most, by unit. */
function hits(s: Omit<Sums, 'units'>, h: number, x: (id: string) => number): Sums['units'] {
  const list = [...s.on.units].sort((a, b) => UNIT_TYPES[b.type].weight * b.strength - UNIT_TYPES[a.type].weight * a.strength || (a.id < b.id ? -1 : 1));
  return list.map((t, i) => {
    const cover = coverOf(t, s.z, h), shelter = domainOfType(t.type) === 'land' ? 1 - (shelterOf(t)?.saves ?? 0) : 1;
    const left = s.who.reduce((keep, u) => { const row = STRIKES[s.row]; return keep * (1 - Math.min(0.9, shareOf(row, cover, x(t.id)) * (i ? row.others : 1) * qualityOf(u, h) * fitOf(u, t) * s.through)); }, 1);
    return { t, loss: (1 - left) * shelter, cover };
  });
}

export interface StrikePlan {
  ok: boolean; reason?: string;
  zone: Zone; where: string; foe?: string; strikers: string[]; escorts: string[];
  /** Units we know of on the zone, with what they would lose. */
  units: { id: string; name: string; lo: number; hi: number; dug: boolean }[];
  /** Units there that we have not seen: said as a guess, never counted. */
  building?: { name: string; out: number; gone: number }; /** Air defence and bunkers there, hit along with the rest. */ shares?: string[]; base?: { name: string; lo: number; hi: number; health: number }; road: boolean;
  /** Aircraft we may lose, of how many; missiles stopped of those fired. */
  aircraft?: { lost: number; of: number }; missiles?: { fired: number; stopped: number };
  /** In the way. */
  sites: number; fighters: number; through: number; /** It would lose too many and go home before the week is out. */ early?: boolean; bag: Bag; answer: boolean;
}

/** Fighters of ours that could fly with these to a zone: nearest first, one for each striker and at least two. */
export function escortFor(ids: readonly string[], z: Zone): string[] {
  const first = launcherById(ids[0]);
  if (!first || strikerOf(first) === 'fighter') return [];
  return useUnitStore.getState().units.filter((u) => u.type === 'FIGHTER' && u.nation === first.nation && !ids.includes(u.id) && !strikerWhyNot(u) && zoneReach(u).has(z))
    .sort((a, b) => distanceKm(a.location, z.p) - distanceKm(b.location, z.p) || (a.id < b.id ? -1 : 1)).slice(0, Math.max(2, ids.length)).map((u) => u.id);
}
/** The strikers of one kind among `ids` (the first one's), with fighters flying cover for bombers. */
function party(ids: readonly string[]): { row: Striker; who: Unit[]; escorts: Unit[] } | string {
  const all = ids.map((id) => launcherById(id)).filter((u): u is Unit => !!u);
  if (!all.length) return 'Nobody to strike with';
  const hard = all.find((u) => { const k = strikerOf(u); return k && k !== 'fighter'; }) ?? all[0], row = strikerOf(hard);
  if (!row) return 'It carries nothing to strike with';
  const same = all.filter((u) => u.nation === hard.nation && strikerOf(u) === row), escorts = airborne(row) && row !== 'fighter' ? all.filter((u) => u.type === 'FIGHTER') : [];
  const why = same.map((u) => strikerWhyNot(u)), fit = same.filter((_, i) => !why[i]);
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
  return { row: p.row, who, escorts: p.escorts.filter((u) => zoneReach(u).has(z)), foe, z, on: whatIsOn(z, side), push: who.length };
}
const priceOf = (who: readonly Unit[]): Bag => { const bag: Bag = {}; for (const u of who) for (const [k, v] of Object.entries(isSilo(u) ? {} : strikeBag(u))) bag[k as keyof Bag] = (bag[k as keyof Bag] ?? 0) + v!; return bag; };
const everyone = () => [...useUnitStore.getState().units, ...shieldUnits()];
/** How many days of the week the strikers keep flying, at what they lose a day: they go home once too many are gone. */
const daysFlown = (day: number) => (day <= 0 ? STRIKE.days : Math.min(STRIKE.days, Math.log(1 - STRIKE.breaksOff) / Math.log(1 - Math.min(0.99, day))));
/** The part that is lost over so many days' flying. */
const weekly = (day: number, days: number) => 1 - (1 - Math.min(0.99, day)) ** days;
/** The worst day's loss among the strikers. */
const worstOf = (who: readonly Unit[], losses: ReadonlyMap<string, number>) => Math.max(0, ...who.map((u) => losses.get(u.id) ?? 0));

export function planStrike(ids: readonly string[], zone: number): StrikePlan {
  const h = now(), w = work(ids, zone, h), z = zoneById(zone)!;
  const none = { zone: z, where: z ? zoneWords(z) : 'there', strikers: [], escorts: [], units: [], road: false, sites: 0, fighters: 0, through: 0, bag: {}, answer: false };
  if (w.fail !== undefined) return { ok: false, reason: w.fail, ...none };
  const side = w.who[0].nation, bag = priceOf([...w.who, ...w.escorts]), lack = bagShort(side, bag);
  const units = everyone(), known = knows(side, z.p);
  let through = 1, early = false, sites = 0, fighters = 0, aircraft: StrikePlan['aircraft'], missiles: StrikePlan['missiles'];
  if (airborne(w.row)) {
    const r = resolve(units, { side, target: z.p, strike: 'AUTO', strikers: w.who, escorts: w.escorts }, w.foe, h);
    const days = daysFlown(worstOf(w.who, r.out.losses));
    early = days < STRIKE.days - 0.5; through = r.through * (days / STRIKE.days); sites = r.d.sams.length + r.route.length; fighters = r.d.patrol.length + r.d.scramble.length;
    aircraft = { lost: [...w.who, ...w.escorts].reduce((n, u) => n + weekly(r.out.losses.get(u.id) ?? 0, days) * u.strength * ORBAT.squadron, 0), of: [...w.who, ...w.escorts].reduce((n, u) => n + Math.round(u.strength * ORBAT.squadron), 0) };
  } else if (w.row === 'missile') {
    const type = MISSILES[missileOf(w.who[0])], d = defenceOver(units, w.foe, z.p, 'AUTO', side), fired = Math.min(roundsOf(side)[missileOf(w.who[0])], w.who.length * MISSILE.salvo);
    const line = missileShield(units, side, w.foe, z.p, d.sams, type, turnAt(h), h);
    let left = fired; for (const x of line) left -= Math.min(left, Math.max(0, Math.floor(x.shots))) * Math.min(1, x.chance) * AIR_WAR.slips.plain;
    const stopped = Math.min(fired * MISSILE.interceptCap, fired - left);
    through = fired > 0 ? (fired - stopped) / fired : 0; sites = d.sams.length; missiles = { fired, stopped: Math.round(stopped) };
  }
  const s = { ...w, through }, lo = hits(s, h, () => 0), hi = hits(s, h, () => 1), row = STRIKES[w.row];
  const push = 1 - w.who.reduce((k, u) => k * (1 - Math.min(1, qualityOf(u, h) * through)), 1);
  return {
    ok: !lack, reason: lack ? `Cannot supply it. ${lack}` : undefined, zone: z, where: zoneWords(z), foe: w.foe, strikers: w.who.map((u) => u.id), escorts: w.escorts.map((u) => u.id),
    units: lo.flatMap((x, i) => (!known(x.t) ? [] : [{ id: x.t.id, name: unitName(x.t), lo: x.loss, hi: hi[i].loss, dug: x.cover > 0.5 }])),
    building: w.on.site?.intact ? { name: w.on.site.name, out: many(row.out, push), gone: many(row.gone, push) } : undefined,
    shares: w.on.shares.filter((x) => x.intact).map((x) => x.name),
    base: w.on.base && { name: INSTALLATION_LABEL[w.on.base.kind], lo: row.base[0] * push, hi: row.base[1] * push * Math.max(1, w.push * 0.75), health: useUnitStore.getState().infra[`${z.p}:${WORKS_AS[w.on.base.kind]}`]?.health ?? 1 },
    road: w.on.road, aircraft, missiles, sites, fighters, through, early, bag, answer: w.row === 'guns' && answering(units, w.who[0], z).length > 0,
  };
}
const many = (chance: number, push: number) => Math.min(1, chance * push);
/** Their guns that could answer ours: within reach of the battery, or next to the zone that is shelled. */
function answering(units: readonly Unit[], gun: Unit, z: Zone): Unit[] {
  return units.filter((u) => u.type === 'ARTILLERY' && u.strength > 0.2 && isActive(u) && u.order?.kind !== 'MOVE' && mapEnemies(u.nation, gun.nation) && !!seenBy(u.nation)?.has(gun.id) && (u.location === z.p || distanceKm(u.location, gun.location) <= STRIKE.gunsKm * 2) && zoneReach(u).has(zoneById(gun.zone ?? -1) ?? z));
}

/* -- the strike ------------------------------------------------------------------------------------------------------------------ */

const tell = (severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL', headline: string, detail: string, folds?: boolean) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity, headline, detail, folds });

/** Ground a broken brigade falls back to: a zone beside it, or friendly ground next door. */
function fallBack(u: Unit, z: Zone): { location: number; zone?: number } | null {
  const units = useUnitStore.getState().units;
  if (controllerOf(z.p) === u.nation) for (const id of z.nb) { const n = zoneById(id); if (n && n.p === z.p && !isLake(n) && onZone(units, u.nation, id, u.id) < ZONE_CAP) return { location: z.p, zone: id }; }
  const next = neighbours(u.location).find((n) => controllerOf(n) === u.nation && !isSea(n));
  return next === undefined ? null : { location: next };
}

export interface StrikeResult { ok: boolean; reason?: string; says?: string; /** Share of the first unit there that was lost. */ hurt?: number }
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
  let through = 1, ourLoss = 0, theirLoss = 0, outcome: 'hit' | 'repelled' | 'intercepted' | 'miss' = 'hit';

  /* what the defences stop */
  if (airborne(kind)) {
    const r = resolve(units, { side, target: pid, strike: 'AUTO', strikers: w.who, escorts: w.escorts }, foe, h, seed);
    const days = daysFlown(worstOf(w.who, r.out.losses));
    through = r.through * (days / STRIKE.days); notes.push(...r.notes);
    if (days < STRIKE.days - 0.5) notes.push('It lost too many and went home early.');
    for (const [id, l] of r.out.losses) add(id, weekly(l, days));
    for (const [id, n] of r.out.downedBy) downed.set(id, n * days * ORBAT.squadron);
    if (r.site && r.siteLoss > 0 && through > 0) add(r.site.id, r.siteLoss);
    if (r.d.sams.length) spendStock(foe, 'interceptor', r.d.sams.length * STOCKS.perEngagement);
    const craft = (us: readonly Unit[]) => us.reduce((n, u) => n + (loss.get(u.id) ?? 0) * u.strength * ORBAT.squadron, 0);
    ourLoss = craft(crew); theirLoss = craft([...r.d.patrol, ...r.d.scramble]);
    if (r.out.delivered <= 0) outcome = 'repelled';
  } else if (kind === 'missile') {
    const id = missileOf(w.who[0]), type = MISSILES[id], d = defenceOver(units, foe, pid, 'AUTO', side), fired = spendStock(side, id, w.who.length * MISSILE.salvo);
    if (fired <= 0) return { ok: false, reason: `We have none left: ${type.name.toLowerCase()}s` };
    const met = meetSalvo(fired, missileShield(units, side, foe, pid, d.sams, type, turnAt(h), h), seed), stopped = Math.min(MISSILE.interceptCap, met.stopped / fired);
    useShots(turnAt(h), met.spent);
    if (met.spent.size) spendStock(foe, 'interceptor', met.spent.size * STOCKS.perEngagement);
    for (const [sid, n] of met.stoppedBy) downed.set(sid, n);
    through = (1 - stopped) * Math.min(1, fired / (w.who.length * MISSILE.salvo));
    notes.push(`${Math.round(stopped * fired)} of ${fired} missiles stopped.`);
    if (stopped >= 0.85) outcome = 'intercepted';
  }

  /* what it does there */
  const s: Omit<Sums, 'units'> = { ...w, through }, done: string[] = [];
  const hurt = hits(s, h, (id) => dice(id));
  for (const x of hurt) add(x.t.id, x.loss);
  const push = 1 - w.who.reduce((k, u) => k * (1 - Math.min(1, qualityOf(u, h) * through)), 1), blast = between(row.base, dice('blast')) * push * Math.max(1, w.push * 0.75);
  let points = 0;
  const site = w.on.site;
  for (const x of w.on.shares) {
    if (isShieldCode(x.code ?? '')) { if (blast > 0.005) { hitShield(x.id, blast * 1.5, h); done.push(`${x.name} -${Math.round(Math.min(1, blast * 1.5) * 100)}% health`); } }
    else if (x.intact && dice('bunker') < many(row.out, push) * BUNKER.tough && pillageAt(pid, 'strike', h, x.id)) { done.push(`${x.name} broken open`); points++; }
  }
  if (site?.intact) {
    const x = dice('works');
    if (x < many(row.gone, push) && ruin(site.id, h, 'strike')) { done.push(`${site.name} destroyed`); points++; }
    else if (x < many(row.out, push) && pillageAt(pid, 'strike', h, site.id)) { done.push(`${site.name} out of work`); points++; }
  }
  if (w.on.base && blast > 0.005) {
    const b = hitBase(pid, w.on.base.kind, blast), what = INSTALLATION_LABEL[w.on.base.kind];
    done.push(b.out ? `${what} out of work until it is repaired` : `${what} at ${Math.round(b.health * 100)}% health`);
    if (b.out) points++;
  }
  if (w.on.road && blast > 0.005) {
    const infra = { ...useUnitStore.getState().infra }, k = `${pid}:RAIL`, cur = infra[k] ?? { health: 1 }, health = Math.max(0, cur.health - blast * 1.2), out = health <= 0.5 && cur.until === undefined;
    infra[k] = { health, until: out ? h + 14 * 24 : cur.until };
    useUnitStore.setState((st) => ({ infra, rev: st.rev + 1 })); publishInfra(infra);
    if (out) done.push('the road there is cut');
  }
  if (z.g.includes('urban')) cityShelled(pid, h);
  onNeutralGround(side, pid);
  civilianHarm(side, foe, pid, kind === 'missile' ? 'missile' : 'air', (hurt[0]?.loss ?? push * 0.1) * 0.25 * (z.g.includes('urban') ? STRIKE.people.city : STRIKE.people.land));

  /* their guns answer */
  if (kind === 'guns') {
    const back = answering(units, w.who[0], z);
    if (back.length) { const l = between(STRIKE.answer, dice('answer')) * Math.min(2, back.reduce((n, u) => n + u.strength, 0) / Math.max(0.2, w.who.reduce((n, u) => n + u.strength, 0))); for (const u of w.who) add(u.id, l); notes.push('Their guns answered.'); }
    useStatsStore.getState().addMany({ [side]: { shells: w.who.length } });
  }

  /* write it down */
  const words: string[] = [], lost: Unit[] = [], broken = new Map<string, { location: number; zone?: number }>();
  for (const { t } of hurt) {
    const land = domainOfType(t.type) === 'land' && !!ROLES[t.type], left = t.strength * (1 - (loss.get(t.id) ?? 0));
    if (land && left < STRIKE.breaksAt && t.strength > 0) { const to = fallBack(t, z); if (to) broken.set(t.id, to); }
    if ((loss.get(t.id) ?? 0) >= 0.005) words.push(`${unitName(t)} -${Math.max(1, Math.round((loss.get(t.id) ?? 0) * t.strength * 100))}% strength${broken.has(t.id) ? ' and falls back' : ''}`);
  }
  const mine = new Set(crew.map((u) => u.id));
  for (const x of units) if (isShieldUnit(x) && (loss.get(x.id) ?? 0) > 0) hitShield(x.id.slice(SHIELD_ID.length), loss.get(x.id)!, h);
  doneFiring(w.who, h);
  const next: Unit[] = [];
  for (const u of useUnitStore.getState().units) {
    const l = loss.get(u.id), c = downed.get(u.id), ours = mine.has(u.id);
    if (l === undefined && c === undefined && !ours) { next.push(u); continue; }
    let v: Unit = { ...u };
    const d = domainOfType(u.type), floor = d === 'land' && !ours ? Math.min(u.strength, STRIKE.least) : 0;
    if (l) v.strength = Math.max(floor, v.strength * (1 - l));
    if (c) v.record = d === 'air' ? { ...v.record, aircraftDowned: v.record.aircraftDowned + c } : { ...v.record, intercepts: v.record.intercepts + c };
    if (ours || l) v.record = { ...v.record, engagements: v.record.engagements + 1, lastCombat: h };
    if (ours) {
      v.struckAt = h;
      v = { ...v, ...learn(v, [u.type === 'FIGHTER' ? 'airToAir' : 'airToGround'], COMPETENCE.perBattleDay * 2, h) };
      if (airborne(kind)) v.readiness = Math.max(0, (v.readiness ?? 1) - SORTIES.tire * 2);
      if (kind === 'missile') v.salvos = Math.max(0, (v.salvos ?? MISSILE.stock) - 1);
    } else if (l && d === 'land') v.stoodSince = h; // shelled troops cannot dig
    const to = broken.get(u.id);
    if (to) v = { ...v, location: to.location, zone: to.zone, order: undefined, shaken: h + STRIKE.shakenDays * 24 };
    if (isActive(v) && d !== 'land' && v.strength < (d === 'naval' ? NAVAL.sunkAt : 0.05)) { lost.push(u); continue; }
    next.push(v);
  }
  useUnitStore.setState((st) => ({ units: next, rev: st.rev + 1 }));
  score(side, foe, 'strike', points * WAR_SCORE.knockedOut + (theirLoss / ORBAT.squadron) * WAR_SCORE.squadronDowned);
  score(foe, side, 'strike', (ourLoss / ORBAT.squadron) * WAR_SCORE.squadronDowned);
  for (const u of lost) words.push(`${unitName(u)} is destroyed`);

  const result = [...words, ...done], says = outcome === 'repelled' ? 'It was turned back before the target.' : result.length ? `${result.slice(0, 4).join('; ')}.` : 'Nothing there was hurt.';
  const air = airborne(kind) ? ` ${ourLoss < 0.5 ? 'No aircraft lost' : `${Math.round(ourLoss)} aircraft lost`}${theirLoss >= 0.5 ? `, ${Math.round(theirLoss)} of theirs shot down` : ''}.` : '';
  const how: StrikeKind = domainOfType(w.who[0].type) === 'naval' && kind === 'guns' ? 'naval' : kind === 'guns' ? 'ground' : kind === 'missile' ? 'missile' : 'air';
  recordStrike({ kind: how, side, against: foe, fromPid: w.who[0].location, targetPid: pid, targetZone: zone, unitType: w.who[0].type, model: w.who[0].model, at: h, outcome: outcome === 'hit' && !result.length ? 'miss' : outcome,
    losses: { side: ourLoss, against: theirLoss }, note: `${says}` });
  const tail = notes.length ? ` ${notes.join(' ')}` : '';
  if (side === me) tell('MEDIUM', `We struck ${where}`, `${says}${air}${tail}`);
  else if (foe === me || hurt.some((x) => x.t.nation === me)) tell(points || words.length ? 'HIGH' : 'MEDIUM', `${useWorldStore.getState().nations.get(side)?.name ?? 'The enemy'} struck ${where}`, `${says}${air ? ` We shot down ${Math.round(ourLoss)} of theirs.` : ''}${tail}`, true);
  void COMBAT; void name;
  return { ok: true, says: `${says}${air}${tail}`, hurt: hurt[0]?.loss };
}

/* -- where to aim ---------------------------------------------------------------------------------------------------------------- */

/** The zone of a province most worth a strike: what is seen standing there, the base, the building. `aim` narrows it to one kind of thing. */
export function bestZone(u: Unit, pid: number, aim?: 'AIR_DEFENCE' | 'AIRBASE' | 'UNITS', r = zoneReach(u)): Zone | null {
  const known = knows(u.nation, pid), h = now(), row = STRIKES[strikerOf(u) ?? 'strike'], held = mapEnemies(controllerOf(pid), u.nation);
  const works = new Map<number, number>();
  if (held && aim !== 'UNITS') for (const d of developmentsAt(pid)) if (d.zone !== null && d.state === 'intact') works.set(d.zone, Math.max(works.get(d.zone) ?? 0, isShieldCode(d.code ?? '') ? (aim === 'AIR_DEFENCE' ? 5 : 0.6) : lineOf(d.code ?? '') ? 0.2 : 0.5));
  if (aim !== 'UNITS') for (const b of baseZones(pid)) if (mapEnemies(b.nation, u.nation)) works.set(b.zone, (works.get(b.zone) ?? 0) + (b.kind === 'AIR_BASE' ? (aim === 'AIRBASE' ? 5 : 0.9) : 0.6));
  let best: Zone | null = null, top = 0;
  const there = foesIn(pid, u.nation);
  for (const z of zonesFor(u, pid, r)) {
    let v = works.get(z.id) ?? 0;
    foesOn(z, u.nation, there).forEach((t, i) => { if (known(t)) v += UNIT_TYPES[t.type].weight * t.strength * shareOf(row, coverOf(t, z, h), 0.5) * (i ? row.others : 1) * fitOf(u, t) * (aim === 'AIR_DEFENCE' && /^SAM/.test(t.type) ? 8 : 4); });
    if (v > top || (v === top && best && z.id < best.id)) { top = v; best = z; }
  }
  return best;
}
