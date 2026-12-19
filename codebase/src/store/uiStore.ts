/** Interactive UI state: hover, selection, active overlay, open panels. */
import { create } from 'zustand';
import { useUnitMarkerStore } from './unitMarkerStore';
import type { OverlayId } from '@/types';

export type PanelId = 'nation' | 'district' | 'overlays';
export type DrawerId = 'nation' | 'army' | 'build' | 'world' | 'people' | 'history' | 'inbox';

/** Everything that slides out on the left: one at a time (docs/UI_SIMPLIFY.md rule 1). */
const CLOSED = { drawer: null, briefingOpen: false, postOpen: false, eventLogOpen: false } as const;

/** The map is being asked for a place: clicks go to `go` until it is cleared. */
export interface MapPick { label: string; go: (pid: number) => void; /** The provinces that can answer; the rest of the map goes grey. */ valid?: ReadonlySet<number> }

interface UIState {
  pick: MapPick | null;
  setPick: (pick: MapPick | null) => void;
  hoveredProvinceId: number | null;
  selectedProvinceId: number | null;
  activeOverlay: OverlayId;
  pointer: { x: number; y: number }; // screen px, for the map tooltip
  panels: Record<PanelId, boolean>;
  /** The open drawer. */
  drawer: DrawerId | null;
  /** Open a drawer (closing whatever else is out); the open one closes. */
  openDrawer: (id: DrawerId | null) => void;
  /** Rolling event-log panel (bottom-left). */
  eventLogOpen: boolean;
  briefingOpen: boolean;
  postOpen: boolean;
  /** Front-of-house overlays (reachable from the main menu AND the game menu). */
  gameMenuOpen: boolean;
  settingsOpen: boolean;
  /** null = closed. Load works from the main menu; save only while playing. */
  saveLoad: null | 'save' | 'load';
  statsOpen: boolean;
  flagMakerOpen: boolean;
  tutorialOpen: boolean;
  setFrontOverlay: (patch: Partial<Pick<UIState, 'gameMenuOpen' | 'settingsOpen' | 'statsOpen' | 'flagMakerOpen' | 'saveLoad' | 'tutorialOpen'>>) => void;

  setHovered: (id: number | null) => void;
  select: (id: number | null) => void;
  setOverlay: (id: OverlayId) => void;
  setPointer: (x: number, y: number) => void;
  togglePanel: (id: PanelId) => void;
  toggleEventLog: () => void;
  toggleBriefing: () => void;
  togglePost: () => void;
}

/** Set by store/clickStrike: a click on the map may be a strike order. */
let mapClickHook: ((pid: number) => boolean) | null = null;
export const setMapClickHook = (fn: (pid: number) => boolean) => { mapClickHook = fn; };

export const useUIStore = create<UIState>((set, get) => ({
  pick: null,
  setPick: (pick) => set({ pick }),
  hoveredProvinceId: null,
  selectedProvinceId: null,
  activeOverlay: 'sovereignty',
  pointer: { x: 0, y: 0 },
  panels: { nation: true, district: true, overlays: true },
  drawer: null,
  openDrawer: (id) => set((s) => ({ ...CLOSED, drawer: id === s.drawer ? null : id })),
  eventLogOpen: false,
  briefingOpen: false,
  postOpen: false,
  gameMenuOpen: false,
  settingsOpen: false,
  saveLoad: null,
  statsOpen: false,
  flagMakerOpen: false,
  tutorialOpen: false,
  setFrontOverlay: (patch) => set(patch),

  setHovered: (id) =>
    set((s) => (s.hoveredProvinceId === id ? s : { hoveredProvinceId: id })),
  select: (id) => {
    const pick = get().pick;
    if (pick && id !== null) return pick.go(id);
    // a picked squadron, battery or missile ship strikes the province clicked inside its ring (store/clickStrike)
    if (id !== null && mapClickHook?.(id)) return;
    // clicking the map again puts the picked unit down: one card at a time
    useUnitMarkerStore.getState().selectUnit(null);
    set({ selectedProvinceId: id, pick: null });
  },
  setOverlay: (id) => set({ activeOverlay: id }),
  setPointer: (x, y) => set({ pointer: { x, y } }),
  togglePanel: (id) => set((s) => ({ panels: { ...s.panels, [id]: !s.panels[id] } })),
  toggleEventLog: () => set((s) => ({ ...CLOSED, eventLogOpen: !s.eventLogOpen })),
  toggleBriefing: () => set((s) => ({ ...CLOSED, briefingOpen: !s.briefingOpen })),
  togglePost: () => set((s) => ({ ...CLOSED, postOpen: !s.postOpen })),
}));
