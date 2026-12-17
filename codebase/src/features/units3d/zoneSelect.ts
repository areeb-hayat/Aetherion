import { create } from 'zustand';

/** The zone the player clicked on the map, and its province. */
export const useZoneSelect = create<{ pid: number | null; zone: number | null }>(() => ({ pid: null, zone: null }));
