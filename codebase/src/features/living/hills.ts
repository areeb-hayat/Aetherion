/**
 * A real corner of the game's map (Kabul to Islamabad) with things from the list standing on its own zones, heights, rivers and borders: how the
 * whole will look in the game. Which zone holds what is one table; every other zone keeps its nature.
 */
import raw from './patch-hills.json';
import type { Patch, XZ } from './land';
import { along, type Way } from './roads';
import { ITEMS, type Item } from './sites';
import type { Region, Wealth } from './cities';

export const HILLS = raw as unknown as Patch;
const of = (id: string) => { const i = ITEMS.find((x) => x.id === id); if (!i) throw new Error('no ' + id); return i; };
const city = (id: string, name: string, r: Region, tier: number, w: Wealth): Item => ({ id, name, group: 'Cities', cells: [{ t: 'PLAINS', s: 0 }], build: ([s]) => s.city(r, tier, w) });
/** What stands where: the thing, and its zones. */
export const STANDS: { item: Item; zones: number[] }[] = [
  { item: city('capital', 'The capital', 'south', 7, 2), zones: [155506] }, { item: city('town', 'A poor city', 'south', 6, 0), zones: [152870] }, { item: city('kabul', 'A city over the border', 'gulf', 6, 0), zones: [155476] }, { item: city('small', 'A town', 'south', 4, 1), zones: [221874] },
  { item: of('wheat'), zones: [152865, 155504] }, { item: of('oil'), zones: [155475, 155459] }, { item: of('iron'), zones: [152913, 152915] }, { item: of('bauxite'), zones: [152883, 152884] }, { item: of('coal'), zones: [156212, 156256] }, { item: of('tea'), zones: [152965, 152868] },
  { item: of('militaryBase'), zones: [155524] }, { item: of('airBase'), zones: [155554] }, { item: of('fort'), zones: [222048] }, { item: of('bunkers'), zones: [152885] }, { item: of('radarStation'), zones: [221811] }, { item: of('power'), zones: [156197] }, { item: of('solar'), zones: [155474] }, { item: of('airDefence'), zones: [155458] },
  { item: of('tank'), zones: [152963] }, { item: of('howitzer'), zones: [156192] }, { item: of('rifles'), zones: [222034] }, { item: of('heli'), zones: [152961] },
];
const mid = (id: number): XZ => { const z = HILLS.zones.find((q) => q.id === id)!; return [z.c[0], z.c[1]]; };
/** Roads between the cities, along the borders of the zones they pass. */
export const hillWays = (): Way[] => [{ kind: 'road', pts: along([-104, 30], mid(155476), mid(155524), mid(155506), mid(155554), mid(221874), [104, 78]) }, { kind: 'road', pts: along(mid(155506), mid(152965), mid(152963), mid(156192), [-108, -26]) }, { kind: 'road', pts: along(mid(221874), mid(152870), mid(152868)) }, { kind: 'rail', pts: along([-104, 62], mid(155474), mid(155504), [8, 82], [98, 98]) }];
