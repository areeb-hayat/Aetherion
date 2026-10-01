/**
 * ============================================================================
 *  AETHERION — THE LAND WAR, DAY BY DAY  (WAR_MODEL slice 3)
 * ============================================================================
 *  Once a game-day, for every war the player is fighting on the map:
 *
 *    1  the enemy's order of battle is on the map (raised the day it starts)
 *    2  every province with both sides' brigades in it is a battle: one day of
 *       sim/combat, losses applied, artillery firing in from next door
 *    3  a brigade broken below half strength falls back to an adjacent
 *       province its side holds — or, with nowhere to go, surrenders
 *    4  a battle with one side left is over: the attacker takes the province,
 *       or the defender has held it — and every unit in it has it on its record
 *    5  units out of contact on their own ground take replacements
 *    6  the enemy's idle brigades march on ours inside their country (a
 *       minimal defence — the AI commanders are slice 8)
 *    7  peace: what was occupied and not transferred goes back, and every
 *       unit standing on foreign ground goes home
 *    8  each war's front is published from the provinces held (controlChannel)
 *
 *  Deterministic throughout: provinces in id order, units by id.
 */
import { COMBAT, ROLES, SUPPLY, DETECTION, TERRAIN_COMBAT, OFFENSIVE } from '@/config/combat';
import { NAVAL, AMPHIBIOUS } from '@/config/naval';
import { portCell } from '@/sim/naval';
import { DEV_SLOTS } from '@/config/infrastructure';
import { WAR_RULES } from '@/config/war';
import { seenSet } from '@/sim/detection';
import { tiesFrom, coverage } from '@/sim/intelligence';
import { yearsElapsed } from '@/sim/growth';
import { supplyField, supplyLevel, supplyFactor } from '@/sim/supply';
import { anyKnockedOut, isKnockedOut } from '@/sim/damageChannel';
import { RAIL_SEVERED_SUPPLY } from '@/config/air';
import { TERRITORY } from '@/config/territory';
import { dayOfBattle, terrainClassOf, type Fighter } from '@/sim/combat';
import { unitPower, domainOfType, domainWeight, isActive, unitName, type Unit } from '@/sim/units';
import { forcesOf } from '@/sim/military';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { pairKey, inDefencePact } from '@/sim/diplomacy';
import { publishControl } from '@/sim/controlChannel';
import { capitalProvinceOf } from '@/sim/territory';
import { baseInfra } from '@/sim/infrastructure';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { useUnitStore, mapEnemies, controllerOf } from '@/store/unitStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

const DAY = 24;
let lastDay = -1;
/** Wars fought on the map last time we looked — to notice one ending. */
let fought = new Set<string>();
/** Who has fought in each battle so far, for the records when it ends. */
/** Each side's supply field, until control or the alliances change. */
const fieldCache = new Map<string, { key: string; field: Map<number, number> }>();
let controlSeen: Record<number, string> | null = null;
let controlVer = 0;
/** A version number for the control map: it is replaced, never mutated, so
 *  identity is enough. */
function controlVersion(c: Record<number, string>): number {
  if (c !== controlSeen) {
    controlSeen = c;
    controlVer++;
  }
  return controlVer;
}
let treatiesSeen: unknown = null;
let treatyVer = 0;
function treatyVersion(t: unknown): number {
  if (t !== treatiesSeen) {
    treatiesSeen = t;
    treatyVer++;
  }
  return treatyVer;
}
/** What each side saw at the last pass: observer -> enemy unit ids. */
let seen = new Map<string, Set<string>>();
/** Has `observer` seen enemy unit `id`? Before any pass: no. */
export const seenBy = (observer: string): ReadonlySet<string> | undefined => seen.get(observer);
let battles = new Map<number, { attackers: Set<string>; defenders: Set<string>; attacker: string; defender: string }>();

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
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

/** The wars fought on the map: those the player is a principal of. */
export function mapWars(): { pk: string; me: string; enemy: string; attacker: string; defender: string }[] {
  const me = playerActor();
  if (!me) return [];
  const out = [];
  for (const [pk, w] of Object.entries(useDiplomacyStore.getState().wars)) {
    if (w.attacker === me || w.defender === me) out.push({ pk, me, enemy: w.attacker === me ? w.defender : w.attacker, attacker: w.attacker, defender: w.defender });
  }
  return out.sort((a, b) => (a.pk < b.pk ? -1 : 1));
}

function fortTier(pid: number): number {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p) return 0;
  const built = p.nationId === playerActor() ? (useEconomyStore.getState().built[pid]?.fortification ?? 0) : 0;
  return baseInfra(p, devIndex(perCapitaFor(p.nationId))).fortification + built;
}

/** The front a map-fought war stands at: the existing settlement rule
 *  (config/territory) read backwards. Holding a share `s` of the enemy's
 *  provinces is worth the front that would transfer that share at a peace —
 *  nothing below `minFront`, all of `maxShare` at 100. Each side's holdings
 *  push the front its own way. */
export function frontFromHoldings(attackerShare: number, defenderShare: number): number {
  const f = (s: number) => (s > 0 ? TERRITORY.minFront + (100 - TERRITORY.minFront) * Math.min(1, s / TERRITORY.maxShare) : 0);
  return Math.max(-100, Math.min(100, f(attackerShare) - f(defenderShare)));
}

export function publishFronts() {
  const control = useUnitStore.getState().control;
  const owners = useWorldStore.getState().provinces;
  const occupied = new Map<string, number[]>();
  for (const [pidS, occupier] of Object.entries(control)) {
    const pid = Number(pidS);
    const owner = owners.get(pid)?.nationId;
    if (!owner) continue;
    const k = `${occupier}>${owner}`;
    const list = occupied.get(k);
    if (list) list.push(pid);
    else occupied.set(k, [pid]);
  }
  const fronts = new Map<string, number>();
  for (const w of mapWars()) {
    const share = (occupier: string, owner: string) => (occupied.get(`${occupier}>${owner}`)?.length ?? 0) / Math.max(1, provincesOf(owner).length);
    fronts.set(w.pk, frontFromHoldings(share(w.attacker, w.defender), share(w.defender, w.attacker)));
  }
  publishControl(fronts, occupied);
}

export function resetLandWar() {
  lastDay = -1;
  seen = new Map();
  fieldCache.clear();
  fought = new Set();
  battles = new Map();
  publishFronts();
}

export function landWarDay(gameHours: number) {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  const wars = mapWars();
  const store = useUnitStore.getState();
  const me = playerActor();

  /* -- 7. peace: wars that have ended --------------------------------------- */
  const live = new Set(wars.map((w) => w.pk));
  for (const pk of fought) if (!live.has(pk)) endOfWar(pk);
  fought = live;
  if (wars.length === 0) {
    if (battles.size) battles = new Map();
    return;
  }

  /* -- 1. the enemy on the map ------------------------------------------------ */
  for (const w of wars) store.ensureOrbat(w.enemy);

  /* -- supply (slice 4): every side's lines, traced from home ------------------ */
  const units0 = useUnitStore.getState().units;
  const sides = new Set<string>();
  for (const w of wars) {
    sides.add(w.me);
    sides.add(w.enemy);
  }
  const supplyOf = new Map<string, { level: number; cutDays: number }>();
  const newlyCut: Unit[] = [];
  const d = useDiplomacyStore.getState();
  for (const n of [...sides].sort()) {
    const allied = new Map<string, boolean>();
    const passable = (pid: number) => {
      const holder = controllerOf(pid);
      if (holder === n) return true;
      let v = allied.get(holder);
      if (v === undefined) {
        v = !!holder && (inDefencePact(n, holder) || d.pairMods(n, holder).treaties.includes('ALLIANCE'));
        allied.set(holder, v);
      }
      return v;
    };
    // The domestic hub is the capital; with it lost, whatever home ground is
    // still held. Reused until control or the alliances change.
    const key = `${controlVersion(useUnitStore.getState().control)}|${treatyVersion(d.treaties)}`;
    let field = fieldCache.get(n)?.key === key ? fieldCache.get(n)!.field : undefined;
    if (!field) {
      const capital = capitalProvinceOf(n);
      const sources = capital !== null && controllerOf(capital) === n ? [capital] : provincesOf(n).filter((pid) => controllerOf(pid) === n);
      const owners = useWorldStore.getState().provinces;
      field = supplyField(sources, passable, (pid) => owners.get(pid)?.nationId === n && controllerOf(pid) === n);
      fieldCache.set(n, { key, field });
    }

    // GDD 18.3: a severed rail line cuts the supply that must pass it by 70%.
    // Traced again around every severed province; a unit only reachable
    // through one gets 30% of its line.
    let clear: Map<number, number> | null = null;
    if (anyKnockedOut()) {
      const capital = capitalProvinceOf(n);
      const owners = useWorldStore.getState().provinces;
      const sources = capital !== null && controllerOf(capital) === n && !isKnockedOut(capital, 'RAIL') ? [capital] : provincesOf(n).filter((pid) => controllerOf(pid) === n && !isKnockedOut(pid, 'RAIL'));
      clear = supplyField(sources, (pid) => passable(pid) && !isKnockedOut(pid, 'RAIL'), (pid) => owners.get(pid)?.nationId === n && controllerOf(pid) === n);
    }
    for (const u of units0) {
      if (u.nation !== n || domainOfType(u.type) !== 'land' || !isActive(u)) continue;
      let level = supplyLevel(field.get(u.location));
      if (clear && level > 0 && !clear.has(u.location)) level *= RAIL_SEVERED_SUPPLY;
      const cutDays = level > 0 ? 0 : (u.cutDays ?? 0) + 1;
      supplyOf.set(u.id, { level, cutDays });
      if (cutDays === 1) newlyCut.push(u);
    }
  }
  const units = units0.map((u) => {
    const sp = supplyOf.get(u.id);
    return sp ? { ...u, supply: sp.level, cutDays: sp.cutDays } : u;
  });
  const cutMine = newlyCut.filter((u) => u.nation === me);
  if (cutMine.length) notify('CRITICAL', `${cutMine.length === 1 ? unitName(cutMine[0]) + ' is' : `${cutMine.length} of our brigades are`} cut off`, `No line home through ground we hold. They lose 5% of their fighting strength a day, and surrender in ${SUPPLY.surrenderDays} days unless the line is reopened.`);
  const cutTheirs = newlyCut.filter((u) => u.nation !== me);
  if (cutTheirs.length) notify('HIGH', `We have cut off ${cutTheirs.length} enemy brigade${cutTheirs.length === 1 ? '' : 's'}`, `They surrender in ${SUPPLY.surrenderDays} days unless they break out.`);

  /* -- landings (slice 7d) ------------------------------------------------------------- */
  // A brigade at sea comes ashore when it is due — if our warships still hold
  // the sea off the beach and the enemy's do not; otherwise it is turned back.
  const landedToday = new Set<string>();
  {
    const due = units.filter((u) => u.order?.kind === 'LANDING' && gameHours >= u.order.until);
    if (due.length) {
      const surfaceAt = (cell: number, nation: string) => units.some((x) => x.nation === nation && x.location === cell && domainOfType(x.type) === 'naval' && x.type !== 'SUBMARINE' && x.strength >= NAVAL.damagedAt);
      const outcome = new Map<string, number | null>();
      for (const u of due) {
        const dest = (u.order as { dest: number }).dest;
        const cell = portCell(dest);
        const foe = controllerOf(dest);
        const held = cell !== null && surfaceAt(cell, u.nation) && !surfaceAt(cell, foe);
        outcome.set(u.id, held ? dest : null);
        if (held) landedToday.add(u.id);
        if (u.nation === me) {
          notify(held ? 'HIGH' : 'CRITICAL', held ? `${unitName(u)} lands at ${provinceName(dest)}` : `The landing at ${provinceName(dest)} is turned back`,
            held ? 'Ashore under the guns of our ships.' : 'We no longer hold the sea off the beach.');
        }
      }
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!outcome.has(u.id)) continue;
        const to = outcome.get(u.id);
        units[i] = to === null ? { ...u, order: undefined } : { ...u, location: to!, order: undefined };
      }
    }
  }

  /* -- what each side sees (slice 7b) ---------------------------------------------- */
  // Yesterday's view decides an ambush: by the time a battle starts the
  // attacker is in contact, and contact sees everything.
  const sawYesterday = seen;
  seen = new Map();
  {
    const ties = tiesFrom(useDiplomacyStore.getState());
    const years = yearsElapsed(gameHours);
    const land = (n: string) => units.filter((u) => u.nation === n && domainOfType(u.type) === 'land' && isActive(u) && u.strength > 0);
    for (const w of wars) {
      for (const [obs, foe] of [[w.me, w.enemy], [w.enemy, w.me]] as const) {
        const orbits = units.filter((u) => u.nation === obs && u.type === 'DRONE_ISR' && u.order?.kind === 'MISSION' && u.order.mission === 'PATROL').map((u) => (u.order as { target: number }).target);
        const set = seenSet(land(foe), land(obs), (pid) => controllerOf(pid) === obs, orbits, coverage(obs, foe, 'GEOINT', years, ties));
        const prev = seen.get(obs);
        seen.set(obs, prev ? new Set([...prev, ...set]) : set);
      }
    }
  }

  /* -- 2–4. battles ------------------------------------------------------------- */
  const at = new Map<number, Unit[]>();
  for (const u of units) {
    if (domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u)) continue;
    const list = at.get(u.location);
    if (list) list.push(u);
    else at.set(u.location, [u]);
  }
  // What each nation's brigades are worth (domain power over active weight).
  const worth = new Map<string, { power: number; weight: number }>();
  const value = (u: Unit) => {
    let w = worth.get(u.nation);
    if (!w) {
      w = { power: forcesOf(u.nation).land, weight: domainWeight(units, u.nation, 'land') };
      worth.set(u.nation, w);
    }
    return unitPower(u, w.power, w.weight);
  };
  // What it fights at: its share of national power, at the supply it has.
  const fighter = (u: Unit): Fighter => ({ id: u.id, type: u.type, power: value(u) * supplyFactor(u.supply ?? 1, u.cutDays ?? 0) });

  const losses = new Map<string, number>();
  const engagedToday = new Set<string>();
  for (const [pid, here] of [...at].sort((a, b) => a[0] - b[0])) {
    const holder = controllerOf(pid);
    const attackers = here.filter((u) => mapEnemies(u.nation, holder));
    const holders = here.filter((u) => u.nation === holder);
    if (attackers.length === 0 || holders.length === 0) continue;
    const attNation = attackers[0].nation;
    // Artillery next door, each side's own ground, out of contact.
    const support = (nation: string) => {
      const out: Fighter[] = [];
      for (const nb of neighbours(pid)) {
        if (controllerOf(nb) !== nation) continue;
        for (const u of at.get(nb) ?? []) {
          if (u.nation === nation && ROLES[u.type]?.support && !(at.get(nb) ?? []).some((v) => mapEnemies(v.nation, nation))) out.push(fighter(u));
        }
      }
      return out;
    };
    const p = useWorldStore.getState().provinces.get(pid)!;
    // An ambush: the first day of a battle in close terrain against defenders
    // the attacker had not seen.
    const fresh = !battles.has(pid);
    const unseen = holders.every((h) => !(sawYesterday.get(attNation)?.has(h.id) ?? false));
    const ambush = fresh && unseen && TERRAIN_COMBAT[terrainClassOf(p)].close;
    // An opposed landing: the first day, everyone who came ashore today
    // attacks at the crossing penalty.
    const assault = fresh && attackers.some((a) => landedToday.has(a.id));
    const day = dayOfBattle(attackers.map(fighter), holders.map(fighter), terrainClassOf(p), fortTier(pid), support(attNation), support(holder), ambush ? DETECTION.ambush : 1, assault ? 1 - AMPHIBIOUS.assaultPenalty : 1);
    if (ambush && (attNation === me || holder === me)) {
      notify('HIGH', attNation === me ? `Ambush at ${provinceName(pid)}` : `Our brigades ambush the enemy at ${provinceName(pid)}`,
        attNation === me ? 'We walked into defenders we had not found.' : 'They came on without seeing us.');
    }
    for (const id of day.engagedAttackers) {
      losses.set(id, day.attackerLoss);
      engagedToday.add(id);
    }
    for (const id of day.engagedDefenders) {
      losses.set(id, day.defenderLoss);
      engagedToday.add(id);
    }
    const b = battles.get(pid) ?? { attackers: new Set(), defenders: new Set(), attacker: attNation, defender: holder };
    if (!battles.has(pid)) {
      battles.set(pid, b);
      if (attNation === me || holder === me) {
        notify('HIGH', `Battle for ${provinceName(pid)}`, `${nationName(attNation)} attacks; ${nationName(holder)} holds. ${terrainClassOf(p).toLowerCase()} ground${fortTier(pid) ? `, fortified (tier ${fortTier(pid)})` : ''}.`);
      }
    }
    day.engagedAttackers.forEach((id) => b.attackers.add(id));
    day.engagedDefenders.forEach((id) => b.defenders.add(id));
  }

  // Apply the losses; find who breaks.
  const broken: Unit[] = [];
  let next = units.map((u) => {
    const l = losses.get(u.id);
    if (l === undefined) return u;
    const strength = Math.max(0, u.strength * (1 - l));
    const v = { ...u, strength };
    if (strength <= COMBAT.breakAt) broken.push(v);
    return v;
  });

  // 3. Fall back, or surrender.
  const holdingNow = (pid: number, nation: string) =>
    controllerOf(pid) === nation && !(at.get(pid) ?? []).some((v) => mapEnemies(v.nation, nation));
  const surrendered = new Set<string>();
  const fellBack = new Map<string, number>();
  // GDD 18.2: "mass surrender ... within 21 Daily Ticks" without supply.
  const starved = next.filter((u) => (u.cutDays ?? 0) >= SUPPLY.surrenderDays);
  for (const u of starved) surrendered.add(u.id);
  const starvedMine = starved.filter((u) => u.nation === me);
  if (starvedMine.length) notify('CRITICAL', `${starvedMine.length} cut-off brigade${starvedMine.length === 1 ? '' : 's'} surrender${starvedMine.length === 1 ? 's' : ''}`, `${SUPPLY.surrenderDays} days without supply.`);
  const starvedTheirs = starved.filter((u) => u.nation !== me);
  if (starvedTheirs.length) notify('HIGH', `${starvedTheirs.length} encircled enemy brigade${starvedTheirs.length === 1 ? '' : 's'} surrender${starvedTheirs.length === 1 ? 's' : ''}`);
  for (const u of broken.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (surrendered.has(u.id)) continue;
    const options = [...neighbours(u.location)].filter((nb) => holdingNow(nb, u.nation));
    const home = options.filter((nb) => useWorldStore.getState().provinces.get(nb)?.nationId === u.nation);
    const to = (home.length ? home : options).sort((a, b) => a - b)[0];
    if (to === undefined) surrendered.add(u.id);
    else fellBack.set(u.id, to);
  }
  next = next
    .filter((u) => !surrendered.has(u.id))
    .map((u) => (fellBack.has(u.id) ? { ...u, location: fellBack.get(u.id)!, order: undefined } : u));

  // Kills: credited to the strongest unit still standing on the other side.
  const credit = new Map<string, Partial<Unit['record']>>();
  const bump = (id: string, k: keyof Unit['record'], n = 1) => {
    const c = credit.get(id) ?? {};
    c[k] = ((c[k] as number) ?? 0) + n;
    credit.set(id, c);
  };
  for (const id of surrendered) {
    if (starved.some((x) => x.id === id)) continue; // a surrender to hunger, not to a unit
    const u = units.find((x) => x.id === id)!;
    const b = battles.get(u.location);
    const foes = b ? [...(b.attackers.has(id) ? b.defenders : b.attackers)] : [];
    const best = foes.filter((f) => !surrendered.has(f)).sort()[0];
    if (best) bump(best, 'kills');
    if (u.nation === me) notify('CRITICAL', `${unitName(u)} surrenders in ${provinceName(u.location)}`, 'Broken, with no friendly ground to fall back to.');
    else if (b && (b.attacker === me || b.defender === me)) notify('MEDIUM', `${unitName(u)} (${nationName(u.nation)}) surrenders in ${provinceName(u.location)}`);
  }
  for (const [id, to] of fellBack) {
    const u = units.find((x) => x.id === id)!;
    if (u.nation === me) notify('HIGH', `${unitName(u)} falls back to ${provinceName(to)}`, `Broken at ${provinceName(u.location)} — below half strength.`);
  }

  // 4. Battles that are over.
  // Copied only if something changes hands: the supply cache keys on its
  // identity.
  const control0 = useUnitStore.getState().control;
  let control = control0;
  const mutable = () => (control === control0 ? (control = { ...control0 }) : control);
  const standing = new Map<number, Unit[]>();
  for (const u of next) {
    if (domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u)) continue;
    const list = standing.get(u.location);
    if (list) list.push(u);
    else standing.set(u.location, [u]);
  }
  for (const [pid, b] of [...battles]) {
    const here = standing.get(pid) ?? [];
    const att = here.filter((u) => u.nation === b.attacker && ROLES[u.type]?.holds);
    const def = here.filter((u) => u.nation === b.defender);
    if (att.length && def.length) continue; // still fighting
    battles.delete(pid);
    for (const id of [...b.attackers, ...b.defenders]) bump(id, 'engagements');
    const owner = useWorldStore.getState().provinces.get(pid)?.nationId;
    if (att.length) {
      for (const id of b.attackers) {
        bump(id, 'won');
        bump(id, 'provincesTaken');
      }
      if (owner === b.attacker) delete mutable()[pid];
      else mutable()[pid] = b.attacker;
      if (b.attacker === me) notify('HIGH', `We take ${provinceName(pid)}`, 'The defenders are broken or gone.');
      else if (b.defender === me) notify('CRITICAL', `${provinceName(pid)} falls to ${nationName(b.attacker)}`);
    } else {
      for (const id of b.defenders) {
        bump(id, 'won');
        bump(id, 'provincesHeld');
      }
      if (b.defender === me) notify('HIGH', `We hold ${provinceName(pid)}`, 'The attack is thrown back.');
      else if (b.attacker === me) notify('HIGH', `Our attack on ${provinceName(pid)} fails`);
    }
  }

  // Ground with only one side's brigades on it and held by the other is taken
  // — the defenders left, or were never there.
  for (const [pid, here] of [...standing].sort((a, b) => a[0] - b[0])) {
    if (battles.has(pid)) continue;
    const holder = control[pid] ?? useWorldStore.getState().provinces.get(pid)?.nationId ?? '';
    const takers = here.filter((u) => ROLES[u.type]?.holds && mapEnemies(u.nation, holder));
    if (!takers.length || here.some((u) => u.nation === holder)) continue;
    const by = takers.sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    if (useWorldStore.getState().provinces.get(pid)?.nationId === by.nation) delete mutable()[pid];
    else mutable()[pid] = by.nation;
    bump(by.id, 'provincesTaken');
    if (by.nation === me) notify('MEDIUM', `We take ${provinceName(pid)}`, `${unitName(by)}: the defenders are gone.`);
    else if (holder === me) notify('HIGH', `${provinceName(pid)} falls to ${nationName(by.nation)}`);
  }

  /* -- 5. replacements -------------------------------------------------------- */
  const provinces = useWorldStore.getState().provinces;
  next = next.map((u) => {
    const c = credit.get(u.id);
    let v = u;
    if (c) {
      const record = { ...u.record };
      for (const [k, n] of Object.entries(c)) (record as Record<string, number>)[k] += n as number;
      v = { ...v, record };
    }
    if (domainOfType(v.type) === 'land' && v.strength > 0 && v.strength < 1 && !engagedToday.has(v.id) && isActive(v)
      && provinces.get(v.location)?.nationId === v.nation && (control[v.location] ?? v.nation) === v.nation) {
      const add = Math.min(COMBAT.replacementPerDay, 1 - v.strength);
      v = { ...v, strength: v.strength + add, record: { ...v.record, replaced: v.record.replaced + add } };
    }
    return v;
  });

  useUnitStore.setState((s) => ({ units: next, control, rev: s.rev + 1 }));

  /* -- 6. the enemy defends, and attacks --------------------------------------------- */
  for (const w of wars) enemyDefends(w.enemy, w.me);
  if (day % OFFENSIVE.everyDays === 0) for (const w of wars) enemyAttacks(w.enemy, w.me);

  /* -- 8. the fronts ------------------------------------------------------------ */
  publishFronts();
}

/** Idle enemy brigades march on our units, or our gains, inside their
 *  country — the nearest first, a handful a day. */
function enemyDefends(enemy: string, me: string) {
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  const targets = new Set<number>();
  for (const u of store.units) {
    if (u.nation === me && domainOfType(u.type) === 'land' && provinces.get(u.location)?.nationId === enemy) targets.add(u.location);
  }
  for (const [pid, occ] of Object.entries(store.control)) if (occ === me && provinces.get(Number(pid))?.nationId === enemy) targets.add(Number(pid));
  if (targets.size === 0) return;
  const list = [...targets].sort((a, b) => a - b);
  const idle = store.units
    .filter((u) => u.nation === enemy && domainOfType(u.type) === 'land' && !u.order && isActive(u) && u.strength > COMBAT.breakAt && ROLES[u.type]?.holds)
    .map((u) => ({ u, to: list.reduce((best, t) => (distanceKm(u.location, t) < distanceKm(u.location, best) ? t : best), list[0]) }))
    .sort((a, b) => distanceKm(a.u.location, a.to) - distanceKm(b.u.location, b.to) || (a.u.id < b.u.id ? -1 : 1))
    .slice(0, ENEMY_ORDERS_PER_DAY);
  for (const { u, to } of idle) store.order(u.id, to);
}

/** The enemy's offensive, weekly: of our frontier provinces (held by us,
 *  next to ground it holds), it attacks where its idle brigades within
 *  reach can bring three times what it sees holding the line there — the
 *  doctrinal 3:1 (config/combat OFFENSIVE). Undefended ground first goes to
 *  the most valuable. It never strips its capital's garrison. */
export function enemyAttacks(enemy: string, me: string) {
  const store = useUnitStore.getState();
  for (const plan of planOffensive(enemy, me)) for (const id of plan.units) store.order(id, plan.target);
}

export interface Thrust {
  target: number;
  units: string[];
  /** The fire the group brings, and the holding fire it expects to meet. */
  fire: number;
  defence: number;
}

/** What `enemy` would attack this week, and with what — nothing ordered. */
export function planOffensive(enemy: string, me: string): Thrust[] {
  const store = useUnitStore.getState();
  const plans: Thrust[] = [];
  const provinces = useWorldStore.getState().provinces;
  const view = seenBy(enemy);
  const units = store.units;
  const per = new Map<string, number>();
  const worth = (u: Unit) => {
    let p = per.get(u.nation);
    if (p === undefined) {
      const w = domainWeight(units, u.nation, 'land');
      p = w > 0 ? forcesOf(u.nation).land / w : 0;
      per.set(u.nation, p);
    }
    return unitPower(u, p, 1) * supplyFactor(u.supply ?? 1, u.cutDays ?? 0);
  };
  // Our frontier, as the enemy sees it.
  const mineAt = new Map<number, Unit[]>();
  for (const u of units) {
    if (u.nation !== me || domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u)) continue;
    if (view && !view.has(u.id)) continue;
    const list = mineAt.get(u.location);
    if (list) list.push(u);
    else mineAt.set(u.location, [u]);
  }
  const frontier: number[] = [];
  const held = new Set<number>([...provincesOf(me), ...Object.entries(store.control).filter(([, o]) => o === me).map(([p]) => Number(p))]);
  for (const pid of held) {
    if (controllerOf(pid) !== me) continue;
    if ([...neighbours(pid)].some((nb) => controllerOf(nb) === enemy)) frontier.push(pid);
  }
  if (!frontier.length) return plans;
  const holding = (pid: number) => {
    const p = provinces.get(pid)!;
    const T = TERRAIN_COMBAT[terrainClassOf(p)];
    const fort = 1 + (DEV_SLOTS.fortification.effect.defensePerTier ?? 0) * fortTier(pid);
    return (mineAt.get(pid) ?? []).reduce((n, u) => n + worth(u) * (ROLES[u.type]?.defence ?? 0), 0) * T.defence * fort * WAR_RULES.defenderEdge;
  };
  const capital = capitalProvinceOf(enemy);
  let idle = units.filter((u) => u.nation === enemy && domainOfType(u.type) === 'land' && !u.order && isActive(u)
    && u.strength >= OFFENSIVE.minStrength && ROLES[u.type]?.holds && !ROLES[u.type]?.support && u.location !== capital && controllerOf(u.location) === enemy);
  const targets = frontier.map((pid) => ({ pid, def: holding(pid), value: provinces.get(pid)?.data.value ?? 0 }))
    .sort((a, b) => a.def - b.def || b.value - a.value || a.pid - b.pid);
  let committed = 0;
  for (const t of targets) {
    if (committed >= OFFENSIVE.maxCommit || !idle.length) break;
    const near = idle.filter((u) => distanceKm(u.location, t.pid) <= OFFENSIVE.reachKm)
      .sort((a, b) => distanceKm(a.location, t.pid) - distanceKm(b.location, t.pid) || (a.id < b.id ? -1 : 1));
    const need = Math.max(t.def * OFFENSIVE.ratio, 1e-9);
    const group: Unit[] = [];
    let fire = 0;
    for (const u of near) {
      if (fire >= need || committed + group.length >= OFFENSIVE.maxCommit) break;
      group.push(u);
      fire += worth(u) * (ROLES[u.type]?.attack ?? 0);
    }
    if (fire < need || !group.length) continue;
    plans.push({ target: t.pid, units: group.map((u) => u.id), fire, defence: t.def });
    committed += group.length;
    const ids = new Set(group.map((u) => u.id));
    idle = idle.filter((u) => !ids.has(u.id));
  }
  return plans;
}

/** How many enemy brigades are given orders a day — the cost of routing is
 *  paid a few at a time. */
const ENEMY_ORDERS_PER_DAY = 6;

/** A map-fought war is over: occupation not settled by the peace goes back,
 *  and every unit standing on ground its side does not hold goes home. */
function endOfWar(pk: string) {
  const [a, b] = pk.split('|');
  const provinces = useWorldStore.getState().provinces;
  useUnitStore.setState((s) => {
    const control = { ...s.control };
    for (const [pidS, occ] of Object.entries(control)) {
      const owner = provinces.get(Number(pidS))?.nationId;
      if ((occ === a && owner === b) || (occ === b && owner === a) || occ === owner) delete control[Number(pidS)];
    }
    const units = s.units.map((u) => {
      if (u.nation !== a && u.nation !== b) return u;
      if (domainOfType(u.type) !== 'land') return u;
      const holder = control[u.location] ?? provinces.get(u.location)?.nationId;
      if (holder === u.nation) return u;
      const home = provincesOf(u.nation);
      if (!home.length) return u;
      const nearest = home.reduce((best, p) => (distanceKm(u.location, p) < distanceKm(u.location, best) ? p : best), home[0]);
      return { ...u, location: nearest, order: undefined };
    });
    return { control, units, rev: s.rev + 1 };
  });
  for (const [pid, bt] of [...battles]) if (pairKey(bt.attacker, bt.defender) === pk) battles.delete(pid);
  publishFronts();
}
