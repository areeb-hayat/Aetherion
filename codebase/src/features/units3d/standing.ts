import { create } from 'zustand';

/** The units drawn on the ground at this zoom (their flat tokens are not needed), and how big things are drawn (0 = zoomed out). */
export const useStanding = create<{ ids: string[]; scale: number; hopping: string[] }>()(() => ({ ids: [], scale: 0, hopping: [] }));
