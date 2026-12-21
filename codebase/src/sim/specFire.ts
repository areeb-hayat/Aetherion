/**
 * ============================================================================
 *  AETHERION — WHAT A UNIT'S FIRE DOES  (spec dictionary -> hurt; pure)
 * ============================================================================
 *  config/unitSpecs says what each model carries (`dmg` by the class of thing it shoots at) and how tough each target is (`hp`).
 *  This is the one place those two meet, for air strikes, missiles, ships, coastal batteries and shelling of zones:
 *
 *      hp taken off a target  =  dmg[target's class]  x  attacker's strength  x  attacker's effectiveness  x  share that got through
 *      share of the target's strength lost  =  hp taken  /  (target hp  x  target strength)
 *
 *  An equal rifle-brigade pair takes ~20 hp a day off each other (2% of 1,000): the same rate as config/combat dailyLoss, so air, sea and land
 *  hurt at one pace. "Share that got through" is whatever the defence did not stop (escorts, fighters, air defence, a screen of escorts).
 *
 *  ZONES. A zone's developments are hurt by `structure` damage: it piles up as wear on the zone, one development is knocked out every
 *  ZONE.step of it, and the wear mends ZONE.mendPerDay a day. Units standing there take splash from the same blast (ZONE.splash).
 */
import { specOf, SPEC_BY_CODE, type Hits } from '@/config/unitSpecs';
import type { UnitType } from '@/config/units';

type Who = { type: UnitType; model?: string; strength: number };

/** Our picks, all of them modelling choices (docs/DECISIONS_WHILE_AWAY.md). */
export const ZONE = {
  /** Structure points of damage that knock out one development in a zone (a bomber wing's day is ~90, a rocket battery's ~20). */
  step: 120,
  /** Wear a zone sheds a day as the works are patched (about a development a month with nothing more dropped). */
  mendPerDay: 14,
  /** The most wear a zone holds: past it more bombs add nothing, the rubble is already rubble. */
  cap: 1600,
  /** Share of the structure damage that spills onto units standing in the zone (fraction of the blast, in hp). */
  splash: 0.15,
  /** How much of the splash a kind of target takes: a soldier in the open all of it, a tank a third, an aircraft or ship in its berth half. */
  splashTakes: { soft: 1, armour: 0.35, air: 0.6, ship: 0.5, sub: 0.2, structure: 0, missile: 0.5 } as Record<Hits, number>,
  /** Structure points that take an installation (power, rail, port, runway) from whole to nothing. */
  installation: 1200,
};

/** Share of a ship's hull a strike must take off a sunk hull's worth: below this a ship is lost (config/naval NAVAL.sunkAt is the same figure). */
export const specOK = (u: { type: UnitType; model?: string }): boolean => !!specOf(u);

/** What a unit counts as when something is shot at it. A squadron on the ground is a parked target (soft), not a flier; a submarine
 *  alongside is a hull like any other. */
export function classOf(u: { type: UnitType; model?: string }, where: { grounded?: boolean; inPort?: boolean } = {}): Hits {
  const mob = specOf(u)?.mob;
  switch (mob) {
    case 'tracked': return 'armour';
    case 'air': case 'rotor': case 'drone': return where.grounded ? 'soft' : 'air';
    case 'ship': return 'ship';
    case 'sub': return where.inPort ? 'ship' : 'sub';
    default: return 'soft';
  }
}

/** hp a unit takes off a target of class `cls` in a day at full effect. 0 for a thing it cannot hurt. */
export const fireOn = (u: Who, cls: Hits, effect = 1): number => (specOf(u)?.dmg[cls] ?? 0) * Math.max(0, u.strength) * effect;

/** Whether this model can hurt that class at all (an order hint says so before it is given). */
export const canHit = (u: { type: UnitType; model?: string }, cls: Hits): boolean => (specOf(u)?.dmg[cls] ?? 0) > 0;
/** The classes it can hurt, in the order of the table. */
export const hitsOf = (u: { type: UnitType; model?: string }): Hits[] => (Object.entries(specOf(u)?.dmg ?? {}) as [Hits, number][]).filter(([, v]) => v > 0).map(([k]) => k);

/** The share of `target`'s strength that `hp` points of damage takes off it (0..1). */
export function shareLost(hp: number, target: { type: UnitType; model?: string; strength: number }): number {
  const t = specOf(target);
  if (!t || hp <= 0) return 0;
  return Math.min(1, hp / (t.hp * Math.max(0.05, target.strength)));
}

/** A strike's damage to one target: the strikers' fire on its class, scaled by the share that got through, shared among `among` targets. */
export function strikeLoss(strikers: readonly { u: Who; effect: number }[], target: Who, through: number, among = 1, where: { grounded?: boolean; inPort?: boolean } = {}): number {
  const cls = classOf(target, where);
  const hp = strikers.reduce((n, s) => n + fireOn(s.u, cls, s.effect), 0) * through / Math.max(1, among);
  return shareLost(hp, target);
}

/** Structure points a strike delivers: the strikers' structure damage, through the defence. */
export const structureHp = (strikers: readonly { u: Who; effect: number }[], through: number): number =>
  strikers.reduce((n, s) => n + fireOn(s.u, 'structure', s.effect), 0) * through;

/** The splash a unit standing in a zone takes from `hp` of structure damage. */
export function splashLoss(hp: number, target: Who, where: { grounded?: boolean; inPort?: boolean } = {}): number {
  const take = ZONE.splashTakes[classOf(target, where)];
  return shareLost(hp * ZONE.splash * take, target);
}

/** Wear after a hit and the developments knocked out by it. */
export function addWear(wear: number, hp: number): { wear: number; knocked: number } {
  const next = Math.min(ZONE.cap, wear + Math.max(0, hp));
  return { wear: next, knocked: Math.floor(next / ZONE.step) - Math.floor(wear / ZONE.step) };
}
/** One day of patching. */
export const mend = (wear: number): number => Math.max(0, wear - ZONE.mendPerDay);

/** Fire at sea. Each side's ships shoot every enemy ship they can find, class by class, splitting their fire among those they can hurt:
 *  `seen` says which of the enemy's ships are found (a submarine is found only by an escort that hunts them). Returns the share of strength
 *  each ship of `them` loses. `screen` is the share of fire the enemy's escorts take on themselves before it reaches a high-value hull:
 *  a carrier or an amphibious ship behind escorts is hit less. */
export function seaFire(us: readonly { u: Who & { id: string }; effect: number }[], them: readonly (Who & { id: string })[], seen: (t: Who) => boolean, screen: (t: Who) => number = () => 1): Map<string, number> {
  // (a hull is hit as its class: a submarine alongside is a ship, which at sea it is not)
  const out = new Map<string, number>();
  const found = them.filter(seen);
  for (const t of found) {
    const cls = classOf(t);
    // each shooter spreads over the targets of that class it can hurt
    const shooters = us.filter((s) => canHit(s.u, cls));
    const sameClass = found.filter((x) => classOf(x) === cls).length;
    const hp = shooters.reduce((n, s) => n + fireOn(s.u, cls, s.effect), 0) / Math.max(1, sameClass);
    const l = shareLost(hp * screen(t), t);
    if (l > 0) out.set(t.id, l);
  }
  return out;
}

export const hpOf = (code: string | undefined): number => (code ? SPEC_BY_CODE.get(code)?.hp : undefined) ?? 0;

/** Ships have no ground rows in the dictionary (a destroyer's `soft` and `structure` are 0: it is built to fight ships, aircraft and
 *  submarines). Its guns and missiles still reach the coast, at this share of what it does to a ship: soft targets and works at the
 *  first, armour at the second. Our pick; a carrier's own wing rows say more and win where they are higher. */
export const SHORE = { soft: 0.35, structure: 0.35, armour: 0.2 };
/** hp a ship takes off something on land (or in port) in a day: the dictionary's row if it has one, else the shore share of its anti-ship fire. */
export function shoreFire(u: Who, cls: Hits, effect = 1): number {
  const own = fireOn(u, cls, effect);
  const base = specOf(u)?.dmg.ship ?? 0;
  const share = cls === 'soft' ? SHORE.soft : cls === 'structure' ? SHORE.structure : cls === 'armour' ? SHORE.armour : 0;
  return Math.max(own, base * share * Math.max(0, u.strength) * effect);
}

/** What each class of target is called to a player. */
export const HITS_WORDS: Record<Hits, string> = {
  soft: 'troops and guns', armour: 'tanks and vehicles', air: 'aircraft in the air', ship: 'ships', sub: 'submarines', structure: 'works and installations', missile: 'incoming missiles',
};
/** "troops and guns, ships and works": what a model can hurt, in plain words (a ship's coast guns count as troops and works). */
export function canHitWords(u: { type: UnitType; model?: string }): string {
  const cls = new Set(hitsOf(u));
  if (specOf(u)?.mob === 'ship' && (specOf(u)?.dmg.ship ?? 0) > 0) { cls.add('soft'); cls.add('structure'); }
  const list = [...cls].map((c) => HITS_WORDS[c]);
  return list.length === 0 ? 'nothing: it carries troops, not guns' : list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}
