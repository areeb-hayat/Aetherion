/**
 * Unit markers projected to screen px, pushed from the renderer a few times a
 * second — the same arrangement as `theatreStore` and `labelStore`, so the
 * churn never re-renders a HUD panel. One marker per province with units in
 * it (a stack); `<UnitMarkers>` paints them. Also holds which unit the player
 * has picked to give orders to.
 */
import { create } from 'zustand';

export interface UnitMarker {
  /** Stable across frames: province id × 3 + kind. */
  key: number;
  /** Our units, an ally's, the enemy's, or a province held by an occupier with no
   *  units in it. */
  side: 'own' | 'ally' | 'enemy' | 'held';
  x: number;
  y: number;
  /** Glyph of the stack's strongest unit, and its name or "N units". */
  icon: string;
  label: string;
  count: number;
  unitIds: string[];
  /** Screen px of where the first marching unit is headed, if any. */
  to?: { x: number; y: number };
}

interface UnitMarkerState {
  markers: UnitMarker[];
  setMarkers: (m: UnitMarker[]) => void;
  /** The unit the player is giving orders to. */
  selectedUnit: string | null;
  selectUnit: (id: string | null) => void;
  /** The units of the counter that was clicked: the unit card lists them to toggle between. Cleared when the pick is dropped. */
  stack: string[];
  setStack: (ids: string[]) => void;
  /** Several of our brigades picked at once (shift + drag a box on the map), to be sent together. */
  group: string[];
  setGroup: (ids: string[]) => void;
}

export const useUnitMarkerStore = create<UnitMarkerState>((set) => ({
  markers: [],
  setMarkers: (markers) => set({ markers }),
  selectedUnit: null,
  selectUnit: (id) => set((s) => ({ selectedUnit: id, group: [], stack: id && s.stack.includes(id) ? s.stack : [] })),
  stack: [],
  setStack: (ids) => set({ stack: ids }),
  group: [],
  setGroup: (ids) => set({ group: ids, selectedUnit: null }),
}));
