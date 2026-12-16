/** Every drawn asset with its code. The code is the handle for redoing or
 *  reusing one: never renumber, only add. */
import type { Part } from './iso';
import { FAMILIES } from './models';
import { MORE } from './more';
import { building, clearing } from './stages';
import { WORKS } from './works';

export interface Asset { code: string; group: string; name: string; parts: Part[] }

const UNIT_PREFIX = ['ARM', 'AIR', 'NAV', 'FIR'];
const WORK_PREFIX = ['NRG', 'AGR', 'HRV', 'ORE', 'ECO', 'HUB'];
const coded = (families: typeof FAMILIES, prefixes: string[]): Asset[] =>
  families.flatMap((f, i) => f.models.map((m, j) => ({ code: `${prefixes[i]}-0${j + 1}`, group: f.name, name: `${m.name} (${m.gen})`, parts: m.parts })));

const finished: Asset[] = [...coded(FAMILIES, UNIT_PREFIX), ...coded(WORKS, WORK_PREFIX), ...MORE];

export const ASSETS: Asset[] = [
  ...finished,
  // every buildable thing also has its two construction stages
  ...finished.filter((a) => !['ARM', 'AIR', 'NAV', 'FIR', 'TER'].includes(a.code.slice(0, 3))).flatMap((a) => [
    { code: `${a.code}-S1`, group: 'Construction: site cleared', name: a.name, parts: clearing() },
    { code: `${a.code}-S2`, group: 'Construction: going up', name: a.name, parts: building(a.parts) },
  ]),
];
