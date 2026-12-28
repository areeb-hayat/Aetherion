/**
 * ============================================================================
 *  AETHERION — RESEARCH  (P-041)
 * ============================================================================
 *  Every nation earns research points (economy + universities and the like,
 *  sim/buildingChannel research), works on one tech at a time, and unlocks the
 *  buildings and units the tree names (config/research). The player chooses;
 *  an AI takes the cheapest for its use to it (usefulness). Weekly, persisted
 *  ('aetherion-research' v1).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AI_RESEARCH, TECHS, RESEARCH, PERK_FLOOR, type Tech, type Perk } from '@/config/research';
import { MISSILES, PLANTS, STUDIED_AT, STUDY, STUDY_PACE, type PlantKind } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { modelByCode } from '@/config/models';
import { MISSILE_FORCES, UNIT_TYPES } from '@/config/units';
import { countsOf, rivalsOf } from '@/sim/orbat';
import { perks } from '@/sim/buildings';
import { effectsOf } from '@/sim/buildingChannel';
import { nationLedger } from '@/sim/nationLedger';
import { forcesOf } from '@/sim/military';
import { isSovereign } from '@/sim/sovereignty';
import { deferredStorage } from '@/lib/deferredStorage';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import { TECH } from '@/config/dealsDictionary';
import { dealsNow, partnersOn } from '@/store/dealState';
import { techNotYet } from '@/store/age';

interface State {
  done: Record<string, string[]>;
  /** Tech under way per nation, and points put into it. */
  current: Record<string, { id: string; points: number }>;
  /** The last week counted: ours, and the others'. */
  counted: [number, number];
  reset: () => void;
}

export const useResearchStore = create<State>()(
  persist(
    (set) => ({ done: {}, current: {}, counted: [-1, -1], reset: () => set({ done: {}, current: {}, counted: [-1, -1] }) }),
    { name: 'aetherion-research', version: 1, storage: deferredStorage<Partial<State>>(), partialize: (s) => ({ done: s.done, current: s.current, counted: s.counted }) },
  ),
);

const techById = new Map(TECHS.map((t) => [t.id, t]));
/** What its forces' generation says it knew before the campaign began. */
export const knewAtStart = (nation: string, id: string): boolean => { const g = techById.get(id)?.gen; return g !== undefined && forcesOf(nation, 0).generation >= g; };
export const knows = (nation: string, id: string): boolean => (useResearchStore.getState().done[nation] ?? []).includes(id) || knewAtStart(nation, id);

/** What the techs a nation knows save on `what`, as a multiplier on the price or time (1 = nothing saved; never below half). */
export function perkOf(nation: string, what: Perk): number {
  let cut = 0;
  for (const id of useResearchStore.getState().done[nation] ?? []) cut += techById.get(id)?.perk?.[what] ?? 0;
  // how fast and how dear building is goes with the length of the campaign
  return Math.max(PERK_FLOOR, 1 - cut);
}
perks.of = perkOf;

/** Research points a year: the economy's (a rich state out-researches a poor one, less than in proportion) plus what its buildings add. */
export function researchRate(nation: string): number {
  const gdp = nationLedger(nation)?.gdp ?? 0;
  return Math.max(RESEARCH.floor, RESEARCH.base * Math.pow(gdp / 1e12, RESEARCH.exponent)) + effectsOf(nation).research;
}

export interface TechView {
  id: string; name: string; branch: Tech['branch']; says: string;
  year: number; cost: number; needs: string[]; unlocks: string[];
  state: 'known' | 'researching' | 'available' | 'locked';
  /** 0..1 on the one under way. */
  progress: number;
  /** The kind of factory that works it out; absent = the country's own research. */
  at?: PlantKind;
  /** Turns in one factory. */
  turns?: number;
  /** Plain reason it is locked, and years left at today's rate for an available or current one. */
  why?: string;
  years?: number;
}

export function techTree(nation: string, t = useSimStore.getState().gameHours): TechView[] {
  const s = useResearchStore.getState();
  const rate = researchRate(nation);
  const cur = s.current[nation];
  return TECHS.map((x): TechView => {
    const at = STUDIED_AT[x.id], base = { id: x.id, name: x.name, branch: x.branch, says: x.says, year: x.year, cost: x.cost, needs: x.needs, unlocks: x.unlocks, progress: 0, ...(at ? { at, turns: turnsToStudy(nation, x) } : {}) };
    if (knows(nation, x.id)) return { ...base, state: 'known', progress: 1 };
    if (cur?.id === x.id) return { ...base, state: 'researching', progress: cur.points / x.cost, years: Math.max(0, (x.cost - cur.points) / rate) };
    const why = lockedBecause(nation, x, t);
    if (at && !why) { const f = inFactory.of(nation, x.id); return { ...base, state: f.at ? 'researching' : 'available', progress: f.done }; }
    return why ? { ...base, state: 'locked', why } : { ...base, state: 'available', years: x.cost / rate };
  });
}

/** Turns one factory needs to work a design out. */
export const studyTurns = (x: Tech): number => Math.max(STUDY.least, Math.round(Math.sqrt(x.cost) * STUDY.turns));
/** What a turn of a country's own work on it takes of what it takes in, and how much of a usual turn's work that is (config/armsDictionary STUDY_PACE). */
export function studyPace(nation: string, x: Tech): { pace: number; money: number } {
  const full = (x.cost * STUDY.point) / studyTurns(x), share = Math.max(1, (STUDY_PACE.share * (nationLedger(nation)?.revenue.total ?? 0)) / 52);
  const pace = 1 / Math.max(STUDY_PACE.quick, Math.min(STUDY_PACE.slow, Math.pow(full / share, STUDY_PACE.bend)));
  return { pace, money: Math.min(full * pace, share) };
}
/** Turns one factory of this country needs from the start. */
export const turnsToStudy = (nation: string, x: Tech): number => Math.max(1, Math.ceil(studyTurns(x) / studyPace(nation, x).pace - 1e-6));
/** What the right to use somebody else's work costs: a share of doing it oneself. */
export const licencePrice = (x: Tech): number => (STUDIED_AT[x.id] ? x.cost * STUDY.point * STUDY.licence : x.cost * TECH.point * TECH.licence);
/** How far a nation's factories are with a design, and in which province one is at it (store/plants fills it in). */
export const inFactory: { of: (nation: string, id: string) => { done: number; at: string | null } } = { of: () => ({ done: 0, at: null }) };
const factoryName = (k: PlantKind) => BUILDING_BY_CODE.get(PLANTS[k].code)!.name.toLowerCase();
/** It is known from now on, to every factory and builder of the nation. */
export function learn(nation: string, id: string): void {
  const x = techById.get(id), s = useResearchStore.getState();
  if (!x || knows(nation, id)) return;
  const current = { ...s.current }; if (current[nation]?.id === id) delete current[nation];
  useResearchStore.setState({ done: { ...s.done, [nation]: [...(s.done[nation] ?? []), id] }, current });
}
/** Why a nation cannot start on a design today: it knows it, somebody must find something else out first, or it is too early. Null: it can. */
export const cannotStudy = (nation: string, id: string): string | null => { const x = techById.get(id); return !x ? 'Nobody knows how' : knows(nation, id) ? 'We know it already' : lockedBecause(nation, x, useSimStore.getState().gameHours); };

function lockedBecause(nation: string, x: Tech, t: number): string | null {
  const wait = techNotYet(x.year, t);
  if (wait) return wait;
  const missing = x.needs.filter((n) => !knows(nation, n)).map((n) => techById.get(n)!.name);
  return missing.length ? `Needs ${missing.join(' and ')}` : null;
}

export function startResearch(id: string, nation?: string): { ok: boolean; reason?: string } {
  const who = nation ?? playerActor() ?? '';
  const x = techById.get(id);
  if (!x) return { ok: false, reason: 'Unknown technology' };
  if (knows(who, id)) return { ok: false, reason: 'Already known' };
  const why = lockedBecause(who, x, useSimStore.getState().gameHours);
  if (why) return { ok: false, reason: why };
  if (STUDIED_AT[id]) return { ok: false, reason: `Worked out in ${/^[aeiou]/.test(factoryName(STUDIED_AT[id])) ? 'an' : 'a'} ${factoryName(STUDIED_AT[id])}` };
  const cur = useResearchStore.getState().current[who];
  if (cur?.id === id) return { ok: false, reason: 'Already under way' };
  // Switching keeps half the points already spent: a project shelved is not wholly lost.
  useResearchStore.setState((s) => ({ current: { ...s.current, [who]: { id, points: cur ? Math.floor(cur.points / 2) : 0 } } }));
  return { ok: true };
}

/** The dearest technology `from` knows that `to` does not and could start on today: what a spy would copy. */
export function worthStealing(to: string, from: string, t = useSimStore.getState().gameHours): Tech | null {
  const can = TECHS.filter((x) => knows(from, x.id) && !knows(to, x.id) && !lockedBecause(to, x, t) && !dealsNow().learning.some((l) => l.nation === to && l.what === x.id));
  return can.sort((a, b) => b.cost - a.cost || (a.id < b.id ? -1 : 1))[0] ?? null;
}

/** What a technology is worth to an AI nation (A6): arms in a war or beside a rival, but only what its forces could field; the rest in peace. */
export function usefulness(n: string): (x: Tech) => number {
  const A = AI_RESEARCH, c = countsOf(n), rockets = !!MISSILE_FORCES[n], d = useDiplomacyStore.getState();
  const war = Object.values(d.wars).some((w) => w.attacker === n || w.defender === n), arms = war ? A.war : rivalsOf(n).length ? A.rival : 1;
  const fits = (code: string) => { const m = modelByCode.get(code); return !m || (UNIT_TYPES[m.type].domain === 'naval' ? (m.type === 'SUBMARINE' ? c.subs : m.type === 'CARRIER' ? c.carriers : c.surface) > 0 : UNIT_TYPES[m.type].domain === 'air' ? c.aircraft > 0 : UNIT_TYPES[m.type].domain !== 'missile' || rockets); };
  const missiles = new Set(Object.values(MISSILES).map((m) => m.tech));
  return (x) => (x.branch !== 'Arms' && x.branch !== 'Security' ? (war ? A.civilWar : A.civilPeace) : arms * (x.branch === 'Arms' && ((x.unlocks.length > 0 && !x.unlocks.some(fits)) || (missiles.has(x.id) && !rockets) || (x.id === 'navalReactors' && !c.subs)) ? A.useless : 1));
}

/** Every week each sovereign nation adds a week of research; a finished tech opens its buildings and units. Ours on the day the turn ends, the others' in the middle of
 *  the week, when the world has less to do. Which week was last counted is saved, so that loading a game never gives a week for nothing. */
export function tickResearch(t: number): void {
  const week = Math.floor(t / (24 * 7)), half = Math.floor((t + 4 * 24) / (24 * 7));
  const me = playerActor();
  const s = useResearchStore.getState(), ours = week !== s.counted[0], theirs = half !== s.counted[1];
  if (!ours && !theirs) return;
  const done = { ...s.done };
  const current = { ...s.current };
  for (const n of useWorldStore.getState().nations.keys()) {
    if (!(n === me ? ours : theirs) || !isSovereign(n)) continue;
    let cur = current[n];
    if (!cur && n !== me) {
      const can = TECHS.filter((x) => !STUDIED_AT[x.id] && !(done[n] ?? []).includes(x.id) && !knewAtStart(n, x.id) && !techNotYet(x.year, t) && x.needs.every((k) => (done[n] ?? []).includes(k) || knewAtStart(n, k)));
      const use = can.length > 1 ? usefulness(n) : () => 1, next = can.sort((a, b) => a.cost / use(a) - b.cost / use(b) || (a.id < b.id ? -1 : 1))[0];
      if (next) cur = { id: next.id, points: 0 };
    }
    if (!cur) continue;
    const x = techById.get(cur.id)!;
    // a joint programme (S7c): each partner works on the same thing, and what one finds the other has
    const points = cur.points + (researchRate(n) + partnersOn(n, cur.id).reduce((t, p) => t + (s.current[p]?.id === cur.id ? TECH.joint * researchRate(p) : 0), 0)) / 52;
    if (points >= x.cost) {
      done[n] = [...(done[n] ?? []), x.id];
      delete current[n];
      if (n === me) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'ECONOMIC', kind: 'works', severity: 'INFO', headline: `Research complete: ${x.name}`, detail: `${x.says}${opened(x) ? ` It opens: ${opened(x)}.` : ''}` });
    } else current[n] = { id: cur.id, points };
  }
  useResearchStore.setState({ done, current, counted: [week, half] });
}
/** What it opens, by name. */
const opened = (x: Tech): string => x.unlocks.map((c) => BUILDING_BY_CODE.get(c)?.name ?? modelByCode.get(c)?.name).filter(Boolean).join(', ');

export function researchSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`research self-check failed: ${w}`); };
  const ids = new Set(TECHS.map((x) => x.id));
  for (const x of TECHS) {
    ok(x.needs.every((n) => ids.has(n) && n !== x.id), `${x.id} needs only techs that exist`);
    ok(x.needs.every((n) => techById.get(n)!.year <= x.year), `${x.id} is not older than what it needs`);
  }
  // No cycle: repeatedly learn what can be learned; everything must be reached.
  const known = new Set<string>();
  for (let i = 0; i < TECHS.length; i++) for (const x of TECHS) if (x.needs.every((n) => known.has(n))) known.add(x.id);
  ok(known.size === TECHS.length, 'the tree has no cycle');
  return true;
}
