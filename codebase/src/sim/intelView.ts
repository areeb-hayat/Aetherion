/**
 * ============================================================================
 *  AETHERION — INTELLIGENCE, LIVE  (what `sim/intelligence` is told)
 * ============================================================================
 *  `sim/intelligence` is pure and takes `Ties`. This builds them from the
 *  diplomacy store and memoises the player's view of each nation, because the
 *  overlay asks once per province and a nation owns hundreds.
 */
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { agentNet } from '@/sim/agentChannel';
import { yearsElapsed } from '@/sim/growth';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import {
  coverageOf,
  warningOf,
  humintDepth,
  tiesFrom,
  type Ties,
} from '@/sim/intelligence';
import { INTEL, type Discipline } from '@/config/intelligence';

export const liveTies = (): Ties => tiesFrom(useDiplomacyStore.getState());
const years = () => yearsElapsed(useSimStore.getState().gameHours);

export interface IntelReport {
  /** Our view of them, per discipline, 0..1. */
  coverage: Record<Discipline, number>;
  /** Will we see an attack from them coming? 0..1 (GDD 19, SWI). */
  warning: number;
  /** ...and will they see ours? */
  theirWarning: number;
  /** Our agents' depth inside their government, 0..100. */
  depth: number;
  /** Deep enough for GDD 28.2's backchannel. */
  backchannel: boolean;
}

/** The player's intelligence picture of `nationId`'s foreign policy, or null
 *  when there is no player, or it is the player's own. */
let key = '';
const cache = new Map<string, IntelReport | null>();
export function intelReport(nationId: string): IntelReport | null {
  const me = playerActor();
  const d = useDiplomacyStore.getState();
  // Budgets move with the campaign YEAR; ties move with the diplomacy rev.
  const k = `${d.rev}:${me ?? ''}:${Math.floor(years())}`;
  if (k !== key) {
    key = k;
    cache.clear();
  }
  const them = effectiveForeignPolicyNation(nationId), at = `${nationId}:${me ? agentNet.level(me, them) : ''}:${me ? agentNet.level(them, me) : ''}`;
  if (cache.has(at)) return cache.get(at)!;
  let r: IntelReport | null = null;
  if (me && them && them !== me) {
    const y = Math.floor(years());
    const ties = liveTies();
    const depth = humintDepth(me, them, y, ties);
    r = {
      coverage: coverageOf(me, them, y, ties),
      warning: warningOf(me, them, y, ties),
      theirWarning: warningOf(them, me, y, ties),
      depth,
      backchannel: depth > INTEL.backchannelDepth,
    };
  }
  cache.set(at, r);
  return r;
}
