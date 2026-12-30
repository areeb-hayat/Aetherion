/** Who loses their home, told to those who look after them (store/camps) by whatever drives them out, without either having to know the other. */
import type { RooflessCause } from '@/config/camps';
export interface Lost { pid: number; n: number; cause: RooflessCause; zone?: number; /** The disaster. */ why?: string; /** Where they lived, if they have moved since. */ from?: number; /** They have still to come from there. */ walk?: boolean }
export const homeless = {
  lost: (_x: Lost): void => {},
  /** `n` people of a country want into another. False: so few that nobody asks. */
  come: (_home: string, _host: string, _n: number, _src: number): boolean => false,
  /** Several arrivals written down at once. */
  together: (f: () => void): void => f(),
  /** Those of a country in another's camps who are followed one by one. */
  kept: (_home: string, _host: string): number => 0,
  /** People who live in this building because they have no home. */
  livesIn: (_site: string): number => 0,
  /** What a country's camps and settlements take next turn. */
  bill: (_nation: string): number => 0,
  /** It is torn down over their heads. */
  torn: (_site: string, _by: string): void => {},
};
