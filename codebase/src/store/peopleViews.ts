/**
 * PEOPLE VIEWS AND ACTIONS FOR THE SCREENS (pin P-021, P-023; read-only except
 * the three actions at the bottom). Plain words; no identifiers shown to a player.
 */
import { ROLES, ROLE_BY_SLOT, SKILLS, type SlotId, type RoleDef } from '@/config/people';
import { NAME_POOLS } from '@/data/names';
import { personAt, statWords, YEAR_H, type Person, type Stats } from '@/sim/people';
import { holderOf, personById, personNations, slotOf, usePeopleStore, type PersonEvent } from '@/store/peopleStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';

export interface PersonView {
  id: string;
  name: string;
  nation: string;
  nationName: string;
  slot: SlotId;
  /** Office, in words. */
  role: string;
  /** Which desk the UI draws it at. */
  department: RoleDef['department'];
  /** Paper-theatre rank 1..4. */
  rank: 1 | 2 | 3 | 4;
  faction: string;
  sex: 'f' | 'm';
  cultureId: string;
  cultureLabel: string;
  /** Whole years, as of now (or of leaving office / death). */
  age: number;
  /** gameHours of birth. */
  born: number;
  lookSeed: number;
  look: { seed: number; skin: number; hair: string };
  stats: { id: keyof Stats; label: string; value: number; words: string }[];
  skills: { id: string; label: string; says: string }[];
  popularity: { public: number; army: number };
  /** How this person regards the player, -100..100 (the nation's feeling, bent by their loyalty). */
  relationToPlayer: number;
  status: 'in office' | 'died' | 'retired' | 'dismissed' | 'assassinated' | 'removed';
  /** Newest first: what has happened to them. */
  bio: PersonEvent[];
}

/** Popularity a foreign sponsor has bought for this person, fading to nothing at the end of the term. */
export function boostOf(id: string, now: number): number {
  const b = usePeopleStore.getState().boosts[id];
  return b && now < b.until ? b.pop : 0;
}

const STAT_LABELS: Record<keyof Stats, string> = {
  competence: 'Competence', loyalty: 'Loyalty', ambition: 'Ambition', charisma: 'Charisma', corruption: 'Corruption', ruthlessness: 'Ruthlessness', health: 'Health',
};

function relation(p: Person): number {
  const me = playerActor();
  if (!me) return 0;
  const nationFeeling = p.nation === me ? 55 : useDiplomacyStore.getState().opinionOf(p.nation, me);
  const bend = (p.stats.loyalty - 0.5) * 24 * (p.nation === me ? 1 : 0.5) + (p.role.faction === 'opposition' && p.nation === me ? -30 : 0);
  return Math.max(-100, Math.min(100, Math.round(nationFeeling + bend)));
}

export function viewOf(p: Person): PersonView {
  const s = usePeopleStore.getState();
  const now = useSimStore.getState().gameHours;
  const gone = s.gone[p.id];
  const nations = useWorldStore.getState().nations;
  const end = gone ? gone.at : now;
  return {
    id: p.id, name: p.name, nation: p.nation, nationName: nations.get(p.nation)?.name ?? p.nation,
    slot: p.slot, role: p.role.label, department: p.role.department, rank: p.role.rank, faction: p.role.faction,
    sex: p.sex, cultureId: p.culture, cultureLabel: NAME_POOLS[p.culture].label,
    age: Math.max(0, Math.floor((end - p.born) / YEAR_H)), born: p.born,
    lookSeed: p.look.seed, look: p.look,
    stats: (Object.keys(STAT_LABELS) as (keyof Stats)[]).map((id) => ({ id, label: STAT_LABELS[id], value: p.stats[id], words: statWords(id, p.stats[id]) })),
    skills: p.skills.map((id) => ({ id, label: SKILLS[id].label, says: SKILLS[id].says })),
    popularity: { public: Math.min(1, p.popPublic + boostOf(p.id, now)), army: p.popArmy },
    relationToPlayer: relation(p),
    status: gone ? (gone.why === 'died' ? 'died' : gone.why === 'retired' ? 'retired' : gone.why === 'dismissed' ? 'dismissed' : gone.why === 'assassinated' ? 'assassinated' : 'removed') : 'in office',
    bio: s.events.filter((e) => e.personId === p.id || e.successorId === p.id).reverse(),
  };
}

/** Everyone in office in a nation, highest rank first. */
export function personalitiesOf(nation: string): PersonView[] {
  return ROLES.map((r) => viewOf(holderOf(nation, r.slot))).sort((a, b) => b.rank - a.rank || a.role.localeCompare(b.role));
}

/** One person's card, in office or gone. null: no such id. */
export function personality(id: string): PersonView | null {
  const p = personById(id);
  return p ? viewOf(p) : null;
}

/** Who holds an office now (the theatre's "office holder of department X in nation Y"). */
export function officeHolder(nation: string, slot: SlotId): PersonView {
  return viewOf(holderOf(nation, slot));
}
export function departmentHead(nation: string, department: RoleDef['department']): PersonView | null {
  const r = ROLES.find((x) => x.department === department);
  return r ? viewOf(holderOf(nation, r.slot)) : null;
}

/** The succession feed, newest first: appointments, deaths, retirements, dismissals (and later coups, scandals, assassinations). */
export function peopleEvents(opts: { nation?: string; limit?: number } = {}): PersonEvent[] {
  const ev = usePeopleStore.getState().events;
  const out = (opts.nation ? ev.filter((e) => e.nation === opts.nation) : ev).slice().reverse();
  return out.slice(0, opts.limit ?? 50);
}

/** Every nation that has people, for pickers. */
export const nationsWithPeople = (): string[] => personNations();

/* -- actions on our own government ------------------------------------------------------------ */

export interface Candidate { id: string; view: PersonView }

/** Three people who could take an office, as of now. */
export function candidates(nation: string, slot: SlotId): Candidate[] {
  const s = usePeopleStore.getState();
  const rec = slotOf(nation, slot);
  const fam = familyOf(governmentFor(nation));
  const taken = new Set(ROLES.map((r) => holderOf(nation, r.slot).name));
  const out: Candidate[] = [];
  for (let salt = 100 + rec.gen * 7; out.length < 3 && salt < 100 + rec.gen * 7 + 60; salt++) {
    const p = personAt(nation, slot, rec.gen + 1, salt, s.epoch, useSimStore.getState().gameHours, fam);
    if (!taken.has(p.name)) out.push({ id: p.id, view: viewOf(p) });
  }
  return out;
}

/** Remove one of our office holders; the office is filled at once with a new face. Returns plain words. */
export function dismiss(personId: string): { ok: boolean; reason?: string } {
  const me = playerActor();
  const p = personById(personId);
  if (!p || !me || p.nation !== me) return { ok: false, reason: 'Not one of ours' };
  if (holderOf(me, p.slot).id !== p.id) return { ok: false, reason: 'They no longer hold the office' };
  usePeopleStore.getState().vacate(me, p.slot, 'dismissed', useSimStore.getState().gameHours);
  return { ok: true };
}

/** Put a chosen candidate (from candidates()) in an office of ours. */
export function appoint(slot: SlotId, candidateId: string): { ok: boolean; reason?: string } {
  const me = playerActor();
  if (!me) return { ok: false, reason: 'No nation is ours' };
  const c = candidates(me, slot).find((x) => x.id === candidateId);
  if (!c) return { ok: false, reason: 'That person is not available' };
  const salt = Number(candidateId.split('.')[3]);
  usePeopleStore.getState().vacate(me, slot, 'dismissed', useSimStore.getState().gameHours, `${holderOf(me, slot).name} is replaced by ${c.view.name} as ${ROLE_BY_SLOT[slot].label}.`, salt);
  return { ok: true };
}
