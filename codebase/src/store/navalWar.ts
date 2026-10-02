/**
 * ============================================================================
 *  AETHERION — THE WAR AT SEA, DAY BY DAY  (WAR_MODEL slice 7c)
 * ============================================================================
 *  Once a game-day:
 *    1  ships under way sail on (a leg is the centroid distance at the type's
 *       transit speed)
 *    2  every sea cell with both sides' ships in a map-fought war is a battle
 *       (sim/naval): submarines unseen without an enemy escort that hunts them
 *    3  a ship below half strength makes for its nearest port with a naval
 *       yard; below a tenth it is lost, and the kill goes on the record of the
 *       strongest ship that faced it
 *    4  BLOCKADE: a coastal province whose sea cell holds the enemy's warships
 *       and none of its own side's has its port shut (damageChannel), as a
 *       port knocked out is (GDD 18.3)
 *    5  the enemy's idle warships sortie against ours in its waters
 */
import { NAVAL } from '@/config/naval';
import { navalDay, plotCourse, portCell, legHoursAtSea, isSea, type Ship } from '@/sim/naval';
import { unitPower, domainOfType, domainWeight, isActive, unitName, type Unit } from '@/sim/units';
import { forcesOf } from '@/sim/military';
import { distanceKm } from '@/sim/movement';
import { publishBlockade } from '@/sim/damageChannel';
import { useUnitStore, mapEnemies } from '@/store/unitStore';
import { mapWars } from '@/store/landWar';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

const DAY = 24;
let lastDay = -1;

export function resetNavalWar() {
  lastDay = -1;
  publishBlockade(new Set());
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

const placeName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'the open sea';

/** `nation`'s coastal provinces and the sea cell off each — what a blockade
 *  can shut. Walking every province of China daily to ask was most of the
 *  naval pass; the coast only changes when the map does. */
const coasts = new Map<string, { rev: string; list: [number, number][] }>();
function portsOf(nation: string): [number, number][] {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  const hit = coasts.get(nation);
  if (hit && hit.rev === rev) return hit.list;
  const list: [number, number][] = [];
  for (const pid of provincesOf(nation)) {
    const cell = portCell(pid);
    if (cell !== null) list.push([pid, cell]);
  }
  coasts.set(nation, { rev, list });
  return list;
}

/** The nearest of `nation`'s naval yards to a sea cell. */
function homePort(nation: string, from: number): number | null {
  const yards = useUnitStore.getState().installations.filter((i) => i.nation === nation && i.kind === 'NAVAL_YARD');
  if (!yards.length) return null;
  return yards.map((i) => i.province).sort((a, b) => distanceKm(from, a) - distanceKm(from, b) || a - b)[0];
}

export function navalWarDay(gameHours: number) {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  const me = playerActor();

  /* -- 1. under way ------------------------------------------------------------- */
  let units = useUnitStore.getState().units;
  const arrived: Unit[] = [];
  if (units.some((u) => u.order?.kind === 'SAIL')) {
    units = units.map((u) => {
      if (u.order?.kind !== 'SAIL' || gameHours < u.order.legEnd) return u;
      let { path, legEnd } = u.order;
      while (path.length > 1 && gameHours >= legEnd) {
        path = path.slice(1);
        if (path.length > 1) legEnd += legHoursAtSea(u, path[0], path[1]);
      }
      if (path.length === 1) {
        const v: Unit = { ...u, location: path[0], order: undefined };
        arrived.push(v);
        return v;
      }
      return { ...u, location: path[0], order: { ...u.order, path, legEnd } };
    });
  }
  for (const u of arrived) if (u.nation === me) notify('INFO', `${unitName(u)} arrives ${isSea(u.location) ? 'on station at' : 'in'} ${placeName(u.location)}`);

  const wars = mapWars();
  if (!wars.length) {
    if (arrived.length || units !== useUnitStore.getState().units) useUnitStore.setState((s) => ({ units, rev: s.rev + 1 }));
    publishBlockade(new Set());
    return;
  }

  /* -- 2. battles --------------------------------------------------------------- */
  const atSea = new Map<number, Unit[]>();
  for (const u of units) {
    if (domainOfType(u.type) !== 'naval' || !isActive(u) || u.strength <= 0 || !isSea(u.location)) continue;
    const list = atSea.get(u.location);
    if (list) list.push(u);
    else atSea.set(u.location, [u]);
  }
  const per = new Map<string, number>();
  const worth = (u: Unit) => {
    let p = per.get(u.nation);
    if (p === undefined) {
      const w = domainWeight(units, u.nation, 'naval');
      p = w > 0 ? forcesOf(u.nation).naval / w : 0;
      per.set(u.nation, p);
    }
    return unitPower(u, p, 1);
  };
  const ship = (u: Unit): Ship => ({ id: u.id, type: u.type, power: worth(u) });
  const losses = new Map<string, number>();
  const faced = new Map<string, string[]>();
  const fights: string[] = [];
  for (const [cell, here] of [...atSea].sort((a, b) => a[0] - b[0])) {
    const nations = [...new Set(here.map((u) => u.nation))].sort();
    for (let i = 0; i < nations.length; i++) {
      for (let j = i + 1; j < nations.length; j++) {
        if (!mapEnemies(nations[i], nations[j])) continue;
        const a = here.filter((u) => u.nation === nations[i]);
        const b = here.filter((u) => u.nation === nations[j]);
        for (const [id, l] of navalDay(a.map(ship), b.map(ship))) losses.set(id, 1 - (1 - (losses.get(id) ?? 0)) * (1 - l));
        for (const u of a) faced.set(u.id, b.map((x) => x.id));
        for (const u of b) faced.set(u.id, a.map((x) => x.id));
        if (nations[i] === me || nations[j] === me) fights.push(placeName(cell));
      }
    }
  }

  /* -- 3. damage, port, sinking ------------------------------------------------- */
  const sunk: Unit[] = [];
  const kills = new Map<string, number>();
  units = units.map((u) => {
    const l = losses.get(u.id);
    if (l === undefined) return u;
    let v: Unit = { ...u, strength: u.strength * (1 - l), record: { ...u.record, engagements: u.record.engagements + 1 } };
    if (v.strength < NAVAL.sunkAt) {
      sunk.push(v);
      const foes = (faced.get(u.id) ?? []).map((id) => units.find((x) => x.id === id)!).filter(Boolean);
      const best = foes.sort((x, y) => worth(y) - worth(x) || (x.id < y.id ? -1 : 1))[0];
      if (best) kills.set(best.id, (kills.get(best.id) ?? 0) + 1);
      return v;
    }
    if (v.strength < NAVAL.damagedAt && v.order?.kind !== 'SAIL') {
      const port = homePort(v.nation, v.location);
      const course = port !== null ? plotCourse(v, port) : null;
      if (course && course.path.length > 1) {
        const at = gameHours;
        v = { ...v, order: { kind: 'SAIL', path: course.path, legEnd: at + legHoursAtSea(v, course.path[0], course.path[1]), arrive: at + course.hours } };
        if (v.nation === me) notify('HIGH', `${unitName(v)} is badly damaged`, `Making for ${placeName(port!)}.`);
      }
    }
    return v;
  });
  const sunkIds = new Set(sunk.map((u) => u.id));
  units = units.filter((u) => !sunkIds.has(u.id)).map((u) => (kills.has(u.id) ? { ...u, record: { ...u.record, kills: u.record.kills + kills.get(u.id)! } } : u));
  useUnitStore.setState((s) => ({ units, rev: s.rev + 1 }));
  if (fights.length) notify('MEDIUM', `Fighting at sea: ${[...new Set(fights)].join(', ')}`);
  for (const u of sunk) {
    if (u.nation === me) notify('CRITICAL', `${unitName(u)} is lost`, `Sunk at ${placeName(u.location)}.`);
    else if (me && mapEnemies(u.nation, me)) notify('HIGH', `We sink ${unitName(u)}`, `${placeName(u.location)}.`);
  }

  /* -- 4. blockade --------------------------------------------------------------- */
  const warships = new Map<number, Set<string>>();
  for (const u of units) {
    if (domainOfType(u.type) !== 'naval' || u.type === 'SUBMARINE' || !isSea(u.location) || u.strength < NAVAL.damagedAt) continue;
    const s = warships.get(u.location) ?? new Set<string>();
    s.add(u.nation);
    warships.set(u.location, s);
  }
  const blockaded = new Set<number>();
  for (const w of wars) {
    // A coast is shut when the other side's warships hold the sea off it and
    // none of its own side's do (co-belligerents count, slice 8c).
    for (const [mine, theirs] of [[w.attackers, w.defenders], [w.defenders, w.attackers]] as const) {
      for (const side of mine) {
        for (const [pid, cell] of portsOf(side)) {
          const there = warships.get(cell);
          if (!there) continue;
          if (theirs.some((f) => there.has(f)) && !mine.some((m) => there.has(m))) blockaded.add(pid);
        }
      }
    }
  }
  publishBlockade(blockaded);

  /* -- 5. the enemy sorties ---------------------------------------------------------- */
  for (const w of wars) {
    for (const [mine, theirs] of [[w.attackers, w.defenders], [w.defenders, w.attackers]] as const) {
      const foes = new Set(theirs);
      for (const s of mine) if (s !== me) enemySorties(s, foes, gameHours);
    }
  }
}

/** The enemy's idle warships in port sail against ours in its waters. */
function enemySorties(enemy: string, foes: ReadonlySet<string>, gameHours: number) {
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  const intruders = [...new Set(store.units.filter((u) => foes.has(u.nation) && domainOfType(u.type) === 'naval' && isSea(u.location)
    && provinces.get(u.location)?.nationId === enemy).map((u) => u.location))].sort((a, b) => a - b);
  if (!intruders.length) return;
  const idle = store.units.filter((u) => u.nation === enemy && domainOfType(u.type) === 'naval' && !u.order && isActive(u) && u.strength >= NAVAL.damagedAt)
    .sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, NAVAL.enemyOrdersPerDay);
  const orders = new Map<string, Unit['order']>();
  for (const u of idle) {
    const to = intruders.reduce((best, c) => (distanceKm(u.location, c) < distanceKm(u.location, best) ? c : best), intruders[0]);
    const course = plotCourse(u, to);
    if (!course || course.path.length < 2) continue;
    orders.set(u.id, { kind: 'SAIL', path: course.path, legEnd: gameHours + legHoursAtSea(u, course.path[0], course.path[1]), arrive: gameHours + course.hours });
  }
  if (orders.size) useUnitStore.setState((s) => ({ units: s.units.map((u) => (orders.has(u.id) ? { ...u, order: orders.get(u.id) } : u)), rev: s.rev + 1 }));
}
