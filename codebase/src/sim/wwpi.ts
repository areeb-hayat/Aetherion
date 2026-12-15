/**
 * ============================================================================
 *  AETHERION — THE GLOBAL STABILITY MONITOR  (config/wwpi.ts is the law)
 * ============================================================================
 *  Pure: given the wars and a few facts about the world, what rung is each war
 *  on, what is the index, which band is that, and what is the next step up that
 *  would be most dangerous. No state; store/wwpiStore holds the one thing that
 *  needs remembering (which band we were in yesterday).
 */
import { BANDS, BAND_ORDER, LEVELS, MULTIPLIERS, type Band } from '@/config/wwpi';
import { belligerents, type War } from '@/sim/war';

export interface WwpiView {
  superpowers: ReadonlySet<string>;
  nuclear: ReadonlySet<string>;
  /** Everyone bound by a pact or alliance to defend `id`. */
  pactMates: (id: string) => readonly string[];
  /** Provinces `occupier` holds of `owner`. */
  occupied: (occupier: string, owner: string) => number;
  /** A nuclear weapon has been used in anger. */
  nuclearUse: boolean;
}

const members = (w: War) => [...belligerents(w, 'attacker'), ...belligerents(w, 'defender')];

/** The rung a war is on (GDD Ch.4): L3 for any war — the guns are firing — and
 *  higher as it widens. L1 and L2 (posturing, raids) are not wars and carry no
 *  weight here; they live in the grey-zone ladder. */
export function levelOf(w: War, v: WwpiView): number {
  const att = belligerents(w, 'attacker');
  const def = belligerents(w, 'defender');
  const spA = att.some((n) => v.superpowers.has(n));
  const spD = def.some((n) => v.superpowers.has(n));
  if (v.nuclearUse || (spA && spD)) return 7;
  const allies = w.attackerAllies.length + w.defenderAllies.length;
  if ((spA || spD) && allies >= LEVELS.l6.allies) return 6;
  const held = Math.max(v.occupied(w.attacker, w.defender), v.occupied(w.defender, w.attacker));
  if (allies >= LEVELS.l5.allies || Math.abs(w.front) >= LEVELS.l5.front || held >= LEVELS.l5.occupied) return 5;
  if (held >= LEVELS.l4.occupied || Math.abs(w.front) >= LEVELS.l4.front) return 4;
  return 3;
}

export interface Reading {
  index: number;
  band: Band;
  /** Σ levels, and the three multipliers, so a panel can show its working. */
  sum: number;
  superpower: number;
  nuclear: number;
  interlock: number;
  /** The most dangerous wars, highest rung first. */
  top: { war: War; level: number }[];
}

export const bandOf = (index: number): Band =>
  index > BANDS.emergency ? 'EMERGENCY' : index >= BANDS.crisis ? 'CRISIS' : index >= BANDS.elevated ? 'ELEVATED' : 'NORMAL';
export const bandRank = (b: Band) => BAND_ORDER.indexOf(b);

export function read(wars: readonly War[], v: WwpiView): Reading {
  const M = MULTIPLIERS;
  const levels = wars.map((war) => ({ war, level: levelOf(war, v) }));
  const sum = levels.reduce((n, l) => n + l.level, 0);
  const at = new Set<string>();
  for (const w of wars) for (const n of members(w)) at.add(n);
  const sp = [...at].filter((n) => v.superpowers.has(n)).length;
  const nuc = [...at].filter((n) => v.nuclear.has(n)).length;
  // Opposed: a great (nuclear) power on each side of some war.
  const opposed = (set: ReadonlySet<string>) =>
    wars.some((w) => belligerents(w, 'attacker').some((n) => set.has(n)) && belligerents(w, 'defender').some((n) => set.has(n)));
  const superpower = 1 + M.superpower * sp + (opposed(v.superpowers) ? M.superpowerOpposed : 0);
  const nuclear = Math.min(M.nuclearMax, 1 + M.nuclear * nuc) + (opposed(v.nuclear) ? M.nuclearOpposed : 0);
  const bound = new Set<string>();
  for (const n of at) for (const m of v.pactMates(n)) if (!at.has(m)) bound.add(m);
  const interlock = Math.min(M.interlockMax, 1 + M.interlock * bound.size);
  const index = sum * superpower * nuclear * interlock;
  return {
    index,
    band: bandOf(index),
    sum,
    superpower,
    nuclear,
    interlock,
    top: levels.sort((a, b) => b.level - a.level || a.war.attacker.localeCompare(b.war.attacker)).slice(0, 3),
  };
}
