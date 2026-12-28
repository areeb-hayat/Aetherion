/**
 * What we have stopped paying, felt once a turn (docs/SPEC_CLEAR_PLAY.md 5b, config/finance UNPAID): soldiers lose heart and in time leave, the poor grow angry first.
 * The money saved, the slower offices and the fallen rating are in the books themselves (store/economyStore).
 */
import { UNPAID } from '@/config/finance';
import { isActive } from '@/sim/units';
import { moraleOf } from '@/sim/competence';
import { useEconomyStore, type Unpaid } from '@/store/economyStore';
import { playerActor } from '@/store/diplomacyStore';
import { headOf } from '@/store/provinceLife';
import { usePoliticsStore } from '@/store/politicsStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const WEEK = 168;
let last = -1;
/** Turns something has gone unpaid, or null while it is paid. */
export const unpaidFor = (what: Unpaid, t: number): number | null => { const s = useEconomyStore.getState().finance.stopped?.[what]; return s ? Math.floor((t - s.since) / WEEK + 1e-6) : null; };

export function unpaidWeek(t: number): void {
  const week = Math.floor(t / WEEK + 1e-6), me = playerActor();
  if (week === last) return;
  const first = last < 0 || week < last; last = week;
  const stopped = useEconomyStore.getState().finance.stopped;
  if (first || !me || !stopped) return;
  if (stopped.pay) {
    const gone = (unpaidFor('pay', t) ?? 0) >= UNPAID.pay.leaveAfter ? UNPAID.pay.leave : 0;
    useUnitStore.setState((s) => ({ rev: s.rev + 1, units: s.units.map((u) => (u.nation === me && u.strength > 0 && isActive(u) ? { ...u, morale: Math.max(0, moraleOf(u, t) - UNPAID.pay.morale), moraleAt: t, strength: Math.max(0.01, u.strength * (1 - gone)) } : u)) }));
  }
  if (stopped.welfare) {
    const w = useWorldStore.getState().provinces, ours = provincesOf(me).filter((p) => !w.get(p)?.isSea && controllerOf(p) === me).sort((a, b) => headOf(w.get(a)!) - headOf(w.get(b)!) || a - b), poor = Math.ceil(ours.length / 3), [much, little] = UNPAID.welfare.anger;
    usePoliticsStore.setState((s) => { const resentment = { ...s.resentment }; ours.forEach((p, i) => { resentment[p] = (resentment[p] ?? 0) + (i < poor ? much : little) * stopped.welfare!.share; }); return { resentment, rev: s.rev + 1 }; });
  }
}
