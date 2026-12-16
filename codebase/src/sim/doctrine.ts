/**
 * ============================================================================
 *  AETHERION — DOCTRINE: COMPETENCE, STYLE AND STANCE  (WAR_MODEL slice 12d; pure)
 * ============================================================================
 */
import { COMPETENCE, DOCTRINE, styleOf } from '@/config/doctrine';
import type { Posture } from '@/config/hardWar';

export interface CompetenceInput {
  /** config/economy govCapacity(government). */
  capacity: number;
  tenureYears: number;
  /** Mean earned experience of the army, 0..1 (faded), plus cohesion 0..1. */
  armyXp: number;
  armyBond: number;
  /** A named minister's or commander's own figure, once such people exist. */
  override?: number;
}

export function competenceOf(i: CompetenceInput): number {
  if (i.override !== undefined) return Math.max(0, Math.min(1, i.override));
  const cap = Math.min(1, i.capacity / COMPETENCE.capacityRef);
  const ten = Math.min(1, Math.max(0, i.tenureYears) / COMPETENCE.settledYears);
  const army = Math.min(1, 0.75 * i.armyXp + 0.25 * i.armyBond + 0.25); // an untested army is still an army
  return Math.max(0, Math.min(1, COMPETENCE.capacity * cap + COMPETENCE.tenure * ten + COMPETENCE.army * army));
}

export interface StanceInput {
  competence: number;
  government: string;
  /** Enemy and own worth near the district. */
  enemy: number;
  own: number;
  /** The unit is attacking (marching on, or standing on ground it is taking). */
  attacking: boolean;
  /** Has home ground behind it to fall back to. */
  hasDepth: boolean;
  /** Days it has stood in place. */
  stood: number;
}

/** What stance an AI brigade takes today. */
export function stanceFor(i: StanceInput): Posture {
  if (i.competence < COMPETENCE.improvises) return 'HOLD';
  const ratio = i.own > 0 ? i.enemy / i.own : i.enemy > 0 ? Infinity : 0;
  if (i.attacking) {
    const edge = i.enemy > 0 ? i.own / i.enemy : Infinity;
    return i.competence >= COMPETENCE.assault && styleOf(i.government) >= DOCTRINE.assaultAggression && edge >= DOCTRINE.assaultEdge ? 'ASSAULT' : 'HOLD';
  }
  if (ratio >= DOCTRINE.elasticRatio && i.hasDepth && i.competence >= COMPETENCE.elastic && styleOf(i.government) < 0.8) return 'ELASTIC';
  if (i.competence >= COMPETENCE.digsIn && (ratio >= DOCTRINE.entrenchRatio || i.stood < 30)) return 'ENTRENCH';
  return 'HOLD';
}

export function doctrineSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`doctrine self-check failed: ${w}`);
  };
  const strong = competenceOf({ capacity: 1.06, tenureYears: 10, armyXp: 0.8, armyBond: 0.5 });
  const junta = competenceOf({ capacity: 0.72, tenureYears: 0.5, armyXp: 0.1, armyBond: 0 });
  ok(strong > 0.8 && junta < 0.55 && strong > junta, `a settled, capable state out-plans a fresh junta (${strong.toFixed(2)} vs ${junta.toFixed(2)})`);
  ok(competenceOf({ capacity: 0.5, tenureYears: 0, armyXp: 0, armyBond: 0, override: 0.9 }) === 0.9, 'a named commander overrides the derived figure');
  const base: StanceInput = { competence: 0.8, government: 'Parliamentary Democracy', enemy: 3, own: 1, attacking: false, hasDepth: true, stood: 40 };
  ok(stanceFor(base) === 'ELASTIC', 'a competent defender outnumbered 3:1 with room to fall back trades space for time');
  ok(stanceFor({ ...base, hasDepth: false }) === 'ENTRENCH', 'with no room to fall back it digs in');
  ok(stanceFor({ ...base, competence: 0.2 }) === 'HOLD', 'an improvising staff does neither');
  ok(stanceFor({ ...base, enemy: 0.1, stood: 40 }) === 'HOLD', 'with no threat and long dug in, it holds');
  const atk: StanceInput = { ...base, attacking: true, enemy: 1, own: 3, government: 'Military Junta' };
  ok(stanceFor(atk) === 'ASSAULT' && stanceFor({ ...atk, government: 'Parliamentary Democracy' }) === 'HOLD', 'an autocrat with the numbers assaults; a democracy does not spend lives that way');
  return true;
}
