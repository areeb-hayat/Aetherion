/** STUB adapter until claude-darth's personalities land (pin P-021). The rest of
 *  the theatre only calls `speakerFor`, `personOf`, `generalsOf` and `roster`:
 *  swapping in the sim views is a change to this file alone. Names are fictional. */
import { CULTURES, cultureOfNation, type CultureId } from './faces/cultures';
import { hashString, pick, rng } from './seed';
import type { DepartmentId, Personality, Sex } from './types';

const ROLES: Record<DepartmentId, [string, string]> = {
  military: ['Gen.', 'Chief of the General Staff'],
  diplomacy: ['Amb.', 'Foreign Minister'],
  intelligence: ['Dir.', 'Director of Intelligence'],
  finance: ['Min.', 'Finance Minister'],
  public: ['', 'Public Representative'],
  headOfState: ['Pres.', 'Head of State'],
  interior: ['Comm.', 'Interior Minister'],
  opposition: ['', 'Leader of the Opposition'],
  foreignAgent: ['', 'Foreign Agent'],
};
/** Share of each role held by women in the stand-in data. */
const WOMEN = 0.4;

export function personOf({ id, seed, department, nation, culture, sex }: {
  id: string; seed: number; department: DepartmentId; nation: string; culture?: CultureId; sex?: Sex;
}): Personality {
  const r = rng(seed);
  const cultureId = culture ?? cultureOfNation(nation);
  const cu = CULTURES[cultureId];
  const roll = r();
  const s: Sex = sex ?? (roll < WOMEN ? 'f' : 'm');
  const [title, role] = ROLES[department];
  const first = pick(r, cu[s]);
  const last = pick(r, cu.last);
  return {
    id,
    name: `${title} ${cu.familyFirst ? `${last} ${first}` : `${first} ${last}`}`.trim(),
    nation,
    role,
    department,
    sex: s,
    cultureId,
    age: (department === 'military' || department === 'headOfState' ? 48 : 34) + Math.floor(r() * 28),
    lookSeed: seed,
    rank: department === 'military' || department === 'interior' ? 4 : 3,
    popularity: 0.3 + r() * 0.5,
  };
}

/** The office holder of a department in a nation: the same person every time. */
export const speakerFor = (department: DepartmentId, nation: string): Personality =>
  personOf({ id: `stub:${nation}:${department}`, seed: hashString(`${nation}:${department}`), department, nation });

const RANKS = [4, 3, 3, 2, 2, 3, 1, 2] as const;
const SKILLS = ['Armour', 'Artillery', 'Infantry', 'Logistics', 'Air support', 'Mountain war', 'Defence', 'Assault', 'Engineering', 'Reconnaissance'];

/** The generals a nation can put over its units, senior first. */
export function generalsOf(nation: string, n = 8): Personality[] {
  return Array.from({ length: n }, (_, i) => {
    const seed = hashString(`${nation}:general:${i}`);
    const p = personOf({ id: `stub:${nation}:general:${i}`, seed, department: 'military', nation });
    const r = rng(seed + 1);
    const a = pick(r, SKILLS);
    let b = pick(r, SKILLS);
    while (b === a) b = pick(r, SKILLS);
    return { ...p, role: i === 0 ? 'Chief of the General Staff' : 'General', rank: RANKS[i % RANKS.length], skills: [a, b] };
  }).sort((x, y) => y.rank - x.rank);
}

/** A few extra people so the playground can show variety. */
export function roster(department: DepartmentId, n = 6): Personality[] {
  const places = ['FRA', 'NGA', 'CHN', 'SAU', 'IND', 'BRA', 'RUS', 'ETH'];
  return Array.from({ length: n }, (_, i) => speakerFor(department, places[i % places.length]));
}
