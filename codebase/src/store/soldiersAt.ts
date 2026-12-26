/** Soldiers standing in a province, ours and our allies': they calm it, before and after it is made ours, and at home too (docs/SPEC_REALISM.md 7.1). */
import { SOLDIERS_CALM } from '@/config/assimilate';
import type { Unit } from '@/sim/units';
import { domainOfType } from '@/sim/units';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { coBelligerents, useUnitStore } from '@/store/unitStore';
import { pairKey } from '@/sim/diplomacy';

let read: { of: readonly Unit[] | null; at: Map<number, Map<string, number>> } = { of: null, at: new Map() };
/** How many brigades of each country stand in each province. Read once for each change of the units. */
function standing(): Map<number, Map<string, number>> {
  const units = useUnitStore.getState().units;
  if (read.of !== units) {
    const at = new Map<number, Map<string, number>>();
    for (const u of units) if (u.strength > 0 && domainOfType(u.type) === 'land') {
      let m = at.get(u.location); if (!m) at.set(u.location, (m = new Map()));
      m.set(u.nation, (m.get(u.nation) ?? 0) + 1);
    }
    read = { of: units, at };
  }
  return read.at;
}
const friends = (a: string, b: string): boolean => a === b || coBelligerents(a, b) || (useDiplomacyStore.getState().treaties[pairKey(a, b)] ?? []).some((t) => t === 'ALLIANCE' || t === 'VASSAL');
/** Brigades there that stand on the side of `n`. */
export function soldiersAt(pid: number, n: string): number {
  const m = standing().get(pid);
  if (!m) return 0;
  let k = 0; for (const [who, c] of m) if (friends(who, n)) k += c;
  return k;
}
/** Unrest points they take off it. */
export function soldiersCalm(pid: number, n: string): number {
  const k = soldiersAt(pid, n);
  let v = 0; for (let i = 0; i < k && i < SOLDIERS_CALM.length; i++) v += SOLDIERS_CALM[i];
  return v;
}
