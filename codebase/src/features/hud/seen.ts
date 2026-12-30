import { playerActor } from '@/store/diplomacyStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import type { Unit } from '@/sim/units';
/** Whose units may be seen in a place: ours, and those with a marker on the map. */
export const seenIn = (pid: number): Unit[] => { const me = playerActor(), known = new Set(useUnitMarkerStore.getState().markers.flatMap((m) => m.unitIds)); return useUnitStore.getState().units.filter((u) => u.location === pid && u.strength > 0 && !u.carrier && (u.nation === me || known.has(u.id))); };
