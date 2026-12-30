/** Interactive UI state: hover, selection, the lens and the open topic, what the map is asked for. */
import { create } from 'zustand';
import type { Zone } from '@/sim/zones';
import { useUnitMarkerStore } from './unitMarkerStore';
import { LENSES, PANELS, TOPICS, viewPanels, type LensId, type TopicId } from '@/config/hud';
import type { StockId } from '@/config/stockpiles';
import type { ValueId } from '@/store/barFacts';
import type { ForceId } from '@/store/forceBook';
import type { StrikePlan } from '@/store/zoneStrike';
import type { OverlayId } from '@/types';

/** The map is being asked for a place: clicks go to `go` until it is cleared. */
export interface MapPick { label: string; go: (pid: number) => void; /** What clicking there would do, shown in the bar before it is done. Without it the click is only an answer, not an order. */ says?: (pid: number) => Omit<Confirm, 'go'> | null; /** What the note beside the pointer says of a zone. */ hint?: (pid: number, zone: number | null) => string | null; /** A unit is being placed: its model. */ placing?: string; /** The provinces that can answer; the rest of the map goes grey. */ valid?: ReadonlySet<number>; /** The zones of a province that can answer, lit on the map. */ zones?: (pid: number) => { zone: Zone; something: boolean }[] }
/** An order about to be given: what it is, what it takes, and the one click that gives it. */
/** An order waiting for its word. With odds: whose strength it is, ours from the left. */
export interface Confirm { title: string; /** A strike: what each wave would do, cost and meet. */ strikes?: Omit<StrikePlan, 'zone'>[]; /** It is an attack that is being put together (store/attackFlow). */ attack?: boolean; /** Who against whom, beside the title. */ who?: string; detail?: string; /** Why it cannot be done now: it is said before the word, and Confirm is shut. */ why?: string; /** What would be built: its picture. */ code?: string; /** The new unit it is about, by its model: its picture. */ unit?: string; /** The name it will bear: another one, or one that was typed. */ name?: { of: () => string; shuffle: () => void; set: (name: string) => void }; /** The zone it is about, marked on the map; or all of them. */ zone?: number; zones?: number[]; /** It cannot be taken back. */ final?: boolean; /** Another way to do it, on a button of its own. */ also?: { label: string; go: () => void }; go: () => void; /** The word on its button, and on the other, where Confirm and Cancel do not say it. */ yes?: string; no?: { label: string; go: () => void }; odds?: { us: string; them: string; share: number; says: string } }

/** Something with a card that is neither a province nor a unit. */
export type Thing = { kind: 'battle'; pid: number } | { /** What is damaged in a province. */ kind: 'broken'; pid: number } | { kind: 'nation'; id: string } | { kind: 'works'; pid: number; /** The building. */ id: string; } | { kind: 'path'; /** A weapon: its way, step by step. */ id: string };

/** What was asked for in the top bar: the map shows where it comes from. */
export type Subject = { kind: 'stock'; id: StockId } | { kind: 'value'; id: ValueId } | { kind: 'force'; id: ForceId } | { kind: 'find'; id: 'find' } | { kind: 'grid'; id: 'grid' };

interface UIState {
  pick: MapPick | null;
  setPick: (pick: MapPick | null) => void;
  /** The order waiting in the bar at the bottom. */
  confirm: Confirm | null;
  setConfirm: (c: Confirm | null) => void;
  hoveredProvinceId: number | null;
  selectedProvinceId: number | null;
  activeOverlay: OverlayId;
  pointer: { x: number; y: number }; // screen px, for the map tooltip
  /** Which part of the state we look at: it colours the map and says what the right side offers when nothing is picked. */
  lens: LensId;
  setLens: (l: LensId) => void;
  /** A round button: the view and its first panel; pressed again, the panel goes. */
  openView: (l: LensId) => void;
  subject: Subject | null;
  /** Show where it comes from; the same again, or null, puts it away. */
  openSubject: (s: Subject | null) => void;
  /** The card on the right that is about no place on the map: the treasury, the wars, research. One at a time. */
  topic: TopicId | null;
  /** Show a topic (its lens comes with it); null goes back to what is picked. */
  openTopic: (id: TopicId | null) => void;
  thing: Thing | null;
  openThing: (t: Thing | null) => void;
  /** Front-of-house overlays (reachable from the main menu AND the game menu). */
  gameMenuOpen: boolean;
  settingsOpen: boolean;
  /** null = closed. Load works from the main menu; save only while playing. */
  saveLoad: null | 'save' | 'load';
  statsOpen: boolean;
  flagMakerOpen: boolean;
  /** The first words of a campaign, and "How to play" from the menu. */
  welcomeOpen: boolean;
  setFrontOverlay: (patch: Partial<Pick<UIState, 'gameMenuOpen' | 'settingsOpen' | 'statsOpen' | 'flagMakerOpen' | 'saveLoad' | 'welcomeOpen'>>) => void;

  setHovered: (id: number | null) => void;
  select: (id: number | null) => void;
  setOverlay: (id: OverlayId) => void;
  setPointer: (x: number, y: number) => void;
}

/** Set by store/clickStrike: a click on the map may be a strike order. */
let mapClickHook: ((pid: number) => boolean) | null = null;
export const setMapClickHook = (fn: (pid: number) => boolean) => { mapClickHook = fn; };

/** Set by store/roadCrew: a press on the map may begin a way that is dragged, and the map then lies still. */
interface MapDrag { down: () => boolean; move: () => void; up: () => void }
const drags: MapDrag[] = []; let held: MapDrag | undefined;
/** What is drawn on the map with the button held (a road, a front): the first that wants the press has it till it is let go. */
export const mapDragHook: MapDrag = { down: () => !!(held = drags.find((h) => h.down())), move: () => held?.move(), up: () => held?.up() };
export const setMapDragHook = (h: MapDrag) => { drags.push(h); };

export const useUIStore = create<UIState>((set, get) => ({
  pick: null,
  setPick: (pick) => set({ pick, confirm: null }),
  confirm: null,
  setConfirm: (confirm) => set({ confirm }),
  hoveredProvinceId: null,
  selectedProvinceId: null,
  activeOverlay: 'sovereignty',
  pointer: { x: 0, y: 0 },
  lens: 'overview',
  setLens: (lens) => {
    useUnitMarkerStore.getState().selectUnit(null);
    set({ lens, activeOverlay: LENSES[lens].overlay, topic: null, thing: null, subject: null, selectedProvinceId: null, pick: null, confirm: null });
  },
  openView: (l) => { const open = get().lens === l && get().topic !== null; if (open) return set({ topic: null, confirm: null }); get().setLens(l); set({ topic: PANELS[viewPanels(l)[0]].topics[0] }); },
  subject: null,
  openSubject: (subject) => {
    const was = get().subject;
    if (!subject || (was && was.kind === subject.kind && was.id === subject.id)) return set({ subject: null, confirm: null });
    useUnitMarkerStore.getState().selectUnit(null);
    set({ subject, topic: null, thing: null, selectedProvinceId: null, pick: null, confirm: null });
  },
  topic: null,
  openTopic: (topic) => set((s) => (topic === null || TOPICS[topic].lens === s.lens ? { topic, confirm: null, subject: null } : { topic, confirm: null, subject: null, lens: TOPICS[topic].lens, activeOverlay: LENSES[TOPICS[topic].lens].overlay })),
  thing: null,
  openThing: (thing) => { useUnitMarkerStore.getState().selectUnit(null); set({ thing, subject: null, topic: null, confirm: null, pick: null, selectedProvinceId: null }); },
  gameMenuOpen: false,
  settingsOpen: false,
  saveLoad: null,
  statsOpen: false,
  flagMakerOpen: false,
  welcomeOpen: false,
  setFrontOverlay: (patch) => set(patch),

  setHovered: (id) =>
    set((s) => (s.hoveredProvinceId === id ? s : { hoveredProvinceId: id })),
  select: (id) => {
    const pick = get().pick;
    if (pick && id !== null) {
      const says = pick.says?.(id);
      return says ? set({ confirm: { ...says, go: () => pick.go(id) } }) : pick.go(id);
    }
    // a picked squadron, battery or missile ship strikes the province clicked inside its ring (store/clickStrike)
    if (id !== null && mapClickHook?.(id)) return;
    // clicking the map again puts the picked unit down: one card at a time
    useUnitMarkerStore.getState().selectUnit(null);
    set({ selectedProvinceId: id, pick: null, confirm: null, topic: null, thing: null, subject: null });
  },
  setOverlay: (id) => set({ activeOverlay: id }),
  setPointer: (x, y) => set({ pointer: { x, y } }),
}));
// a unit or a group picked on the map takes the card
useUnitMarkerStore.subscribe((s, p) => {
  if ((s.selectedUnit && s.selectedUnit !== p.selectedUnit) || (s.group.length > 1 && s.group !== p.group)) useUIStore.setState({ topic: null, thing: null, subject: null, confirm: null });
  else if (!s.selectedUnit && p.selectedUnit) useUIStore.setState({ confirm: null });
});
