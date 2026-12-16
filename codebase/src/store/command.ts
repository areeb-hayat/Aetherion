/**
 * ============================================================================
 *  AETHERION — COMMAND  (pin P-021 B: generals command units)
 * ============================================================================
 *  A general (chief of staff or one of three army generals) can command any
 *  number of units, of any mix of types, in different provinces. What it does
 *  for them:
 *    - COMBAT: a competent general makes his units fight better, a poor one
 *      worse; tacticians, armour and gunnery specialists add to the types they
 *      know; logisticians keep supply lines up.
 *    - SPAN OF CONTROL: past what his competence lets him handle (3 + 5 x
 *      competence, +2 for a strategist) his effect is spread thinner.
 *    - DISTANCE: units far from the capital are less in his hand.
 *  Units nobody commands run on a default junior officer (a little below an
 *  average general). AI nations assign automatically: land brigades are split
 *  between the three army generals, air and naval units go under the chief of
 *  staff. When a commander dies or is removed his units revert to default.
 *  Published once a game day to sim/commandChannel (deterministic from the
 *  units and the people store).
 */
import { COMMAND } from '@/config/command';
import { SKILLS, type SlotId } from '@/config/people';
import { TRACKED } from '@/config/units';
import { publishCommand, type CommandEffect } from '@/sim/commandChannel';
import { distanceKm } from '@/sim/movement';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, type Unit } from '@/sim/units';
import { h32, type Person } from '@/sim/people';
import { holderOf, personById } from '@/store/peopleStore';
import { useUnitStore } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';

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
  if (u.nation !== playerActor()) {
    const slot = domainOfType(u.type) === 'land' ? ARMY_SLOTS[h32(u.id, 'army') % ARMY_SLOTS.length] : 'chief';
    return { person: holderOf(u.nation, slot), source: 'auto' };
  }
  return { person: null, source: 'default' };
}

/** How many units a general handles without strain. */
export function spanOf(p: Person): number {
  return COMMAND.spanBase + Math.round(p.stats.competence * COMMAND.spanPerCompetence) + (p.skills.includes('strategist') ? COMMAND.spanStrategist : 0);
}

/** 1 inside the grip of the capital, falling to a floor far away. */
function grip(u: Unit, seat: number | null): number {
  if (seat === null) return 1;
  const km = distanceKm(u.location, seat);
  return km <= COMMAND.distKm ? 1 : Math.max(COMMAND.distFloor, 1 - (km - COMMAND.distKm) / COMMAND.distScaleKm);
}

/** What one commander does for one unit, given how many he commands. */
export function effectFor(p: Person | null, u: Unit, units: number, seat: number | null): CommandEffect & { span: number; spread: number; grip: number } {
  const g = grip(u, seat);
  if (!p) return { combat: Math.max(COMMAND.minFactor, 1 + COMMAND.juniorQuality * COMMAND.combatPerQuality), supply: 0, span: 1, spread: 1, grip: 1 };
  const span = spanOf(p);
  const spread = units > span ? span / units : 1;
  const q = (p.stats.competence - 0.5) * 2;
  let bonus = q * COMMAND.combatPerQuality;
  let supply = 0;
  for (const s of p.skills) {
    const e = SKILLS[s].effects;
    if (s === 'tactician') bonus += (e.combat ?? 0) * COMMAND.skillWeight;
    if (s === 'armour' && TRACKED.has(u.type)) bonus += (e.armour ?? 0) * COMMAND.skillWeight;
    if (s === 'artillery' && u.type === 'ARTILLERY') bonus += (e.artillery ?? 0) * COMMAND.skillWeight;
    if (s === 'strategist') bonus += (e.initiative ?? 0) * 0.3;
    if (s === 'logistician') supply += (e.supply ?? 0) * COMMAND.supplyPerLogistician;
  }
  // A bad general's damage is not spread thin by having many units; his good works are.
  const scale = bonus >= 0 ? spread * g : 1;
  return {
    combat: Math.max(COMMAND.minFactor, Math.min(COMMAND.maxFactor, 1 + bonus * scale)),
    supply: supply * spread * g, span, spread, grip: g,
  };
}

let lastDay = -1;
export function resetCommand() { lastDay = -1; publishCommand(new Map()); }

/** Once a game day: tell the combat and supply maths what every unit's commander is worth. */
export function publishCommanders(gameHours: number) {
  const day = Math.floor(gameHours / 24);
  if (day === lastDay) return;
  lastDay = day;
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
  const seats = new Map<string, number | null>();
  const out = new Map<string, CommandEffect>();
  const base = new Map<string, { combat: number; supply: number }>();
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.strength <= 0) continue;
    const person = who[i];
    if (!person) { const e = effectFor(null, u, 1, null); if (e.combat !== 1) out.set(u.id, { combat: e.combat, supply: 0 }); continue; }
    const n = count.get(person.id) ?? 1;
    // One computation per commander, unit type and load; the distance grip only matters to a positive effect.
    const k = person.id + '|' + u.type + '|' + n;
    let e = base.get(k);
    if (!e) { const r = effectFor(person, u, n, null); e = { combat: r.combat, supply: r.supply }; base.set(k, e); }
    if (e.combat > 1 || e.supply > 0) {
      if (!seats.has(u.nation)) seats.set(u.nation, capitalProvinceOf(u.nation));
      const g = grip(u, seats.get(u.nation) ?? null);
      out.set(u.id, g >= 1 ? e : { combat: Math.max(COMMAND.minFactor, 1 + (e.combat - 1) * g), supply: e.supply * g });
    } else if (e.combat !== 1) out.set(u.id, e);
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
  /** Units under him: id, name, type label, where, strength 0..1. */
  units: { id: string; name: string; type: string; location: number; place: string; strength: number; source: CommandSource }[];
  span: number;
  count: number;
  /** 1 = full effect, lower when stretched past his span. */
  spread: number;
  /** Plain-words effects, strongest first. */
  effects: string[];
  /** Plain-words warnings (stretched, far from the capital, no units). */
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
  const seat = capitalProvinceOf(p.nation);
  const prov = useWorldStore.getState().provinces;
  const span = spanOf(p);
  const spread = units.length > span ? span / units.length : 1;
  const eff = units[0] ? effectFor(p, units[0], units.length, seat) : { combat: 1, supply: 0, span, spread, grip: 1 };
  const effects: string[] = [];
  const q = (p.stats.competence - 0.5) * 2 * COMMAND.combatPerQuality;
  if (Math.abs(q) > 0.01) effects.push(q > 0 ? `A capable general: his units fight about ${Math.round(q * 100)}% better` : `A poor general: his units fight about ${Math.round(-q * 100)}% worse`);
  for (const sk of p.skills) effects.push(`${SKILLS[sk].label}: ${SKILLS[sk].says}`);
  const warnings: string[] = [];
  if (!units.length) warnings.push('Commands nothing yet');
  if (units.length > span) warnings.push(`Stretched: ${units.length} units against a span of ${span}; his effect is cut to ${Math.round(spread * 100)}%`);
  const far = units.filter((u) => seat !== null && distanceKm(u.location, seat) > COMMAND.distKm).length;
  if (far) warnings.push(`${far} unit${far === 1 ? ' is' : 's are'} far from the capital, out of his firm grip`);
  void eff;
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
