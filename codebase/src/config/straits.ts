/**
 * The world's narrow waters (slice S6; war spec 5), each by the stretch of sea in it. The numbers are cells of the map: the checks hold each to what it
 * says here, so a rebuilt map that moves them fails loudly. `behind` = the sea it shuts in completely; without one there is another way round, and ships
 * there only force a detour (sim/lanes, slice S8). The canals at Suez and Panama are land on this map: no warship passes, but cargo does (CANALS).
 */
export interface Strait { name: string; cell: number; behind?: string }
export const STRAITS: readonly Strait[] = [
  { name: 'the Strait of Hormuz', cell: 21150, behind: 'the Persian Gulf' },
  { name: 'the Bab el-Mandeb', cell: 20821, behind: 'the Red Sea' },
  { name: 'the Turkish Straits', cell: 20543, behind: 'the Black Sea' },
  { name: 'the Strait of Gibraltar', cell: 19756, behind: 'the Mediterranean' },
  { name: 'the Danish Straits', cell: 20141, behind: 'the Baltic' },
  { name: 'the Kerch Strait', cell: 20699, behind: 'the Sea of Azov' },
  { name: 'the Strait of Malacca', cell: 21990 },
  { name: 'the Taiwan Strait', cell: 22403 },
  { name: 'the Korea Strait', cell: 22757 },
  { name: 'the Strait of Dover', cell: 19865 },
];
export const straitAt = (cell: number): Strait | undefined => STRAITS.find((s) => s.cell === cell);

/** The two canals: the sea at each end, the province they run through, and the country that opened with it. Whoever holds that province decides who passes. */
export interface Canal { name: string; ends: readonly [number, number]; through: number; owner: string }
export const CANALS: readonly Canal[] = [
  { name: 'the Suez Canal', ends: [20589, 20607], through: 5536, owner: 'EGY' },
  { name: 'the Panama Canal', ends: [17537, 17535], through: 9820, owner: 'PAN' },
];
