/**
 * PEOPLE GENERATION (pin P-021; pure). A person is a function of
 * (world seed, nation, office, generation, salt): nothing is stored for the
 * people nobody has changed, so 14 offices x 200 nations cost no save space and
 * a replay or a reload builds exactly the same faces.
 */
import { PEOPLE, ROLES, ROLE_BY_SLOT, SKILLS, APPEARANCE, cultureOf, type SlotId, type SkillId, type RoleDef } from '@/config/people';
import { NAME_POOLS, type CultureId } from '@/data/names';
import { NAME_SETS, NATION_SETS, type NameSet } from '@/data/nameSets';

export const YEAR_H = 360 * 24;

/** FNV-1a over the parts, then a finalising mix. Stable across runs and platforms. */
export function h32(...parts: (string | number)[]): number {
  let h = 2166136261 ^ PEOPLE.seed;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}
/** 0..1, deterministic. */
export const unit = (...parts: (string | number)[]) => h32(...parts) / 4294967296;

export interface Look { seed: number; skin: number; hair: string }

export interface Stats {
  competence: number; loyalty: number; ambition: number; charisma: number; corruption: number; ruthlessness: number; health: number;
}

export interface Person {
  id: string;
  nation: string;
  slot: SlotId;
  gen: number;
  salt: number;
  name: string;
  given: string;
  family: string;
  sex: 'f' | 'm';
  culture: CultureId;
  /** gameHours of birth (negative before the campaign began). */
  born: number;
  look: Look;
  stats: Stats;
  skills: SkillId[];
  popPublic: number;
  popArmy: number;
  role: RoleDef;
}

export const personId = (nation: string, slot: SlotId, gen: number, salt: number) => `${nation}.${slot}.${gen}.${salt}`;
/** The same person in another office (a general who seizes power): same face, name and stats; id carries both. */
export function promoted(p: Person, slot: SlotId): Person {
  const base = p.id.split('>')[0];
  return { ...p, id: `${base}>${slot}`, slot, role: ROLE_BY_SLOT[slot] };
}

export function parseId(id: string): { nation: string; slot: SlotId; gen: number; salt: number } | null {
  const [nation, slot, gen, salt] = id.split('>')[0].split('.');
  if (!nation || !(slot in ROLE_BY_SLOT)) return null;
  const g = Number(gen), s = Number(salt);
  return Number.isFinite(g) && Number.isFinite(s) ? { nation, slot: slot as SlotId, gen: g, salt: s } : null;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const pick = <T,>(arr: readonly T[], u: number): T => arr[Math.min(arr.length - 1, Math.floor(u * arr.length))];

/** Slavic family names are given masculine; a woman's takes the feminine ending. */
function feminine(f: string): string {
  if (/(ov|ev|in|yn)$/.test(f)) return f + 'a';
  if (/ski$/.test(f)) return f.replace(/ski$/, 'ska');
  if (/cki$/.test(f)) return f.replace(/cki$/, 'cka');
  return f;
}

export function nameOf(culture: CultureId, sex: 'f' | 'm', key: string, nation?: string): { name: string; given: string; family: string } {
  // a nation's own sets first; one set per person, so given and family name belong together
  const sets = nation ? NATION_SETS[nation] : undefined;
  const pool: NameSet = sets ? NAME_SETS[pick(sets, unit(key, 'set'))] : NAME_POOLS[culture];
  const given = pick(sex === 'f' ? pool.female : pool.male, unit(key, 'g'));
  let family = pick(pool.family, unit(key, 'f'));
  if (pool.slavic && sex === 'f') family = feminine(family);
  if (pool.ova && sex === 'f') family = family.endsWith('y') ? `${family.slice(0, -1)}a` : `${family}ova`;
  if (pool.patronym) {
    const father = pick(pool.male, unit(key, 'p'));
    const link = sex === 'f' ? pool.patronym.female : pool.patronym.male;
    return { given, family, name: `${given} ${link} ${father} ${family}` };
  }
  // given-name-first traditions often carry a second given name: it widens the pool (20 x 20 x 25 becomes 20 x 20 x 25 x 20 for about half of people) without a new word
  if (pool.order === 'GF' && unit(key, 'g2') < 0.5) {
    const second = pick(sex === 'f' ? pool.female : pool.male, unit(key, 'g2n'));
    if (second !== given) return { given, family, name: `${given} ${second} ${family}` };
  }
  return { given, family, name: pool.order === 'FG' ? `${family} ${given}` : `${given} ${family}` };
}

/** Everything about a person that does not need a name (cheap: used by the monthly death pass). */
export function vitalsOf(nation: string, slot: SlotId, gen: number, salt: number, epoch: number, since: number) {
  const role = ROLE_BY_SLOT[slot];
  const key = personId(nation, slot, gen, salt);
  const [a0, a1] = gen === 0 ? PEOPLE.startAge[role.cls] : PEOPLE.appointAge;
  const age0 = a0 + unit(key, 'age') * (a1 - a0);
  const born = (gen === 0 ? epoch : since) - age0 * YEAR_H;
  const health = clamp01(0.3 + 0.7 * unit(key, 'health') ** 0.8);
  return { key, born, health, role };
}

export function femaleShare(culture: CultureId, cls: RoleDef['cls'], family?: string): number {
  return Math.min(0.6, PEOPLE.femaleShare[cls] * PEOPLE.cultureFemale[culture] * (family ? PEOPLE.regimeFemale[family] ?? 1 : 1));
}

export function personAt(nation: string, slot: SlotId, gen: number, salt: number, epoch: number, since: number, family?: string): Person {
  const v = vitalsOf(nation, slot, gen, salt, epoch, since);
  const culture = cultureOf(nation);
  const role = v.role;
  const k = v.key;
  const sex: 'f' | 'm' = unit(k, 'sex') < femaleShare(culture, role.cls, gen === 0 ? undefined : family) ? 'f' : 'm';
  const n = nameOf(culture, sex, k, nation);
  const sh = (t: string, lo = 0.2, hi = 0.95) => lo + (hi - lo) * unit(k, t);
  const stats: Stats = {
    competence: sh('competence', role.cls === 'general' ? 0.2 + 0.1 * (role.rank - 1) : 0.2), loyalty: sh('loyalty'), ambition: sh('ambition', 0.1, 1), charisma: sh('charisma'),
    corruption: sh('corruption', 0.05, 0.9), ruthlessness: sh('ruthless', 0.05, 0.95), health: v.health,
  };
  const pool = role.skills;
  const s1 = pick(pool, unit(k, 's1'));
  const second = pick(pool, unit(k, 's2'));
  const skills: SkillId[] = unit(k, 's2on') < 0.45 && second !== s1 && !(opposed(s1, second)) ? [s1, second] : [s1];
  const app = APPEARANCE[culture];
  const [lo, hi] = app.skin;
  const hairKeys = Object.keys(app.hair);
  const total = hairKeys.reduce((t, h) => t + app.hair[h], 0);
  let r = unit(k, 'hair') * total;
  let hair = hairKeys[0];
  for (const h of hairKeys) { if ((r -= app.hair[h]) < 0) { hair = h; break; } }
  const army = role.faction === 'military' ? 0.15 : 0;
  return {
    id: k, nation, slot, gen, salt, ...n, sex, culture, born: v.born,
    look: { seed: h32(k, 'look'), skin: lo + (hi - lo) * unit(k, 'skin'), hair },
    stats, skills,
    popPublic: clamp01(0.2 + 0.35 * stats.charisma + 0.2 * stats.competence - 0.12 * stats.corruption + 0.25 * unit(k, 'pp')),
    popArmy: clamp01(0.2 + army + 0.25 * stats.competence + 0.2 * stats.ruthlessness + 0.25 * unit(k, 'pa')),
    role,
  };
}
const opposed = (a: SkillId, b: SkillId) => (a === 'hawk' && b === 'dove') || (a === 'dove' && b === 'hawk');

/** Annual chance of dying naturally at this age and health. */
export function annualDeath(ageYears: number, health: number): number {
  const t = PEOPLE.deathByAge;
  let base = t[t.length - 1][1];
  if (ageYears <= t[0][0]) base = t[0][1];
  else for (let i = 1; i < t.length; i++) {
    if (ageYears <= t[i][0]) {
      const [a0, p0] = t[i - 1], [a1, p1] = t[i];
      base = p0 + ((p1 - p0) * (ageYears - a0)) / (a1 - a0);
      break;
    }
  }
  const f = PEOPLE.healthLow + (PEOPLE.healthHigh - PEOPLE.healthLow) * health;
  return Math.min(0.95, base * f + PEOPLE.accidentPerYear);
}
/** The same, per month. */
export const monthlyDeath = (ageYears: number, health: number) => 1 - Math.pow(1 - annualDeath(ageYears, health), 1 / 12);

export const SLOT_ORDER: SlotId[] = ROLES.map((r) => r.slot);

/** Plain words for a 0..1 stat. */
export function statWords(id: keyof Stats, v: number): string {
  const band = v < 0.3 ? 0 : v < 0.55 ? 1 : v < 0.8 ? 2 : 3;
  const W: Record<keyof Stats, string[]> = {
    competence: ['out of their depth', 'adequate', 'capable', 'brilliant'],
    loyalty: ['cannot be trusted', 'conditional', 'dependable', 'devoted'],
    ambition: ['content', 'some drive', 'ambitious', 'hungry for power'],
    charisma: ['dull in public', 'steady', 'persuasive', 'magnetic'],
    corruption: ['clean', 'a little compromised', 'on the take', 'thoroughly corrupt'],
    ruthlessness: ['gentle', 'firm', 'hard', 'merciless'],
    health: ['frail', 'delicate', 'sound', 'robust'],
  };
  return W[id][band];
}
export { SKILLS };
