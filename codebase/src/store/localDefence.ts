/**
 * LOCAL DEFENCE (pin P-016): every district with people puts up a defence with
 * no army in it - militia, police, gendarmerie, reservists. An implicit
 * garrison, computed on demand from the district and its nation (nothing is
 * stored but the owner's arming order), so it can never drift from the world.
 *   strength  brigade-equivalents it would field (people / 600k, capped)
 *   quality   0..1: development, national feeling, regime (the government's standing is a cache that a reload does not restore, so it is left out)
 *   armed     0 none, 1 militia, 2 defence force: the owner's order (useUnitStore.armed)
 * While an occupier stands in the district the force is overrun by the capture
 * clock itself (strength x (1 - progress)) and bleeds the occupier a little a day.
 */
import { LOCAL } from '@/config/hardWar';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore } from '@/store/unitStore';
import { nationalismOf } from '@/store/emblemStore';

export interface LocalForce {
  /** Brigade-equivalents it would field, undamaged. */
  base: number;
  /** What is still standing (overrun by an occupier's clock). */
  strength: number;
  /** 0..1: quality of the force, and how well it holds together under attack. */
  morale: number;
  armed: 0 | 1 | 2;
  label: string;
}

const LABELS = ['Local police and reservists', 'Armed local militia', 'Organised defence force'];

export function localForceOf(pid: number): LocalForce {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p || p.isSea || !p.nationId) return { base: 0, strength: 0, morale: 0, armed: 0, label: LABELS[0] };
  const st = useUnitStore.getState();
  const armed = (st.armed[pid] ?? 0) as 0 | 1 | 2;
  const dev = devIndex(perCapitaFor(p.nationId));
  const closed = familyOf(governmentFor(p.nationId)) === 'CLOSED' ? LOCAL.closedBonus : 0;
  const q = Math.min(1, (LOCAL.qBase + LOCAL.qDev * dev + LOCAL.qNation * nationalismOf(p.nationId) + closed) * LOCAL.armedMult[armed] / LOCAL.armedMult[1]);
  const base = Math.min(LOCAL.cap, p.data.population / LOCAL.popPerBrigade) * q * LOCAL.armedMult[armed];
  const grip = st.contest[pid];
  const alive = grip ? Math.max(0, 1 - grip.p) : 1;
  return { base, strength: base * alive, morale: Math.max(LOCAL.moraleFloor, q * alive), armed, label: LABELS[armed] };
}

/** Money to raise `tier` in a district (its people x cost per head). */
export const armCost = (pid: number, tier: 1 | 2): number => (useWorldStore.getState().provinces.get(pid)?.data.population ?? 0) * LOCAL.armCostPerHead[tier];
