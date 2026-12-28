/** What the player wants drawn on the map. A kind turned off shows as a small
 *  marker instead of a drawing (units keep their counter); lines and names just hide. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { IconName } from '@/ui/icons';
import { BUILDING_BY_NAME } from '@/config/buildings';

export const LAYERS = [
  ['resources', 'Raw resources', 'rare'],
  ['towns', 'Housing and settlement', 'town'],
  ['economy', 'Economy', 'factory'],
  ['military', 'Military sites', 'shield'],
  ['civic', 'Civic buildings', 'civic'],
  ['units', 'Units (drawings on the ground)', 'army'],
  ['counters', 'Units and fronts', 'army'],
  ['works', 'What is being built and made', 'factory'],
  ['links', 'Roads, rail, canals', 'road'],
  ['zones', 'Zone borders', 'frame'],
  ['names', 'Place names', 'info'],
] as const satisfies readonly (readonly [string, string, IconName])[];
export type LayerId = (typeof LAYERS)[number][0];

export const useLayers = create<Record<LayerId, boolean>>()(
  persist((): Record<LayerId, boolean> => ({ resources: true, towns: true, economy: true, military: true, civic: true, units: true, counters: true, works: true, links: true, zones: true, names: true }), { name: 'aetherion-layers', version: 4, migrate: (o) => { const { worldUnits: _, ...rest } = o as Record<string, boolean>; return { resources: true, ...rest } as Record<LayerId, boolean>; } }),
);

/** Which switch a drawing answers to, by the name the map draws it under. */
export function layerOf(name: string): 'towns' | 'economy' | 'military' | 'civic' {
  const group = BUILDING_BY_NAME.get(name)?.group;
  if (group === 'Settlement' || name === 'City district' || name === 'CITY') return 'towns';
  if (group === 'Military' || name === 'Fortification' || name === 'Airfield' || name === 'Naval base') return 'military';
  if (group === 'Society' || group === 'State' || group === 'Public life') return 'civic';
  return 'economy';
}
