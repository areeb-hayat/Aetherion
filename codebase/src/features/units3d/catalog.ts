/** Every drawn asset with its code. The code is the handle for redoing or
 *  reusing one: never renumber, only add. */
import type { Part } from './iso';
import { CIVIC } from './civic';
import { FLEET } from './fleet';
import { FAMILIES, move } from './models';
import { MORE } from './more';
import { building, clearing, pillaged, repairing } from './stages';
import { WORKS } from './works';

export interface Asset { code: string; group: string; name: string; parts: Part[] }

const UNIT_PREFIX = ['ARM', 'AIR', 'NAV', 'FIR'];
const WORK_PREFIX = ['NRG', 'AGR', 'HRV', 'ORE', 'ECO', 'HUB'];
const coded = (families: typeof FAMILIES, prefixes: string[]): Asset[] =>
  families.flatMap((f, i) => f.models.map((m, j) => ({ code: `${prefixes[i]}-0${j + 1}`, group: f.name, name: `${m.name} (${m.gen})`, parts: m.parts })));

/** Forces move; only places are built in stages. */
const places: Asset[] = [...coded(WORKS, WORK_PREFIX), ...MORE.filter((a) => !a.code.startsWith('TER')), ...CIVIC];
const finished: Asset[] = [...coded(FAMILIES, UNIT_PREFIX), ...FLEET, ...coded(WORKS, WORK_PREFIX), ...MORE, ...CIVIC];

export const ASSETS: Asset[] = [
  ...finished,
  // every buildable thing also has its two construction stages
  ...places.flatMap((a) => [
    { code: `${a.code}-S1`, group: 'Construction: site cleared', name: a.name, parts: clearing() },
    { code: `${a.code}-S2`, group: 'Construction: going up', name: a.name, parts: building(a.parts) },
    { code: `${a.code}-X`, group: 'War damage: pillaged', name: a.name, parts: pillaged(a.parts) },
    { code: `${a.code}-R`, group: 'War damage: under repair', name: a.name, parts: repairing(a.parts) },
  ]),
];

export const assetByCode = new Map(ASSETS.map((a) => [a.code, a]));
/** The same drawing turned to face where it is going (radians; 0 heads down-right). */
export const facing = (code: string, heading: number): Part[] => move(assetByCode.get(code)!.parts, { a: heading });
