/**
 * ============================================================================
 *  AETHERION — A DAY OF BATTLE  (WAR_MODEL slice 3; pure)
 * ============================================================================
 *  What one day of fighting in one province costs each side. Everything the
 *  numbers mean is in config/combat; this only applies them.
 *
 *      fire(side)  = Σ power × role × terrain × (fortification, defending)
 *                    × how well its weapons defeat the OTHER side's armour
 *      loss(side)  = dailyLoss × fire(other side) / power(side)
 *
 *  Only `width` brigades a side fight at once (GDD 18.1), strongest first;
 *  artillery in adjacent provinces adds its fire without taking part.
 */
import { roleOf } from '@/config/unitJobs';
import { TERRAIN_CLASS, TERRAIN_COMBAT, URBAN_DENSITY, CLOSE_ANTI_ARMOUR, COMBAT, type TerrainClass } from '@/config/combat';
import { DEV_SLOTS } from '@/config/infrastructure';
import { WAR_RULES } from '@/config/war';
import { KM_PER_UNIT, type UnitType } from '@/config/units';
import { TERRAIN_EFFECTS } from '@/config/terrain';
import { effectOf, approachTo } from '@/sim/terrain';
import { POSTURES, MINES, type Posture } from '@/config/hardWar';
import { fightOn, coverFrom } from '@/config/unitSpecs';
import type { Province } from '@/types';

import { kitOf } from '@/config/armsDictionary';
export interface Fighter {
  id: string;
  type: UnitType;
  /** What it is equipped with (config/models), for its row in config/unitSpecs. Absent = the plain one of its type. */
  model?: string;
  /** Its worth at the front now (sim/units `unitPower`: share × strength ×
   *  effectiveness). */
  power: number;
  /** Multiplier on its fire: dig-in, fatigue (slice 12a). Absent = 1. */
  edge?: number;
  /** Its stance (config/hardWar POSTURES). Absent = hold the line. */
  posture?: Posture;
  /** What its soldiers carry beyond the ordinary (config/armsDictionary KITS). */
  kit?: readonly string[];
}

/** What the wider battlefield adds (slice 12): the combined-arms and air
 *  multipliers on each side's fire, and the obstacles the attackers cross. */
export interface BattleExtras {
  attackerFire?: number;
  defenderFire?: number;
  /** Tiers of mines and wire in the district. */
  mines?: number;
}

export function terrainClassOf(p: Province): TerrainClass {
  const areaKm2 = (p.data.area ?? 0) * KM_PER_UNIT * KM_PER_UNIT;
  if (areaKm2 > 0 && p.data.population / areaKm2 >= URBAN_DENSITY) return 'URBAN';
  return TERRAIN_CLASS[p.data.terrain] ?? 'OPEN';
}

const DISMOUNTED = new Set<UnitType>(['INFANTRY', 'AIRBORNE', 'SPECIAL_FORCES']);

/** Power-weighted share of a side that is armour. */
function hardness(side: readonly Fighter[]): number {
  let p = 0;
  let h = 0;
  for (const f of side) {
    p += f.power;
    h += f.power * (roleOf(f)?.hard ?? 0);
  }
  return p > 0 ? h / p : 0;
}

/** How well `f`'s weapons work against a target `h` armoured. */
function effectiveness(f: Fighter, h: number, close: boolean): number {
  const r = roleOf(f);
  if (!r) return 0;
  const kit = kitOf(f.kit), at = r.antiArmour * (1 + kit.armour) * (close && DISMOUNTED.has(f.type) ? CLOSE_ANTI_ARMOUR : 1);
  return (1 - h + h * at) * (1 + kit.fire);
}

export interface DayOfBattle {
  /** Share of strength each engaged attacker / defender loses today. */
  attackerLoss: number;
  defenderLoss: number;
  engagedAttackers: string[];
  engagedDefenders: string[];
  attackerFire: number;
  defenderFire: number;
  /** Each engaged unit's own share lost: the side's loss through its posture
   *  (an elastic defence loses less, an assault more). */
  lossBy: Map<string, number>;
}

/** Strongest first, up to the width; ties by id. Supporting arms never
 *  stand in the line. */
function line(side: readonly Fighter[], width: number): Fighter[] {
  return side
    .filter((f) => !roleOf(f)?.support && f.power > 0)
    .sort((a, b) => b.power - a.power || (a.id < b.id ? -1 : 1))
    .slice(0, width);
}

/** The ground beyond the class table; all ones are "nothing extra". */
export interface Ground {
  defence: number;
  offence: number;
  abreast: number;
  /** How far the defenders stand above the attackers, -1..1 (negative: the attackers hold the heights). Units on the higher side take
   *  less damage, by how well each uses height (config/unitSpecs HEIGHT_COVER). Absent = level ground. */
  height?: number;
}
export const NO_GROUND: Ground = { defence: 1, offence: 1, abreast: Infinity, height: 0 };

/** The ground of the battle for `pid`, attacked from `froms` (the provinces its
 *  attackers' side holds beside it; none for a landing). The class table above
 *  carries GDD 18.1's rows; this carries what that table has no row for —
 *  hills, forest, a river through the province, the one it must be crossed from,
 *  the height it must be climbed to, and a pass too narrow for a corps. Where
 *  the GDD gives a class's number, the terrain's own score reproduces it
 *  exactly, so the ratio here is 1 (proved by terrainSelfCheck). */
export function groundOfBattle(p: Province, froms: readonly number[], tier: (pid: number) => number = () => 0): Ground {
  const approach = approachTo(p.id, froms, tier);
  const classDefence = TERRAIN_COMBAT[terrainClassOf(p)].defence;
  return {
    defence: (effectOf(p.id, 'defence') / classDefence) * approach.defence,
    offence: Math.max(TERRAIN_EFFECTS.offenceFloor, effectOf(p.id, 'offence')),
    abreast: approach.abreast,
    height: approach.height,
  };
}

export function dayOfBattle(
  attackers: readonly Fighter[],
  defenders: readonly Fighter[],
  terrain: TerrainClass,
  fortTier: number,
  attackerSupport: readonly Fighter[] = [],
  defenderSupport: readonly Fighter[] = [],
  /** Multiplier on the defenders' fire — an ambush (config/combat DETECTION). */
  defenderBonus = 1,
  /** Multiplier on the attackers' fire — an opposed landing (config/naval). */
  attackerMult = 1,
  /** What the ground adds beyond its GDD class (config/terrain): the type's
   *  own defence over the class's, the attackers' room to manoeuvre, and how
   *  many of them can reach the fight through the borders they cross. */
  ground: Ground = NO_GROUND,
  extras: BattleExtras = {},
): DayOfBattle {
  const T = TERRAIN_COMBAT[terrain];
  const att = line(attackers, Math.min(T.width, ground.abreast));
  const def = line(defenders, T.width);
  const hAtt = hardness(att);
  const hDef = hardness(def);
  const fort = 1 + (DEV_SLOTS.fortification.effect.defensePerTier ?? 0) * fortTier;

  const attFire =
    att.reduce((n, f) => n + f.power * (f.edge ?? 1) * POSTURES[f.posture ?? 'HOLD'].attack * roleOf(f)!.attack * (f.type === 'ARMOURED' ? T.armourAttack : 1) * fightOn(f, terrain) * effectiveness(f, hDef, T.close), 0) +
    attackerSupport.reduce((n, f) => n + f.power * (f.edge ?? 1) * roleOf(f)!.attack * fightOn(f, terrain) * effectiveness(f, hDef, false), 0);
  const attFireOut = attFire * attackerMult * ground.offence * (extras.attackerFire ?? 1);
  const defFire =
    def.reduce(
      (n, f) =>
        n + f.power * (f.edge ?? 1) * POSTURES[f.posture ?? 'HOLD'].defence * roleOf(f)!.defence * (f.type === 'INFANTRY' ? T.infantryDefence : 1) * fightOn(f, terrain) * effectiveness(f, hAtt, T.close),
      0,
    ) * T.defence * ground.defence * fort * WAR_RULES.defenderEdge * defenderBonus * (extras.defenderFire ?? 1) +
    defenderSupport.reduce((n, f) => n + f.power * (f.edge ?? 1) * roleOf(f)!.attack * fightOn(f, terrain) * effectiveness(f, hAtt, false), 0);

  const pAtt = att.reduce((n, f) => n + f.power, 0);
  const pDef = def.reduce((n, f) => n + f.power, 0);
  // Walking through prepared ground costs the attackers: the defenders'
  // postures (an elastic defence bleeds them) and any minefield.
  const delay = pDef > 0 ? def.reduce((n, f) => n + f.power * POSTURES[f.posture ?? 'HOLD'].delay, 0) / pDef : 1;
  const mined = 1 + MINES.attackerLoss * (extras.mines ?? 0);
  const attackerLoss = pAtt > 0 ? Math.min(1, (COMBAT.dailyLoss * defFire * delay * mined) / pAtt) : 0;
  const defenderLoss = pDef > 0 ? Math.min(1, (COMBAT.dailyLoss * attFireOut) / pDef) : 0;
  const lossBy = new Map<string, number>();
  // Height spares whoever holds it: the defenders when they stand above the attackers, the attackers when they come down on them.
  const rise = ground.height ?? 0;
  for (const f of att) lossBy.set(f.id, Math.min(1, attackerLoss * POSTURES[f.posture ?? 'HOLD'].guard * (1 - kitOf(f.kit).guard) * (1 - coverFrom(f, -rise))));
  for (const f of def) lossBy.set(f.id, Math.min(1, defenderLoss * POSTURES[f.posture ?? 'HOLD'].guard * (1 - kitOf(f.kit).guard) * (1 - coverFrom(f, rise))));
  return {
    attackerLoss,
    defenderLoss,
    engagedAttackers: att.map((f) => f.id),
    engagedDefenders: def.map((f) => f.id),
    attackerFire: attFireOut,
    defenderFire: defFire,
    lossBy,
  };
}

/* -- self-check ------------------------------------------------------------------ */

export function combatSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`combat self-check failed: ${what}`);
  };
  const f = (id: string, type: UnitType, power = 1): Fighter => ({ id, type, power });
  // Two equal mechanised brigades in the open: the defender's edge decides.
  const even = dayOfBattle([f('a', 'MECHANISED')], [f('d', 'MECHANISED')], 'OPEN', 0);
  ok(even.defenderLoss > COMBAT.dailyLoss / 4 && even.defenderLoss <= COMBAT.dailyLoss, `an even fight costs a few percent a day (${(even.defenderLoss * 100).toFixed(1)}%)`);
  ok(even.attackerLoss > even.defenderLoss, 'and attacking costs more than holding');
  // Armour against infantry: decisive in the open, a trap in a city.
  const open = dayOfBattle([f('a', 'ARMOURED')], [f('d', 'INFANTRY')], 'OPEN', 0);
  const city = dayOfBattle([f('a', 'ARMOURED')], [f('d', 'INFANTRY')], 'URBAN', 0);
  ok(open.defenderLoss > city.defenderLoss && city.attackerLoss > open.attackerLoss, 'armour wins in the open and bleeds in a city');
  // Fortifications.
  ok(dayOfBattle([f('a', 'INFANTRY')], [f('d', 'INFANTRY')], 'OPEN', 4).attackerLoss > dayOfBattle([f('a', 'INFANTRY')], [f('d', 'INFANTRY')], 'OPEN', 0).attackerLoss,
    'fortified ground costs the attacker more');
  // Width: a mountain pass admits few.
  const many = Array.from({ length: 20 }, (_, i) => f(`a${i}`, 'INFANTRY'));
  ok(dayOfBattle(many, [f('d', 'INFANTRY')], 'MOUNTAIN', 0).engagedAttackers.length === TERRAIN_COMBAT.MOUNTAIN.width, 'one pass, a handful of brigades');
  // Artillery: fire from next door, never in the line.
  const withGuns = dayOfBattle([f('a', 'INFANTRY')], [f('d', 'INFANTRY')], 'OPEN', 0, [f('g', 'ARTILLERY')]);
  ok(withGuns.defenderLoss > dayOfBattle([f('a', 'INFANTRY')], [f('d', 'INFANTRY')], 'OPEN', 0).defenderLoss, 'artillery support tells');
  ok(dayOfBattle([f('g', 'ARTILLERY')], [f('d', 'INFANTRY')], 'OPEN', 0).engagedAttackers.length === 0, 'and guns alone take no ground');
  return true;
}
