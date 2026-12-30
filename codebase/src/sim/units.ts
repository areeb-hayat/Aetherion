/**
 * ============================================================================
 *  AETHERION — UNITS: NAMES, EXPERIENCE, WORTH  (WAR_MODEL.md; pure)
 * ============================================================================
 *  A unit's name, how seasoned it is (from its record, never set), what its
 *  awards allow, and what it is worth at the front — its share of its nation's
 *  power in its domain (sim/military), so the units on the map always add up
 *  to the force the rest of the game has been reasoning about.
 */
import { fullName } from '@/config/unitNames';
import { weightOf } from '@/config/models';
import { jobOf } from '@/config/unitJobs';
import { commandCombat } from '@/sim/commandChannel';
import { conditionOf } from '@/sim/competence';
import type { MissionKind, StrikeTarget } from '@/config/air';
import type { Posture } from '@/config/hardWar';
import type { MissileId } from '@/config/armsDictionary';
import {
  UNIT_TYPES,
  EXPERIENCE,
  AWARDS,
  AWARD_MORALE,
  type UnitType,
  type AwardId,
  type ServiceRecord,
  type Domain,
} from '@/config/units';

export type UnitOrder =
  | { kind: 'EXERCISE'; until: number; partner?: string; /** The one skill drilled (S9). */ skill?: Skill }
  /** Being raised at an installation; strength 0 until `until`. `refit`: a unit of ours in the workshops (A6), whose worth is counted already. */
  | { kind: 'FORMING'; until: number; /** When it was sent there, if that was not when the unit was raised. */ since?: number; refit?: true; /** Bought used: the strength it comes with, not a whole one. */ back?: number; /** Laid up in reserve until it is called (store/reserve). */ rest?: true }
  /** Marching: `path[0]` is where it stands, `path[1]` where it arrives at
   *  `legEnd`; `arrive` is when it reaches the end. */
  /** `zone`: the zone of the last province it is bound for. */
  | { kind: 'MOVE'; path: number[]; legEnd: number; arrive: number; zone?: number }
  /** A squadron's standing mission (slice 5): flown once a day from its base
   *  until called off. */
  | { kind: 'MISSION'; mission: MissionKind; target: number; strike?: StrikeTarget }
  /** Moving to another base by air (S7b): out of action, still standing where it left until it lands. `must`: it has nowhere to turn back to. */
  | { kind: 'TRANSFER'; dest: number; until: number; must?: true; /** Flying to this carrier, wherever it is by then. */ deck?: string }
  /** A ship under way (slice 7c): sea cells, and a port at either end. */
  | { kind: 'SAIL'; path: number[]; legEnd: number; arrive: number; /** Running for port, hurt or outmatched: it does not wait for our turn, and stops for nobody. */ flee?: true }
  /** A brigade at sea for an enemy beach (slice 7d): it lands at `until`
   *  if our ships still hold the sea off it. */
  /** At sea for an enemy coast or a partner's port; `air`: dropped by parachute instead. */
  | { kind: 'LANDING'; dest: number; until: number; air?: true; /** How many days the whole crossing takes. */ days?: number }
  /** A raid on an enemy district (slice 12c): resolved at `until`. */
  | { kind: 'RAID'; target: number; until: number }
  /** An artillery brigade's standing fire mission on a neighbouring district. */
  | { kind: 'FIRE'; target: number };

import type { Skill } from '@/config/combatDictionary';
export interface Unit {
  id: string;
  nation: string;
  type: UnitType;
  /** The catalogue code it is equipped with (config/models); absent = the plain one of its type. */
  model?: string;
  /** What our arms plants gave its soldiers to carry (config/armsDictionary KITS). */
  kit?: string[];
  /** Yearly running cost, for a unit raised this campaign. */
  upkeep?: number;
  /** Its number within its type, for the generic name. */
  number: number;
  /** The name it bears after its number, in its country's own style (config/unitNames): "Griffins", or a ship's own name. No two in a country are alike. */
  title?: string;
  /** The player's name for it, if given. Shown everywhere instead. */
  customName?: string;
  /** Province it stands in. */
  location: number;
  /** A ship's home port (a naval base of ours); aircraft live where they stand. */
  home?: number;
  /** A ship out of reach of every friendly port: since when (store/ways). */
  awaySince?: number;
  /** A squadron based on a carrier (the carrier's unit id): it stands where the carrier stands. */
  carrier?: string;
  /** 0..1 of its full establishment. */
  strength: number;
  /** A squadron's readiness for more sorties, 0..1 (config/warfare SORTIES); absent = rested. */
  readiness?: number;
  order?: UnitOrder;
  record: ServiceRecord;
  awards: AwardId[];
  /** Power this unit ADDED to its nation's forces when it was raised this
   *  campaign (unitChannel) — absent for the starting order of battle. */
  raised?: number;
  /** Supply where it stands, 0..1 (slice 4); 0 = cut off. Absent = full. */
  supply?: number;
  /** Days in a row with nothing to eat: its line is cut, or the granaries at home are empty, and what it carried is gone. */
  cutDays?: number;
  /** Turns of food and of oil it still carries; absent = full (config/combatDictionary SUPPLY.carries). */
  food?: number; fuel?: number;
  /** How many stages of road lie between it and home, for a brigade in enemy land. */
  away?: number;
  /** Routed in a battle: fights at a fraction of its strength until this game hour. */
  shaken?: number;
  /** A missile battery's salvos in hand (slice 7a); absent = a full stock. */
  salvos?: number;
  /** gameHours of its last strike on a zone (store/zoneStrike): one a turn. */
  struckAt?: number;
  /** The type of missile loaded (A2, config/armsDictionary); absent = the plain one of its launcher. */
  missile?: MissileId; /** Of a silo: how many stand in its tubes. */ loaded?: number;
  /** The general who commands it (a person id from store/peopleStore); absent = a default junior officer, or the AI's own assignment. */
  commanderId?: string;
  /** Insignia design id (flags maker); free to change, absent = the type's default. */
  insigniaId?: string;
  /** The zone of its province it stands on (P-042); it hides that zone's development while there. Only counts while it is in that province. */
  zone?: number;
  /** The zone it is attacking (docs/SPEC_CLEAR_PLAY.md 6): it stands beside it, in the same province, until the fight is over. */
  aim?: number;
  /** The generation of its equipment, set when it is formed (sim/worth). */
  gen?: number;
  /** The main zone of the province it stands in has fallen: nothing reaches it any more until it is out of there, or the province is ours again. */
  lost?: number;
  /** Of ours only: how many hours of marching or sailing it has left in this turn (store/unitStore marchLeft); absent = the whole week. */
  moved?: { w: number; left: number };
  /** Armed people of an occupied province (store/resistance): they live off their own town, and go home when it is free. */
  rebel?: true;
  /** Its stance (slice 12a); absent = hold the line. */
  posture?: Posture;
  /** gameHours it last moved or attacked (slice 12a): dig-in grows with the
   *  days since. Stored as a DATE, not a counter, so a unit that stands still
   *  costs nothing to keep and is never rewritten for it. Absent = since formed. */
  stoodSince?: number;
  /** How worn the fighting left it, 0..1, as of `fatigueAt` gameHours; rest
   *  takes it off from there (sim/hold `fatigueNow`). Absent = rested. */
  fatigue?: number;
  fatigueAt?: number;
  /** Cohesion with the units it has fought or drilled beside (slice 12), as it
   *  stood at `bondAt` gameHours; it fades from there. */
  bond?: number;
  bondAt?: number;
  /** The day it was raised (game hours); absent = of the starting order of battle (sim/competence ageYears). */
  born?: number;
  /** Wear from the fighting it has seen, 0..1 (S1); age adds to it. */
  wear?: number;
  /** Times it was refurbished; and, worn out but kept, when we want to be asked about it again (A6). */
  refits?: number;
  /** Whose it was before it was sold (store/usedMarket), and what it was called there. */
  once?: { nation: string; name: string; at: number };
  askAfter?: number;
  /** Morale 0..100 as of `moraleAt` (S1); absent = full. */
  morale?: number;
  moraleAt?: number;
  /** Competence per skill, 0..100, as of `skillsAt` (S1); a skill not listed is at the starting rating. */
  skills?: Partial<Record<Skill, number>>;
  skillsAt?: number;
}

/** The campaign's date, set each game-day by the unit and war passes, so that
 *  worth can fade with time without every caller passing the date. */
export const CLOCK = { hours: 0 };
const YEAR_HOURS = 365 * 24;
const half = (hours: number, halfLifeYears: number) => Math.pow(0.5, Math.max(0, hours) / (halfLifeYears * YEAR_HOURS));

/** Cohesion now: what it was, faded. */
export const bondOf = (u: Pick<Unit, 'bond' | 'bondAt'>, now = CLOCK.hours): number =>
  u.bond ? u.bond * half(now - (u.bondAt ?? now), EXPERIENCE.cohesion.halfLifeYears) : 0;
/** Cohesion after `add` more, as a pair of fields to spread onto the unit. */
export const withBond = (u: Pick<Unit, 'bond' | 'bondAt'>, add: number, now = CLOCK.hours): { bond: number; bondAt: number } => ({
  bond: Math.min(1, bondOf(u, now) + add),
  bondAt: now,
});

/** A unit still forming counts for nothing yet, and shares nothing. */
export const isActive = (u: Pick<Unit, 'order'>): boolean => u.order?.kind !== 'FORMING';

/** The summed weights of the active units drawing on one force-model domain
 *  — the denominator of `unitPower`. */
export function domainWeight(units: readonly Unit[], nation: string, dom: 'land' | 'air' | 'naval'): number {
  let w = 0;
  for (const u of units) {
    if (u.nation === nation && isActive(u) && powerDomain(domainOfType(u.type)) === dom) w += weightOf(u);
  }
  return w;
}

export const freshRecord = (formed = 0): ServiceRecord => ({
  formed,
  engagements: 0,
  won: 0,
  kills: 0,
  aircraftDowned: 0,
  intercepts: 0,
  provincesTaken: 0,
  provincesHeld: 0,
  exercises: 0,
  jointExercises: 0,
  replaced: 0,
});

/** Goes by road, on its own wheels or tracks: brigades and batteries. */
export const drives = (t: UnitType): boolean => UNIT_TYPES[t].domain === 'land' || UNIT_TYPES[t].domain === 'missile';
/** Lives on an airfield or a deck: aircraft and drones. */
export const flies = (t: UnitType): boolean => UNIT_TYPES[t].domain === 'air' || UNIT_TYPES[t].domain === 'drone';
export const domainOfType = (t: UnitType): Domain => UNIT_TYPES[t].domain;
/** Takes up room on a zone: everything but ships, what they carry, and satellites. */
export const takesGround = (u: Pick<Unit, 'type' | 'carrier'>): boolean => drives(u.type);

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** The generic name: "12th Armoured Brigade", "No. 7 Fighter Squadron",
 *  "DDG-12". */
export const genericName = (u: Pick<Unit, 'type' | 'number' | 'model'>): string =>
  (jobOf(u)?.name ?? UNIT_TYPES[u.type].name).replace('{n}', ordinal(u.number)).replace('{#}', String(u.number));

/** What the unit is called everywhere: the player's name if it has one, else its number and the name its country gave it: "No. 9 Fighter Squadron, Griffins", "PNS Tariq". */
export const unitName = (u: Pick<Unit, 'type' | 'number' | 'model' | 'customName' | 'title'> & { nation?: string }): string => u.customName?.trim() || fullName(u.nation, u.type, genericName(u), u.title);

/** 0..1, earned. Combat deeds saturate toward 1; training toward its own
 *  lower ceiling; replacements dilute both. */
export function experienceOf(r: ServiceRecord, now = CLOCK.hours): number {
  const deeds = r.engagements + r.won + r.provincesTaken + r.aircraftDowned / 10 + r.intercepts / 20;
  const F = EXPERIENCE.fade;
  // Forgetting: the people who learned it leave; the tradition stays (glory).
  const quietCombat = r.lastCombat === undefined ? 0 : now - r.lastCombat;
  const quietDrill = r.lastDrill === undefined ? 0 : now - r.lastDrill;
  const combat = (1 - Math.exp(-deeds / EXPERIENCE.combatScale)) * (F.glory + (1 - F.glory) * half(quietCombat, F.combatHalfLifeYears));
  const drills = r.exercises + 2 * r.jointExercises;
  const training = EXPERIENCE.trainingCeiling * (1 - Math.exp(-drills / EXPERIENCE.trainingScale)) * half(quietDrill, F.trainingHalfLifeYears);
  const both = 1 - (1 - combat) * (1 - training);
  return both / (1 + Math.max(0, r.replaced));
}

/** The awards its record has earned and it has not yet been given. */
export const earnedAwards = (u: Pick<Unit, 'record' | 'awards'>): AwardId[] =>
  (Object.keys(AWARDS) as AwardId[]).filter((a) => !u.awards.includes(a) && AWARDS[a].earned(u.record));

/** How much better than a green unit of its kind it fights: experience plus
 *  the morale of its awards, capped together at Dupuy's quarter; an old one does less (A6). */
export function effectiveness(u: Pick<Unit, 'record' | 'awards'> & Partial<Pick<Unit, 'bond' | 'bondAt' | 'type' | 'model' | 'born' | 'wear'>>): number {
  const bonus = EXPERIENCE.maxBonus * experienceOf(u.record) + AWARD_MORALE * u.awards.length + EXPERIENCE.cohesion.bonus * bondOf(u);
  return (1 + Math.min(EXPERIENCE.maxBonus, bonus)) * (u.type && u.born !== undefined ? conditionOf(u as Pick<Unit, 'type' | 'born'>, CLOCK.hours) : 1);
}

/** Which of the force model's domains a unit draws its worth from. Missile
 *  batteries are ground-based air defence and strike — paid for out of the
 *  air arm's equipment; drones and recon likewise until they have budgets of
 *  their own (WAR_MODEL slice 7). */
export const powerDomain = (d: Domain): 'land' | 'air' | 'naval' => (d === 'land' ? 'land' : d === 'naval' ? 'naval' : 'air');

/** A unit's worth at the front: its weighted share of its nation's power in
 *  its domain, at its strength and effectiveness. `domainPower` is the
 *  nation's (sim/military `forcesOf`), `domainWeight` the summed weights of
 *  all its units drawing on that domain. */
export function unitPower(u: Unit, domainPower: number, domainWeight: number): number {
  if (domainWeight <= 0) return 0;
  return (domainPower * weightOf(u) * u.strength * effectiveness(u)) / domainWeight;
}

/** Worth at the front: its accounting power, led well or badly (store/command publishes the factor). Battle sites use this; the books use unitPower. */
export function fightPower(u: Unit, domainPower: number, domainWeight: number): number {
  return unitPower(u, domainPower, domainWeight) * commandCombat(u.id);
}

/* -- self-check ------------------------------------------------------------------ */

export function unitsSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`units self-check failed: ${what}`);
  };
  ok(genericName({ type: 'ARMOURED', number: 12 }) === '12th Armoured Brigade', 'brigades are numbered in words');
  ok(genericName({ type: 'FIGHTER', number: 7 }) === 'No. 7 Fighter Squadron', 'squadrons by number');
  ok(genericName({ type: 'INFANTRY', number: 11 }) === '11th Infantry Brigade' && genericName({ type: 'INFANTRY', number: 22 }) === '22nd Infantry Brigade', 'and the English ordinals are right');
  ok(unitName({ nation: 'PAK', type: 'FIGHTER', number: 9, title: 'Griffins' }) === 'No. 9 Fighter Squadron, Griffins' && unitName({ nation: 'PAK', type: 'FRIGATE', number: 1, title: 'Tariq' }) === 'PNS Tariq', 'a squadron bears its name after its number, a ship the name of its fleet');
  ok(unitName({ type: 'FIGHTER', number: 7, customName: ' Desert Hawks ' }) === 'Desert Hawks', "the player's name wins");

  const green = freshRecord();
  ok(experienceOf(green) === 0 && effectiveness({ record: green, awards: [] }) === 1, 'a green unit is itself');
  const drilled = { ...green, exercises: 100, jointExercises: 100 };
  ok(experienceOf(drilled) <= EXPERIENCE.trainingCeiling + 1e-9, 'no amount of drill makes a veteran');
  const blooded = { ...green, engagements: 8, won: 5, provincesTaken: 3 };
  ok(experienceOf(blooded) > experienceOf({ ...green, exercises: 6 }), 'battle teaches more than the range');
  ok(experienceOf({ ...blooded, replaced: 1 }) < experienceOf(blooded), 'replacements dilute it');
  // Forgetting: a veteran force that has not fought for twenty years keeps
  // its glory and little else; a fresh drill brings some back.
  const Y = 365 * 24;
  const old = { ...blooded, lastCombat: 0 };
  const fresh = experienceOf(old, 0);
  const faded = experienceOf(old, 20 * Y);
  ok(faded < fresh * 0.5 && faded > fresh * EXPERIENCE.fade.glory * 0.9, `twenty quiet years fade a veteran unit to its glory (${(fresh * 100).toFixed(0)}% -> ${(faded * 100).toFixed(0)}%)`);
  ok(experienceOf({ ...old, exercises: 6, lastDrill: 20 * Y }, 20 * Y) > faded, 'and drills bring some back');
  ok(bondOf({ bond: 1, bondAt: 0 }, 0) === 1 && bondOf({ bond: 1, bondAt: 0 }, 9 * Y) < 0.2, 'cohesion fades without shared service');
  ok(earnedAwards({ record: green, awards: [] }).length === 0, 'a unit that has done nothing has earned nothing');
  ok(earnedAwards({ record: blooded, awards: [] }).includes('CITATION'), 'five battles won earn a citation');
  ok(!earnedAwards({ record: blooded, awards: ['CITATION'] }).includes('CITATION'), 'once');
  const all = Object.keys(AWARDS) as AwardId[];
  ok(effectiveness({ record: { ...green, engagements: 1e6 }, awards: all }) === 1 + EXPERIENCE.maxBonus, 'and nothing lifts a unit past the ceiling');
  return true;
}

/** Standing idle: no march, sailing, mission, raid, fire or exercise order (a unit still forming is not in service yet). */
export const isIdle = (u: Pick<Unit, 'order'>): boolean => !u.order;
