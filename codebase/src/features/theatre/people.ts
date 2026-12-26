/** The sim's people, dressed for the theatre. Reads store/peopleViews only. */
import { officeHolder, type PersonView } from '@/store/peopleViews';
import { cultureOfNation, type CultureId } from './faces/cultures';
import type { DepartmentId, Personality } from './types';

/** The sim's naming cultures → the face cultures each may look like (first is
 *  the fallback; the nation picks among them). */
const FACES: Record<string, CultureId[]> = {
  ANGLO: ['northAmerican', 'westEuropean'], ROMANCE: ['southEuropean', 'latinAmerican', 'westEuropean'],
  GERMANIC: ['westEuropean', 'northEuropean'], SLAVIC: ['slavic'], ARABIC: ['arab'], TURKIC_PERSIAN: ['persianTurkic'],
  SOUTH_ASIAN: ['southAsian'], SINITIC: ['eastAsian', 'southeastAsian'], JAPANESE: ['eastAsian'],
  AFRICAN: ['westAfrican', 'eastAfrican'], SEASIAN: ['southeastAsian'],
};
const DESK: Record<PersonView['department'], DepartmentId> = {
  state: 'headOfState', defence: 'diplomacy', foreign: 'diplomacy', finance: 'finance', interior: 'interior',
  intel: 'intelligence', army: 'military', opposition: 'opposition', party: 'public',
};

/** A minister of defence is drawn in a suit like the one for abroad; the letter is still from their own ministry. */
const OFFICE: Partial<Record<PersonView['department'], string>> = { defence: 'Ministry of Defence', party: 'The Party' };

export function asPersonality(v: PersonView): Personality {
  const allowed = FACES[v.cultureId];
  const home = cultureOfNation(v.nation);
  return {
    id: v.id,
    name: v.name,
    nation: v.nation,
    role: v.role,
    department: DESK[v.department],
    ...(OFFICE[v.department] ? { office: OFFICE[v.department] } : {}),
    age: v.age,
    sex: v.sex,
    cultureId: !allowed || allowed.includes(home) ? home : allowed[0],
    lookSeed: v.lookSeed,
    tone: v.look.skin,
    hairTone: v.look.hair,
    rank: v.rank,
    popularity: v.popularity.public,
  };
}

const SLOT: Record<DepartmentId, Parameters<typeof officeHolder>[1]> = {
  military: 'chief', diplomacy: 'foreign', intelligence: 'intel', finance: 'finance', public: 'partyBoss',
  headOfState: 'head', interior: 'interior', opposition: 'opp1', foreignAgent: 'spyChief',
};

/** The office holder of a department in a nation. */
export const speakerFor = (department: DepartmentId, nation: string): Personality => asPersonality(officeHolder(nation, SLOT[department]));
