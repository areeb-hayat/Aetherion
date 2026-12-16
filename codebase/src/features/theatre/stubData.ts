/** STUB adapter until claude-darth's personalities land (pin P-021). The rest of
 *  the theatre only calls `speakerFor` and `roster`: swapping in the sim views
 *  is a change to this file alone. Names are fictional. */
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
  foreignAgent: ['', 'Foreign Contact'],
};
const FIRST: Record<Sex, string[]> = {
  m: ['Aren', 'Bastian', 'Cassio', 'Dario', 'Edvard', 'Farid', 'Goran', 'Ilyas', 'Jonah', 'Matteo', 'Nikolai', 'Rafael', 'Tomas', 'Viktor'],
  f: ['Adela', 'Brisa', 'Clara', 'Dunya', 'Elin', 'Farah', 'Greta', 'Ines', 'Leyla', 'Mirela', 'Nadia', 'Petra', 'Sofia', 'Vera'],
};
const LAST = ['Ardent', 'Belcourt', 'Castellan', 'Draven', 'Eskari', 'Falkner', 'Grimaldi', 'Haddar', 'Ivarsen', 'Koval', 'Lindqvist', 'Marek', 'Novak', 'Orsini', 'Petrov', 'Quiroga', 'Rahmani', 'Sorel', 'Tanaka', 'Velasco'];

/** The office holder of a department in a nation: the same person every time. */
export function speakerFor(department: DepartmentId, nation: string): Personality {
  const seed = hashString(`${nation}:${department}`);
  const r = rng(seed);
  const sex: Sex = r() < 0.3 ? 'f' : 'm';
  const [title, role] = ROLES[department];
  return {
    id: `stub:${nation}:${department}`,
    name: `${title} ${pick(r, FIRST[sex])} ${pick(r, LAST)}`.trim(),
    nation,
    role,
    department,
    sex,
    age: (department === 'military' || department === 'headOfState' ? 50 : 38) + Math.floor(r() * 22),
    lookSeed: seed,
    rank: department === 'military' || department === 'interior' ? 4 : 3,
    popularity: 0.3 + r() * 0.5,
  };
}

/** A few extra people so the playground can show variety. */
export function roster(department: DepartmentId, n = 6): Personality[] {
  return Array.from({ length: n }, (_, i) => {
    const p = speakerFor(department, i === 0 ? 'NATION' : `NATION-${i}`);
    return department === 'military' ? { ...p, rank: ([4, 3, 2, 4, 1, 3] as const)[i % 6] } : p;
  });
}
