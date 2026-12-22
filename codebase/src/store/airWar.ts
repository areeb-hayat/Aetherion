/**
 * ============================================================================
 *  AETHERION — THE AIR WAR, DAY BY DAY  (WAR_MODEL slice 5)
 * ============================================================================
 *  Once a game-day, for every war fought on the map, each side's standing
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
import { rangeFactor, munitionOf } from '@/config/models';
import { turnWord } from '@/lib/turnText';
import { oilRefusal, unmetOf } from '@/sim/stockChannel';
import { STOCK_RULES } from '@/config/stockpiles';
import { SORTIES, STOCKS } from '@/config/warfare';
import { airDefenceFactor, civilianHarm, spendStock, stockOf } from '@/store/warfare';
import { recordStrike } from '@/store/strikeStore';
import { syncCarriers, hostedOn, wingCapacity } from '@/store/carriers';
import { AIR, AIR_ROLE, RADIUS_KM, SAM_RANGE_KM, MISSILE_RANGE_KM, MISSILE, TARGET_LABEL, INFRA_TARGETS, INFRA_FAILS_AT, repairDays, type StrikeTarget, type InfraTarget } from '@/config/air';
import { isKnockedOut } from '@/sim/damageChannel';
import { resetShields, hitShield, isShieldUnit, shieldLabel, shieldUnits, SHIELD_ID } from '@/store/shields';
import { pillage } from '@/sim/buildingChannel';
import { NAVAL_ROLE, NAVAL } from '@/config/naval';
import { ORBAT } from '@/config/units';
import { resolveStrike, type Flyer } from '@/sim/air';
import { fightPower, domainOfType, domainWeight, isActive, unitName, powerDomain, effectiveness, type Unit } from '@/sim/units';
import { strikeLoss, structureHp, splashLoss, ZONE } from '@/sim/specFire';
import { hitZone, mendZones, resetZoneWear } from '@/store/zoneDamage';
import { isSea } from '@/sim/naval';
import { forcesOf } from '@/sim/military';
import { distanceKm } from '@/sim/movement';
import { reachKm } from '@/sim/reach';
import { useUnitStore, recoveryPerDay, mapEnemies, publishInfra, controllerOf } from '@/store/unitStore';
import { neighbours } from '@/sim/graph';
import { mapWars, mapFoesOf, seenBy } from '@/store/landWar';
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

function notify(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'MILITARY',
    severity,
    headline,
    detail,
  });
}

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
/** A carrier hurt below half has its flight deck out: the wing aboard cannot launch (config/naval NAVAL.damagedAt). */
export const deckOut = (u: Unit) => !!u.carrier && (useUnitStore.getState().units.find((c) => c.id === u.carrier)?.strength ?? 0) < NAVAL.damagedAt;
const canFly = (u: Unit) => isActive(u) && !deckOut(u) && u.strength >= AIR.groundAt && RADIUS_KM[u.type] !== undefined && !(needsRunway(u) && isKnockedOut(u.location, 'RUNWAY')) && !oilRefusal(u.nation);
const inReach = (u: Unit, pid: number) => distanceKm(u.location, pid) <= reachKm(useUnitStore.getState().units, u);

/** Worth now, by the domain the unit draws on (squadrons and batteries: air;
 *  brigades: land). */
function worthOf(units: readonly Unit[]) {
  const cache = new Map<string, number>();
  return (u: Unit) => {
    const dom = powerDomain(domainOfType(u.type));
    const k = `${u.nation}|${dom}`;
    let per = cache.get(k);
    if (per === undefined) {
      const w = domainWeight(units, u.nation, dom);
      per = w > 0 ? forcesOf(u.nation)[dom] / w : 0;
      cache.set(k, per);
    }
    // A carrier flies its air wing, not its hull (config/air).
    if (u.type === 'CARRIER') {
      const ak = `${u.nation}|air`;
      let perAir = cache.get(ak);
      if (perAir === undefined) {
        const w = domainWeight(units, u.nation, 'air');
        perAir = w > 0 ? forcesOf(u.nation).air / w : 0;
        cache.set(ak, perAir);
      }
      // ...less the places given to squadrons of their own, which fly on their own account
      const cap = Math.max(1, wingCapacity(u)), own = Math.min(cap, hostedOn(units, u.id).length);
      return perAir * AIR.carrierWingSquadrons * u.strength * (1 - own / cap);
    }
    // unitPower with the per-weight share precomputed.
    // A squadron flying day after day turns out fewer sorties.
    return fightPower(u, per, 1) * (SORTIES.floor + (1 - SORTIES.floor) * (u.readiness ?? 1));
  };
}

interface Package {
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
function defenderAt(side: string, target: number): string | null {
  const holder = controllerOf(target);
  if (mapEnemies(holder, side)) return holder;
  const there = useUnitStore.getState().units.find((u) => u.location === target && mapEnemies(u.nation, side));
  if (there) return there.nation;
  const foes = mapFoesOf(side);
  return foes.length === 1 ? foes[0] : null;
}

/** The defence `defender` puts up over `target`, and the target itself. */
function defenceOver(units: readonly Unit[], defender: string, target: number, strike: StrikeTarget, observer?: string) {
  // Only what the striking side has seen can be hit in the field (slice 7b);
  // installations are always known.
  const view = observer ? seenBy(observer) : undefined;
  const patrol = units.filter((u) => u.nation === defender && u.order?.kind === 'MISSION' && u.order.mission === 'PATROL'
    && canFly(u) && distanceKm(u.order.target, target) <= AIR.patrolRadiusKm);
  const scramble = units.filter((u) => u.nation === defender && u.type === 'FIGHTER' && !u.order && canFly(u) && inReach(u, target));
  const aew = units.some((u) => u.nation === defender && u.type === 'AEW' && canFly(u) && inReach(u, target));
  // A battery whose province's power grid is down is dark (GDD 18.3).
  const sams: Unit[] = units.filter((u) => u.nation === defender && isActive(u) && u.strength > 0 && SAM_RANGE_KM[u.type] !== undefined
    && distanceKm(u.location, target) <= SAM_RANGE_KM[u.type]! * rangeFactor(u) && !isKnockedOut(u.location, 'POWER'));
  // At sea (slice 7c): the fleet's own air defence fires like a SAM belt.
  const fleet = units.filter((u) => u.nation === defender && u.location === target && domainOfType(u.type) === 'naval' && u.type !== 'SUBMARINE' && isActive(u) && u.strength > 0);
  if (fleet.length) sams.push(...fleet);
  const targets = units.filter((u) => u.nation === defender && u.location === target && isActive(u) && u.strength > 0 && (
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

function resolve(units: readonly Unit[], pkg: Package, defender: string) {
  const worth = worthOf(units);
  const fl = (u: Unit): Flyer => ({ id: u.id, type: u.type, power: worth(u) });
  // A ship's anti-air is its share of its power that goes into air defence.
  const jam = airDefenceFactor(units, pkg.side, defender, pkg.target) * (stockOf(defender).interceptor > 0 ? 1 : STOCKS.drySam);
  // Aircraft with cruise missiles in stock release from outside most of the belt.
  const standOff = pkg.strikers.every((u) => munitionOf(u) === 'MUN-02') && stockOf(pkg.side).cruise > 0 ? STOCKS.standOffSam : 1;
  const flSam = (u: Unit): Flyer => ({ ...fl(u), power: worth(u) * (domainOfType(u.type) === 'naval' ? (NAVAL_ROLE[u.type]?.antiAir ?? 0) : 1) * jam * standOff });
  const d = defenceOver(units, defender, pkg.target, pkg.strike, pkg.side);
  const aew = units.some((u) => u.nation === pkg.side && u.type === 'AEW' && canFly(u) && inReach(u, pkg.target));
  // Infrastructure stands up to a strike as one average brigade of its owner
  // (config/air INFRA_TARGETS).
  const owner = useWorldStore.getState().provinces.get(pkg.target)?.nationId ?? defender;
  const lw = domainWeight(units, owner, 'land');
  const targetPower = isInfra(pkg.strike) ? (lw > 0 ? forcesOf(owner).land / lw : 1) : d.targets.reduce((n, u) => n + worth(u), 0);
  let out = resolveStrike(
    { strikers: pkg.strikers.map(fl), escorts: pkg.escorts.map(fl), aew },
    { patrol: d.patrol.map(fl), scramble: d.scramble.map(fl), sams: d.sams.map(flSam), aew: d.aew },
    targetPower,
  );
  // What the strike does is the spec dictionary's (sim/specFire): each striker's damage on the class of each target, through what the
  // escorts, fighters and air defence let past (`through`), shared among the targets. A drone's armour damage, a bomber's structure
  // damage and a fighter's poor bombing are all in those rows.
  const eff = (u: Unit) => effectiveness(u) * (SORTIES.floor + (1 - SORTIES.floor) * (u.readiness ?? 1))
    * (u.type === 'CARRIER' ? Math.max(0, 1 - hostedOn(units, u.id).length / Math.max(1, wingCapacity(u))) : 1);
  const shooters = pkg.strikers.map((u) => ({ u, effect: eff(u) }));
  const potential = pkg.strikers.reduce((n, u) => n + worth(u) * (AIR_ROLE[u.type]?.airToGround ?? 0), 0);
  const through = potential > 0 ? Math.min(1, out.delivered / potential) : 0;
  const where = (t: Unit) => ({ grounded: domainOfType(t.type) === 'air' && t.order?.kind !== 'MISSION', inPort: !isSea(t.location) });
  const specLoss = new Map<string, number>();
  for (const t of d.targets) specLoss.set(t.id, strikeLoss(shooters, t, through, d.targets.length, where(t)));
  const hp = structureHp(shooters, through);
  const mean = d.targets.length ? [...specLoss.values()].reduce((n, v) => n + v, 0) / d.targets.length : 0;
  out = { ...out, targetLoss: isInfra(pkg.strike) ? Math.min(1, hp / ZONE.installation) : mean };
  return { out, d, specLoss, hp, where };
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
  const strikers = units.filter((u) => strikerIds.includes(u.id));
  if (!strikers.length) return null;
  const side = strikers[0].nation;
  const defender = units.find((u) => u.location === target && mapEnemies(u.nation, side))?.nation
    ?? defenderAt(side, target);
  if (!defender) return null;
  const { out, d } = resolve(units, { side, target, strike, strikers, escorts: units.filter((u) => escortIds.includes(u.id)) }, defender);
  const lostAircraft = [...strikerIds, ...escortIds].reduce((n, id) => n + (out.losses.get(id) ?? 0) * ORBAT.squadron, 0);
  return {
    lostAircraft,
    /** Of which, the strike aircraft themselves. */
    strikersLost: strikerIds.reduce((n, id) => n + (out.losses.get(id) ?? 0) * ORBAT.squadron, 0),
    targetLoss: out.targetLoss,
    interceptors: d.patrol.length + d.scramble.length,
    sams: d.sams.length,
    targets: d.targets.length,
  };
}

export function airWarDay(gameHours: number) {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  syncCarriers(); // squadrons on a carrier stand where it stands
  mendZones(gameHours); // the works hit by earlier strikes are patched a little
  const wars = mapWars();
  const me = playerActor();
  if (!wars.length) {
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

  /* -- every AI side's strikes (slice 8b: both sides of an AI-vs-AI war) -------- */
  for (const w of wars) {
    for (const [mine, theirs] of [[w.attackers, w.defenders], [w.defenders, w.attackers]] as const) {
      const foes = new Set(theirs);
      for (const s of mine) if (s !== me) enemyStrikes(s, foes);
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
  const hitInfra = (target: number, strike: StrikeTarget, targetLoss: number, side: string, defender: string) => {
    if (!isInfra(strike)) return;
    const k = `${target}:${strike}`;
    const cur = infra[k] ?? { health: 1 };
    const health = Math.max(0, cur.health - targetLoss);
    const down = health <= INFRA_FAILS_AT;
    infra[k] = { health, until: down ? gameHours + repairDays(strike) * DAY : cur.until };
    struck.add(k);
    infraChanged = true;
    if (down && cur.until === undefined) pillage(target, 'strike', gameHours);
    if (down && cur.until === undefined && (side === me || defender === me)) {
      notify(side === me ? 'HIGH' : 'CRITICAL', `${TARGET_LABEL[strike].replace(/^the /, '').replace(/^./, (c) => c.toUpperCase())} knocked out in ${provinceName(target)}`,
        `${INFRA_TARGETS[strike].effect.replace(/^./, (c) => c.toUpperCase())} — about ${turnWord(repairDays(strike))} to repair.`);
    }
  };
  for (const p of [...packages.values()].sort((a, b) => (a.side + a.target < b.side + b.target ? -1 : 1))) {
    // no ammunition, no attack (patrols and cover still fly)
    if (unmetOf(p.side, 'AMMO') > STOCK_RULES.bite.refuseAbove) continue;
    const defender = defenderAt(p.side, p.target);
    if (!defender) continue;
    const { out, d, specLoss, hp, where } = resolve(units, p, defender);
    if (d.sams.length) spendStock(defender, 'interceptor', d.sams.length * STOCKS.perEngagement);
    if (p.strikers.every((u) => munitionOf(u) === 'MUN-02')) spendStock(p.side, 'cruise', p.strikers.length * STOCKS.perSortie);
    for (const u of [...p.strikers, ...p.escorts]) flew.add(u.id);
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
      const u = units.find((x) => x.id === id)!;
      if (SAM_RANGE_KM[u.type] !== undefined) c.intercepts += eq * ORBAT.squadron;
      else c.downed += eq * ORBAT.squadron;
      credit.set(id, c);
    }
    const contested = d.patrol.length + d.scramble.length + d.sams.length > 0;
    if (contested) for (const u of [...p.strikers, ...p.escorts, ...d.patrol, ...d.scramble]) credit.set(u.id, { ...(credit.get(u.id) ?? { downed: 0, intercepts: 0 }), engaged: true });
    if (p.side === me || defender === me) {
      const ours = p.side === me;
      const lost = [...p.strikers, ...p.escorts].reduce((n, u) => n + (out.losses.get(u.id) ?? 0) * ORBAT.squadron, 0);
      const theirs = [...d.patrol, ...d.scramble].reduce((n, u) => n + (out.losses.get(u.id) ?? 0) * ORBAT.squadron, 0);
      if (p.strike === 'AUTO') report.push(ours
        ? `Our strike on ${provinceName(p.target)}: ${out.delivered <= 0 ? 'turned back before the target' : `${hurt.length ? hurt.slice(0, 3).join(', ') : 'no unit there was hurt'}${hurt.length > 3 ? ` and ${hurt.length - 3} more` : ''}; ${works ? `${works} development${works > 1 ? 's' : ''} damaged` : 'no development damaged'}`}. ${lost.toFixed(1)} of our aircraft lost, ${theirs.toFixed(1)} of theirs.`
        : `Enemy strike on ${provinceName(p.target)}: ${hurt.length ? hurt.slice(0, 3).join(', ') : 'no unit hurt'}; ${works ? `${works} development${works > 1 ? 's' : ''} damaged` : 'no development damaged'}. We downed ${lost.toFixed(1)} of theirs, lost ${theirs.toFixed(1)}.`);
      else report.push(ours
        ? `Our strike on ${TARGET_LABEL[p.strike]} at ${provinceName(p.target)}: ${Math.round(out.targetLoss * 100)}% of what was there hit; ${lost.toFixed(1)} aircraft lost, ${theirs.toFixed(1)} of theirs downed.`
        : `Enemy strike on ${oursHit(p.strike)} at ${provinceName(p.target)}: ${Math.round(out.targetLoss * 100)}% hit; we downed ${lost.toFixed(1)} of theirs, lost ${theirs.toFixed(1)}.`);
    }
  }

  /* -- missiles (slice 7a) ------------------------------------------------------------ */
  // Each battery on a strike mission with a salvo in hand fires it; the SAMs
  // in range intercept what they can (capacity against salvo, config/air
  // MISSILE), and what gets through hits as a strike does.
  const fired = new Set<string>();
  const salvos = new Map<string, Unit[]>();
  for (const u of units) {
    if (u.order?.kind !== 'MISSION' || u.order.mission !== 'STRIKE' || MISSILE_RANGE_KM[u.type] === undefined) continue;
    if ((u.salvos ?? MISSILE.stock) < 1 || !isActive(u) || u.strength <= 0 || distanceKm(u.location, u.order.target) > reachKm(units, u)) continue;
    // Nothing to fire once the national stock is gone.
    if (stockOf(u.nation)[u.type === 'BALLISTIC' ? 'ballistic' : 'cruise'] <= 0) continue;
    // a missile ship fires cruise missiles: it is grouped and intercepted as a cruise salvo
    const k = `${u.nation}|${u.order.target}|${u.order.strike ?? 'UNITS'}|${u.type === 'BALLISTIC' ? 'BALLISTIC' : 'CRUISE'}`;
    const list = salvos.get(k);
    if (list) list.push(u);
    else salvos.set(k, [u]);
  }
  const worthNow = worthOf(units);
  for (const [k, batteries] of [...salvos].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [side, targetS, strikeS, kind] = k.split('|');
    const target = Number(targetS);
    const strike = strikeS as StrikeTarget;
    const defender = defenderAt(side, target);
    if (!defender) continue;
    const d = defenceOver(units, defender, target, strike, side);
    const power = batteries.reduce((n, b) => n + worthNow(b), 0);
    const table = MISSILE.intercept[kind as 'BALLISTIC' | 'CRUISE'];
    // A warship's air defence engages missiles as a battery of its class
    // does: area defence, so half against a ballistic missile.
    const effOf = (sm: Unit) => (domainOfType(sm.type) === 'naval' ? (NAVAL_ROLE[sm.type]?.antiAir ?? 0) * (table.SAM_LONG ?? 0) : table[sm.type] ?? 0);
    spendStock(side, kind === 'BALLISTIC' ? 'ballistic' : 'cruise', batteries.length * MISSILE.salvo);
    const dry = stockOf(defender).interceptor > 0 ? 1 : STOCKS.drySam;
    const capacity = d.sams.reduce((n, sm) => n + worthNow(sm) * effOf(sm), 0) * airDefenceFactor(units, side, defender, target) * dry;
    if (capacity > 0) spendStock(defender, 'interceptor', d.sams.length * STOCKS.perEngagement);
    const intercepted = power > 0 ? Math.min(MISSILE.interceptCap, capacity / power) : 0;
    const delivered = power * (1 - intercepted);
    // what the warheads do is the spec dictionary's: each battery's damage on each target's class, through the share the air defence let by
    const through = power > 0 ? delivered / power : 0;
    const shooters = batteries.map((b) => ({ u: b, effect: effectiveness(b) }));
    const whereT = (t: Unit) => ({ grounded: domainOfType(t.type) === 'air' && t.order?.kind !== 'MISSION', inPort: !isSea(t.location) });
    const specLoss = new Map<string, number>(d.targets.map((t) => [t.id, strikeLoss(shooters, t, through, d.targets.length, whereT(t))]));
    const hp = structureHp(shooters, through);
    const targetLoss = isInfra(strike) ? Math.min(1, hp / ZONE.installation) : d.targets.length ? [...specLoss.values()].reduce((n, v) => n + v, 0) / d.targets.length : 0;
    for (const t of d.targets) combine(t.id, specLoss.get(t.id) ?? 0);
    if (delivered > 0) for (const [id, l] of splashOn(units, defender, target, d.targets, hp, whereT)) combine(id, l);
    if (delivered > 0) hitInfra(target, strike, targetLoss, side, defender);
    // a click strike also hits the developments there, on their own account
    let works = 0;
    if (strike === 'AUTO' && delivered > 0) works = hitZone(target, hp, gameHours).knocked;
    civilianHarm(side, defender, target, isInfra(strike) ? 'infra' : 'missile', targetLoss);
    // Intercepts on the records, in missiles.
    const missiles = batteries.length * MISSILE.salvo;
    if (capacity > 0) {
      for (const sm of d.sams) {
        const share = (worthNow(sm) * effOf(sm)) / capacity;
        if (share <= 0) continue;
        const c = credit.get(sm.id) ?? { downed: 0, intercepts: 0, engaged: true };
        c.intercepts += missiles * intercepted * share;
        credit.set(sm.id, c);
      }
    }
    for (const b of batteries) fired.add(b.id);
    recordStrike({
      kind: 'missile', side, against: defender, fromPid: batteries[0].location, targetPid: target, unitType: batteries[0].type, model: batteries[0].model, at: gameHours,
      outcome: intercepted >= 0.95 ? 'intercepted' : delivered > 0 && targetLoss >= 0.01 ? 'hit' : 'miss',
      note: `${kind === 'BALLISTIC' ? 'Ballistic' : 'Cruise'} missiles on ${provinceName(target)}: ${Math.round(intercepted * 100)}% intercepted`,
    });
    if (side === me || defender === me) {
      if (strike === 'AUTO') report.push(`${side === me ? 'Our' : 'Enemy'} ${kind === 'BALLISTIC' ? 'ballistic' : 'cruise'} missiles on ${provinceName(target)}: ${missiles} ${side === me ? 'fired' : 'incoming'}, ${Math.round(intercepted * missiles)} intercepted; ${d.targets.length ? `${d.targets.length} unit${d.targets.length > 1 ? 's' : ''} hit for ${Math.round(targetLoss * 100)}% of their strength` : 'no unit there'}; ${works ? `${works} development${works > 1 ? 's' : ''} damaged` : 'no development damaged'}.`);
      else report.push(side === me
        ? `Our ${kind === 'BALLISTIC' ? 'ballistic' : 'cruise'} missiles on ${TARGET_LABEL[strike]} at ${provinceName(target)}: ${missiles} fired, ${Math.round(intercepted * missiles)} intercepted, ${Math.round(targetLoss * 100)}% hit.`
        : `Enemy ${kind === 'BALLISTIC' ? 'ballistic' : 'cruise'} missiles on ${oursHit(strike)} at ${provinceName(target)}: ${missiles} incoming, ${Math.round(intercepted * missiles)} intercepted, ${Math.round(targetLoss * 100)}% hit.`);
    }
  }

  /* -- apply ------------------------------------------------------------------------ */
  for (const sp of units) if (isShieldUnit(sp) && (losses.get(sp.id) ?? 0) > 0) hitShield(sp.id.slice(SHIELD_ID.length), losses.get(sp.id)!, gameHours);
  units = units.filter((u) => !isShieldUnit(u));
  const gone: Unit[] = [];
  const grounded: Unit[] = [];
  units = units.map((u) => {
    const l = losses.get(u.id);
    const c = credit.get(u.id);
    let v = u;
    if (l !== undefined && l > 0) v = { ...v, strength: v.strength * (1 - l) };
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
        && !units.some((o) => o.type === 'AUXILIARY' && o.nation === v.nation && o.location === v.location && o.strength > 0 && isActive(o)))) {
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
  for (const line of report.slice(0, 6)) notify('MEDIUM', line.split(':')[0], line.slice(line.indexOf(':') + 2));
  if (report.length > 6) notify('MEDIUM', `${report.length - 6} more strikes flown`, report.slice(6).join(' '));
  for (const u of grounded) if (u.nation === me) notify('HIGH', `${unitName(u)} is grounded`, 'Too few aircraft left to fly; it rebuilds at its base.');
  for (const u of gone) if (u.nation === me) notify('CRITICAL', `${unitName(u)} is destroyed`);
}

/** Repairs (GDD 18.3's times): a system knocked out comes back whole when
 *  its time is up; one only damaged, and not struck today, is patched a
 *  little each day. Returns the changes (null: restored). */
function repairs(infra: Record<string, { health: number; until?: number }>, gameHours: number, struck: Set<string>) {
  const me = playerActor();
  const out: Record<string, { health: number; until?: number } | null> = {};
  for (const [k, v] of Object.entries(infra)) {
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

/** `enemy`'s idle strike aircraft hit the province in reach holding the
 *  most of `me`'s brigades on its ground (any AI side, against its foe). */
function enemyStrikes(enemy: string, foes: ReadonlySet<string>) {
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  // Our brigades it can see on its ground, or massed on the frontier next to
  // ground it holds (slice 8a).
  const view = seenBy(enemy);
  const count = new Map<number, number>();
  // ...or in contact with its own brigades wherever they are — a beachhead
  // across the water (slice 8d), not only its own frontier.
  const oursAt = new Set<number>();
  for (const u of store.units) if (u.nation === enemy && domainOfType(u.type) === 'land' && isActive(u)) oursAt.add(u.location);
  for (const u of store.units) {
    if (!foes.has(u.nation) || domainOfType(u.type) !== 'land' || (view && !view.has(u.id))) continue;
    const onIts = provinces.get(u.location)?.nationId === enemy;
    const atIts = !onIts && [...neighbours(u.location)].some((nb) => controllerOf(nb) === enemy || oursAt.has(nb));
    if (onIts || atIts || oursAt.has(u.location)) count.set(u.location, (count.get(u.location) ?? 0) + 1);
  }
  // Call off strikes on ground we have left.
  for (const u of store.units) {
    // ...only strikes on this foe: a nation in two wars keeps the other's.
    if (u.nation === enemy && u.order?.kind === 'MISSION' && u.order.mission === 'STRIKE' && !count.has(u.order.target)
      && foesOrNone(defenderAt(enemy, u.order.target), foes)) store.ground(u.id);
  }
  if (!count.size) return;
  const targets = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([pid]) => pid);
  for (const u of store.units) {
    // (the AI keeps its ships for the sea war: only the player's missile ships are used as silos)
    if (u.nation !== enemy || u.order || domainOfType(u.type) === 'naval') continue;
    const missile = MISSILE_RANGE_KM[u.type] !== undefined;
    if (missile ? (u.salvos ?? MISSILE.stock) < 1 : !canFly(u) || !AIR_ROLE[u.type]?.airToGround || u.type === 'FIGHTER') continue;
    const t = targets.find((pid) => distanceKm(u.location, pid) <= reachKm(store.units, u));
    if (t !== undefined) store.fly(u.id, 'STRIKE', t, 'UNITS');
  }
}
