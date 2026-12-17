/** What the player wants drawn on the map. A kind turned off shows as a small
 *  marker instead of a drawing (units keep their counter); lines and names just hide. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BUILDING_BY_NAME } from '@/config/buildings';

export const LAYERS = [
  ['towns', 'Towns and cities', 'T'],
  ['economy', 'Economy', 'E'],
  ['military', 'Military sites', 'M'],
  ['civic', 'Civic buildings', 'C'],
  ['units', 'Units', ''],
  ['links', 'Roads, rail, canals', ''],
  ['zones', 'Zone borders', ''],
  ['names', 'City names', ''],
] as const;
export type LayerId = (typeof LAYERS)[number][0];

export const useLayers = create<Record<LayerId, boolean>>()(
  persist((): Record<LayerId, boolean> => ({ towns: true, economy: true, military: true, civic: true, units: true, links: true, zones: true, names: true }), { name: 'aetherion-layers', version: 1 }),
);

/** Which switch a drawing answers to, by the name the map draws it under. */
export function layerOf(name: string): 'towns' | 'economy' | 'military' | 'civic' {
  const group = BUILDING_BY_NAME.get(name)?.group;
  if (group === 'Settlement' || name === 'City district') return 'towns';
  if (group === 'Military' || name === 'Fortification' || name === 'Airfield' || name === 'Naval yard') return 'military';
  if (group === 'Society' || group === 'State' || group === 'Public life') return 'civic';
  return 'economy';
}
