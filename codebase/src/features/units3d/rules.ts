/** Where a thing can stand. Drawn by these rules now; the build actions should
 *  refuse the same ground (pinned for the sim). */
import type { TerrainId } from '@/config/terrain';

const STEEP: TerrainId[] = ['MOUNTAINS', 'ALPINE'];
const SOFT: TerrainId[] = ['WETLAND', 'SWAMP', 'MANGROVE'];
const BROKEN: TerrainId[] = [...STEEP, 'HIGHLANDS'];
const FROZEN: TerrainId[] = ['TUNDRA', 'POLAR'];

const BANNED: Record<string, TerrainId[]> = {
  Airfield: [...BROKEN, ...SOFT, 'RAINFOREST', 'POLAR', 'HILLS'],
  'Wheat farm': [...BROKEN, ...SOFT, ...FROZEN, 'DESERT', 'RAINFOREST', 'TAIGA'],
  'Rice paddies': [...BROKEN, ...FROZEN, 'DESERT'],
  Ranch: [...STEEP, ...SOFT, 'POLAR', 'DESERT', 'RAINFOREST'],
  Plantation: [...STEEP, ...FROZEN, 'DESERT'],
  Industry: [...STEEP, ...SOFT, 'POLAR'],
  'City district': [...STEEP, ...SOFT, 'POLAR'],
  'Rail hub': [...STEEP, ...SOFT, 'POLAR'],
  Sawmill: ['DESERT', 'POLAR', 'TUNDRA'],
};

export const allowed = (kind: string, terrain: TerrainId | null): boolean => !terrain || !BANNED[kind]?.includes(terrain);
export const BUILD_RULES = BANNED;
