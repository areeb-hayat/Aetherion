/** What happens in single places (store/placeEvents), as it is saved. Apart from the rules, because the campaign's reset reads it before those are loaded. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PlaceKind } from '@/config/placeEvents';
import { deferredStorage } from '@/lib/deferredStorage';
import { publishFinds, type Find } from '@/sim/findsChannel';

export interface Happening { id: string; kind: PlaceKind; pid: number; nation: string; from: number; until: number; /** What was found, for a find. */ res?: string; /** Settled: helped, paid, or made great. */ done?: boolean }
interface Kept { week: number; list: Happening[]; finds: Find[] }
const fresh = (): Kept => ({ week: -1, list: [], finds: [] });
export const useHappenings = create<Kept>()(persist(fresh, { name: 'aetherion-happenings', version: 2, storage: deferredStorage<Kept>(), // (the simple floods of the first version are disasters of their own now)
  migrate: (s) => ({ ...(s as Kept), list: ((s as Kept).list ?? []).filter((x) => (x.kind as string) !== 'flood') }) }));
export const resetHappenings = (): void => { useHappenings.setState(fresh(), true); };
useHappenings.subscribe((s) => publishFinds(s.finds));
/** What the answers on the desk do (store/placeEvents says; store/dilemmas asks). */
export const placeHook: { cost: (id: string | undefined) => number; settle: (id: string, by: string) => boolean } = { cost: () => 0, settle: () => false };
/** What goes on there now. */
export const happeningAt = (pid: number, h: number): Happening | undefined => useHappenings.getState().list.find((x) => x.pid === pid && h < x.until);
