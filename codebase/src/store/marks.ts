/** Flags drawn in the game, and names given in it: a country's own flag, a unit's, a city's new name. Saved with the campaign ('aetherion-marks'); state only. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { FlagDesign } from '@/config/flagParts';

interface State { /** By country. */ flags: Record<string, FlagDesign>; /** By unit or ship. */ units: Record<string, FlagDesign>; /** By province and the name on the map ("812:Cairo"). */ cities: Record<string, string>; /** By zone: places the maps have no city for. */ zones: Record<number, string> }
const fresh = (): State => ({ flags: {}, units: {}, cities: {}, zones: {} });
export const useMarks = create<State>()(persist(fresh, { name: 'aetherion-marks', version: 1, storage: deferredStorage<State>() }));
/** The name of a country's drawn flag, as the rest of the game asks for it: another drawing, another name. */
export const flagKey = (nation: string): string => { let h = 7; for (const c of JSON.stringify(useMarks.getState().flags[nation] ?? '')) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; return `own:${nation}#${h.toString(36)}`; };
export const resetMarks = () => useMarks.setState(fresh(), true);
