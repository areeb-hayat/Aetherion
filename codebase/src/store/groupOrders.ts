/** Orders for a picked group of brigades (features/units/GroupCard): one place, each unit answers for itself. */
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';

export interface GroupResult { ok: boolean; done: number; failed: number; reason?: string; days?: number }

function each(ids: string[], run: (id: string) => { ok: boolean; reason?: string; days?: number }): GroupResult {
  let done = 0, failed = 0, reason: string | undefined, days = 0;
  for (const id of ids) { const r = run(id); if (r.ok) { done++; days = Math.max(days, r.days ?? 0); } else { failed++; reason ??= r.reason; } }
  return { ok: done > 0, done, failed, reason: done ? undefined : reason, days };
}

/** Everyone marches to `pid` (they arrive as each can; to arrive together, assault). */
/** A province holds four: the units that do not fit stand in the neighbouring ground instead (nearest first), so a boxed army spreads out rather than failing. */
export const moveGroup = (ids: string[], pid: number): GroupResult => each(ids, (id) => {
  const st = useUnitStore.getState();
  let r = st.move(id, pid);
  if (!r.ok && /^Full/.test(r.reason ?? '')) {
    for (const nb of [...neighbours(pid)].sort((a, b) => distanceKm(pid, a) - distanceKm(pid, b))) {
      if (useWorldStore.getState().provinces.get(nb)?.isSea || controllerOf(nb) !== controllerOf(pid)) continue;
      const q = st.move(id, nb);
      if (q.ok) { r = q; break; }
    }
  }
  return r;
});

/** Every gun in the group shells `pid`. */
export function shellGroup(ids: string[], pid: number): GroupResult {
  const guns = ids.filter((id) => useUnitStore.getState().units.find((u) => u.id === id)?.type === 'ARTILLERY');
  if (!guns.length) return { ok: false, done: 0, failed: 0, reason: 'No artillery in this group' };
  return each(guns, (id) => useUnitStore.getState().fire(id, pid));
}

/** Every brigade that can raid does, on `pid`. */
export const raidGroup = (ids: string[], pid: number): GroupResult => each(ids, (id) => useUnitStore.getState().raid(id, pid));
