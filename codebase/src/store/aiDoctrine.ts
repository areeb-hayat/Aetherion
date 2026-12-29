/**
 * ============================================================================
 *  AETHERION — THE AI'S DOCTRINE  (WAR_MODEL slice 12d)
 * ============================================================================
 *  What an AI side does with the hard war's toolbox, and how well, by
 *  competence and regime style (config/doctrine, sim/doctrine):
 *
 *    daily    every brigade takes the stance its situation calls for
 *    weekly   mines on the frontier, a road behind it, artillery fire missions,
 *             a raid where its own arithmetic says it pays
 *    monthly  works on the frontier it faces (also in peacetime: a power that
 *             expects a war prepares for it, a plan that costs it years)
 *
 *  Everything is ordered by id and capped, so a replayed campaign plans the
 *  same war and the cost per game-day stays flat however many wars are on.
 */
import { COMPETENCE, DOCTRINE, styleOf } from '@/config/doctrine';
import { MINES, RAID_TYPES, POSTURES, type Posture } from '@/config/hardWar';
import { ROLES } from '@/config/combat';
import { govCapacity } from '@/config/economy';
import { competenceOf, stanceFor } from '@/sim/doctrine';
import { landWorth } from '@/sim/worth';
import { stoodDays } from '@/sim/hold';
import { resolveRaid } from '@/sim/raid';
import { experienceOf, bondOf, domainOfType, isActive, CLOCK, type Unit } from '@/sim/units';
import { governmentFor } from '@/sim/economy';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { groundOf } from '@/sim/terrain';
import { capitalProvinceOf } from '@/sim/territory';
import { rivalsOf } from '@/sim/orbat';
import { bestZone, strikerWhyNot, strikeZone } from '@/store/zoneStrike';
import { useUnitStore, controllerOf, mapEnemies, landBorder } from '@/store/unitStore';
import { useRoadStore, linkAt } from '@/store/roadStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { frontierWith, seenBy, fortTierOf } from '@/store/landWar';
import { AI_CAMPAIGN } from '@/config/aiDictionary';

const YEAR = 365 * 24;

/** A named minister's or commander's own competence, when such people exist
 *  (owner decision: derived first, a hook for named people later). */
export const competenceHook: { fn?: (nation: string) => number | undefined } = {};

/** Each nation's active land brigades, built once per units array. */
let landIdx: { units: readonly Unit[]; by: Map<string, Unit[]> } | null = null;
function landIndex(units: readonly Unit[]): Map<string, Unit[]> {
  if (landIdx && landIdx.units === units) return landIdx.by;
  const by = new Map<string, Unit[]>();
  for (const u of units) {
    if (domainOfType(u.type) !== 'land' || !isActive(u) || u.strength <= 0) continue;
    const l = by.get(u.nation);
    if (l) l.push(u);
    else by.set(u.nation, [u]);
  }
  landIdx = { units, by };
  return by;
}

const compCache = new Map<string, { day: number; v: number }>();
/** How well `nation` makes war, 0..1 — derived, cached for the game-day. */
export function competenceFor(nation: string, units: readonly Unit[], gameHours: number): number {
  const day = Math.floor(gameHours / 24);
  const hit = compCache.get(nation);
  if (hit && hit.day === day) return hit.v;
  let xp = 0;
  let bond = 0;
  let n = 0;
  for (const u of landIndex(units).get(nation) ?? []) {
    xp += experienceOf(u.record, gameHours);
    bond += bondOf(u, gameHours);
    n++;
  }
  const since = useRegimeStore.getState().regimes[nation]?.since;
  const v = competenceOf({
    capacity: govCapacity(governmentFor(nation)),
    tenureYears: since === undefined ? COMPETENCE.settledYears : Math.max(0, (gameHours - since) / YEAR),
    armyXp: n ? xp / n : 0,
    armyBond: n ? bond / n : 0,
    override: competenceHook.fn?.(nation),
  });
  compCache.set(nation, { day, v });
  return v;
}
export const resetAiDoctrine = () => {
  landIdx = null;
  compCache.clear();
  rivalCache.clear();
};

const rivalCache = new Map<string, { rev: string; list: string[] }>();
function neighbourRivals(nation: string): string[] {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  const hit = rivalCache.get(nation);
  if (hit && hit.rev === rev) return hit.list;
  const list = rivalsOf(nation).filter((r) => landBorder(nation, r));
  rivalCache.set(nation, { rev, list });
  return list;
}

const forceOf = landWorth;

/** What stance a staff gives a brigade, from what stands about it. */
function wantedFor(u: Unit, side: string, comp: number, gov: string, gameHours: number, power: (pid: number, own: boolean) => number, isHome: (pid: number) => boolean, hostile: (pid: number) => boolean): Posture {
  const dest = u.order?.kind === 'MOVE' ? u.order.path[u.order.path.length - 1] : u.location, attacking = u.aim !== undefined || mapEnemies(controllerOf(dest), side);
  let enemy = power(u.location, false), own = power(u.location, true), depth = false;
  for (const nb of neighbours(u.location)) { enemy += power(nb, false); own += 0.5 * power(nb, true); if (!depth && isHome(nb)) depth = true; }
  // far outnumbered on somebody else's land, with a way back: it goes back (S11)
  const lost = comp >= COMPETENCE.improvises && enemy >= AI_CAMPAIGN.withdraw.ratio * Math.max(own, 1e-9) && !isHome(u.location) && [...neighbours(u.location)].some((nb) => controllerOf(nb) === side && !hostile(nb));
  return lost ? 'WITHDRAW' : stanceFor({ competence: comp, government: gov, enemy, own: Math.max(own, 1e-9), attacking, hasDepth: depth, stood: stoodDays(u, gameHours) });
}
/** What the staff of these defenders will have them do as an attack goes on, asked with the brigades as they then stand. `units`: how all stand once the attackers are there. Ours keep the stance we gave them. */
export type StaffWords = (u: Unit, attackers: readonly Unit[], defenders: readonly Unit[], h: number) => Posture | undefined;
export function stancesAhead(units: readonly Unit[], holders: readonly Unit[], attackers: readonly Unit[], gameHours: number, me: string): StaffWords {
  const at = new Map<number, Unit[]>(), inIt = new Set([...holders, ...attackers].map((u) => u.id)), memo = new Map<string, { near: number; mates: number }>();
  for (const u of units) if (domainOfType(u.type) === 'land' && isActive(u) && u.strength > 0) (at.get(u.location) ?? at.set(u.location, []).get(u.location)!).push(u);
  // what stands about them besides those in the fight: it stays as it is
  const around = (side: string, pid: number) => {
    const k = side + pid; let v = memo.get(k);
    if (!v) { const seen = seenBy(side); v = { near: 0, mates: 0 }; for (const x of at.get(pid) ?? []) if (!inIt.has(x.id)) { if (x.nation === side) v.mates += forceOf(x); else if (mapEnemies(x.nation, side) && (!seen || seen.has(x.id))) v.near += forceOf(x); } memo.set(k, v); }
    return v;
  };
  return (u, A, D, h) => {
    if (u.nation === me) return u.posture;
    const side = u.nation, sum = (l: readonly Unit[]) => l.reduce((n, x) => n + forceOf(x), 0), here = u.location;
    const w = wantedFor(u, side, competenceFor(side, units, gameHours), governmentFor(side), h, (pid, own) => { const v = around(side, pid); return own ? v.mates + (pid === here ? sum(D.filter((x) => x.nation === side)) : 0) : v.near + (pid === here ? sum(A) : 0); },
      (p) => controllerOf(p) === side && useWorldStore.getState().provinces.get(p)?.nationId === side, (p) => (at.get(p) ?? []).some((e) => mapEnemies(e.nation, side)));
    return w === 'HOLD' ? undefined : w;
  };
}

/** One side's day against `foe`. */
export function aiDoctrineDay(gameHours: number, commanded: readonly [string, string][]) {
  const day = Math.floor(gameHours / 24);
  const store = useUnitStore.getState();
  const units = store.units;
  // Stances move slowly: every other day is plenty (and half the cost).
  if (commanded.length && day % 2 === 0) {
    // Where each side's land brigades stand, once.
    const landOf = landIndex(units);
    const at = new Map<number, Unit[]>();
    for (const list of landOf.values()) {
      for (const u of list) {
        const l = at.get(u.location);
        if (l) l.push(u);
        else at.set(u.location, [u]);
      }
    }
    const changes = new Map<string, Posture | undefined>();
    for (const [side, foe] of commanded) {
      const comp = competenceFor(side, units, gameHours);
      const gov = governmentFor(side);
      const seen = seenBy(side);
      // Each district's worth to each side, summed once for this side's pass.
      const memo = [new Map<number, number>(), new Map<number, number>()];
      const power = (pid: number, own: boolean) => {
        const m = memo[own ? 1 : 0];
        let v = m.get(pid);
        if (v === undefined) {
          v = 0;
          for (const u of at.get(pid) ?? []) if (own ? u.nation === side : mapEnemies(u.nation, side) && (!seen || seen.has(u.id))) v += forceOf(u);
          m.set(pid, v);
        }
        return v;
      };
      const homeOf = new Map<number, boolean>();
      const isHome = (nb: number) => {
        let v = homeOf.get(nb);
        if (v === undefined) {
          v = controllerOf(nb) === side && useWorldStore.getState().provinces.get(nb)?.nationId === side;
          homeOf.set(nb, v);
        }
        return v;
      };
      for (const u of landOf.get(side) ?? []) {
        if (!ROLES[u.type]?.holds) continue;
        const want = wantedFor(u, side, comp, gov, gameHours, power, isHome, (nb) => (at.get(nb) ?? []).some((e) => mapEnemies(e.nation, side)));
        const have = u.posture ?? 'HOLD';
        // An order to march cancels a dig-in; one that is moving never holds the ground.
        if (want !== have && !(u.order?.kind === 'MOVE' && want === 'ENTRENCH')) changes.set(u.id, want === 'HOLD' ? undefined : want);
      }
      void foe;
    }
    if (changes.size) useUnitStore.setState((s) => ({ units: s.units.map((u) => (changes.has(u.id) ? { ...u, posture: changes.get(u.id) } : u)), rev: s.rev + 1 }));
  }

  /* -- weekly ----------------------------------------------------------------- */
  if (day % DOCTRINE.planEveryDays === 0) {
    const view = (n: string) => seenBy(n);
    const byId = new Map<string, Unit>();
    const allAt = new Map<number, Unit[]>();
    for (const u of units) {
      byId.set(u.id, u);
      const l = allAt.get(u.location);
      if (l) l.push(u);
      else allAt.set(u.location, [u]);
    }
    const here = (pid: number) => allAt.get(pid) ?? [];
    const provinces = useWorldStore.getState().provinces;
    for (const [side, foe] of commanded) {
      const comp = competenceFor(side, units, gameHours);
      if (comp < COMPETENCE.improvises) continue;
      const frontier = frontierWith(side, foe);
      const value = (pid: number) => provinces.get(pid)?.data.value ?? 0;
      const manned = (pid: number) => here(pid).some((u) => u.nation === side && domainOfType(u.type) === 'land' && ROLES[u.type]?.holds && u.strength > 0);
      // Mines on the frontier, the most valuable ground first.
      let laid = 0;
      for (const pid of [...frontier].sort((a, b) => value(b) - value(a) || a - b)) {
        if (laid >= DOCTRINE.minesPerWeek) break;
        if ((store.mines[pid] ?? 0) >= DOCTRINE.warMines || store.laying[pid] || !manned(pid)) continue;
        if (useUnitStore.getState().layMines(pid, side).ok) laid++;
      }
      // A road behind the front.
      const mineLinks = comp >= COMPETENCE.roads ? Object.values(useRoadStore.getState().links).filter((l) => l.nation === side).length + useRoadStore.getState().projects.filter((p) => p.nation === side).length : Infinity;
      if (comp >= COMPETENCE.roads && mineLinks < DOCTRINE.maxLinks) {
        let roads = 0;
        for (const f of frontier) {
          if (roads >= DOCTRINE.roadsPerWeek) break;
          for (const nb of [...neighbours(f)].sort((a, b) => a - b)) {
            if (provinces.get(nb)?.nationId !== side || controllerOf(nb) !== side || frontier.includes(nb)) continue;
            const have = linkAt(f, nb)?.tier ?? 0;
            if (have >= 2 || (have === 1 && comp < 0.7)) continue;
            if (useRoadStore.getState().lay(f, nb, have === 1 ? 2 : 1, side).ok) {
              roads++;
              break;
            }
          }
        }
      }
      // Artillery shells what it can see next door.
      const seen = view(side);
      if (seen) {
        let missions = 0;
        for (const g of units) {
          if (g.nation !== side || g.type !== 'ARTILLERY' || !isActive(g) || g.strength < 0.5 || g.order || missions >= 6) continue;
          const target = [g.location, ...neighbours(g.location)].find((pid) => here(pid).some((e) => mapEnemies(e.nation, side) && domainOfType(e.type) === 'land' && seen.has(e.id)));
          const z = target === undefined || strikerWhyNot(g) ? null : bestZone(g, target, 'UNITS');
          if (z && strikeZone([g.id], z.id).ok) missions++;
        }
        // A raid where its own arithmetic says it pays.
        if (comp >= COMPETENCE.raids) {
          const raiders = units.filter((u) => u.nation === side && !u.order && isActive(u) && u.strength >= 0.7 && RAID_TYPES[u.type] && ['SPECIAL_FORCES', 'AIRBORNE'].includes(u.type)).sort((a, b) => (a.id < b.id ? -1 : 1));
          const softOf = (pid: number) => here(pid).filter((e) => mapEnemies(e.nation, side) && ['ARTILLERY', 'SAM_LONG', 'SAM_MEDIUM'].includes(e.type) && seen.has(e.id));
          if (raiders.length) {
            const r = raiders[0];
            const reach = RAID_TYPES[r.type]!.reachKm;
            let best: { pid: number; ratio: number } | null = null;
            const cands = new Set<number>();
            for (const id of seen) {
              const e = byId.get(id);
              if (e && ['ARTILLERY', 'SAM_LONG', 'SAM_MEDIUM'].includes(e.type) && distanceKm(r.location, e.location) <= reach) cands.add(e.location);
            }
            for (const pid of [...cands].sort((a, b) => a - b)) {
              if (!mapEnemies(controllerOf(pid), side) || !softOf(pid).length) continue;
              const guard = here(pid).filter((e) => mapEnemies(e.nation, side) && ROLES[e.type]?.holds && domainOfType(e.type) === 'land');
              const est = resolveRaid([{ id: r.id, type: r.type, power: forceOf(r) }], guard.map((e) => ({ id: e.id, type: e.type, power: forceOf(e) })), groundOf(pid).scores.concealment, !guard.some((e) => seen.has(e.id)), fortTierOf(pid));
              if (est.ratio >= DOCTRINE.raidRatio && (!best || est.ratio > best.ratio)) best = { pid, ratio: est.ratio };
            }
            if (best) useUnitStore.getState().raid(r.id, best.pid, true);
          }
        }
      }
    }
  }

  /* -- monthly: the frontiers it faces, in peace as in war -------------------------- */
  if (day % 30 === 0 || commanded.length === 0) {
    // War sides first, then every nation whose turn it is this month.
    const todo = new Map<string, string>();
    for (const [side, foe] of commanded) if (day % 30 === 0) todo.set(side, foe);
    if (day % 30 === 0) {
      // Peacetime preparation, spread across the month so no day pays for all.
      const seats = [...new Set(units.filter((u) => domainOfType(u.type) === 'land').map((u) => u.nation))].sort();
      for (let i = day % 30; i < seats.length; i += 30) {
        const n = seats[i];
        if (todo.has(n)) continue;
        const r = neighbourRivals(n)[0];
        if (r) todo.set(n, r);
      }
    }
    if (todo.size) prepare(todo, units, gameHours);
  }
}

/** Fortify the frontier each power faces, within what its army can man. */
function prepare(todo: ReadonlyMap<string, string>, units: readonly Unit[], gameHours: number) {
  const provinces = useWorldStore.getState().provinces;
  const works: Record<number, number> = { ...useUnitStore.getState().works };
  let changed = false;
  for (const [side, foe] of [...todo].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const comp = competenceFor(side, units, gameHours);
    if (comp < COMPETENCE.works) continue;
    const brigades = units.filter((u) => u.nation === side && domainOfType(u.type) === 'land').length;
    const have = provincesOf(side).reduce((n, pid) => n + (works[pid] ?? 0), 0);
    let room = Math.floor(brigades * DOCTRINE.tiersPerBrigade) - have;
    if (room <= 0) continue;
    const capital = capitalProvinceOf(side);
    const frontier = frontierWith(side, foe);
    let budget = Math.ceil(comp * DOCTRINE.worksPerMonth);
    for (const pid of [...frontier].sort((a, b) => (provinces.get(b)?.data.value ?? 0) - (provinces.get(a)?.data.value ?? 0) || a - b)) {
      if (budget <= 0 || room <= 0) break;
      const cap = DOCTRINE.worksCap + (pid === capital ? 1 : 0);
      if ((works[pid] ?? 0) >= cap) continue;
      works[pid] = (works[pid] ?? 0) + 1;
      budget--;
      room--;
      changed = true;
    }
  }
  if (changed) useUnitStore.setState((s) => ({ works, rev: s.rev + 1 }));
  void MINES;
  void POSTURES;
}

/** What `side` has prepared against `foe`, for the intelligence screen and the
 *  statistics page: a read of the frontier, never a stored plan (so it cannot
 *  drift from the world it describes). */
export interface WarPlan {
  /** Districts on the frontier, how many are fortified / mined / manned. */
  frontier: number;
  fortified: number;
  mined: number;
  manned: number;
  /** Roads and highways joining frontier districts to the interior. */
  roads: number;
  /** 0..1: works, men and roads together. */
  readiness: number;
  competence: number;
  /** Regime aggression 0..1 (config/doctrine STYLE). */
  aggression: number;
}

export function planOf(side: string, foe: string): WarPlan {
  const st = useUnitStore.getState();
  const gameHours = CLOCK.hours;
  const frontier = frontierWith(side, foe);
  let fortified = 0;
  let mined = 0;
  let manned = 0;
  let roads = 0;
  const here = new Set(st.units.filter((u) => u.nation === side && domainOfType(u.type) === 'land' && u.strength > 0).map((u) => u.location));
  for (const pid of frontier) {
    if (fortTierOf(pid) > 0) fortified++;
    if ((st.mines[pid] ?? 0) > 0) mined++;
    if (here.has(pid)) manned++;
    for (const nb of neighbours(pid)) if (linkAt(pid, nb)) roads++;
  }
  const n = Math.max(1, frontier.length);
  const comp = competenceFor(side, st.units, gameHours);
  return {
    frontier: frontier.length,
    fortified,
    mined,
    manned,
    roads,
    readiness: frontier.length === 0 ? 0 : Math.min(1, 0.4 * (fortified / n) + 0.1 * (mined / n) + 0.35 * (manned / n) + 0.15 * Math.min(1, roads / n)),
    competence: comp,
    aggression: styleOf(governmentFor(side)),
  };
}
