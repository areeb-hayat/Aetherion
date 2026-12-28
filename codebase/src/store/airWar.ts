/**
 * ============================================================================
 *  AETHERION — THE AIR WAR, DAY BY DAY  (WAR_MODEL slice 5)
 * ============================================================================
 *  Once a game-day, for every war fought on the map, each side's standing
 *  patrols contest the skies they share (sim/airFight), and its standing
 *  STRIKE missions are flown: grouped into a package per target with that
 *  side's ESCORTs to the same province, met by the other side's patrols over
 *  the area, its fighters scrambled from bases in reach, its AEW and every
 *  SAM battery in range — and resolved by sim/air. Losses and kills go on
 *  the records (aircraft downed, intercepts); a squadron too worn to fly is
 *  grounded; one shot to pieces is gone.
 *
 *  The enemy flies too: its idle strike squadrons hit our brigades on its
 *  ground, wherever they stand in reach (the AI commanders are slice 8).
 *
 *  `forecastStrike` runs the same resolution on the world as it stands and
 *  applies nothing — what the panel shows before the order is given.
 */
import { wellAimed } from '@/store/agentState';
import { whole, type Bits } from '@/sim/bits';
import { rangeFactor, munitionOf } from '@/config/models';
import { turnWord } from '@/lib/turnText';
import { oilRefusal, unmetOf } from '@/sim/stockChannel';
import { STOCK_RULES } from '@/config/stockpiles';
import { SORTIES, STOCKS } from '@/config/warfare';
import { RAID } from '@/config/strikes';
import type { Fighters, Raid, Site, Wing } from '@/sim/airRaid';
import { airDefenceFactor, civilianHarm, nearSupport, shotsUsed, roundsOf, spendStock, stockOf, useShots, useWarfare } from '@/store/warfare';
import { recordStrike } from '@/store/strikeStore';
import { syncCarriers, withWings } from '@/store/carriers';
import { AIR_WAR, COMPETENCE, WAR_SCORE, WEATHER, type Skill } from '@/config/combatDictionary';
import { freshlyDrilled, unsureOf } from '@/store/training';
import { contestSky, crosses, drawn, exposureOf, generationOf, holderOf, isStealthy, meetSalvo, reaches, shotsOf, sortiesAt, supplyFire, type Patrol, type Shooter } from '@/sim/airFight';
import { fireFactor, learn, skillOf, skillsFor } from '@/sim/competence';
import { roll, swing, upset } from '@/sim/luck';
import { badWeather } from '@/sim/weather';
import { onPatrol, skyReader } from '@/store/sky';
import { KM_PER_UNIT } from '@/config/units';
import { MAP } from '@/config/gameConfig';
import { AIR, AIR_ROLE, TANKER, RADIUS_KM, SAM_RANGE_KM, MISSILE_RANGE_KM, MISSILE, SHIELD, TARGET_LABEL, INFRA_TARGETS, INFRA_FAILS_AT, repairDays, type StrikeTarget, type InfraTarget } from '@/config/air';
import { isKnockedOut } from '@/sim/damageChannel';
import { leasesAt } from '@/sim/leaseChannel';
import { useOverseasStore } from '@/store/overseas';
import { doneFiring, launcherById, loadSilo, missileFor, readySilos, siloUnits } from '@/store/silos';
import { bestZone, strikerWhyNot, strikeZone } from '@/store/zoneStrike';
import { seaHunt } from '@/store/seaStrike';
import { MISSILES, type MissileId } from '@/config/armsDictionary';
import { missileOf } from '@/sim/reach';
import { samKm, resetShields, hitShield, isShieldUnit, shieldLabel, shieldUnits, SHIELD_ID } from '@/store/shields';
import { pillage } from '@/sim/buildingChannel';
import { NAVAL_ROLE, NAVAL } from '@/config/naval';
import { ORBAT } from '@/config/units';
import { resolveStrike, type Flyer } from '@/sim/air';
import { fightPower, domainOfType, domainWeight, isActive, unitName, powerDomain, effectiveness, type Unit } from '@/sim/units';
import { fireOn, shareLost, strikeLoss, structureHp, splashLoss, ZONE } from '@/sim/specFire';
import { hitZone, mendZones, resetZoneWear } from '@/store/zoneDamage';
import { mendBases } from '@/store/baseHealth';
import { mendGround } from '@/store/groundHurt';
import { isSea } from '@/sim/naval';
import { forcesOf } from '@/sim/military';
import { distanceKm } from '@/sim/movement';
import { reachKm } from '@/sim/reach';
import { unitsOf, useUnitStore, recoveryPerDay, mapEnemies, gunsQuiet, coBelligerents, publishInfra, controllerOf } from '@/store/unitStore';
import { neighbours } from '@/sim/graph';
import { mapWars, mapFoesOf, score, seenBy } from '@/store/landWar';
import { wishOf } from '@/store/allyState';
import { goalsOf } from '@/store/aiCampaign';
import { AI_AIR } from '@/config/aiDictionary';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

const DAY = 24;
let lastDay = -1;

const isInfra = (t: StrikeTarget): t is InfraTarget => t === 'POWER' || t === 'RAIL' || t === 'PORT' || t === 'RUNWAY';
/** Drones and helicopters need no runway; a carrier is its own. */
const needsRunway = (u: Unit) => domainOfType(u.type) === 'air' && u.type !== 'HELICOPTER';

/** What an enemy hit, said to the player it belongs to. */
const oursHit = (t: keyof typeof TARGET_LABEL): string => (t === 'UNITS' ? 'our brigades' : TARGET_LABEL[t]);

export function resetAirWar() {
  lastDay = -1;
  resetZoneWear();
  resetShields();
}

function notify(severity: Severity, headline: string, detail?: string, folds?: boolean) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'MILITARY',
    severity,
    headline,
    detail,
    folds,
  });
}

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
/** A carrier hurt below half has its flight deck out: the wing aboard cannot launch (config/naval NAVAL.damagedAt). */
let decks: { of: unknown; by: Map<string, number> } = { of: null, by: new Map() };
/** How whole each carrier is, kept until a unit changes: every squadron on a deck asks. */
const deckOf = (id: string): number => {
  const { units } = useUnitStore.getState();
  if (decks.of !== units) decks = { of: units, by: new Map(units.flatMap((c) => (c.type === 'CARRIER' ? [[c.id, c.strength] as const] : []))) };
  return decks.by.get(id) ?? 0;
};
export const deckOut = (u: Unit) => !!u.carrier && deckOf(u.carrier) < NAVAL.damagedAt;
export const canFly = (u: Unit) => isActive(u) && u.type !== 'CARRIER' && !deckOut(u) && u.strength >= AIR.groundAt && RADIUS_KM[u.type] !== undefined && !(needsRunway(u) && !u.carrier && isKnockedOut(u.location, 'RUNWAY')) && !oilRefusal(u.nation);
export const inReach = (u: Unit, pid: number) => {
  const km = distanceKm(u.location, pid), own = RADIUS_KM[u.type];
  // looking for a tanker means going through every unit there is: only when the tanker decides it
  if (own !== undefined) {
    const alone = own * rangeFactor(u);
    if (km <= alone) return true;
    if (km > alone * TANKER.boost * 1.001) return false;
  }
  return km <= reachKm(useUnitStore.getState().units, u);
};

/** Share of its aircraft that get up today: cratered runways and bad weather over the target keep the rest down (they are not lost either). */
const sortieShare = (u: Unit, over: number, gameHours: number) =>
  (needsRunway(u) ? sortiesAt(useUnitStore.getState().infra[`${u.location}:RUNWAY`]?.health ?? 1, INFRA_FAILS_AT) : 1) * (badWeather(over, gameHours) ? WEATHER.airSorties : 1);
/** A unit's fire for its training in one skill (1 for a kind that has no such skill), 1 at the starting rating. */
export const trained = (u: Unit, skill: Skill, gameHours: number) => (skillsFor(u.type).includes(skill) ? fireFactor(skillOf(u, skill, gameHours)) : 1);
/** The strength-weighted mean of a figure over some squadrons. */
const meanOf = (us: readonly Unit[], f: (u: Unit) => number) => { const w = us.reduce((n, u) => n + u.strength, 0); return w > 0 ? us.reduce((n, u) => n + u.strength * f(u), 0) / w : 0; };
const UPSET_WORDS: Record<string, string> = { skill: 'better pilots', surprise: 'surprise', airdefence: 'no air defence below', supply: 'an enemy short of ammunition', weather: 'bad weather', exercises: 'fresh from exercises' };

/** Worth now, by the domain the unit draws on (squadrons and batteries: air;
 *  brigades: land). */
const weights = new WeakMap<readonly Unit[], Map<string, number>>();
function worthOf(units: readonly Unit[]) {
  const cache = new Map<string, number>();
  // a list of units never changes, so what a country has in it is counted once however many strikes are flown over it
  let known = weights.get(units);
  if (!known) weights.set(units, (known = new Map()));
  return (u: Unit) => {
    const dom = powerDomain(domainOfType(u.type));
    const k = `${u.nation}|${dom}`;
    let per = cache.get(k);
    if (per === undefined) {
      // a site that was built adds to the defence: it does not thin out the fighters (only where there is nothing else does it carry the force)
      const w = known.get(k) ?? (domainWeight(units.filter((x) => !isShieldUnit(x)), u.nation, dom) || domainWeight(units, u.nation, dom));
      known.set(k, w);
      per = w > 0 ? forcesOf(u.nation)[dom] / w : 0;
      cache.set(k, per);
    }
    // a carrier flies nothing itself: the squadrons on its deck do
    if (u.type === 'CARRIER') return 0;
    // unitPower with the per-weight share precomputed.
    // A squadron flying day after day turns out fewer sorties.
    return fightPower(u, per, 1) * (SORTIES.floor + (1 - SORTIES.floor) * (u.readiness ?? 1));
  };
}

export interface Package {
  side: string;
  target: number;
  strike: StrikeTarget;
  strikers: Unit[];
  escorts: Unit[];
}

/** Whom `side` is striking at `target`: whoever holds it, if `side` is at war
 *  with them on the map; else the enemy whose units stand there; else — a
 *  nation fighting one war — that war's enemy. A nation in several wars
 *  strikes the one whose ground or forces it is aiming at. */
export function defenderAt(side: string, target: number): string | null {
  const foe = foeAt(side, target);
  return foe && gunsQuiet(foe, side) ? null : foe;
}
function foeAt(side: string, target: number): string | null {
  const holder = controllerOf(target);
  if (mapEnemies(holder, side)) return holder;
  const there = useUnitStore.getState().units.find((u) => u.location === target && mapEnemies(u.nation, side));
  if (there) return there.nation;
  // an enemy's base on somebody else's land (S7b)
  const base = leasesAt(target).find((l) => mapEnemies(l.owner, side));
  if (base) return base.owner;
  const foes = mapFoesOf(side);
  return foes.length === 1 ? foes[0] : null;
}

/** An enemy's base struck on the land of a country that is not in the war: an attack on that country's soil. What it does between the two waits for the next turn (store/leases). */
export function onNeutralGround(side: string, pid: number): void {
  const host = controllerOf(pid);
  if (!host || host === side || mapEnemies(host, side) || !leasesAt(pid).some((l) => mapEnemies(l.owner, side))) return;
  const O = useOverseasStore.getState();
  if (!O.struck.some((x) => x.by === side && x.host === host)) useOverseasStore.setState({ struck: [...O.struck, { by: side, host, pid }] });
}

/** The defence `defender` puts up over `target`, and the target itself. */
export function defenceOver(all: readonly Unit[], defender: string, target: number, strike: StrikeTarget, observer?: string) {
  // Only what the striking side has seen can be hit in the field (slice 7b);
  // installations are always known.
  const view = observer ? seenBy(observer) : undefined;
  const units = all.filter((u) => u.nation === defender);
  const patrol = units.filter((u) => canFly(u) && (u.order?.kind === 'MISSION'
    ? u.order.mission === 'PATROL' && distanceKm(u.order.target, target) <= AIR.patrolRadiusKm
    // the fighters of a carrier at sea keep the sky over the water round it
    : !!u.carrier && u.type === 'FIGHTER' && !u.order && isSea(u.location) && distanceKm(u.location, target) <= AIR.patrolRadiusKm));
  const scramble = units.filter((u) => u.type === 'FIGHTER' && !u.order && canFly(u) && !patrol.includes(u) && inReach(u, target));
  const aew = units.some((u) => u.type === 'AEW' && canFly(u) && inReach(u, target));
  // A battery whose province's power grid is down is dark (GDD 18.3).
  const sams: Unit[] = units.filter((u) => isActive(u) && u.strength > 0 && samKm(u) !== undefined
    && distanceKm(u.location, target) <= samKm(u)! && !isKnockedOut(u.location, 'POWER'));
  // At sea (slice 7c): the fleet's own air defence fires like a SAM belt.
  const fleet = units.filter((u) => u.location === target && domainOfType(u.type) === 'naval' && u.type !== 'SUBMARINE' && isActive(u) && u.strength > 0);
  if (fleet.length) sams.push(...fleet);
  const targets = units.filter((u) => u.location === target && isActive(u) && u.strength > 0 && (
    // a click on a province hits whatever stands there, each unit by its own measure (nothing seen is nothing hit)
    strike === 'AUTO' ? domainOfType(u.type) !== 'land' || !view || view.has(u.id) :
    strike === 'ARTILLERY' ? (u.type === 'ARTILLERY' || u.type === 'BALLISTIC' || u.type === 'CRUISE' || u.type === 'COASTAL') && (!view || view.has(u.id)) :
    strike === 'ARMOUR' ? (u.type === 'ARMOURED' || u.type === 'MECHANISED') && (!view || view.has(u.id)) :
    strike === 'SHIPS' ? domainOfType(u.type) === 'naval' && u.type !== 'SUBMARINE' :
    strike === 'UNITS' ? domainOfType(u.type) === 'land' && (!view || view.has(u.id))
      : strike === 'AIRBASE' ? domainOfType(u.type) === 'air' && u.order?.kind !== 'MISSION'
        : SAM_RANGE_KM[u.type] !== undefined));
  return { patrol, scramble, aew, sams, targets };
}

/** The enemy's sites a strike only passes on its way in, and the share of the strike that passes each. */
function onTheWay(units: readonly Unit[], pkg: Package, atTarget: readonly Unit[]): { u: Unit; share: number }[] {
  const provinces = useWorldStore.getState().provinces;
  const to = provinces.get(pkg.target)?.centroid;
  if (!to) return [];
  const already = new Set(atTarget.map((u) => u.id));
  const flying = pkg.strikers.reduce((n, u) => n + u.strength, 0);
  const out: { u: Unit; share: number }[] = [];
  for (const u of units) {
    const km = samKm(u);
    if (km === undefined || already.has(u.id) || !isActive(u) || u.strength <= 0 || !mapEnemies(u.nation, pkg.side) || isKnockedOut(u.location, 'POWER')) continue;
    const at = provinces.get(u.location)?.centroid;
    if (!at) continue;
    const pass = pkg.strikers.reduce((n, x) => { const from = provinces.get(x.location)?.centroid; return n + (from && crosses(from, to, at, km / KM_PER_UNIT, MAP.worldPeriod) ? x.strength : 0); }, 0);
    if (pass > 0 && flying > 0) out.push({ u, share: pass / flying });
  }
  return out;
}

/** What meets a raid on a place, for the raid engine (sim/airRaid): the fighters that can be there, nearest first, and every site on the way and over the target with the shots it has left this turn.
 *  `seed`: with it the raid may come as a surprise; without it (the question before the word) it is the fair expectation. */
export function raidOver(units: readonly Unit[], pkg: { side: string; target: number; strikers: Unit[]; escorts: Unit[]; aim: (u: Unit) => number }, defender: string, gameHours: number, seed?: string) {
  const worth = worthOf(units), turn = Math.floor(gameHours / (7 * DAY)), full: Package = { ...pkg, strike: 'AUTO' }, d = defenceOver(units, defender, pkg.target, 'AUTO', pkg.side), route = onTheWay(units, full, d.sams), notes: string[] = [];
  const watched = d.aew || d.sams.some((u) => u.type === 'SAM_LONG') || nearSupport(units, defender, pkg.target, 'radar'), stealth = pkg.strikers.some(isStealthy);
  const surprised = seed !== undefined && !watched && d.scramble.length > 0 && roll(`${seed}|surprise`) < (stealth ? AIR_WAR.surprise.stealth : AIR_WAR.surprise.chance);
  if (surprised) notes.push(pkg.side === playerActor() ? 'They did not see us coming.' : 'It was not seen coming.');
  if (badWeather(pkg.target, gameHours)) notes.push('Bad weather kept some of the aircraft on the ground.');
  const aew = units.some((u) => u.nation === pkg.side && u.type === 'AEW' && canFly(u) && inReach(u, pkg.target));
  const craftOf = (u: Unit) => u.strength * ORBAT.squadron * sortieShare(u, pkg.target, gameHours);
  const punchOf = (u: Unit, seen: boolean) => worth(u) * sortieShare(u, pkg.target, gameHours) * (AIR_ROLE[u.type]?.airToAir ?? 0) * trained(u, 'airToAir', gameHours) * supplyFire(unmetOf(u.nation, 'AMMO')) * (seen ? 1 + AIR.aewBonus : 1);
  const wing = (u: Unit): Wing => ({ id: u.id, craft: craftOf(u), punch: punchOf(u, aew), worth: worth(u) * sortieShare(u, pkg.target, gameHours), seen: exposureOf(u), aim: pkg.aim(u) });
  // each squadron can only be in so many places in a week: every raid it has met this turn has worn it
  const ready = (u: Unit, first: number) => first * RAID.tired ** shotsUsed(u.id, turn);
  const up = (surprised ? [] : d.scramble).map((u) => ({ u, k: ready(u, RAID.scramble), km: distanceKm(u.location, pkg.target) })).sort((a, b) => b.k - a.k || a.km - b.km || (a.u.id < b.u.id ? -1 : 1)).slice(0, RAID.alert);
  const met = [...d.patrol.slice(0, RAID.alert).map((u) => ({ u, k: ready(u, 1) })), ...up];
  const fighters: Fighters[] = met.map(({ u, k }) => ({ id: u.id, punch: punchOf(u, d.aew), craft: craftOf(u), ready: k }));
  const cued = airDefenceFactor(units, pkg.side, defender, pkg.target) * (stockOf(defender).interceptor > 0 ? 1 : RAID.dry), standOff = pkg.strikers.every((u) => munitionOf(u) === 'MUN-02') && stockOf(pkg.side).cruise > 0 ? STOCKS.standOffSam : 1;
  const site = (u: Unit, share: number): Site => { const ship = domainOfType(u.type) === 'naval', what = ship ? 'ship' : u.type, guns = isShieldUnit(u) && samKm(u)! <= SHIELD.guns.km;
    return { id: u.id, shots: Math.max(0, shotsOf(what) * (ship ? NAVAL_ROLE[u.type]?.antiAir ?? 0 : 1) - shotsUsed(u.id, turn)), chance: (guns ? RAID.shot.guns / SHIELD.guns.power : RAID.shot[what] ?? 0) * Math.min(1, u.strength * (isShieldUnit(u) ? 1 : effectiveness(u))) * trained(u, 'airDefence', gameHours) * (guns ? 1 : cued) * standOff, share }; };
  const sites = [...route.map((x) => site(x.u, x.share * AIR_WAR.transit)), ...d.sams.map((u) => site(u, 1))].filter((x) => x.chance > 0);
  return { raid: { strikers: pkg.strikers.map(wing), escorts: pkg.escorts.map(wing), fighters, sites } satisfies Raid, met: met.map((x) => x.u), sams: d.sams, route, notes };
}

/** One strike worked out. `seed` is the engagement's (the day and the target): with it the day has its luck and its surprises, without it (a forecast) it is
 *  the fair expectation. */
export function resolve(units: readonly Unit[], pkg: Package, defender: string, gameHours: number, seed?: string) {
  const worth0 = worthOf(units);
  const share = new Map<string, number>();
  const up = (u: Unit) => { let x = share.get(u.id); if (x === undefined) share.set(u.id, x = sortieShare(u, pkg.target, gameHours)); return x; };
  const worth = (u: Unit) => worth0(u) * (RADIUS_KM[u.type] !== undefined ? up(u) : 1);
  const notes: string[] = [];
  // A ship's anti-air is its share of its power that goes into air defence.
  const jam = airDefenceFactor(units, pkg.side, defender, pkg.target) * (stockOf(defender).interceptor > 0 ? 1 : STOCKS.drySam);
  // Aircraft with cruise missiles in stock release from outside most of the belt.
  const standOff = pkg.strikers.every((u) => munitionOf(u) === 'MUN-02') && stockOf(pkg.side).cruise > 0 ? STOCKS.standOffSam : 1;
  const flSam = (u: Unit): Flyer => ({ id: u.id, type: u.type, fire: trained(u, 'airDefence', gameHours), power: worth(u) * (domainOfType(u.type) === 'naval' ? (NAVAL_ROLE[u.type]?.antiAir ?? 0) : 1) * jam * standOff });
  const d = defenceOver(units, defender, pkg.target, pkg.strike, pkg.side);
  const route = onTheWay(units, pkg, d.sams);
  const bad = badWeather(pkg.target, gameHours);
  // did they see it coming? an early-warning aircraft, a radar vehicle or a long-range site watching over the target always does
  const stealth = pkg.strikers.some(isStealthy);
  const surprised = seed !== undefined && !d.aew && !d.sams.some((u) => u.type === 'SAM_LONG') && !nearSupport(units, defender, pkg.target, 'radar')
    && roll(`${seed}|surprise`) < (stealth ? AIR_WAR.surprise.stealth : AIR_WAR.surprise.chance);
  const ammoA = supplyFire(unmetOf(pkg.side, 'AMMO')), ammoD = supplyFire(unmetOf(defender, 'AMMO'));
  const ours = [...pkg.escorts, ...pkg.strikers], met = [...d.patrol, ...d.scramble];
  const punchOf = (us: readonly Unit[]) => us.reduce((n, u) => n + worth(u) * (AIR_ROLE[u.type]?.airToAir ?? 0), 0);
  let luckA = 1, luckD = 1;
  if (seed !== undefined) {
    const unc = (bad ? 1 : 0) + (surprised ? 1 : 0) + (d.aew ? 0 : 1) + unsureOf(pkg.side, defender);
    luckA = swing(`${seed}|a`, unc); luckD = swing(`${seed}|d`, unc);
    const pA = punchOf(ours), pD = punchOf(met);
    if (pA > 0 && pD > 0) {
      const weakA = pA < pD, skill = (us: readonly Unit[]) => meanOf(us, (u) => skillOf(u, 'airToAir', gameHours));
      const gap = skill(ours) - skill(met);
      const factors = [Math.abs(gap) > AIR_WAR.skillGap && gap > 0 === weakA ? 'skill' : '', surprised && weakA ? 'surprise' : '', weakA && !d.sams.length ? 'airdefence' : '', (weakA ? ammoD : ammoA) < 1 ? 'supply' : '', bad ? 'weather' : '', freshlyDrilled(weakA ? ours : met, gameHours) && !freshlyDrilled(weakA ? met : ours, gameHours) ? 'exercises' : ''].filter(Boolean);
      const u = upset(seed, Math.abs(meanOf(ours, generationOf) - meanOf(met, generationOf)), factors);
      if (u.happens) {
        if (weakA) luckA *= AIR_WAR.upsetFire; else luckD *= AIR_WAR.upsetFire;
        notes.push(`Against the odds the weaker side had the better of it${factors.length ? ` (${factors.map((x) => UPSET_WORDS[x]).join(', ')})` : ''}.`);
      }
    }
  }
  if (bad) notes.push('Bad weather kept most aircraft on the ground.');
  if (surprised && d.scramble.length) notes.push(pkg.side === playerActor() ? 'They did not see us coming.' : 'It was not seen coming.');
  const flyer = (u: Unit, luck: number, ammo: number): Flyer => ({ id: u.id, type: u.type, power: worth(u), fire: trained(u, 'airToAir', gameHours) * luck * ammo, exposure: exposureOf(u) });
  const flA = (u: Unit) => flyer(u, luckA, ammoA), flD = (u: Unit) => flyer(u, luckD, ammoD);
  const aew = units.some((u) => u.nation === pkg.side && u.type === 'AEW' && canFly(u) && inReach(u, pkg.target));
  // Infrastructure stands up to a strike as one average brigade of its owner
  // (config/air INFRA_TARGETS).
  const owner = useWorldStore.getState().provinces.get(pkg.target)?.nationId ?? defender;
  const lw = domainWeight(units, owner, 'land');
  const targetPower = isInfra(pkg.strike) ? (lw > 0 ? forcesOf(owner).land / lw : 1) : d.targets.reduce((n, u) => n + worth(u), 0);
  let out = resolveStrike(
    { strikers: pkg.strikers.map(flA), escorts: pkg.escorts.map(flA), aew },
    { patrol: d.patrol.map(flD), scramble: d.scramble.map(flD), aew: d.aew, ready: surprised ? AIR_WAR.surprise.scramble : 1,
      sams: [...d.sams.map(flSam), ...route.map((x) => { const s = flSam(x.u); return { ...s, power: s.power * AIR_WAR.transit * x.share }; })] },
    targetPower,
  );
  // only the aircraft that flew could be lost
  for (const u of [...ours, ...met]) { const l = out.losses.get(u.id); if (l !== undefined) out.losses.set(u.id, l * up(u)); }
  // What the strike does is the spec dictionary's (sim/specFire): each striker's damage on the class of each target, through what the
  // escorts, fighters and air defence let past (`through`), shared among the targets. A drone's armour damage, a bomber's structure
  // damage and a fighter's poor bombing are all in those rows.
  const aimed: Skill = pkg.strike === 'SHIPS' ? 'antiShip' : 'airToGround';
  const eff = (u: Unit) => effectiveness(u) * up(u) * trained(u, aimed, gameHours) * wellAimed(pkg.side, defender) * ammoA * luckA * (SORTIES.floor + (1 - SORTIES.floor) * (u.readiness ?? 1));
  const shooters = pkg.strikers.map((u) => ({ u, effect: eff(u) }));
  const potential = pkg.strikers.reduce((n, u) => n + worth(u) * (AIR_ROLE[u.type]?.airToGround ?? 0), 0);
  const through = potential > 0 ? Math.min(1, out.delivered / potential) : 0;
  const where = (t: Unit) => ({ grounded: domainOfType(t.type) === 'air' && t.order?.kind !== 'MISSION', inPort: !isSea(t.location) });
  const specLoss = new Map<string, number>();
  // a strong shield site over the target draws part of the blow on itself (not when it is the site they came for)
  const site = drawnBy(d.sams, pkg.strike);
  const { hp, spare, siteLoss } = blow(shooters, through, site);
  if (siteLoss > 0) notes.push('The shield over it took part of the blow.');
  for (const t of d.targets) specLoss.set(t.id, strikeLoss(shooters, t, through, d.targets.length, where(t)) * spare);
  const mean = d.targets.length ? [...specLoss.values()].reduce((n, v) => n + v, 0) / d.targets.length : 0;
  out = { ...out, targetLoss: isInfra(pkg.strike) ? Math.min(1, hp / ZONE.installation) : mean };
  return { out, d, route, specLoss, hp, where, site, siteLoss, notes, through };
}

/** The site that draws the blow: the one working best over the target, unless the strike is on the air defences themselves. */
const drawnBy = (sams: readonly Unit[], strike: StrikeTarget): Unit | undefined =>
  (strike === 'AIR_DEFENCE' ? undefined : sams.filter(isShieldUnit).sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1))[0]);
/** What gets past it: the damage to works, the share of the damage to units that is left, and what the site itself loses. */
function blow(shooters: readonly { u: Unit; effect: number }[], through: number, site: Unit | undefined) {
  const raw = structureHp(shooters, through);
  const part = site ? drawn(site.strength) : 0;
  if (!site || part <= 0) return { hp: raw, spare: 1, siteLoss: 0 };
  const whole = Math.max(raw, shooters.reduce((n, s) => n + fireOn(s.u, 'soft', s.effect), 0) * through);
  return { hp: raw > 0 && reaches(whole, part) > 0 ? raw * (1 - part) : 0, spare: whole > 0 ? reaches(whole, part) / whole : 1, siteLoss: shareLost(whole * part, site) };
}

/** The splash on defender units standing in a zone that the blast did not aim at. */
function splashOn(units: readonly Unit[], defender: string, target: number, aimed: readonly Unit[], hp: number, where: (t: Unit) => { grounded?: boolean; inPort?: boolean }): Map<string, number> {
  const out = new Map<string, number>();
  if (hp <= 0) return out;
  const hit = new Set(aimed.map((u) => u.id));
  for (const u of units) {
    if (u.nation !== defender || u.location !== target || hit.has(u.id) || !isActive(u) || u.strength <= 0) continue;
    const l = splashLoss(hp, u, where(u));
    if (l >= 0.001) out.set(u.id, l);
  }
  return out;
}

/** What a strike by `strikerIds` (with `escortIds`) on `target` would cost
 *  and do today — nothing applied. */
export function forecastStrike(strikerIds: string[], escortIds: string[], target: number, strike: StrikeTarget) {
  // the shield sites stand in the list as batteries (store/shields)
  const units = [...useUnitStore.getState().units, ...shieldUnits()];
  strikerIds = withWings(strikerIds); escortIds = withWings(escortIds);
  const strikers = units.filter((u) => strikerIds.includes(u.id));
  if (!strikers.length) return null;
  const side = strikers[0].nation;
  const defender = units.find((u) => u.location === target && mapEnemies(u.nation, side))?.nation
    ?? defenderAt(side, target);
  if (!defender) return null;
  const { out, d, route } = resolve(units, { side, target, strike, strikers, escorts: units.filter((u) => escortIds.includes(u.id)) }, defender, useSimStore.getState().gameHours);
  const lostAircraft = [...strikerIds, ...escortIds].reduce((n, id) => n + (out.losses.get(id) ?? 0) * ORBAT.squadron, 0);
  return {
    lostAircraft,
    /** Of which, the strike aircraft themselves. */
    strikersLost: strikerIds.reduce((n, id) => n + (out.losses.get(id) ?? 0) * ORBAT.squadron, 0),
    targetLoss: out.targetLoss,
    interceptors: d.patrol.length + d.scramble.length,
    sams: d.sams.length,
    /** Sites it only passes on the way in. */
    onTheWay: route.length,
    targets: d.targets.length,
  };
}

/** What shoots at missiles over a place: each site with the shots it has left this turn and its chance with each. */
export function missileShield(units: readonly Unit[], side: string, defender: string, target: number, sams: readonly Unit[], type: (typeof MISSILES)[MissileId], turn: number, gameHours: number): Shooter[] {
  const cued = airDefenceFactor(units, side, defender, target) * (stockOf(defender).interceptor > 0 ? 1 : STOCKS.drySam);
  return sams.map((sm) => {
    const ship = domainOfType(sm.type) === 'naval', what = ship ? 'ship' : sm.type;
    return {
      id: sm.id, shots: shotsOf(what) * (ship ? NAVAL_ROLE[sm.type]?.antiAir ?? 0 : 1) - shotsUsed(sm.id, turn),
      chance: (AIR_WAR.shotChance[type.as][what] ?? 0) * (1 - type.dodge) * Math.min(1, sm.strength * (isShieldUnit(sm) ? 1 : effectiveness(sm))) * trained(sm, 'airDefence', gameHours) * cued,
    };
  });
}

/** A day of the war in the air. The countries think one after another, each in a bite of its own: nothing is held in hand between two of them. */
export function airWarDay(gameHours: number): void { whole(airWarSteps(gameHours)); }
export function* airWarSteps(gameHours: number): Bits {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  syncCarriers(); // squadrons on a carrier stand where it stands
  mendBases(gameHours); // bases under repair
  mendGround(gameHours);
  mendZones(gameHours); // the works hit by earlier strikes are patched a little
  const wars = mapWars();
  const me = playerActor();
  if (!wars.length) {
    if (Object.keys(useWarfare.getState().skies).length) useWarfare.setState({ skies: {} });
    standDown(new Set());
    // Repairs go on after the war.
    const infra = { ...useUnitStore.getState().infra };
    const changes = Object.entries(repairs(infra, gameHours, new Set()));
    if (changes.length) {
      for (const [k, v] of changes) {
        if (v === null) delete infra[k];
        else infra[k] = v;
      }
      useUnitStore.setState({ infra });
      publishInfra(infra);
    }
    return;
  }

  standDown(new Set(wars.flatMap((w) => [...w.attackers, ...w.defenders])));
  /* -- every AI side's strikes (slice 8b: both sides of an AI-vs-AI war) -------- */
  for (const w of wars) {
    for (const [mine, theirs] of [[w.attackers, w.defenders], [w.defenders, w.attackers]] as const) {
      const foes = new Set(theirs);
      const prey = useUnitStore.getState().units.filter((u) => foes.has(u.nation) && domainOfType(u.type) === 'land'); // nobody moves on the ground while they plan
      for (const s of mine) if (s !== me) { yield* enemyStrikes(s, foes, prey); yield; }
    }
  }

  /* -- packages ------------------------------------------------------------------- */
  // the shield sites stand in the list as batteries; what they lose goes back to the sites below (store/shields)
  let units = [...useUnitStore.getState().units, ...shieldUnits()];
  const packages = new Map<string, Package>();
  for (const u of units) {
    if (u.order?.kind !== 'MISSION' || u.order.mission !== 'STRIKE' || !canFly(u) || !inReach(u, u.order.target)) continue;
    const k = `${u.nation}|${u.order.target}|${u.order.strike ?? 'UNITS'}`;
    const p = packages.get(k) ?? { side: u.nation, target: u.order.target, strike: u.order.strike ?? 'UNITS', strikers: [], escorts: [] };
    p.strikers.push(u);
    packages.set(k, p);
  }
  for (const u of units) {
    if (u.order?.kind !== 'MISSION' || u.order.mission !== 'ESCORT' || !canFly(u) || !inReach(u, u.order.target)) continue;
    for (const p of packages.values()) if (p.side === u.nation && p.target === u.order.target) p.escorts.push(u);
  }

  const losses = new Map<string, number>();
  const credit = new Map<string, { downed: number; intercepts: number; engaged: boolean }>();
  const report: string[] = [];
  const infra = { ...useUnitStore.getState().infra };
  let infraChanged = false;
  const struck = new Set<string>();
  const flew = new Set<string>();
  const combine = (id: string, l: number) => losses.set(id, 1 - (1 - (losses.get(id) ?? 0)) * (1 - l));
  const turn = Math.floor(day / 7);
  const lessons = new Map<string, Set<Skill>>();
  const taught = (u: Unit, ...skills: Skill[]) => { const x = lessons.get(u.id) ?? new Set<Skill>(); for (const k of skills) x.add(k); lessons.set(u.id, x); };
  /** War score by "winner|loser": squadrons shot down and installations knocked out. */
  const points = new Map<string, number>();
  const point = (winner: string, loser: string, n: number) => { if (n > 0) points.set(`${winner}|${loser}`, (points.get(`${winner}|${loser}`) ?? 0) + n); };
  skyDay(units, gameHours, { combine, taught, point, credit });
  const hitInfra = (target: number, strike: StrikeTarget, targetLoss: number, side: string, defender: string) => {
    if (!isInfra(strike)) return;
    const k = `${target}:${strike}`;
    const cur = infra[k] ?? { health: 1 };
    const health = Math.max(0, cur.health - targetLoss);
    const down = health <= INFRA_FAILS_AT;
    infra[k] = { health, until: down ? gameHours + repairDays(strike) * DAY : cur.until };
    struck.add(k);
    infraChanged = true;
    if (down && cur.until === undefined) { pillage(target, 'strike', gameHours); point(side, defender, WAR_SCORE.knockedOut); }
    if (down && cur.until === undefined && (side === me || defender === me)) {
      notify(side === me ? 'HIGH' : 'CRITICAL', `${TARGET_LABEL[strike].replace(/^the /, '').replace(/^./, (c) => c.toUpperCase())} knocked out in ${provinceName(target)}`,
        `${INFRA_TARGETS[strike].effect.replace(/^./, (c) => c.toUpperCase())} . About ${turnWord(repairDays(strike))} to repair.`);
    }
  };
  for (const p of [...packages.values()].sort((a, b) => (a.side + a.target < b.side + b.target ? -1 : 1))) {
    // no ammunition, no attack (patrols and cover still fly)
    if (unmetOf(p.side, 'AMMO') > STOCK_RULES.bite.refuseAbove) continue;
    const defender = defenderAt(p.side, p.target);
    if (!defender) continue;
    const { out, d, route, specLoss, hp, where, site, siteLoss, notes } = resolve(units, p, defender, gameHours, `${day}|${p.side}|${p.target}|${p.strike}`);
    if (site && siteLoss > 0 && out.delivered > 0) combine(site.id, siteLoss);
    const downed = (us: readonly Unit[]) => us.reduce((n, u) => n + (out.losses.get(u.id) ?? 0) * u.strength, 0);
    point(defender, p.side, downed([...p.strikers, ...p.escorts]) * WAR_SCORE.squadronDowned);
    point(p.side, defender, downed([...d.patrol, ...d.scramble]) * WAR_SCORE.squadronDowned);
    for (const u of p.strikers) taught(u, p.strike === 'SHIPS' ? 'antiShip' : 'airToGround');
    if (d.patrol.length + d.scramble.length) for (const u of [...p.escorts, ...d.patrol, ...d.scramble]) taught(u, 'airToAir');
    for (const u of d.sams) if (!isShieldUnit(u)) taught(u, 'airDefence');
    if (d.sams.length) spendStock(defender, 'interceptor', d.sams.length * STOCKS.perEngagement);
    if (p.strikers.every((u) => munitionOf(u) === 'MUN-02')) spendStock(p.side, 'cruise', p.strikers.length * STOCKS.perSortie);
    for (const u of [...p.strikers, ...p.escorts]) flew.add(u.id);
    onNeutralGround(p.side, p.target);
    civilianHarm(p.side, defender, p.target, isInfra(p.strike) ? 'infra' : 'air', out.targetLoss);
    // A strike on the base craters its runways too.
    if (p.strike === 'AIRBASE' && out.delivered > 0) hitInfra(p.target, 'RUNWAY', Math.min(1, out.targetLoss * 5), p.side, defender);
    recordStrike({
      kind: 'air', side: p.side, against: defender, fromPid: p.strikers[0]?.location, targetPid: p.target, unitType: p.strikers[0]?.type ?? 'FIGHTER', model: p.strikers[0]?.model, at: gameHours,
      outcome: out.delivered <= 0 ? 'repelled' : out.targetLoss >= 0.01 ? 'hit' : 'miss',
      losses: { side: [...p.strikers, ...p.escorts].reduce((n, u) => n + (out.losses.get(u.id) ?? 0) * ORBAT.squadron, 0), against: [...d.patrol, ...d.scramble].reduce((n, u) => n + (out.losses.get(u.id) ?? 0) * ORBAT.squadron, 0) },
      note: `${out.delivered <= 0 ? 'Strike turned back' : `${Math.round(out.targetLoss * 100)}% hit`} at ${provinceName(p.target)}`,
    });
    for (const [id, l] of out.losses) combine(id, l);
    for (const t of d.targets) combine(t.id, specLoss.get(t.id) ?? 0);
    // the rest of what stands there takes the blast's splash
    if (out.delivered > 0) for (const [id, l] of splashOn(units, defender, p.target, d.targets, hp, (u) => where(u))) combine(id, l);
    if (out.delivered > 0) hitInfra(p.target, p.strike, out.targetLoss, p.side, defender);
    // a click strike: the developments are hit on their own account (a second resolution against works), the units above on theirs
    let works = 0;
    if (p.strike === 'AUTO' && out.delivered > 0) { works = hitZone(p.target, hp, gameHours).knocked; }
    const hurt = d.targets.filter((t) => (specLoss.get(t.id) ?? 0) >= 0.01).map((t) => `${isShieldUnit(t) ? shieldLabel(t) : unitName(t)} -${Math.round(Math.min(1, specLoss.get(t.id) ?? 0) * t.strength * 100)}% strength`);
    for (const [id, eq] of out.downedBy) {
      const c = credit.get(id) ?? { downed: 0, intercepts: 0, engaged: true };
      const u = [...p.escorts, ...p.strikers, ...d.patrol, ...d.scramble, ...d.sams, ...route.map((r) => r.u)].find((x) => x.id === id) ?? units.find((x) => x.id === id)!;
      if (SAM_RANGE_KM[u.type] !== undefined) c.intercepts += eq * ORBAT.squadron;
      else c.downed += eq * ORBAT.squadron;
      credit.set(id, c);
    }
    const contested = d.patrol.length + d.scramble.length + d.sams.length + route.length > 0;
    if (contested) for (const u of [...p.strikers, ...p.escorts, ...d.patrol, ...d.scramble]) credit.set(u.id, { ...(credit.get(u.id) ?? { downed: 0, intercepts: 0 }), engaged: true });
    if (p.side === me || defender === me) {
      const ours = p.side === me;
      const lost = [...p.strikers, ...p.escorts].reduce((n, u) => n + (out.losses.get(u.id) ?? 0) * ORBAT.squadron, 0);
      const theirs = [...d.patrol, ...d.scramble].reduce((n, u) => n + (out.losses.get(u.id) ?? 0) * ORBAT.squadron, 0);
      const why = notes.length ? ` ${notes.join(' ')}` : '';
      if (p.strike === 'AUTO') report.push(ours
        ? `Our strike on ${provinceName(p.target)}: ${out.delivered <= 0 ? 'turned back before the target' : `${hurt.length ? hurt.slice(0, 3).join(', ') : 'no unit there was hurt'}${hurt.length > 3 ? ` and ${hurt.length - 3} more` : ''}; ${works ? `${works} development${works > 1 ? 's' : ''} damaged` : 'no development damaged'}`}. ${Math.round(lost)} of our aircraft lost, ${Math.round(theirs)} of theirs.${why}`
        : `Enemy strike on ${provinceName(p.target)}: ${hurt.length ? hurt.slice(0, 3).join(', ') : 'no unit hurt'}; ${works ? `${works} development${works > 1 ? 's' : ''} damaged` : 'no development damaged'}. We downed ${Math.round(lost)} of theirs, lost ${Math.round(theirs)}.${why}`);
      else report.push(ours
        ? `Our strike on ${TARGET_LABEL[p.strike]} at ${provinceName(p.target)}: ${Math.round(out.targetLoss * 100)}% of what was there hit; ${Math.round(lost)} aircraft lost, ${Math.round(theirs)} of theirs downed.${why}`
        : `Enemy strike on ${oursHit(p.strike)} at ${provinceName(p.target)}: ${Math.round(out.targetLoss * 100)}% hit; we downed ${Math.round(lost)} of theirs, lost ${Math.round(theirs)}.${why}`);
    }
  }

  /* -- missiles (slice 7a) ------------------------------------------------------------ */
  // Each battery on a strike mission with a salvo in hand fires it; the SAMs
  // in range intercept what they can (capacity against salvo, config/air
  // MISSILE), and what gets through hits as a strike does.
  const fired = new Set<string>();
  const salvos = new Map<string, Unit[]>();
  for (const u of [...units, ...siloUnits()]) {
    if (u.order?.kind !== 'MISSION' || u.order.mission !== 'STRIKE' || MISSILE_RANGE_KM[u.type] === undefined) continue;
    if ((u.salvos ?? MISSILE.stock) < 1 || !isActive(u) || u.strength <= 0 || distanceKm(u.location, u.order.target) > reachKm(units, u)) continue;
    // Nothing to fire once the national stock of that type is gone.
    const type = missileOf(u);
    if (roundsOf(u.nation)[type] <= 0) continue;
    const k = `${u.nation}|${u.order.target}|${u.order.strike ?? 'UNITS'}|${type}`;
    const list = salvos.get(k);
    if (list) list.push(u);
    else salvos.set(k, [u]);
  }
  const worthNow = worthOf(units);
  for (const [k, batteries] of [...salvos].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [side, targetS, strikeS, id] = k.split('|');
    const type = MISSILES[id as MissileId];
    const target = Number(targetS);
    const strike = strikeS as StrikeTarget;
    const defender = defenderAt(side, target);
    if (!defender) continue;
    const d = defenceOver(units, defender, target, strike, side);
    const power = batteries.reduce((n, b) => n + worthNow(b), 0);
    // each missile is shot at on its own, by the sites with shots left this turn (sim/airFight): past what they can shoot at, the salvo leaks
    const missiles = spendStock(side, id as MissileId, batteries.length * MISSILE.salvo);
    if (missiles <= 0) continue; // another salvo of the same day fired the last of them
    const full = missiles / (batteries.length * MISSILE.salvo) * (strike === 'SHIPS' ? type.ships : type.land);
    const shooters2 = missileShield(units, side, defender, target, d.sams, type, turn, gameHours);
    const met = meetSalvo(missiles, shooters2, `${day}|${k}`);
    useShots(turn, met.spent);
    if (met.spent.size) spendStock(defender, 'interceptor', met.spent.size * STOCKS.perEngagement);
    for (const sm of d.sams) if (met.spent.has(sm.id) && !isShieldUnit(sm)) taught(sm, 'airDefence');
    const intercepted = Math.min(MISSILE.interceptCap, met.stopped / missiles);
    const delivered = power * (1 - intercepted);
    // what the warheads do is the spec dictionary's: each battery's damage on each target's class, through the share the air defence let by
    const through = power > 0 ? delivered / power : 0;
    const shooters = batteries.map((b) => ({ u: b, effect: effectiveness(b) * full }));
    const whereT = (t: Unit) => ({ grounded: domainOfType(t.type) === 'air' && t.order?.kind !== 'MISSION', inPort: !isSea(t.location) });
    const site = drawnBy(d.sams, strike);
    const { hp, spare, siteLoss } = blow(shooters, through, site);
    if (site && siteLoss > 0) combine(site.id, siteLoss);
    const specLoss = new Map<string, number>(d.targets.map((t) => [t.id, strikeLoss(shooters, t, through, d.targets.length, whereT(t)) * spare]));
    const targetLoss = isInfra(strike) ? Math.min(1, hp / ZONE.installation) : d.targets.length ? [...specLoss.values()].reduce((n, v) => n + v, 0) / d.targets.length : 0;
    for (const t of d.targets) combine(t.id, specLoss.get(t.id) ?? 0);
    if (delivered > 0) for (const [id, l] of splashOn(units, defender, target, d.targets, hp, whereT)) combine(id, l);
    if (delivered > 0) hitInfra(target, strike, targetLoss, side, defender);
    // a click strike also hits the developments there, on their own account
    let works = 0;
    if (strike === 'AUTO' && delivered > 0) works = hitZone(target, hp, gameHours).knocked;
    onNeutralGround(side, target);
    civilianHarm(side, defender, target, isInfra(strike) ? 'infra' : 'missile', targetLoss);
    // Intercepts on the records, in missiles.
    for (const [id, n] of met.stoppedBy) {
      const c = credit.get(id) ?? { downed: 0, intercepts: 0, engaged: true };
      c.intercepts += n;
      credit.set(id, c);
    }
    for (const b of batteries) fired.add(b.id);
    doneFiring(batteries, gameHours);
    const words = `${type.name.toLowerCase()}s`;
    recordStrike({
      kind: 'missile', side, against: defender, fromPid: batteries[0].location, targetPid: target, unitType: batteries[0].type, model: batteries[0].model, at: gameHours,
      outcome: intercepted >= 0.95 ? 'intercepted' : delivered > 0 && targetLoss >= 0.01 ? 'hit' : 'miss',
      note: `${type.short} missiles on ${provinceName(target)}: ${Math.round(intercepted * 100)}% intercepted`,
    });
    if (side === me || defender === me) {
      if (strike === 'AUTO') report.push(`${side === me ? 'Our' : 'Enemy'} ${words} on ${provinceName(target)}: ${missiles} ${side === me ? 'fired' : 'incoming'}, ${Math.round(intercepted * missiles)} intercepted; ${d.targets.length ? `${d.targets.length} unit${d.targets.length > 1 ? 's' : ''} hit for ${Math.round(targetLoss * 100)}% of their strength` : 'no unit there'}; ${works ? `${works} development${works > 1 ? 's' : ''} damaged` : 'no development damaged'}.`);
      else report.push(side === me
        ? `Our ${words} on ${TARGET_LABEL[strike]} at ${provinceName(target)}: ${missiles} fired, ${Math.round(intercepted * missiles)} intercepted, ${Math.round(targetLoss * 100)}% hit.`
        : `Enemy ${words} on ${oursHit(strike)} at ${provinceName(target)}: ${missiles} incoming, ${Math.round(intercepted * missiles)} intercepted, ${Math.round(targetLoss * 100)}% hit.`);
    }
  }

  /* -- apply ------------------------------------------------------------------------ */
  for (const [k, n] of points) { const [winner, loser] = k.split('|'); score(winner, loser, 'strike', n); }
  for (const sp of units) if (isShieldUnit(sp) && (losses.get(sp.id) ?? 0) > 0) hitShield(sp.id.slice(SHIELD_ID.length), losses.get(sp.id)!, gameHours);
  units = units.filter((u) => !isShieldUnit(u));
  const gone: Unit[] = [];
  const grounded: Unit[] = [];
  // where a fleet has its oiler and stores with it (P-041)
  const oilers = new Set<string>(); for (const o of units) if (o.type === 'AUXILIARY' && o.strength > 0 && isActive(o)) oilers.add(`${o.nation}|${o.location}`);
  units = units.map((u) => {
    const l = losses.get(u.id);
    const c = credit.get(u.id);
    let v = u;
    if (l !== undefined && l > 0) v = { ...v, strength: v.strength * (1 - l) };
    const learnt = lessons.get(u.id);
    if (learnt) v = { ...v, ...learn(v, [...learnt], COMPETENCE.perBattleDay, gameHours) };
    if (flew.has(v.id)) v = { ...v, readiness: Math.max(0, (v.readiness ?? 1) - SORTIES.tire) };
    else if ((v.readiness ?? 1) < 1) v = { ...v, readiness: Math.min(1, (v.readiness ?? 1) + SORTIES.rest) };
    // Missiles: a salvo spent, and the next brought up a little a day.
    if (MISSILE_RANGE_KM[v.type] !== undefined) {
      const have = v.salvos ?? MISSILE.stock;
      const next = Math.min(MISSILE.stock, have - (fired.has(v.id) ? 1 : 0) + 1 / MISSILE.reloadDays);
      if (next !== have) v = { ...v, salvos: next };
    }
    if (c) {
      v = { ...v, record: { ...v.record, aircraftDowned: v.record.aircraftDowned + c.downed, intercepts: v.record.intercepts + c.intercepts, engagements: v.record.engagements + (c.engaged ? 1 : 0), lastCombat: useSimStore.getState().gameHours } };
    }
    if (RADIUS_KM[v.type] !== undefined && v.order?.kind === 'MISSION' && v.strength < AIR.groundAt) {
      grounded.push(v);
      v = { ...v, order: undefined };
    }
    // (A unit still forming has no strength yet, and is not lost for it.)
    if (isActive(v) && domainOfType(v.type) !== 'land' && v.strength < (domainOfType(v.type) === 'naval' ? NAVAL.sunkAt : 0.05)) gone.push(v);
    // Squadrons and batteries rebuild at base, a little a day, as brigades
    // do (config/combat replacementPerDay) — and the newcomers are green.
    // ...ships only in port: nothing is rebuilt at sea.
    else if (isActive(v) && domainOfType(v.type) !== 'land' && l === undefined && v.strength < 1 && !(v.order?.kind === 'MISSION')
      && !(domainOfType(v.type) === 'naval' && (useWorldStore.getState().provinces.get(v.location)?.isSea ?? false)
        // ...unless a fleet oiler and its stores are with them (P-041).
        && !oilers.has(`${v.nation}|${v.location}`))) {
      const add = Math.min(recoveryPerDay(v), 1 - v.strength);
      v = { ...v, strength: v.strength + add, record: { ...v.record, replaced: v.record.replaced + add } };
    }
    return v;
  });
  for (const [k, v] of Object.entries(repairs(infra, gameHours, struck))) {
    if (v === null) delete infra[k];
    else infra[k] = v;
    infraChanged = true;
  }
  if (infraChanged) {
    useUnitStore.setState({ infra });
    publishInfra(infra);
  }
  const goneIds = new Set(gone.map((u) => u.id));
  useUnitStore.setState((s) => ({ units: units.filter((u) => !goneIds.has(u.id)), rev: s.rev + 1 }));

  // one update per strike, what it hit and how it went (the first few; the rest are folded into one line)
  for (const line of report.slice(0, 6)) notify('MEDIUM', line.split(':')[0], line.slice(line.indexOf(':') + 2), true);
  if (report.length > 6) notify('MEDIUM', `${report.length - 6} more strikes flown`, report.slice(6).join(' '));
  for (const u of grounded) if (u.nation === me) notify('HIGH', `${unitName(u)} is grounded`, 'Too few aircraft left to fly; it rebuilds at its base.');
  for (const u of gone) if (u.nation === me) notify('CRITICAL', `${unitName(u)} is destroyed`);
}

type Credit = Map<string, { downed: number; intercepts: number; engaged: boolean }>;
/** The contest of the skies (sim/airFight): every patrol meets the enemy patrols near enough, and the player hears when a sky changes hands. */
function skyDay(units: readonly Unit[], gameHours: number, on: { combine: (id: string, l: number) => void; taught: (u: Unit, s: Skill) => void; point: (winner: string, loser: string, n: number) => void; credit: Credit }) {
  const me = playerActor();
  const day = Math.floor(gameHours / DAY);
  const flying = units.filter((u) => onPatrol(u) && canFly(u) && u.order?.kind === 'MISSION' && inReach(u, u.order.target));
  const before = useWarfare.getState().skies;
  if (!flying.length && !Object.keys(before).length) return;
  const byId = new Map(flying.map((u) => [u.id, u]));
  const stationOf = (u: Unit) => (u.order as { target: number }).target;
  const worth = worthOf(units);
  const shares = new Map(flying.map((u) => [u.id, sortieShare(u, stationOf(u), gameHours)]));
  const hostile = new Map<string, boolean>();
  const foes = (a: string, b: string) => { const k = a < b ? `${a}|${b}` : `${b}|${a}`; let x = hostile.get(k); if (x === undefined) hostile.set(k, x = a !== b && mapEnemies(a, b) && !gunsQuiet(a, b)); return x; };
  const early = units.filter((u) => u.type === 'AEW' && canFly(u));
  const patrols: Patrol[] = flying.map((u) => {
    const at = stationOf(u), bad = badWeather(at, gameHours);
    return {
      id: u.id, nation: u.nation, type: u.type, station: at, power: worth(u) * shares.get(u.id)!,
      fire: trained(u, 'airToAir', gameHours) * supplyFire(unmetOf(u.nation, 'AMMO')) * (early.some((x) => x.nation === u.nation && inReach(x, at)) ? 1 + AIR.aewBonus : 1) * swing(`${day}|${u.id}|sky`, bad ? 1 : 0),
    };
  });
  const meet = (a: Patrol, b: Patrol) => foes(a.nation, b.nation) && distanceKm(a.station, b.station) <= AIR.patrolRadiusKm;
  // the weaker of two air forces that meet may have the day against the odds, by the one rule every fight has (sim/luck)
  const nations = [...new Set(patrols.map((p) => p.nation))].sort();
  for (let i = 0; i < nations.length; i++) for (let j = i + 1; j < nations.length; j++) {
    if (!foes(nations[i], nations[j])) continue;
    const a = patrols.filter((p) => p.nation === nations[i] && patrols.some((q) => q.nation === nations[j] && meet(p, q)));
    if (!a.length) continue;
    const b = patrols.filter((p) => p.nation === nations[j] && patrols.some((q) => q.nation === nations[i] && meet(p, q)));
    const us = (g: Patrol[]) => g.map((p) => byId.get(p.id)!), sum = (g: Patrol[]) => g.reduce((n, p) => n + p.power, 0), skill = (g: Patrol[]) => meanOf(us(g), (u) => skillOf(u, 'airToAir', gameHours));
    const [weak, strong] = sum(a) < sum(b) ? [a, b] : [b, a];
    const factors = [skill(weak) - skill(strong) > AIR_WAR.skillGap ? 'skill' : '', unmetOf(strong[0].nation, 'AMMO') > 0 ? 'supply' : '', badWeather(strong[0].station, gameHours) ? 'weather' : ''].filter(Boolean);
    if (upset(`${day}|${nations[i]}|${nations[j]}|sky`, Math.abs(meanOf(us(a), generationOf) - meanOf(us(b), generationOf)), factors).happens) for (const p of weak) p.fire *= AIR_WAR.upsetFire;
  }
  const out = contestSky(patrols, meet);
  const lostBy = new Map<string, number>();
  for (const [id, l0] of out.losses) {
    const u = byId.get(id)!, l = l0 * shares.get(id)!;
    on.combine(id, l);
    lostBy.set(id, l * u.strength);
    // the other side's score, shared among those it met
    const against = [...new Set((out.met.get(id) ?? []).map((x) => byId.get(x)!.nation))];
    for (const n of against) on.point(n, u.nation, (l * u.strength * WAR_SCORE.squadronDowned) / against.length);
  }
  for (const [id, foesMet] of out.met) {
    const u = byId.get(id)!, p = patrols.find((x) => x.id === id)!;
    on.taught(u, 'airToAir');
    // worth shot down, in this squadron's own aircraft
    on.credit.set(id, { downed: p.power > 0 ? foesMet.reduce((n, x) => n + (lostBy.get(x) ?? 0) / Math.max(1, out.met.get(x)?.length ?? 1), 0) * ORBAT.squadron : 0, intercepts: 0, engaged: true });
  }
  // what the player's own patrols found
  if (!me) return;
  const over = skyReader(units);
  const stations = [...new Set(flying.filter((u) => u.nation === me).map(stationOf))].sort((a, b) => a - b);
  const now: typeof before = {};
  for (const pid of stations) {
    const theirs = over(pid, (n) => foes(n, me));
    const state = holderOf(over(pid, (n) => n === me || coBelligerents(n, me)), theirs);
    const was = before[pid];
    if (state === null || (theirs <= 0 && was === undefined)) continue;
    if (theirs <= 0) { notify('INFO', `The sky over ${provinceName(pid)} is clear`, 'No enemy fighters are left there.'); continue; }
    now[pid] = state;
    if (state === was) continue;
    const near = (u: Unit) => distanceKm(stationOf(u), pid) <= AIR.patrolRadiusKm;
    const lost = (mine: boolean) => flying.filter((u) => near(u) && (mine ? u.nation === me : foes(u.nation, me))).reduce((n, u) => n + (lostBy.get(u.id) ?? 0) * ORBAT.squadron, 0);
    const tally = `Aircraft lost today: ${Math.round(lost(true))} of ours, ${Math.round(lost(false))} of theirs.`;
    if (state === 'ours') notify('MEDIUM', `We hold the sky over ${provinceName(pid)}`, `Our troops and ships below fight better for it. ${tally}`);
    else if (state === 'theirs') notify('HIGH', `The enemy holds the sky over ${provinceName(pid)}`, `Their troops and ships below fight better for it. ${tally}`);
    else notify('MEDIUM', `Fighters clash over ${provinceName(pid)}`, `Neither side holds the sky. ${tally}`);
  }
  const keys = Object.keys(now);
  if (keys.length !== Object.keys(before).length || keys.some((k) => now[Number(k)] !== before[Number(k)])) useWarfare.setState({ skies: now });
}

/** AI fighters come off patrol when their country's war is over. */
function standDown(fighting: ReadonlySet<string>) {
  const me = playerActor();
  const store = useUnitStore.getState();
  for (const u of store.units) if (u.nation !== me && u.type === 'FIGHTER' && !fighting.has(u.nation) && u.order?.kind === 'MISSION' && u.order.mission === 'PATROL') store.ground(u.id);
}

/** Repairs (GDD 18.3's times): a system knocked out comes back whole when
 *  its time is up; one only damaged, and not struck today, is patched a
 *  little each day. Returns the changes (null: restored). */
function repairs(infra: Record<string, { health: number; until?: number; base?: true }>, gameHours: number, struck: Set<string>) {
  const me = playerActor();
  const out: Record<string, { health: number; until?: number } | null> = {};
  for (const [k, v] of Object.entries(infra)) {
    if (v.base) continue; // a base is mended when its owner pays for it (store/baseHealth)
    const kind = k.split(':')[1] as InfraTarget;
    const pid = Number(k.split(':')[0]);
    if (v.until !== undefined) {
      if (gameHours >= v.until) {
        out[k] = null;
        if (useWorldStore.getState().provinces.get(pid)?.nationId === me) notify('INFO', `${TARGET_LABEL[kind].replace(/^./, (c) => c.toUpperCase())} in ${provinceName(pid)} is repaired`);
      }
    } else if (!struck.has(k)) {
      const health = Math.min(1, v.health + 1 / repairDays(kind));
      out[k] = health >= 1 ? null : { health };
    }
  }
  return out;
}

const foesOrNone = (d: string | null, foes: ReadonlySet<string>) => d === null || foes.has(d);

/** A launcher of the AI's: the first target it has a missile for, with the cheapest type that gets there. */
function aimAt(u: Unit, targets: readonly number[], load: (id: MissileId) => void, fire: (pid: number) => void) {
  for (const pid of targets) {
    const id = missileFor(u, distanceKm(u.location, pid), 'UNITS');
    if (!id) continue;
    load(id); fire(pid);
    return;
  }
}

/** What has to go before the bombers can help the army: batteries and shield sites over the target, and the field of an enemy who has more fighters. */
function openers(side: string, foes: ReadonlySet<string>, target: number): { pid: number; aim: StrikeTarget; most: number }[] {
  const out: { pid: number; aim: StrikeTarget; most: number }[] = [], theirUnits = [...foes].flatMap(unitsOf);
  const cover = new Map<number, number>();
  for (const u of [...theirUnits, ...shieldUnits()]) {
    const km = samKm(u);
    // (batteries are no secret: our own forecast of a strike counts them too, whether or not anybody stands near)
    if (km === undefined || !foes.has(u.nation) || u.strength <= 0 || !isActive(u) || isKnockedOut(u.location, 'POWER')) continue;
    if (distanceKm(u.location, target) <= km) cover.set(u.location, (cover.get(u.location) ?? 0) + u.strength);
  }
  const guns = [...cover].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  if (guns.reduce((n, [, s]) => n + s, 0) >= AI_AIR.shieldsFirst) out.push({ pid: guns[0][0], aim: 'AIR_DEFENCE', most: 2 });
  const fighters = (list: readonly Unit[]) => list.filter((u) => u.type === 'FIGHTER' && isActive(u)).reduce((n, u) => n + u.strength, 0);
  const theirs = new Map<number, number>();
  for (const u of theirUnits) if (u.type === 'FIGHTER' && isActive(u) && !isSea(u.location)) theirs.set(u.location, (theirs.get(u.location) ?? 0) + u.strength);
  if (fighters(theirUnits) > AI_AIR.fieldsFirst * fighters(unitsOf(side))) {
    const field = [...theirs].sort((a, b) => distanceKm(a[0], target) - distanceKm(b[0], target) || b[1] - a[1] || a[0] - b[0])[0];
    if (field) out.push({ pid: field[0], aim: 'AIRBASE', most: 2 });
  }
  return out;
}

/** The day of the week on which one of theirs strikes. */
const dayOf = (id: string): number => { let n = 0; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0; return n % 7; };
/** One of theirs strikes the zone most worth it in a province. */
function hitThere(id: string, pid: number, aim?: 'UNITS' | 'AIRBASE' | 'AIR_DEFENCE', guard?: string): { ok: boolean; reason?: string } {
  const u = launcherById(id), z = u && bestZone(u, pid, aim);
  return z ? strikeZone(guard ? [id, guard] : [id], z.id) : { ok: false, reason: 'Nothing there' };
}
/** Its missile ships, coastal missiles and some of its bombers go for enemy ships in reach, each on its own day of the week, a few a day. */
function* huntShips(side: string, foes: ReadonlySet<string>, own: readonly Unit[], landToo: boolean): Bits {
  if (!useUnitStore.getState().units.some((u) => foes.has(u.nation) && u.strength > 0 && u.type !== 'SUBMARINE' && isSea(u.location) && domainOfType(u.type) === 'naval')) return;
  const today = Math.floor(useSimStore.getState().gameHours / DAY) % 7; let sent = 0; void side;
  for (const u of own) {
    if (sent >= AI_AIR.shipStrikes) return;
    const ship = domainOfType(u.type) === 'naval', missile = MISSILE_RANGE_KM[u.type] !== undefined;
    if (u.order || (!ship && !missile && !AIR_ROLE[u.type]?.airToGround) || u.type === 'FIGHTER' || u.type === 'BALLISTIC' || dayOf(u.id) !== today || (landToo && !ship && dayOf(`${u.id}s`) > 2) || strikerWhyNot(u, true)) continue;
    yield;
    if (seaHunt(u.id, foes)) sent++;
  }
}
/** `enemy`'s idle strike aircraft clear the way, then hit the brigades its army is up against, the biggest gathering in reach first (any AI side, against its foe). */
function* enemyStrikes(enemy: string, foes: ReadonlySet<string>, prey: readonly Unit[]): Bits {
  const store = useUnitStore.getState(), own = unitsOf(enemy);
  const provinces = useWorldStore.getState().provinces;
  // Our brigades it can see on its ground, or massed on the frontier next to
  // ground it holds (slice 8a).
  const view = seenBy(enemy);
  const count = new Map<number, number>();
  // ...or in contact with its own brigades wherever they are — a beachhead
  // across the water (slice 8d), not only its own frontier.
  const oursAt = new Set<number>();
  for (const u of own) if (domainOfType(u.type) === 'land' && isActive(u)) oursAt.add(u.location);
  const near = new Map<number, boolean>(), beside = (pid: number): boolean => { let v = near.get(pid); if (v === undefined) near.set(pid, (v = neighbours(pid).some((nb) => controllerOf(nb) === enemy || oursAt.has(nb)))); return v; };
  for (const u of prey) {
    if (view && !view.has(u.id)) continue;
    const onIts = provinces.get(u.location)?.nationId === enemy;
    const atIts = !onIts && beside(u.location);
    if (onIts || atIts || oursAt.has(u.location)) count.set(u.location, (count.get(u.location) ?? 0) + 1);
  }
  // where its army is going first, then where most of ours stand
  const goals = goalsOf(enemy), wanted = (pid: number) => (goals.includes(pid) || neighbours(pid).some((nb) => goals.includes(nb)) ? 1 : 0);
  const targets = [...count].sort((a, b) => wanted(b[0]) - wanted(a[0]) || b[1] - a[1] || a[0] - b[0]).map(([pid]) => pid);
  const first = targets.length ? openers(enemy, foes, targets[0]) : [];
  const asked = wishOf(enemy);
  // Call off strikes on ground we have left.
  for (const u of own) {
    // ...only strikes on this foe: a nation in two wars keeps the other's.
    if (u.order?.kind === 'MISSION' && (u.order.mission === 'ESCORT' || u.order.mission === 'STRIKE' || u.order.mission === 'PATROL') && !count.has(u.order.target) && !first.some((x) => x.pid === (u.order as { target: number }).target) && !(asked?.what === 'cover' && asked.pid === u.order.target)
      && foesOrNone(defenderAt(enemy, u.order.target), foes)) store.ground(u.id);
  }
  yield* huntShips(enemy, foes, own, count.size > 0);
  if (!count.size) return;
  // each strikes once a turn, on a day of its own, so that the strikes of a week come one after another
  const h = useSimStore.getState().gameHours, today = Math.floor(h / DAY) % 7, sent = new Map<number, number>();
  const cover = own.filter((u) => u.type === 'FIGHTER' && !strikerWhyNot(u)).sort((a, b) => (a.id < b.id ? -1 : 1));
  let guards = Math.floor(cover.length * (1 - AIR_WAR.ai.atHome));
  for (const u of own) {
    // (the AI keeps its ships for the sea war: only the player's missile ships are used as silos)
    if (u.order || domainOfType(u.type) === 'naval') continue;
    const missile = MISSILE_RANGE_KM[u.type] !== undefined;
    if ((!missile && (!AIR_ROLE[u.type]?.airToGround || u.type === 'FIGHTER')) || dayOf(u.id) !== today || strikerWhyNot(u)) continue;
    yield;
    if (missile) { aimAt(u, targets, (id) => store.load(u.id, id), (t) => hitThere(u.id, t, 'UNITS')); continue; }
    const far = reachKm(store.units, u);
    // the sky first: what shields the target, then the field its fighters rise from; the army's own fight after that
    const open = first.find((x) => distanceKm(u.location, x.pid) <= far && (sent.get(x.pid) ?? 0) < x.most);
    const t = open?.pid ?? targets.find((pid) => distanceKm(u.location, pid) <= far);
    if (t === undefined) continue;
    // a fighter squadron flies with it while there are some to spare
    const i = guards > 0 ? cover.findIndex((f) => inReach(f, t)) : -1, guard = i >= 0 ? cover.splice(i, 1)[0].id : undefined;
    if (guard) guards--;
    if (hitThere(u.id, t, open?.aim === 'AIRBASE' || open?.aim === 'AIR_DEFENCE' ? open.aim : undefined, guard).ok) sent.set(t, (sent.get(t) ?? 0) + 1);
  }
  for (const s of readySilos(enemy)) if (dayOf(s.id) === today) aimAt(s, targets, (id) => loadSilo(s.id, id), (t) => hitThere(s.id, t, 'UNITS'));
  // some of its fighters hold the sky over the same fronts; the rest stay down to answer strikes
  const fighters = unitsOf(enemy).filter((u) => u.type === 'FIGHTER' && canFly(u));
  const flying = new Set(fighters.flatMap((u) => (u.order?.kind === 'MISSION' && u.order.mission === 'PATROL' ? [u.order.target] : [])));
  let spare = Math.min(AIR_WAR.ai.patrols, Math.floor(fighters.length * (1 - AIR_WAR.ai.atHome))) - fighters.filter((u) => u.order?.kind === 'MISSION' && u.order.mission === 'PATROL').length;
  const idle = fighters.filter((u) => !u.order).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const pid of targets) {
    if (spare <= 0 || !idle.length) break;
    if ([...flying].some((p) => distanceKm(p, pid) <= AIR.patrolRadiusKm)) continue;
    const i = idle.findIndex((u) => inReach(u, pid));
    if (i < 0) continue;
    const [u] = idle.splice(i, 1);
    if (store.fly(u.id, 'PATROL', pid).ok) { flying.add(pid); spare--; }
  }
}
