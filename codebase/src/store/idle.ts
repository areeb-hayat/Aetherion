/** Idle units: ours, alive, standing with no order. Tab / Shift+Tab cycle them and centre the map; `.` jumps to the next. */
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { mapControl } from '@/map/mapControl';
import type { Unit } from '@/sim/units';

/** Our units that need orders, in a stable order (by id). Squadrons parked on a carrier follow the carrier. */
export function idleUnits(units: readonly Unit[], me: string): Unit[] {
  return units.filter((u) => u.nation === me && u.strength > 0 && !u.order && !u.carrier).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The unit after (or before) `current` in the idle list, wrapping; the first when `current` is not idle. Null when none is idle. */
export function pickIdle(list: readonly Unit[], current: string | null, dir: 1 | -1): Unit | null {
  if (!list.length) return null;
  const i = list.findIndex((u) => u.id === current);
  if (i < 0) return dir === 1 ? list[0] : list[list.length - 1];
  return list[(i + dir + list.length) % list.length];
}

/** Select the next idle unit and fly to it. Returns whether there was one. */
export function cycleIdle(dir: 1 | -1 = 1): boolean {
  const marker = useUnitMarkerStore.getState();
  const u = pickIdle(idleUnits(useUnitStore.getState().units, playerActor() ?? ""), marker.selectedUnit, dir);
  if (!u) return false;
  marker.selectUnit(u.id);
  const c = useWorldStore.getState().provinces.get(u.location)?.centroid;
  if (c) mapControl.focus(c[0], c[1]);
  return true;
}
