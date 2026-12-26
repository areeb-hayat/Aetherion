/** Every country's colour on the map (chosen by scripts/art/build-colours.mjs): one set, and one for red-green colour blindness.
 *  A colour never changes during a campaign. */
import table from './countryColours.json';
import type { WorldData } from '@/types';

const TABLE = table as unknown as Record<string, [string, string]>;
export const NOBODY = '#8c8f86';
export const countryColour = (id: string, colourBlind = false): string => TABLE[id]?.[colourBlind ? 1 : 0] ?? NOBODY;

/** A country founded during a campaign: of the colours in use, the one least like those around it. */
export function newColour(id: string, around: readonly string[]): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const best = ([0, 1] as const).map((k) => {
    const near = around.map((n) => rgb(TABLE[n]?.[k] ?? NOBODY)), all = [...new Set(Object.values(TABLE).map((t) => t[k]))].sort();
    return all.map((c) => [c, Math.min(200, ...near.map((n) => apart(rgb(c), n)))] as const).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  });
  TABLE[id] = [best[0], best[1]];
  return best[0];
}

/** Paint the world's countries and provinces with their colours. */
export function colourWorld(world: Pick<WorldData, 'nations' | 'provinces'>, colourBlind: boolean) {
  const of = new Map<string, string>();
  for (const n of world.nations) of.set(n.id, (n.color = countryColour(n.id, colourBlind)));
  for (const p of world.provinces) if (p.nationId) p.color = of.get(p.nationId) ?? NOBODY;
}
