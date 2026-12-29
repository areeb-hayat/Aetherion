/** The zones an air defence covers, while one is being placed, pointed at or picked: the map (features/map/CoverLayer) and the small map both draw these. */
import { create } from 'zustand';
import { samKm, shieldUnits, coverZones, covering } from '@/store/shields';
import { useUnitStore } from '@/store/unitStore';

export interface CoverShown { /** Newly covered. */ fresh: readonly number[]; /** Covered by something else of ours already. */ had: readonly number[] }
export const useCoverShown = create<{ now: CoverShown | null; key: string }>(() => ({ now: null, key: '' }));

/** Show what an air defence on this zone covers. `self`: its own id, when it stands there already. */
export function showCover(zone: number | null, km = 0, nation = '', self = ''): void {
  const key = zone === null ? '' : `${zone}|${km}|${nation}|${self}`; if (key === useCoverShown.getState().key) return;
  if (zone === null) { useCoverShown.setState({ now: null, key }); return; }
  const all = coverZones(zone, km), others = new Set<number>();
  for (const u of [...useUnitStore.getState().units, ...shieldUnits()]) if (u.nation === nation && u.id !== self && u.zone !== undefined && covering(u)) for (const z of coverZones(u.zone, samKm(u)!)) others.add(z);
  useCoverShown.setState({ key, now: { fresh: all.filter((z) => !others.has(z)), had: all.filter((z) => others.has(z)) } });
}
