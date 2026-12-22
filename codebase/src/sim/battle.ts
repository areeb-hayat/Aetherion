/**
 * ============================================================================
 *  AETHERION — GROUND BATTLE RULES  (slice S3; spec 3 and 17)
 * ============================================================================
 *  Pure rules: the phase a fight is in, flank fire, reserves, the decision (break, hold, encircled), the cost of a retreat under pursuit, and how fights in
 *  neighbouring zones merge into one cluster. Numbers are config/combatDictionary BATTLE. store/landWar calls these once a day per battle (per cluster for the
 *  record); nothing here reads a store.
 */
import { BATTLE, MORALE } from '@/config/combatDictionary';

export type Phase = 'approach' | 'engagement' | 'decision' | 'pursuit' | 'aftermath';
export const PHASE_LABEL: Record<Phase, string> = { approach: 'Closing in', engagement: 'Fighting', decision: 'Line breaking', pursuit: 'Pursuit', aftermath: 'Aftermath' };

/** The phase of a fight on day `day` (1 is the first): approach, then engagement; decision when a side is breaking; pursuit once it has; aftermath when it is over. */
export function phaseOf(day: number, decided: 'none' | 'breaking' | 'broken', over: boolean): Phase {
  if (over) return 'aftermath';
  if (decided === 'broken') return 'pursuit';
  if (decided === 'breaking') return 'decision';
  return day <= BATTLE.approachDays ? 'approach' : 'engagement';
}

/** The multiplier on the attackers' fire for coming from `directions` neighbouring provinces. */
export const flankBonus = (directions: number): number => 1 + Math.min(BATTLE.flankCap, BATTLE.flankPerDirection * Math.max(0, directions - 1));

/** Reserves go in when the line has fallen to the commit point (or a gap opens): the fire they add, as a multiple. 1 while the line holds. */
export const reserveFire = (lineNow: number, lineStart: number, reserves: number): number =>
  reserves > 0 && lineStart > 0 && lineNow / lineStart <= BATTLE.reserveCommitAt ? 1 + BATTLE.reserveFresh * Math.min(1, reserves / lineStart) : 1;

export interface Line { strength: number; start: number; morale: number }
export type Decision = 'none' | 'breaking' | 'broken' | 'encircled';

/** The state of one side's line: broken when morale is under the rout point or what is left of it is under a quarter; breaking within a third of that; encircled if cut off. */
export function decide(l: Line, cutOff: boolean): Decision {
  if (cutOff && (l.morale < MORALE.rout * 2 || l.strength < 0.5 * l.start)) return 'encircled';
  if (l.morale < MORALE.rout || l.strength < 0.25 * l.start) return 'broken';
  if (l.morale < MORALE.rout * 1.4 || l.strength < 0.4 * l.start) return 'breaking';
  return 'none';
}

/** A stalemate: several days, and neither side's losses ahead of the other's by the margin. */
export const stalemate = (days: number, lostA: number, lostD: number): boolean =>
  days >= BATTLE.stalemateDays && Math.abs(lostA - lostD) <= BATTLE.stalemateMargin * Math.max(lostA, lostD, 1e-9);

/** Share of strength a retreating unit loses: more if the winner has mobile units, there is no road, it rains, or it is cut off. mobileShare is 0..1. */
export function pursuitLoss(mobileShare: number, road: boolean, rain: boolean, cutOff: boolean): number {
  const p = BATTLE.pursuit;
  return p.base + p.perMobileShare * mobileShare + (road ? 0 : p.noRoad) + (rain ? p.rain : 0) + (cutOff ? p.cutOff : 0);
}
export const retreatMorale = (pursued: boolean): number => (pursued ? BATTLE.retreatMorale.pursued : BATTLE.retreatMorale.clean);

/** Cluster size cap for a nation with `provinces` provinces. */
export const clusterCap = (provinces: number): number => (provinces <= BATTLE.clusterCap.smallNationProvinces ? BATTLE.clusterCap.small : BATTLE.clusterCap.big);

/**
 * Fights in neighbouring provinces merge into one cluster, never across a barrier (river, mountains, strait, coast) unless a crossing is held, never past the cap of
 * the nation they are in. Deterministic: seeded by the lowest province id, grown breadth-first in id order.
 */
export function formClusters(
  fights: readonly number[],
  neighbours: (pid: number) => Iterable<number>,
  blocked: (a: number, b: number) => boolean,
  capOf: (pid: number) => number,
): number[][] {
  const left = new Set(fights);
  const out: number[][] = [];
  for (const seed of [...fights].sort((a, b) => a - b)) {
    if (!left.has(seed)) continue;
    const group = [seed];
    left.delete(seed);
    for (let i = 0; i < group.length; i++) {
      for (const nb of [...neighbours(group[i])].sort((a, b) => a - b)) {
        if (left.has(nb) && !blocked(group[i], nb) && group.length < capOf(seed)) { group.push(nb); left.delete(nb); }
      }
    }
    out.push(group.sort((a, b) => a - b));
  }
  return out;
}
