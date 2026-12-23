/** Every country's colour on the map (chosen by scripts/art/build-colours.mjs): one set, and one for red-green colour blindness.
 *  A colour never changes during a campaign. */
import table from './countryColours.json';
import type { WorldData } from '@/types';

const TABLE = table as unknown as Record<string, [string, string]>;
export const NOBODY = '#8c8f86';
export const countryColour = (id: string, colourBlind = false): string => TABLE[id]?.[colourBlind ? 1 : 0] ?? NOBODY;

/** Paint the world's countries and provinces with their colours. */
export function colourWorld(world: Pick<WorldData, 'nations' | 'provinces'>, colourBlind: boolean) {
  const of = new Map<string, string>();
  for (const n of world.nations) of.set(n.id, (n.color = countryColour(n.id, colourBlind)));
  for (const p of world.provinces) if (p.nationId) p.color = of.get(p.nationId) ?? NOBODY;
}
