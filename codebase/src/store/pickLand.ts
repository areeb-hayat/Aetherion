/** Choosing provinces on the map itself: a click takes one, another click lets it go (docs/SPEC_DOMINATION.md 14A.6, 12.2). While it lasts the map answers to nothing else and everything over it
 *  is put away. Whoever asks says what may be chosen and what is to happen with it; the colours are painted as a question's are (store/asked). */
import { create } from 'zustand';
import { useUIStore } from '@/store/uiStore';
import { closePage } from '@/store/pages';
import { showAsked } from '@/store/asked';

export interface PickGroup { label: string; pids: readonly number[] }
export interface LandPick {
  title: string; says: string; /** What may be chosen. */ can: ReadonlySet<number>; had: readonly number[];
  /** Why this choice cannot be, and what it amounts to, in a few words each. */ why?(pids: readonly number[]): string | null; facts(pids: readonly number[]): { label: string; value: string; bad?: boolean }[];
  /** Whole pieces of land that hang together, one press each. */ groups?: readonly PickGroup[];
  done(pids: number[]): void; cancel(): void;
  /** The peace table keeps its own account of what a click means, its own colours, and its own paper beside the map. */
  panel?: 'peace'; click?(pid: number): void; tint?(): ReadonlyMap<number, string>;
}
export const usePickLand = create<{ now: LandPick | null; chosen: ReadonlySet<number> }>(() => ({ now: null, chosen: new Set() }));
export const PICK_COLOR = { can: '#e3cf9d', chosen: '#c8862a' };
const paint = (): void => { const { now, chosen } = usePickLand.getState(); if (now) showAsked({ made: new Set(), could: new Set(), tint: now.tint?.() ?? new Map([...now.can].map((p) => [p, chosen.has(p) ? PICK_COLOR.chosen : PICK_COLOR.can])) }); };
export const repaint = paint;
export function startPick(now: LandPick): void {
  closePage(); useUIStore.setState({ topic: null, subject: null, thing: null, selectedProvinceId: null, pick: null, confirm: null });
  usePickLand.setState({ now, chosen: new Set(now.had.filter((p) => now.can.has(p))) }); paint();
}
export function togglePick(pid: number): void { const { now, chosen } = usePickLand.getState(); if (!now?.can.has(pid)) return; if (now.click) return now.click(pid); const next = new Set(chosen); if (!next.delete(pid)) next.add(pid); usePickLand.setState({ chosen: next }); paint(); }
/** All of a piece of land, or none of it when all of it is chosen already. */
export function toggleGroup(pids: readonly number[]): void { const { now, chosen } = usePickLand.getState(); if (!now) return; const fit = pids.filter((p) => now.can.has(p)), all = fit.every((p) => chosen.has(p)), next = new Set(chosen); for (const p of fit) if (all) next.delete(p); else next.add(p); usePickLand.setState({ chosen: next }); paint(); }
export function endPick(ok: boolean): void { const { now, chosen } = usePickLand.getState(); if (!now) return; usePickLand.setState({ now: null, chosen: new Set() }); showAsked(null); if (ok) now.done([...chosen].sort((a, b) => a - b)); else now.cancel(); }
export const picking = (): boolean => !!usePickLand.getState().now;
