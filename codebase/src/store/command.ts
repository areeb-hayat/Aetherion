/**
 * ============================================================================
 *  AETHERION — COMMAND  (pin P-021 B: generals command units)
 * ============================================================================
 *  A general (chief of staff or one of three army generals) can command any
 *  number of units, of any mix of types, in different provinces. What it does
 *  for them:
 *    - COMBAT: a competent general makes their units fight better, a poor one
 *      worse, and gets better by winning; what they are known for adds points
 *      to the skills of their units (config/combatDictionary COMMANDER_SKILLS);
 *      logisticians keep supply lines up; good ones steady their men.
 *    - SPAN OF CONTROL: past what his competence lets him handle (3 + 5 x
 *      competence, +2 for a strategist) his effect is spread thinner.
 *    There is no headquarters and no command range (spec 22.4).
 *  Units nobody commands run on a default junior officer (a little below an
 *  average general). AI nations assign automatically: land brigades are split
 *  between the three army generals, air and naval units go under the chief of
 *  staff. When a commander dies or is removed his units revert to default.
 *  Published once a game day to sim/commandChannel (deterministic from the
 *  units and the people store).
 */
import { COMMAND } from '@/config/command';
import { COMMANDER_SKILLS, COMMANDERS, SKILL_LABELS, type Skill } from '@/config/combatDictionary';
import { SKILLS, type SlotId } from '@/config/people';
import { publishCommand, type CommandEffect } from '@/sim/commandChannel';
import { domainOfType, type Unit } from '@/sim/units';
import { h32, type Person } from '@/sim/people';
import { holderOf, personById } from '@/store/peopleStore';
import { useUnitStore } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { answerLosses, winsOf, wonBy } from '@/store/training';

export type CommandSource = 'assigned' | 'auto' | 'default';
export const COMMAND_SLOTS: SlotId[] = ['chief', 'general1', 'general2', 'general3'];
const ARMY_SLOTS: SlotId[] = ['general1', 'general2', 'general3'];

/** Who commands this unit now, and how it came to be. */
export function commanderFor(u: Unit): { person: Person | null; source: CommandSource } {
  if (u.commanderId) {
    const p = personById(u.commanderId);
    if (p && p.nation === u.nation && holderOf(p.nation, p.slot).id === p.id) return { person: p, source: 'assigned' };
    // He has left office: the units are back with a junior officer until we name someone.
  }
  const desk = deskOf(u);
  return desk ? { person: holderOf(u.nation, desk), source: 'auto' } : { person: null, source: 'default' };
}
/** The office that leads a unit nobody was named for: none for ours, a general by lot for another country's. */
const deskOf = (u: Unit): SlotId | null => (u.nation === playerActor() ? null : domainOfType(u.type) === 'land' ? ARMY_SLOTS[h32(u.id, 'army') % ARMY_SLOTS.length] : 'chief');
/** Whoever leads most of these units. */
export function leaderOf(units: readonly Unit[]): Person | null {
  const n = new Map<string, number>();
  let best: Person | null = null;
  for (const u of units) { const p = commanderFor(u).person; if (!p) continue; n.set(p.id, (n.get(p.id) ?? 0) + 1); if (!best || n.get(p.id)! > n.get(best.id)!) best = p; }
  return best;
}
/** How able a general is now: their own competence and what winning has taught them, 0 to 1. */
export const ableness = (p: Person): number => Math.min(1, p.stats.competence + wonBy(p.id));

/** How many units a general handles without strain. */
export function spanOf(p: Person): number {
  return COMMAND.spanBase + Math.round(ableness(p) * COMMAND.spanPerCompetence) + (p.skills.includes('strategist') ? COMMAND.spanStrategist : 0);
}

/** What one general does for each unit under them, given how many they command. */
export function effectFor(p: Person | null, units: number): CommandEffect & { span: number; spread: number } {
  if (!p) return { combat: Math.max(COMMAND.minFactor, 1 + COMMAND.juniorQuality * COMMAND.combatPerQuality), supply: 0, span: 1, spread: 1 };
  const span = spanOf(p), spread = units > span ? span / units : 1, able = ableness(p);
  let bonus = (able - 0.5) * 2 * COMMAND.combatPerQuality, supply = 0;
  const skills: Partial<Record<Skill, number>> = {};
  for (const s of p.skills) {
    if (s === 'logistician') supply += (SKILLS[s].effects.supply ?? 0) * COMMAND.supplyPerLogistician;
    for (const [k, v] of Object.entries(COMMANDER_SKILLS[s] ?? {})) skills[k as Skill] = (skills[k as Skill] ?? 0) + v * spread;
  }
  // A bad general's damage is not spread thin by having many units; the good works of a good one are.
  if (bonus > 0) bonus *= spread;
  return { combat: Math.max(COMMAND.minFactor, Math.min(COMMAND.maxFactor, 1 + bonus)), supply: supply * spread, skills, steadies: COMMANDERS.steadies * able * spread, span, spread };
}

let lastDay = -1;
export function resetCommand() { lastDay = -1; publishCommand(new Map()); }

/** Once a game day: tell the combat and supply maths what every unit's commander is worth. */
export function publishCommanders(gameHours: number) {
  const day = Math.floor(gameHours / 24);
  if (day === lastDay) return;
  lastDay = day;
  answerLosses(gameHours, deskOf);
  const units = useUnitStore.getState().units;
  const me = playerActor();
  // Who commands what, once per (nation, office): the AI's split is a hash of the unit id.
  const holders = new Map<string, Person>();
  const hold = (nation: string, slot: SlotId) => {
    const k = nation + '|' + slot;
    let p = holders.get(k);
    if (!p) { p = holderOf(nation, slot); holders.set(k, p); }
    return p;
  };
  const who: (Person | null)[] = new Array(units.length);
  const count = new Map<string, number>();
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.strength <= 0) { who[i] = null; continue; }
    let person: Person | null = null;
    if (u.commanderId) {
      const p = personById(u.commanderId);
      if (p && p.nation === u.nation && hold(p.nation, p.slot).id === p.id) person = p;
    }
    if (!person && u.nation !== me) person = hold(u.nation, domainOfType(u.type) === 'land' ? ARMY_SLOTS[h32(u.id, 'army') % ARMY_SLOTS.length] : 'chief');
    who[i] = person;
    if (person) count.set(person.id, (count.get(person.id) ?? 0) + 1);
  }
  const junior = effectFor(null, 1), out = new Map<string, CommandEffect>(), base = new Map<string, CommandEffect>();
  for (let i = 0; i < units.length; i++) {
    if (units[i].strength <= 0) continue;
    const person = who[i];
    let e: CommandEffect | undefined = person ? base.get(person.id) : junior;
    if (!e) base.set(person!.id, (e = effectFor(person, count.get(person!.id) ?? 1)));
    out.set(units[i].id, e);
  }
  publishCommand(out);
}

/* -- orders ---------------------------------------------------------------------------------- */

/** Put units under a general (or back to the default officer with null). Own units and own generals only. */
export function assignCommander(unitIds: string[], personId: string | null): { ok: boolean; reason?: string; assigned?: number } {
  const me = playerActor();
  if (!me) return { ok: false, reason: 'No nation is ours' };
  let person: Person | null = null;
  if (personId) {
    person = personById(personId);
    if (!person || person.nation !== me) return { ok: false, reason: 'Not one of ours' };
    if (!COMMAND_SLOTS.includes(person.slot)) return { ok: false, reason: 'Only the chief of staff and the army generals command units' };
    if (holderOf(me, person.slot).id !== person.id) return { ok: false, reason: 'That officer has left their post' };
  }
  const st = useUnitStore.getState();
  const mine = new Set(st.units.filter((u) => u.nation === me && unitIds.includes(u.id)).map((u) => u.id));
  if (!mine.size) return { ok: false, reason: 'None of those units is ours' };
  useUnitStore.setState((s) => ({ units: s.units.map((u) => (mine.has(u.id) ? { ...u, commanderId: personId ?? undefined } : u)), rev: s.rev + 1 }));
  lastDay = -1;
  publishCommanders(useSimStore.getState().gameHours);
  return { ok: true, assigned: mine.size };
}

/* -- views ------------------------------------------------------------------------------------- */

export interface CommandView {
  personId: string;
  name: string;
  /** Units under them: id, name, type label, where, strength 0..1. */
  units: { id: string; name: string; type: string; location: number; place: string; strength: number; source: CommandSource }[];
  span: number;
  count: number;
  /** 1 = full effect, lower when stretched past their span. */
  spread: number;
  /** Plain-words effects, strongest first. */
  effects: string[];
  /** Plain-words warnings (stretched, no units). */
  warnings: string[];
}

import { unitName } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { useWorldStore } from '@/store/worldStore';

/** What a general commands and what it is worth, in words. null: no such person. */
export function commandOf(personId: string): CommandView | null {
  const p = personById(personId);
  if (!p) return null;
  const units = useUnitStore.getState().units.filter((u) => u.nation === p.nation && u.strength > 0 && commanderFor(u).person?.id === personId);
  const prov = useWorldStore.getState().provinces;
  const span = spanOf(p);
  const spread = units.length > span ? span / units.length : 1;
  const effects: string[] = [];
  const q = (ableness(p) - 0.5) * 2 * COMMAND.combatPerQuality, won = winsOf(p.id);
  if (Math.abs(q) > 0.01) effects.push(q > 0 ? `A capable general: the units under them fight about ${Math.round(q * 100)}% better` : `A poor general: the units under them fight about ${Math.round(-q * 100)}% worse`);
  if (won) effects.push(`${won} battle${won === 1 ? '' : 's'} won: they are the better for it`);
  for (const sk of p.skills) {
    const adds = Object.entries(COMMANDER_SKILLS[sk] ?? {});
    effects.push(adds.length ? `${SKILLS[sk].label}: ${adds.map(([k, v]) => `${SKILL_LABELS[k as Skill].toLowerCase()} +${v}`).join(', ')}` : `${SKILLS[sk].label}: ${SKILLS[sk].says}`);
  }
  const warnings: string[] = [];
  if (!units.length) warnings.push('Commands nothing yet');
  if (units.length > span) warnings.push(`Stretched: ${units.length} units against a span of ${span}; their effect is cut to ${Math.round(spread * 100)}%`);
  return {
    personId, name: p.name, span, count: units.length, spread, effects, warnings,
    units: units.map((u) => ({ id: u.id, name: unitName(u), type: UNIT_TYPES[u.type].label, location: u.location, place: prov.get(u.location)?.name ?? '', strength: u.strength, source: commanderFor(u).source })),
  };
}

/** Who commands this unit, in words and as a person id. */
export function commanderOf(unitId: string): { personId: string | null; name: string; source: CommandSource; says: string } {
  const u = useUnitStore.getState().units.find((x) => x.id === unitId);
  if (!u) return { personId: null, name: '', source: 'default', says: 'No such unit' };
  const c = commanderFor(u);
  if (!c.person) return { personId: null, name: 'A junior officer', source: 'default', says: 'No general commands it: it runs on a junior officer and fights a little below an average general\'s units.' };
  return { personId: c.person.id, name: c.person.name, source: c.source, says: c.source === 'auto' ? 'Assigned by the high command.' : 'Our order.' };
}
