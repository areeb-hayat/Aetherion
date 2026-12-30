/**
 * Strikes on ships at sea (owner, 2026-12-27: "its ranged attacks would happen at the same turn"). Aircraft, coastal missiles and the missiles of warships hit a fleet the moment they are sent,
 * by the rules of a strike on land (store/zoneStrike): once a turn for each, final, and met by the fleet's own guns and the fighters over it (sim/airRaid). Fleets that sail into each other
 * fight when the turn ends (store/navalWar).
 *   planSea     what it would do and meet: nothing changes
 *   strikeSea   the strike
 *   seaTargets  sea cells in reach with ships of theirs that we see
 */
import { firedAt } from '@/store/warLosses';
import { craftIn, jobOf } from '@/config/unitJobs';
import { MISSILE } from '@/config/air';
import { AIR_WAR, WAR_SCORE } from '@/config/combatDictionary';
import { MISSILES, type MissileId } from '@/config/armsDictionary';
import { NAVAL } from '@/config/naval';
import { RAID, SEA_STRIKE, STRIKES, type Striker } from '@/config/strikes';
import { ORBAT, UNIT_TYPES } from '@/config/units';
import { STOCKS } from '@/config/warfare';
import { meetSalvo } from '@/sim/airFight';
import { flyRaid, missileChance, raidOdds } from '@/sim/airRaid';
import { roll } from '@/sim/luck';
import { distanceKm } from '@/sim/movement';
import { isSea } from '@/sim/naval';
import { reachKm } from '@/sim/reach';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { defenceOver, missileShield, raidOver } from '@/store/airWar';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { score } from '@/store/landWar';
import { limpHome } from '@/store/navalWar';
import { doneFiring, fireSalvo, isSilo, launcherById, loads, salvoOf } from '@/store/silos';
import { useSimStore } from '@/store/simStore';
import { bagShort, spendBag } from '@/store/stockpiles';
import { noteStrike } from '@/store/strikeBook';
import { recordStrike } from '@/store/strikeStore';
import { gunsQuiet, mapEnemies, useUnitStore } from '@/store/unitStore';
import { overflightBlocker, spendStock, useShots } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { straitAt } from '@/config/straits';
import { afterStrike, airborne, aimOf, between, everyone, party, priceOf, strikerOf, strikerWhyNot, tell, turnAt, weightOf, type StrikePlan, type StrikeResult } from '@/store/zoneStrike';

export type SeaPlan = Omit<StrikePlan, 'zone'> & { /** The missile it fires, by name. */ fires?: string };
const now = () => useSimStore.getState().gameHours;
const cellName = (pid: number) => straitAt(pid)?.name ?? useWorldStore.getState().provinces.get(pid)?.name ?? 'the open sea';

/** What a strike on a sea cell can hit: their warships but for submarines, and their troops on the water. */
const prey = (units: readonly Unit[], cell: number, side: string): Unit[] => units.filter((u) => u.location === cell && u.strength > 0 && isActive(u) && u.type !== 'SUBMARINE' && domainOfType(u.type) !== 'air' && domainOfType(u.type) !== 'drone' && mapEnemies(u.nation, side) && !gunsQuiet(u.nation, side));
/** The missile a launcher sends at ships that far off: the hardest hitting it holds. */
const shipMissile = (u: Unit, km: number): MissileId | undefined => loads(u).filter((x) => x.held > 0 && (!isSilo(u) || x.on) && x.km >= km && MISSILES[x.id].ships > 0).sort((a, b) => MISSILES[b.id].ships - MISSILES[a.id].ships || MISSILES[a.id].cost - MISSILES[b.id].cost)[0]?.id;
const reaches = (u: Unit, cell: number): boolean => { const km = distanceKm(u.location, cell); return strikerOf(u) === 'missile' ? !!shipMissile(u, km) : km <= reachKm(u); };

interface Work { row: Striker; who: Unit[]; escorts: Unit[]; foe: string; ships: Unit[]; missile?: MissileId }
function work(ids: readonly string[], cell: number): Work | { fail: string } {
  if (!isSea(cell)) return { fail: 'Not at sea' };
  const p = party(ids, true);
  if (typeof p === 'string') return { fail: p };
  if (p.row === 'guns') return { fail: 'Guns on land do not reach ships at sea' };
  const { units } = useUnitStore.getState(), side = p.who[0].nation, near = (u: Unit) => (u.strength < SEA_STRIKE.finish ? 1 : 0), ships = prey(units, cell, side).sort((a, b) => near(b) - near(a) || UNIT_TYPES[b.type].weight * b.strength - UNIT_TYPES[a.type].weight * a.strength || (a.id < b.id ? -1 : 1));
  if (!ships.length) return { fail: 'No enemy ships there that we can see' };
  const who = p.who.filter((u) => reaches(u, cell));
  if (!who.length) { const u = p.who[0]; return { fail: p.row !== 'missile' ? 'Out of range of its base' : loads(u).some((x) => x.held > 0 && MISSILES[x.id].ships > 0) ? 'Out of range' : 'We have no missiles that hit ships: a missile factory makes them' }; }
  const wall = overflightBlocker(side, who[0].location, cell);
  if (wall) return { fail: `${useWorldStore.getState().nations.get(wall)?.name ?? wall} will not let us fly over it` };
  const missile = p.row === 'missile' ? shipMissile(who[0], distanceKm(who[0].location, cell)) : undefined;
  return { row: p.row, who, escorts: p.escorts.filter((u) => reaches(u, cell)), foe: ships[0].nation, ships, missile };
}
/** Off each ship when it hits; x: 0 the least, 1 the most, by unit. */
function hits(w: Work, through: number, h: number, x: (id: string) => number): { t: Unit; loss: number }[] {
  const row = STRIKES[w.row], hard = w.missile ? MISSILES[w.missile].ships : 1;
  return w.ships.map((t, i) => ({ t, loss: 1 - w.who.reduce((keep, u) => keep * (1 - Math.min(0.9, between(row.open, x(t.id)) * (i ? row.others : 1) * (aimOf(u, h) / RAID.aim[w.row]) * hard * weightOf(through))), 1) }));
}
const crewOf = (w: Work) => [...w.who, ...w.escorts];

export function planSea(ids: readonly string[], cell: number): SeaPlan {
  const h = now(), w = work(ids, cell), none: SeaPlan = { ok: false, where: `the ships in ${cellName(cell)}`, strikers: [], escorts: [], units: [], chance: 0, road: false, sites: 0, fighters: 0, through: 0, bag: {}, answer: false };
  if ('fail' in w) return { ...none, reason: w.fail };
  const units = everyone(), side = w.who[0].nation, bag = priceOf(crewOf(w)), lack = bagShort(side, bag);
  let through: number, chance: number, rest: Partial<SeaPlan>;
  if (airborne(w.row)) {
    const r = raidOver(units, { side, target: cell, strikers: w.who, escorts: w.escorts, aim: (u) => aimOf(u, h) }, w.foe, h), o = raidOdds(r.raid);
    through = o.craft > 0 ? o.arrive / o.craft : 0; chance = o.chance;
    rest = { sites: r.raid.sites.length, fighters: r.met.length, stopped: { fighters: o.byFighters, sites: o.bySites }, aircraft: { lost: crewOf(w).reduce((n, u) => n + (o.lost.get(u.id) ?? 0), 0), of: crewOf(w).reduce((n, u) => n + Math.round(u.strength * craftIn(u)), 0) } };
  } else {
    const type = MISSILES[w.missile!], d = defenceOver(units, w.foe, cell, 'AUTO', side), fired = salvoOf(w.who, w.missile!);
    let left = fired; for (const x of missileShield(w.foe, cell, d.sams, type, turnAt(h), h)) left -= Math.min(left, Math.max(0, Math.floor(x.shots))) * Math.min(1, x.chance) * AIR_WAR.slips.plain;
    const shot = Math.min(fired * MISSILE.interceptCap, fired - left);
    through = fired > 0 ? (fired - shot) / fired : 0; chance = missileChance(fired - shot, aimOf(w.who[0], h));
    rest = { sites: d.sams.length, missiles: { fired, stopped: Math.round(shot) }, fires: type.name };
  }
  const lo = hits(w, through, h, () => 0), hi = hits(w, through, h, () => 1);
  return { ...none, ok: !lack, reason: lack ? `Cannot supply it. ${lack}` : undefined, foe: w.foe, strikers: w.who.map((u) => u.id), escorts: w.escorts.map((u) => u.id), units: lo.map((x, i) => ({ id: x.t.id, name: unitName(x.t), lo: x.loss, hi: hi[i].loss, dug: false })), chance, through, bag, ...rest };
}

export function strikeSea(ids: readonly string[], cell: number, h = now()): StrikeResult {
  const w = work(ids, cell);
  if ('fail' in w) return { ok: false, reason: w.fail };
  const { foe, row: kind } = w, side = w.who[0].nation, me = playerActor(), crew = crewOf(w), bag = priceOf(crew), lack = bagShort(side, bag);
  if (lack) return { ok: false, reason: `Cannot supply it. ${lack}` };
  const units = everyone(), where = `the ships in ${cellName(cell)}`, seed = `${turnAt(h)}|${side}|sea${cell}|${w.who.map((u) => u.id).join()}`;
  const loss = new Map<string, number>(), downed = new Map<string, number>(), notes: string[] = [];
  const add = (id: string, l: number) => { if (l > 0) loss.set(id, 1 - (1 - (loss.get(id) ?? 0)) * (1 - Math.min(1, l))); };
  let through: number, hit: boolean, ourLoss = 0, theirLoss = 0, outcome: 'hit' | 'repelled' | 'intercepted' | 'miss';
  if (airborne(kind)) {
    const r = raidOver(units, { side, target: cell, strikers: w.who, escorts: w.escorts, aim: (u) => aimOf(u, h) }, foe, h, seed), o = flyRaid(r.raid, seed);
    through = o.craft > 0 ? o.arrive / o.craft : 0; hit = o.hit; notes.push(...r.notes);
    const wing = new Map([...crew, ...r.met].map((u) => [u.id, u])), lostOf = (us: readonly Unit[]) => us.reduce((n, u) => n + (o.lost.get(u.id) ?? 0), 0), credited = [...o.by.values()].reduce((n, v) => n + v, 0);
    for (const [id, n] of o.lost) { const u = wing.get(id); if (u) add(id, n / (u.strength * craftIn(u))); }
    for (const u of w.who) add(u.id, jobOf(u)?.swarm?.spent ?? 0); // what flew into its target does not come home
    ourLoss = lostOf(crew); theirLoss = lostOf(r.met);
    for (const [id, n] of o.by) if (credited > 0) downed.set(id, (n / credited) * (ourLoss + theirLoss));
    const used = new Map(o.shots); for (const u of r.met) used.set(u.id, 1); useShots(turnAt(h), used);
    if (o.shots.size) spendStock(foe, 'interceptor', o.shots.size * STOCKS.perEngagement);
    if (r.met.length && o.byFighters >= 0.15) notes.push(`Their fighters stopped ${Math.round(o.byFighters * 100)}% of the raid.`);
    if (o.bySites >= 0.1) notes.push(`The guns of the fleet stopped ${Math.round((1 - o.byFighters) * o.bySites * 100)}% of it.`);
    outcome = hit ? 'hit' : through < 0.35 ? 'repelled' : 'miss';
  } else {
    const type = MISSILES[w.missile!], d = defenceOver(units, foe, cell, 'AUTO', side), fired = fireSalvo(w.who, w.missile!); firedAt(side, foe, w.missile!, fired);
    if (fired <= 0) return { ok: false, reason: `We have none left: ${type.name.toLowerCase()}s` };
    const met = meetSalvo(fired, missileShield(foe, cell, d.sams, type, turnAt(h), h), seed), stopped = Math.min(MISSILE.interceptCap, met.stopped / fired);
    useShots(turnAt(h), met.spent); if (met.spent.size) spendStock(foe, 'interceptor', met.spent.size * STOCKS.perEngagement);
    for (const [id, n] of met.stoppedBy) downed.set(id, n);
    through = (1 - stopped) * Math.min(1, fired / (w.who.length * MISSILE.salvo));
    hit = roll(`${seed}|hit`) < missileChance(fired * (1 - stopped), aimOf(w.who[0], h));
    notes.push(`${Math.round(stopped * fired)} of ${fired} missiles stopped.`);
    outcome = hit ? 'hit' : stopped >= 0.5 ? 'intercepted' : 'miss';
  }
  spendBag(side, bag, 'Strikes and attacks');
  const hurt = hit ? hits(w, through, h, (id) => roll(`${seed}|${id}`)) : [], mine = new Set(crew.map((u) => u.id)), afloat = new Set(w.ships.map((u) => u.id));
  for (const x of hurt) add(x.t.id, x.loss);
  doneFiring(w.who, h);

  const next: Unit[] = [], sunk: Unit[] = [], lost: Unit[] = [], words: string[] = [];
  for (const u of useUnitStore.getState().units) {
    const l = loss.get(u.id), c = downed.get(u.id), ours = mine.has(u.id);
    if (l === undefined && c === undefined && !ours) { next.push(u); continue; }
    let v = afterStrike(u, { loss: l, credit: c, ours, kind, h, skill: u.type === 'FIGHTER' ? 'airToAir' : 'antiShip' });
    if (l && afloat.has(u.id)) {
      if (v.strength < SEA_STRIKE.sinksAt) { sunk.push(u); words.push(`${unitName(u)} is sunk`); continue; }
      words.push(`${unitName(u)} -${Math.max(1, Math.round(l * u.strength * 100))}% strength`);
      if (domainOfType(u.type) === 'naval' && v.strength < NAVAL.damagedAt && v.order?.kind !== 'SAIL') v = limpHome(v, h) ?? v;
    } else if (v.strength < (domainOfType(u.type) === 'naval' ? NAVAL.sunkAt : 0.05)) { lost.push(u); continue; }
    next.push(v);
  }
  useUnitStore.setState((st) => ({ units: next, rev: st.rev + 1 }));
  score(side, foe, 'battle', sunk.filter((u) => domainOfType(u.type) === 'naval').length * WAR_SCORE.shipSunk);
  score(side, foe, 'strike', (theirLoss / ORBAT.squadron) * WAR_SCORE.squadronDowned);
  score(foe, side, 'strike', (ourLoss / ORBAT.squadron) * WAR_SCORE.squadronDowned);
  for (const u of lost) words.push(`${unitName(u)} is destroyed`);

  const says = outcome === 'repelled' ? 'It was turned back before the target.' : outcome === 'intercepted' ? 'The fleet shot the missiles down.' : outcome === 'miss' ? 'It missed.' : `A hit. ${words.slice(0, 5).join('; ')}.`;
  const air = airborne(kind) ? ` ${ourLoss < 0.5 ? 'No aircraft lost' : `${Math.round(ourLoss)} aircraft lost`}${theirLoss >= 0.5 ? `, ${Math.round(theirLoss)} of theirs shot down` : ''}.` : '', tail = notes.length ? ` ${notes.join(' ')}` : '';
  const how = kind === 'missile' ? 'missile' : 'air';
  recordStrike({ kind: how, side, against: foe, fromPid: w.who[0].location, targetPid: cell, unitType: w.who[0].type, model: w.who[0].model, at: h, outcome, losses: { side: ourLoss, against: theirLoss }, note: says });
  if (side === me) tell(sunk.length ? 'HIGH' : 'MEDIUM', `We struck ${where}`, `${says}${air}${tail}`);
  else if (w.ships.some((u) => u.nation === me)) tell(sunk.length ? 'CRITICAL' : 'HIGH', `${useWorldStore.getState().nations.get(side)?.name ?? 'The enemy'} struck ${where}`, `${says}${air && Math.round(ourLoss) > 0 ? ` We shot down ${Math.round(ourLoss)} of theirs.` : ''}${tail}`, true, { by: side, bases: 0, works: 0, units: hit ? 1 : 0 });
  noteStrike({ side, foe, pid: cell, zone: -1, where, kind: how, with: w.who.map(unitName), at: h, outcome, says, lost: Math.round(ourLoss), downed: Math.round(theirLoss), notes });
  return { ok: true, hit, says: `${says}${air}${tail}`, hurt: hurt[0]?.loss };
}

/** Sea cells in reach of these with ships of theirs, nearest first. */
/** Who lies where at sea: `ships` those a strike could hit, `all` everyone. Kept until a unit changes: every bomber of every country at war asks. */
interface Afloat { ships: Set<string>; all: Set<string> }
let afloat: { of: unknown; by: Map<number, Afloat> } = { of: null, by: new Map() };
function afloatNow(): Map<number, Afloat> {
  const { units } = useUnitStore.getState(); if (afloat.of === units) return afloat.by;
  const by = new Map<number, Afloat>();
  for (const u of units) {
    if (!isSea(u.location)) continue;
    let x = by.get(u.location); if (!x) by.set(u.location, (x = { ships: new Set(), all: new Set() }));
    x.all.add(u.nation);
    if (u.strength > 0 && u.type !== 'SUBMARINE' && domainOfType(u.type) !== 'air' && domainOfType(u.type) !== 'drone') x.ships.add(u.nation);
  }
  afloat = { of: units, by };
  return by;
}
/** The cells in `side`'s eyes with ships of an enemy on them (and somebody of `foes`, if given). */
let looked: { units: unknown; wars: unknown; rev: number; side: string; foes: unknown; cells: number[] } | null = null;
function enemyCells(side: string, foes?: ReadonlySet<string>): number[] {
  const { units } = useUnitStore.getState(), { wars } = useDiplomacyStore.getState(), rev = useWorldStore.getState().sovereigntyRev;
  if (looked && looked.units === units && looked.wars === wars && looked.rev === rev && looked.side === side && looked.foes === foes) return looked.cells;
  const at = new Map<string, boolean>(), bad = (n: string) => { let v = at.get(n); if (v === undefined) at.set(n, (v = n !== side && mapEnemies(n, side))); return v; };
  const out: number[] = [];
  for (const [cell, x] of afloatNow()) if ([...x.ships].some(bad) && (!foes || [...x.all].some((n) => foes.has(n)))) out.push(cell);
  looked = { units, wars, rev, side, foes, cells: out };
  return out;
}
/** The question `reaches` for many cells: how far it flies is reckoned once. */
function reacher(u: Unit): (cell: number) => boolean {
  if (strikerOf(u) === 'missile') return (cell) => reaches(u, cell);
  const far = reachKm(u);
  return (cell) => distanceKm(u.location, cell) <= far;
}
export function seaTargets(ids: readonly string[]): number[] {
  const us = ids.map((id) => launcherById(id)).filter((u): u is Unit => !!u && strikerOf(u) !== 'guns' && !strikerWhyNot(u, true)); if (!us.length) return [];
  const cells = enemyCells(us[0].nation); if (!cells.length) return [];
  const can = us.map(reacher);
  return cells.filter((c) => can.some((f) => f(c))).sort((a, b) => distanceKm(us[0].location, a) - distanceKm(us[0].location, b) || a - b);
}
/** Ours that could strike the ships in a sea cell now, the likeliest to hit first. */
export function seaStrikers(cell: number, me: string, most = 4): { u: Unit; plan: SeaPlan }[] {
  const { units } = useUnitStore.getState(); if (!prey(units, cell, me).length) return [];
  return units.filter((u) => u.nation === me && strikerOf(u) !== null && strikerOf(u) !== 'guns' && strikerOf(u) !== 'fighter' && !strikerWhyNot(u, true) && reaches(u, cell)).slice(0, 24)
    .map((u) => ({ u, plan: planSea([u.id], cell) })).filter((x) => x.plan.ok).sort((a, b) => b.plan.chance - a.plan.chance || (a.u.id < b.u.id ? -1 : 1)).slice(0, most);
}
/** One of theirs strikes our ships, or anybody's it is at war with, where its own sums say it pays. */
export function seaHunt(id: string, foes: ReadonlySet<string>, guard?: string): boolean {
  const u = launcherById(id); if (!u || strikerOf(u) === 'guns' || strikerWhyNot(u, true)) return false;
  const cells = enemyCells(u.nation, foes); if (!cells.length) return false;
  // the nearest it reaches
  const can = reacher(u); let cell: number | undefined, best = Infinity;
  for (const c of cells) { const km = distanceKm(u.location, c); if ((km < best || (km === best && c < cell!)) && can(c)) { cell = c; best = km; } }
  if (cell === undefined) return false;
  const ids = guard ? [id, guard] : [id], p = planSea(ids, cell);
  return p.ok && p.chance >= SEA_STRIKE.aiChance && (!p.aircraft || p.aircraft.lost <= p.aircraft.of * SEA_STRIKE.aiLoss) && strikeSea(ids, cell).ok;
}
