/**
 * ============================================================================
 *  AETHERION — TRAINING  (slice S9; war spec 1, 12.5, 13, 21.5, 22.4)
 * ============================================================================
 *  How an army gets better at fighting other than by fighting: exercises (one skill at a time, alone or with a partner), a national doctrine, and generals
 *  who learn from winning. What is kept: the doctrine a country has changed to, battles won by each general, and how much two countries have trained
 *  together (the arms desk reads it). The numbers are config/combatDictionary (DRILL, DOCTRINES, COMMANDERS); a unit's rating is sim/competence.
 */
import { work } from '@/sim/buildingChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { AMMO_RULES, STOCK_IDS, TURN_DAYS, type Bag } from '@/config/stockpiles';
import { COMMANDERS, COMPETENCE, DOCTRINES, DOCTRINE_CHANGE, DOCTRINE_FIT, DOCTRINE_OF, DRILL, DRILL_AI, MORALE, SKILL_LABELS, type DoctrineId, type Skill } from '@/config/combatDictionary';
import { VERBS } from '@/config/diplomacyDictionary';
import { FORCES, MILITARY } from '@/config/military';
import { ROLE_BY_SLOT } from '@/config/people';
import { weightOf } from '@/config/models';
import { EXPERIENCE, UNIT_TYPES } from '@/config/units';
import { commandSkill, doctrineSkill, registerDoctrine } from '@/sim/commandChannel';
import { learn, learntOf, skillOf, skillsFor } from '@/sim/competence';
import { isRival, pairKey } from '@/sim/diplomacy';
import { neighbours } from '@/sim/graph';
import { leaseAt } from '@/sim/leaseChannel';
import { roll } from '@/sim/luck';
import { forcesOf } from '@/sim/military';
import { rivalsOf } from '@/sim/orbat';
import type { Person } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { unitBurn } from '@/sim/stockpiles';
import { domainOfType, isActive, powerDomain, unitName, withBond, type Unit } from '@/sim/units';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiPay } from '@/store/aiTreasury';
import { feel, freshness } from '@/store/bonds';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { personNations, usePeopleStore } from '@/store/peopleStore';
import { priceOf } from '@/config/influence';
import { lacksInfluence, payInfluence } from '@/store/influence';
import { gainPrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { bagShort, bagText, spendBag } from '@/store/stockpiles';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const TURN_H = TURN_DAYS * 24;
const hours = () => useSimStore.getState().gameHours;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
type Result = { ok: boolean; reason?: string };

interface State {
  /** The doctrine a country has changed to, and when. Absent: the one it began with. */
  doctrine: Record<string, { id: DoctrineId; at: number }>;
  /** Battles won, by person. */
  wins: Record<string, number>;
  /** How much two countries have trained together: joint exercises, fading (DRILL.partnerHalfLife), as of `at`. */
  joint: Record<string, { n: number; at: number }>;
  /** The last event about people already answered (a general lost shakes their units once). */
  seen: number;
}
const fresh = (): State => ({ doctrine: {}, wins: {}, joint: {}, seen: 0 });
export const useTraining = create<State>()(persist(fresh, { name: 'aetherion-training', version: 1, storage: deferredStorage() as never }));
export const resetTraining = (): void => useTraining.setState(fresh());

/* ---- national doctrine -------------------------------------------------------------------------------------------------- */

function startsWith(nation: string): DoctrineId {
  const f = FORCES[nation];
  return DOCTRINE_OF[nation] ?? (!f ? 'depth' : f.g >= DOCTRINE_FIT.manoeuvre ? 'manoeuvre' : (f.b * 1e9) / Math.max(1, f.p * 1e3) < DOCTRINE_FIT.people ? 'people' : 'depth');
}
/** A country's doctrine, how far it has been learnt (0 to 1), and the turns until it can be changed again. */
export function doctrineOf(nation: string): { id: DoctrineId; learnt: number; locked: number } {
  const c = useTraining.getState().doctrine[nation];
  if (!c) return { id: startsWith(nation), learnt: 1, locked: 0 };
  const turns = Math.max(0, hours() - c.at) / TURN_H;
  return { id: c.id, learnt: Math.min(1, turns / DOCTRINE_CHANGE.turns), locked: Math.max(0, Math.ceil(DOCTRINE_CHANGE.again - turns)) };
}
registerDoctrine((nation, skill) => { const d = doctrineOf(nation), row: Partial<Record<Skill, number>> = DOCTRINES[d.id].skills; return (row[skill] ?? 0) * d.learnt; });
/** 1 while a country is still learning its doctrine: its fights are less certain (sim/luck swing). */
export const unsureOf = (...nations: string[]): number => (nations.some((n) => doctrineOf(n).learnt < 1) ? 1 : 0);

export const doctrineCost = (nation: string): number => forcesOf(nation).budget * DOCTRINE_CHANGE.cost;
/** Train the whole army for something else. */
export function adoptDoctrine(id: DoctrineId, us = playerActor()): Result {
  const mine = us === playerActor(), cost = us ? doctrineCost(us) : 0;
  if (!us) return { ok: false, reason: 'No nation is ours' };
  const now = doctrineOf(us);
  if (!DOCTRINES[id]) return { ok: false, reason: 'No such doctrine' };
  if (now.id === id) return { ok: false, reason: 'That is our doctrine already' };
  if (now.locked) return { ok: false, reason: `The army is still settling into the last change: ask again in ${turnsText(now.locked)}` };
  if (mine ? useSimStore.getState().treasury < cost : !aiPay(us, cost)) return { ok: false, reason: `Needs ${money(cost)}: the treasury is short` };
  if (mine) spendTreasury(cost, 'drills');
  useTraining.setState((s) => ({ doctrine: { ...s.doctrine, [us]: { id, at: hours() } } }));
  return { ok: true };
}

/* ---- exercises ---------------------------------------------------------------------------------------------------------- */

/** What a month of exercise costs in money: the unit's share of its nation's budget for that arm. */
export function drillCost(u: Unit, units: readonly Unit[]): number {
  const dom = powerDomain(domainOfType(u.type));
  const weight = units.reduce((n, x) => n + (x.nation === u.nation && powerDomain(domainOfType(x.type)) === dom ? weightOf(x) : 0), 0);
  return weight > 0 ? ((forcesOf(u.nation).budget * MILITARY.domains[dom] * weightOf(u)) / weight) * DRILL.costShare * (1 - work.duty(u.nation, 'drill', u.location)) : 0;
}
const up = (v: number) => Math.ceil(v * 10 - 1e-9) / 10;
/** ...and in ammunition and fuel. */
export function drillBag(u: Unit): Bag {
  return { AMMO: up(UNIT_TYPES[u.type].weight * u.strength * AMMO_RULES.perWeight * DRILL.ammo), OIL: up(unitBurn(u.type)[STOCK_IDS.indexOf('OIL')] * u.strength * DRILL.fuel * DRILL.turns) };
}
/** Skills this unit can still be taught without fighting, the weakest first. */
export const teachable = (u: Unit, now: number): Skill[] => skillsFor(u.type).filter((s) => learntOf(u, s, now) < COMPETENCE.drillMost - 0.5).sort((a, b) => learntOf(u, a, now) - learntOf(u, b, now));

/** Why this unit cannot go on exercise now, or null. */
export function drillWhyNot(u: Unit, skill?: Skill, partner?: string): string | null {
  const S = useUnitStore.getState();
  if (!isActive(u) || u.strength <= 0) return 'It is not ready for service yet';
  if (u.order) return 'Already under orders';
  if (partner && !S.exercisePartners(u.id).includes(partner)) return 'They will not train with us';
  if ((u.supply ?? 1) <= 0) return 'It is cut off from supply';
  const near = (p: number) => mapEnemies(u.nation, controllerOf(p));
  if (domainOfType(u.type) === 'land' && (near(u.location) || neighbours(u.location).some(near) || S.units.some((x) => x.location === u.location && x.strength > 0 && mapEnemies(u.nation, x.nation)))) return 'The enemy is next door: it cannot leave the line';
  if (skill && !skillsFor(u.type).includes(skill)) return 'It has no use for that skill';
  if (skill && !teachable(u, hours()).includes(skill)) return 'Exercises can teach it no more of that: only fighting can';
  return null;
}
const startDrill = (id: string, skill: Skill | undefined, partner?: string) => {
  const until = hours() + DRILL.turns * TURN_H;
  useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'EXERCISE', until, partner, skill } } : x)), rev: s.rev + 1 }));
};
/** Send one of our units on exercise: money, ammunition and fuel now, turns off the line, then a better rating in the one skill drilled. */
export function beginDrill(id: string, partner?: string, wanted?: Skill, /** They asked us to: it costs us no Influence. */ asked = false): Result {
  const S = useUnitStore.getState(), u = S.units.find((x) => x.id === id), us = playerActor();
  if (!u || u.nation !== us) return { ok: false, reason: 'Not one of ours' };
  const skill = wanted ?? teachable(u, hours())[0], why = drillWhyNot(u, skill, partner);
  if (why) return { ok: false, reason: why };
  if (!skill && skillsFor(u.type).length) return { ok: false, reason: 'Exercises can teach it no more: only fighting can' };
  const cost = drillCost(u, S.units), bag = drillBag(u), lack = bagShort(us, bag);
  if (useSimStore.getState().treasury < cost) return { ok: false, reason: `Needs ${money(cost)}: the treasury is short` };
  const poor = partner && us && !asked ? lacksInfluence(us, priceOf('joint_exercise')) : null;
  if (lack ?? poor) return { ok: false, reason: lack ?? poor! };
  if (partner && us && !asked) payInfluence(us, priceOf('joint_exercise'), { why: `Joint exercise: ${nm(partner)}`, at: hours() });
  spendTreasury(cost, 'drills');
  spendBag(us, bag, 'Exercises');
  startDrill(id, skill, partner);
  return { ok: true };
}
/** What it costs, in words. */
export const drillPrice = (u: Unit): string => `${money(drillCost(u, useUnitStore.getState().units))}, ${bagText(drillBag(u))}`;

/** Exercises that have run their turns. `say`: a notice to the player. */
export function finishDrills(gameHours: number, say: (headline: string) => void): void {
  const S = useUnitStore.getState(), out = S.units.filter((u) => u.order?.kind === 'EXERCISE');
  if (!out.length) return;
  const us = playerActor(), wars = Object.values(useDiplomacyStore.getState().wars), fighting = new Set(wars.flatMap((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies]));
  const done = new Set<string>(), recalled = new Set<string>(), partners = new Set<string>();
  // a partner we have fallen out with since is no partner
  const partnerOf = (u: Unit) => (u.order?.kind === 'EXERCISE' && u.order.partner && !mapEnemies(u.nation, u.order.partner) ? u.order.partner : undefined);
  for (const u of out) if (u.order?.kind === 'EXERCISE') { if (gameHours >= u.order.until) done.add(u.id); else if (u.nation !== us && fighting.has(u.nation)) recalled.add(u.id); }
  if (!done.size && !recalled.size) return;
  useUnitStore.setState((s) => ({
    units: s.units.map((u) => {
      if (recalled.has(u.id)) return { ...u, order: undefined };
      if (!done.has(u.id) || u.order?.kind !== 'EXERCISE') return u;
      const partner = partnerOf(u), skill = u.order.skill;
      if (partner && u.nation === us) partners.add(partner);
      const record = { ...u.record, exercises: u.record.exercises + (partner ? 0 : 1), jointExercises: u.record.jointExercises + (partner ? 1 : 0), lastDrill: gameHours };
      return { ...u, order: undefined, record, ...(partner ? withBond(u, EXPERIENCE.cohesion.jointExercise, gameHours) : {}),
        ...(skill ? learn(u, [skill], COMPETENCE.perDrillTurn * DRILL.turns * (partner ? COMPETENCE.jointFactor : 1), gameHours, COMPETENCE.drillMost) : {}) };
    }),
    rev: s.rev + 1,
  }));
  for (const p of [...partners].sort()) trainedTogether(us!, p);
  for (const u of out) if (done.has(u.id) && u.nation === us) {
    const p = partnerOf(u), now = useUnitStore.getState().units.find((x) => x.id === u.id)!, skill = u.order?.kind === 'EXERCISE' ? u.order.skill : undefined;
    say(`${unitName(u)} completes ${p ? `a joint exercise with ${nm(p)}` : 'an exercise'}${skill ? `: ${SKILL_LABELS[skill].toLowerCase()} ${Math.round(learntOf(u, skill, gameHours))} to ${Math.round(learntOf(now, skill, gameHours))}` : ''}`);
  }
}

/* ---- training with others --------------------------------------------------------------------------------------------------- */

/** Two other countries exercise together: one idle unit of each goes, and what it does between countries is what ours do (S11). */
export function exerciseTogether(a: string, b: string): boolean {
  const h = hours(), units = useUnitStore.getState().units, go = new Map<string, { skill: Skill; partner: string }>();
  for (const [n, partner] of [[a, b], [b, a]]) {
    const u = units.find((x) => x.nation === n && !x.order && isActive(x) && x.strength > 0 && (x.supply ?? 1) > 0 && teachable(x, h).length > 0);
    if (!u) return false;
    go.set(u.id, { skill: teachable(u, h)[0], partner });
  }
  for (const id of go.keys()) { const u = units.find((x) => x.id === id)!; if (!aiPay(u.nation, drillCost(u, units))) return false; }
  const until = h + DRILL.turns * TURN_H;
  useUnitStore.setState((s) => ({ units: s.units.map((u) => { const g = go.get(u.id); return g ? { ...u, order: { kind: 'EXERCISE' as const, until, ...g } } : u; }), rev: s.rev + 1 }));
  trainedTogether(a, b);
  return true;
}

/** What an exercise together does between countries: regard, trust and standing for both; the rivals of either see it and count it against us. */
function trainedTogether(us: string, them: string): void {
  const h = hours(), k = pairKey(us, them), worth = freshness(us, them, 'joint_exercise');
  feel(us, them, 'joint_exercise', true);
  if (us === playerActor()) gainPrestige(VERBS.joint_exercise.prestige! * worth, `exercises with ${nm(them)}`);
  useTraining.setState((s) => ({ joint: { ...s.joint, [k]: { n: jointNow(us, them) + 1, at: h } } }));
  for (const r of new Set([...rivalsOf(them), ...rivalsOf(us)])) if (r !== us && r !== them && isSovereign(r)) {
    const share = freshness(us, r, 'seen_exercising');
    feel(us, r, 'seen_exercising', false);
    useDiplomacyStore.getState().applyDelta(r, us, VERBS.seen_exercising.regard! * share);
  }
}
const jointNow = (a: string, b: string): number => { const j = useTraining.getState().joint[pairKey(a, b)]; return j ? j.n * 0.5 ** (Math.max(0, hours() - j.at) / TURN_H / DRILL.partnerHalfLife) : 0; };
/** How well two countries know each other's armies, 0 to 1: a seller of arms reads it. */
export const trainedWith = (a: string, b: string): number => Math.min(1, jointNow(a, b) / DRILL.partnerFull);
/** Who would count an exercise with `them` against us, for the picker. */
export const drillWatchers = (us: string, them: string): string[] => [...useWorldStore.getState().nations.keys()].filter((r) => r !== us && r !== them && isSovereign(r) && (isRival(r, them) || isRival(r, us))).sort();

/** Monthly: countries at peace that nobody plays send a unit in so many on exercise, and pay for it as we do. */
export function aiDrillMonth(units: readonly Unit[], us: string | null): void {
  const armies = new Map<string, Unit[]>(), h = hours();
  for (const u of units) { if (u.nation === us || !isActive(u) || u.strength <= 0) continue; const l = armies.get(u.nation); if (l) l.push(u); else armies.set(u.nation, [u]); }
  const fighting = new Set(Object.values(useDiplomacyStore.getState().wars).flatMap((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies]));
  const go = new Map<string, Skill>();
  for (const [nation, mine] of armies) {
    if (fighting.has(nation) || !isSovereign(nation)) continue;
    let free = Math.floor(mine.length / DRILL_AI.oneIn) - mine.filter((u) => u.order?.kind === 'EXERCISE').length;
    if (free <= 0) continue;
    const idle = mine.filter((u) => !u.order && (u.supply ?? 1) > 0 && teachable(u, h).length).sort((a, b) => (a.record.lastDrill ?? -1) - (b.record.lastDrill ?? -1) || (a.id < b.id ? -1 : 1));
    for (const u of idle) {
      if (free <= 0) break;
      const bag = drillBag(u);
      if (bagShort(nation, bag) || !aiPay(nation, drillCost(u, mine))) break;
      spendBag(nation, bag, 'Exercises');
      go.set(u.id, teachable(u, h)[0]);
      free--;
    }
  }
  if (!go.size) return;
  const until = h + DRILL.turns * TURN_H;
  useUnitStore.setState((s) => ({ units: s.units.map((u) => { const skill = go.get(u.id); return skill ? { ...u, order: { kind: 'EXERCISE' as const, until, skill } } : u; }), rev: s.rev + 1 }));
}
/** Half or more of these units have been on exercise in the last half year: one of the things an upset needs (sim/luck). */
export const freshlyDrilled = (g: readonly Unit[], now: number): boolean => g.filter((u) => u.record.lastDrill !== undefined && now - u.record.lastDrill < 26 * TURN_H).length * 2 >= Math.max(1, g.length);

/* ---- generals --------------------------------------------------------------------------------------------------------------- */

/** Competence a general has gained by winning, on top of their own. */
export const wonBy = (personId: string): number => Math.min(COMMANDERS.winMost, COMMANDERS.perWin * (useTraining.getState().wins[personId] ?? 0));
export const winsOf = (personId: string): number => useTraining.getState().wins[personId] ?? 0;

/** A battle is over: its generals learn from winning it, and now and then one is killed. */
export function generalsFought(seed: string, place: string, sides: readonly { led: Person | null; won: boolean }[]): void {
  for (const { led, won } of sides) {
    if (!led || !personNations().includes(led.nation)) continue;
    if (won) useTraining.setState((s) => ({ wins: { ...s.wins, [led.id]: (s.wins[led.id] ?? 0) + 1 } }));
    if (roll(`${seed}|${led.id}|killed`) < (won ? COMMANDERS.dies.won : COMMANDERS.dies.lost)) usePeopleStore.getState().vacate(led.nation, led.slot, 'died', hours(), `${led.name}, ${ROLE_BY_SLOT[led.slot].label}, is killed at ${place}. The units they led are shaken.`);
  }
}
const SHOCK = new Set(['died', 'assassinated', 'dismissed', 'coup', 'coupFailed']);
/** Generals lost since the last look: the units they led lose heart, and wait for a new one. `ledBy`: which office leads a unit nobody was named for (null: none). */
export function answerLosses(gameHours: number, ledBy: (u: Unit) => string | null): void {
  const events = usePeopleStore.getState().events, seen = useTraining.getState().seen, last = events[events.length - 1]?.id ?? 0;
  if (last === seen) return;
  const lost = events.filter((e) => e.id > seen && ROLE_BY_SLOT[e.slot].cls === 'general' && SHOCK.has(e.kind)), people = new Set(lost.map((e) => e.personId)), desks = new Set(lost.map((e) => `${e.nation}|${e.slot}`));
  useTraining.setState((s) => ({ seen: last, wins: Object.fromEntries(Object.entries(s.wins).filter(([id]) => !people.has(id))) }));
  if (!lost.length) return;
  useUnitStore.setState((s) => ({
    units: s.units.map((u) => {
      const named = !!u.commanderId && people.has(u.commanderId);
      if (!named && (u.commanderId || !desks.has(`${u.nation}|${ledBy(u)}`))) return u;
      return { ...u, ...(named ? { commanderId: undefined } : {}), morale: Math.max(0, Math.min(MORALE.full, (u.morale ?? MORALE.full) + (MORALE.restPerTurn * Math.max(0, gameHours - (u.moraleAt ?? gameHours))) / TURN_H) - COMMANDERS.lost), moraleAt: gameHours };
    }),
    rev: s.rev + 1,
  }));
}

/* ---- views ------------------------------------------------------------------------------------------------------------------ */

/** A unit's skills in words and numbers: what it has learnt, what doctrine and its general add, and what it fights at. */
export function skillLines(u: Unit): { skill: Skill; label: string; learnt: number; doctrine: number; general: number; total: number; canDrill: boolean }[] {
  const h = hours(), can = teachable(u, h);
  return skillsFor(u.type).map((skill) => ({ skill, label: SKILL_LABELS[skill], learnt: Math.round(learntOf(u, skill, h)), doctrine: Math.round(doctrineSkill(u.nation, skill)), general: Math.round(commandSkill(u.id, skill)), total: Math.round(skillOf(u, skill, h)), canDrill: can.includes(skill) }));
}
/** The base we lease where a unit stands: its host trains with us there whatever they think of us. */
export const hostHere = (u: Unit): string | undefined => leaseAt(u.location, u.nation)?.host;
