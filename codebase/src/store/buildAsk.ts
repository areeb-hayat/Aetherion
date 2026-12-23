/** A building picked before the place (from the search box): the province card opens its list with it already chosen. */
import { create } from 'zustand';
export const useBuildAsk = create<{ pid: number | null; code: string | null; why: string }>(() => ({ pid: null, code: null, why: '' }));
