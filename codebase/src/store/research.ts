/**
 * ============================================================================
 *  AETHERION — RESEARCH  (P-041)
 * ============================================================================
 *  First the base technologies, then the design, then the factory makes it (docs/SPEC_DOMINATION.md 10.1). A country works on as many projects as it likes: weapons in their factories
 *  (store/plants), infantry in the military academy, the rest in its universities; beyond what these carry (config/research PLACES) all of them go slower. A project takes a name to begin (NAME), then money and
 *  goods every turn, and waits without losing anything when they are missing. An AI takes the cheapest for its use to it (usefulness). Weekly, persisted ('aetherion-research').
 */
import { peoples } from '@/sim/peoples';
import { isNuclearTech, NUCLEAR_TECHS } from '@/config/nuclear';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AI_RESEARCH, ARMS_BRANCH, COMPUTING, FOR_WAR, LAB, NAME, PACE, PLACES, PROJECTS, SPOILS, TECHS, RESEARCH, PERK_FLOOR, type Demand, type Lived, type Tech, type Perk } from '@/config/research';
import { STOCKS, type Bag, type StockId } from '@/config/stockpiles';
import { DESIGNS, MISSILES, PLANTS, STUDIED_AT, STUDY, STUDY_PACE, type PlantKind } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { modelByCode } from '@/config/models';
import { MISSILE_FORCES, UNIT_TYPES } from '@/config/units';
import { countsOf, rivalsOf } from '@/sim/orbat';
import { perks } from '@/sim/buildings';
import { effectsOf } from '@/sim/buildingChannel';
import { nationLedger } from '@/sim/nationLedger';
import { forcesOf } from '@/sim/military';
import { isSovereign } from '@/sim/sovereignty';
import { leansTo } from '@/sim/aiLeans';
import { nationStatsMap } from '@/features/menu/nationStats';
import { gainPrestige, prestigeOf, spendPrestige } from '@/store/prestige';
import { deferredStorage } from '@/lib/deferredStorage';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import { TECH } from '@/config/dealsDictionary';
import { dealsNow, partnersOn } from '@/store/dealState';

export interface Going { id: string; points: number; /** What it waits for this turn. */ waits?: string }
/** Something of ours that others got hold of, or what we took from them. */
export interface Leak { id: string; who: string; at: number; /** Taken from us. */ ours: boolean; share: number }
interface State {
  done: Record<string, string[]>;
  /** Projects under way per nation outside the factories, and points put into each. */
  current: Record<string, readonly Going[]>;
  /** Work done on projects that are not going on now: laid aside, stolen, or learnt from what was captured. */
  kept: Record<string, Record<string, number>>;
  leaks: Leak[];
  /** The last week counted: ours, and the others'. */
  counted: [number, number];
  reset: () => void;
}

export const useResearchStore = create<State>()(
  persist(
    (set) => ({ done: {}, current: {}, kept: {}, leaks: [], counted: [-1, -1], reset: () => set({ done: {}, current: {}, kept: {}, leaks: [], counted: [-1, -1] }) }),
    { name: 'aetherion-research', version: 2, storage: deferredStorage<Partial<State>>(), migrate: () => ({}), partialize: (s) => ({ done: s.done, current: s.current, kept: s.kept, leaks: s.leaks, counted: s.counted }) },
  ),
);

const techById = new Map(TECHS.map((t) => [t.id, t]));
/** Weapons of this kind stood in its forces before the campaign began, made there or bought. */
export const fieldedAtStart = (nation: string, id: string): boolean => { const x = techById.get(id), g = x?.gen; if (x?.start) return x.start.includes(nation); return g !== undefined && forcesOf(nation, 0).generation >= g; };
let start: { of: unknown; by: Map<string, ReadonlySet<string>> } = { of: null, by: new Map() };
/** What a country knew before the campaign began: the things only a few make by name, the plain ones by its economy, and a design where its forces are new enough and it knows all that goes into it. */
function startOf(nation: string): ReadonlySet<string> {
  const stats = nationStatsMap(); if (start.of !== stats) start = { of: stats, by: new Map() };
  let out = start.by.get(nation) as Set<string> | undefined; if (out) return out;
  const gdp = (stats.get(nation)?.gdp ?? 0) / 1e9, g = forcesOf(nation, 0).generation, seen = new Set<string>(), got = (out = new Set<string>());
  const has = (id: string): boolean => {
    if (seen.has(id)) return got.has(id); seen.add(id); const x = techById.get(id)!;
    if (x.start ? x.start.includes(nation) : x.also?.includes(nation) || (((x.gen !== undefined && g >= x.gen) || (x.economy !== undefined && gdp >= x.economy)) && x.needs.every(has))) got.add(id);
    return got.has(id);
  };
  for (const x of TECHS) has(x.id);
  if (stats.size) start.by.set(nation, got); return got;
}
export const knewAtStart = (nation: string, id: string): boolean => startOf(nation).has(id);
export const knows = (nation: string, id: string): boolean => (useResearchStore.getState().done[nation] ?? []).includes(id) || knewAtStart(nation, id);

/** It may put up this building: it needs no research, the country knows how, or it is the factory for something it builds under licence. */
export const mayRaise = (nation: string, code: string, tech?: string): boolean => !tech || knows(nation, tech) || (dealsNow().designs[nation] ?? []).some((d) => DESIGNS[d] && PLANTS[DESIGNS[d].kind].code === code);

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

const NO_GOING: readonly Going[] = [];
/** What a country works on outside its factories. */
export const underWay = (nation: string): readonly Going[] => useResearchStore.getState().current[nation] ?? NO_GOING;
export const goingOn = (nation: string, id: string): Going | undefined => underWay(nation).find((p) => p.id === id);
/** What the rest of the game tells about a country (store/researchGround fills it in): buildings that work, the level of its best factory of a kind, what its units have lived through, its stores. */
export const ground: { built: (n: string, code: string) => number; plant: (n: string, kind: PlantKind) => number; lived: (n: string, l: Lived) => number; short: (n: string, b: Bag) => StockId | null; take: (n: string, b: Bag) => void; factories: (n: string) => string[]; /** What it takes in a turn; and money paid out, or refused. */ income: (n: string) => number; pay: (n: string, money: number) => boolean; add: (n: string, id: string, share: number, most: number) => void } =
  { built: () => 0, plant: () => 0, lived: () => 0, short: () => null, take: () => {}, factories: () => [], income: () => 0, pay: () => true, add: () => {} };

/** Turns a project takes in a middling country, by its size. */
export const baseTurns = (x: Tech): number => { const [a, b] = PACE.turns, [lo, hi] = PACE.cost, k = Math.log(x.cost / lo) / Math.log(hi / lo); return Math.round(a + (b - a) * Math.max(0, Math.min(1, k))); };
/** How quick its science is, against a middling country's. */
export const sciencePace = (nation: string): number => Math.max(PACE.slow, Math.min(PACE.quick, Math.pow(researchRate(nation) / PACE.usual, PACE.bend)));
/** Turns a project of the universities or the academy takes here from the start. */
export const labTurns = (nation: string, x: Tech): number => Math.max(1, Math.round(baseTurns(x) / sciencePace(nation)));
/** Projects its universities carry at full speed, how many it has, with how many universities they carry one more, and the speed all of them go at now (and with `more` begun). */
export function placesOf(nation: string, more = 0): { all: number; used: number; next: number; has: number; pace: number } {
  const has = ground.built(nation, 'CIV-02') + ground.built(nation, 'NXT-12'), steps = Math.floor(has / PLACES.each), all = PLACES.least + steps, used = underWay(nation).length + ground.factories(nation).length;
  return { all, used, next: (steps + 1) * PLACES.each, has, pace: Math.min(1, all / Math.max(1, used + more)) };
}
/** Money a turn for a project in the universities. */
export const labMoney = (nation: string, x: Tech): number => Math.min((x.cost * LAB.point) / labTurns(nation, x), ground.income(nation) * LAB.share);
/** What the coming turn asks of us for all of it. */
export const labBill = (nation: string): number => underWay(nation).reduce((n, p) => n + labMoney(nation, techById.get(p.id)!) * placesOf(nation).pace, 0);
/** Prestige it takes to begin: a country that tries for something great is watched. */
export const nameFor = (x: Tech): number => { const [lo, hi] = PACE.cost, k = Math.max(0, Math.min(1, Math.log(x.cost / lo) / Math.log(hi / lo))); return Math.round(NAME.cost[0] + (NAME.cost[1] - NAME.cost[0]) * k); };
/** Those who know it, besides us. */
const knowers = (nation: string, id: string): number => { let n = 0; for (const k of useWorldStore.getState().nations.keys()) if (k !== nation && isSovereign(k) && knows(k, id)) n++; return n; };
/** Prestige it brings back to be among the first of the world with something great; 0: too small, or too many know it. */
export const fameFor = (nation: string, x: Tech): number => (x.cost >= NAME.great && knowers(nation, x.id) < NAME.first ? nameFor(x) * NAME.back : 0);
/** Our name is put to it: taken once, when nothing has been done on it yet. Why not, or null. */
export function putName(nation: string, id: string, begun: boolean): string | null {
  const x = techById.get(id); if (!x || begun || nation !== playerActor()) return null; const n = nameFor(x);
  if (prestigeOf() < n) return `It takes ${n} prestige to begin, and we have ${Math.floor(prestigeOf())}`;
  spendPrestige(n, `Began work on ${x.name.toLowerCase()}`); return null;
}
/** It is found out: whoever is among the first is spoken of. */
const spokenOf = (nation: string, x: Tech, fame: number): string => { if (nation !== playerActor() || fame <= 0) return ''; gainPrestige(fame, `Among the first with ${x.name.toLowerCase()}`); return ` Few in the world can do this: +${fame} prestige.`; };
export const foundOut = (nation: string, id: string): string => { const x = techById.get(id)!; return spokenOf(nation, x, fameFor(nation, x)); };

/** Computing: what the data centres make a turn, and what takes it. */
export function computingOf(nation: string): { made: number; used: number; by: { says: string; n: number }[] } {
  const by = [...[...underWay(nation).map((p) => p.id), ...ground.factories(nation)].map((id) => ({ says: techById.get(id)?.name ?? id, n: PROJECTS[id]?.thinks ?? 0 })), { says: 'Satellite ground stations', n: ground.built(nation, COMPUTING.ground.code) * COMPUTING.ground.takes }].filter((x) => x.n > 0);
  return { made: ground.built(nation, COMPUTING.code) * COMPUTING.each + makesComputing.of(nation), used: by.reduce((t, x) => t + x.n, 0), by };
}
/** Computing from elsewhere: a great work on the Moon (store/projects). */
export const makesComputing: { of: (nation: string) => number } = { of: () => 0 };

export interface Asked { says: string; have: number; need: number; ok: boolean; /** What to build for it. */ code?: string; lived?: Lived; plant?: PlantKind }
const LIVED: Record<Lived, string> = { tanks: 'battles or exercises with tanks', foot: 'battles or exercises with infantry', air: 'fights or exercises in the air', sea: 'fights or exercises at sea' };
const many = (n: number, name: string): string => (n === 1 ? `${/^[aeiou]/i.test(name) && !/^uni/i.test(name) ? 'An' : 'A'} ${name.toLowerCase()}` : `${n} ${name.toLowerCase().replace(/y$/, 'ie').replace(/(s|x|ch)$/, '$1e')}s`);
function askedOne(nation: string, id: string, d: Demand): Asked {
  if (d.built) { const have = d.built.reduce((k, c) => k + ground.built(nation, c), 0), name = BUILDING_BY_CODE.get(d.built[0])?.name ?? ''; return { says: d.built.length > 2 ? many(d.n, 'arms factory') : many(d.n, name), have, need: d.n, ok: have >= d.n, code: d.built[0] }; }
  if (d.lived) { const have = ground.lived(nation, d.lived); return { says: `${d.n} ${LIVED[d.lived]}`, have, need: d.n, ok: have >= d.n, lived: d.lived }; }
  const kind = STUDIED_AT[id]!, have = ground.plant(nation, kind), name = factoryName(kind); return { says: `${/^[aeiou]/.test(name) ? 'An' : 'A'} ${name} at level ${d.n}`, have, need: d.n, ok: have >= d.n, plant: kind, code: PLANTS[kind].code };
}
/** What a project asks for before it can begin, each with what we have of it. */
export const askedOf = (nation: string, id: string): Asked[] => (PROJECTS[id]?.demands ?? []).map((d) => askedOne(nation, id, d));
/** What it takes from the stores each turn it runs in the universities or the academy. */
export const usesOf = (id: string): Bag => (PROJECTS[id]?.uses ?? {}) as Bag;

export interface TechView {
  id: string; name: string; branch: Tech['branch']; says: string;
  cost: number; needs: string[]; unlocks: string[];
  state: 'known' | 'researching' | 'available' | 'locked';
  /** 0..1 on the one under way. */
  progress: number;
  /** The kind of factory that works it out; absent: the universities or the academy. */
  at?: PlantKind;
  /** Turns from the start, and turns still to go. */
  turns: number; left: number;
  /** Plain reason it cannot begin. */
  why?: string;
  /** What it waits for this turn. */
  waits?: string;
  /** Designs and further steps that need it. */
  leads: string[];
}
const LEADS = new Map(TECHS.map((x) => [x.id, TECHS.filter((y) => y.needs.includes(x.id)).map((y) => y.id)]));

export function techTree(nation: string): TechView[] {
  const kept = useResearchStore.getState().kept[nation], now = placesOf(nation).pace, then = placesOf(nation, 1).pace;
  return TECHS.map((x): TechView => {
    const at = STUDIED_AT[x.id], turns = at ? turnsToStudy(nation, x) : labTurns(nation, x), base = { id: x.id, name: x.name, branch: x.branch, says: x.says, cost: x.cost, needs: x.needs, unlocks: x.unlocks, leads: LEADS.get(x.id)!, turns, ...(at ? { at } : {}) };
    if (knows(nation, x.id)) return { ...base, state: 'known', progress: 1, left: 0 };
    const cur = goingOn(nation, x.id), f = at ? inFactory.of(nation, x.id) : null, progress = Math.min(1, cur ? cur.points / x.cost : f ? f.done : (kept?.[x.id] ?? 0) / x.cost), left = Math.max(1, Math.ceil((turns * (1 - progress)) / (cur || f?.at ? now : then) - 1e-6));
    if (cur || f?.at) return { ...base, state: 'researching', progress, left, ...(cur?.waits ? { waits: cur.waits } : {}) };
    const why = lockedBecause(nation, x);
    return { ...base, progress, left, ...(why ? { state: 'locked' as const, why } : { state: 'available' as const }) };
  });
}

/** Everything still to be found out before this can begin, first things first, and the turns the longest line of it takes at full speed, this one among them. */
export function wayTo(tree: ReadonlyMap<string, TechView>, id: string): { steps: string[]; turns: number } {
  const steps: string[] = [], long = new Map<string, number>();
  const go = (k: string): number => { const had = long.get(k); if (had !== undefined) return had; const x = tree.get(k)!; if (x.state === 'known') { long.set(k, 0); return 0; } const before = Math.max(0, ...x.needs.map(go)), all = before + x.left; long.set(k, all); steps.push(k); return all; };
  const turns = go(id); return { steps: steps.filter((k) => k !== id), turns };
}

/** Turns one factory needs to work a design out. */
export const studyTurns = baseTurns;
/** What a turn of a country's own work on it takes of what it takes in, and how much of a usual turn's work that is (config/armsDictionary STUDY_PACE). */
export function studyPace(nation: string, x: Tech): { pace: number; money: number } {
  const full = (x.cost * STUDY.point) / studyTurns(x), share = Math.max(1, (STUDY_PACE.share * (nationLedger(nation)?.revenue.total ?? 0)) / 52);
  const pace = peoples.research(nation) / Math.max(STUDY_PACE.quick, Math.min(STUDY_PACE.slow, Math.pow(full / share, STUDY_PACE.bend)));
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
  const kept = { ...s.kept[nation] }; delete kept[id];
  useResearchStore.setState({ done: { ...s.done, [nation]: [...(s.done[nation] ?? []), id] }, current: { ...s.current, [nation]: underWay(nation).filter((p) => p.id !== id) }, kept: { ...s.kept, [nation]: kept } });
}
/** Why a nation cannot start on a design today: it knows it, somebody must find something else out first, or it is too early. Null: it can. */
export const cannotStudy = (nation: string, id: string): string | null => { const x = techById.get(id); return !x ? 'Nobody knows how' : knows(nation, id) ? 'We know it already' : lockedBecause(nation, x); };

/** The projects that come before it and are not known. */
function needsFirst(nation: string, x: Tech): string | null {
  const missing = x.needs.filter((n) => !knows(nation, n)).map((n) => techById.get(n)!.name);
  return missing.length ? `Needs ${missing.join(' and ')}` : null;
}
function lockedBecause(nation: string, x: Tech): string | null {
  const first = needsFirst(nation, x); if (first) return first;
  const a = askedOf(nation, x.id).find((q) => !q.ok); return a ? `Asks for ${a.says.charAt(0).toLowerCase()}${a.says.slice(1)}${a.have > 0 ? ` (we have ${a.plant ? 'level ' : ''}${Math.floor(a.have)})` : ''}` : null;
}

export function startResearch(id: string, nation?: string): { ok: boolean; reason?: string } {
  const who = nation ?? playerActor() ?? '';
  const x = techById.get(id);
  if (!x) return { ok: false, reason: 'Unknown technology' };
  if (knows(who, id)) return { ok: false, reason: 'Already known' };
  const why = lockedBecause(who, x);
  if (why) return { ok: false, reason: why };
  if (STUDIED_AT[id]) return { ok: false, reason: `Worked out in ${/^[aeiou]/.test(factoryName(STUDIED_AT[id])) ? 'an' : 'a'} ${factoryName(STUDIED_AT[id])}` };
  if (goingOn(who, id)) return { ok: false, reason: 'Already under way' };
  const short = putName(who, id, (useResearchStore.getState().kept[who]?.[id] ?? 0) > 0); if (short) return { ok: false, reason: short };
  useResearchStore.setState((s) => { const kept = { ...s.kept[who] }, points = kept[id] ?? 0; delete kept[id]; return { current: { ...s.current, [who]: [...(s.current[who] ?? []), { id, points }] }, kept: { ...s.kept, [who]: kept } }; });
  return { ok: true };
}
/** Laid aside: its place is free, and nothing done so far is lost. */
export function stopResearch(id: string, nation = playerActor() ?? ''): { ok: boolean; reason?: string } {
  const cur = goingOn(nation, id); if (!cur) return { ok: false, reason: 'Nobody works on it' };
  useResearchStore.setState((s) => ({ current: { ...s.current, [nation]: s.current[nation].filter((p) => p.id !== id) }, kept: { ...s.kept, [nation]: { ...s.kept[nation], [id]: cur.points } } }));
  return { ok: true };
}
/** A part of a project comes from elsewhere: stolen, or learnt from a captured machine. `most`: no further than this by such means. */
export function advance(nation: string, id: string, share: number, most = 0.95): void {
  const x = techById.get(id); if (!x || knows(nation, id) || share <= 0) return;
  if (STUDIED_AT[id]) return ground.add(nation, id, share, most);
  const up = (p: number) => Math.max(p, Math.min(x.cost * most, p + x.cost * share));
  useResearchStore.setState((s) => (goingOn(nation, id) ? { current: { ...s.current, [nation]: s.current[nation].map((p) => (p.id === id ? { ...p, points: up(p.points) } : p)) } } : { kept: { ...s.kept, [nation]: { ...s.kept[nation], [id]: up(s.kept[nation]?.[id] ?? 0) } } }));
}
export const leak = (l: Leak): void => useResearchStore.setState((s) => ({ leaks: [l, ...s.leaks].slice(0, 12) }));
/** A machine of a kind we do not know fell into our hands: our engineers take it apart. */
export function takeApart(nation: string, code: string | undefined): string | null {
  const tech = code ? modelByCode.get(code)?.tech : undefined, x = tech ? techById.get(tech) : undefined; if (!x || knows(nation, x.id)) return null;
  advance(nation, x.id, SPOILS.piece, SPOILS.most); return x.id;
}

/** It has begun on the way to a nuclear weapon: only then is that worth stealing. */
export const seeksBomb = (n: string): boolean => NUCLEAR_TECHS.some((id) => !!goingOn(n, id) || (id === 'enrichment' && knows(n, id)));
/** The dearest technology `from` knows that `to` does not and could start on today: what a spy would copy. */
export function worthStealing(to: string, from: string): Tech | null {
  const can = TECHS.filter((x) => knows(from, x.id) && !madeKnown.hidden(from, x.id) && !knows(to, x.id) && !needsFirst(to, x) && (!isNuclearTech(x.id) || seeksBomb(to)) && !dealsNow().learning.some((l) => l.nation === to && l.what === x.id));
  return can.sort((a, b) => Number(isNuclearTech(b.id)) - Number(isNuclearTech(a.id)) || b.cost - a.cost || (a.id < b.id ? -1 : 1))[0] ?? null;
}

/** What a technology is worth to an AI nation (A6): arms in a war or beside a rival, but only what its forces could field; the rest in peace. */
export function usefulness(n: string): (x: Tech) => number {
  const A = AI_RESEARCH, c = countsOf(n), rockets = !!MISSILE_FORCES[n], d = useDiplomacyStore.getState();
  const war = Object.values(d.wars).some((w) => w.attacker === n || w.defender === n), arms = war ? A.war : rivalsOf(n).length ? A.rival : 1;
  const fits = (code: string) => { const m = modelByCode.get(code); return !m || (UNIT_TYPES[m.type].domain === 'naval' ? (m.type === 'SUBMARINE' ? c.subs : m.type === 'CARRIER' ? c.carriers : c.surface) > 0 : UNIT_TYPES[m.type].domain === 'air' ? c.aircraft > 0 : UNIT_TYPES[m.type].domain !== 'missile' || rockets); };
  const missiles = new Set(Object.values(MISSILES).map((m) => m.tech));
  return (x) => leansTo.of(n, x) * (x.branch === 'Basics' ? arms * A.base : !ARMS_BRANCH.has(x.branch) && !FOR_WAR.has(x.id) ? (war ? A.civilWar : A.civilPeace) : arms * (ARMS_BRANCH.has(x.branch) && ((x.unlocks.length > 0 && !x.unlocks.some(fits)) || (missiles.has(x.id) && !rockets) || (x.id === 'navalReactors' && !c.subs)) ? A.useless : 1));
}

/** Every week each sovereign nation adds a week of research; a finished tech opens its buildings and units. Ours on the day the turn ends, the others' in the middle of
 *  the week, when the world has less to do. Which week was last counted is saved, so that loading a game never gives a week for nothing. */
export function tickResearch(t: number): void {
  const week = Math.floor(t / (24 * 7)), half = Math.floor((t + 4 * 24) / (24 * 7));
  const me = playerActor();
  const s = useResearchStore.getState(), ours = week !== s.counted[0], theirs = half !== s.counted[1];
  if (!ours && !theirs) return;
  const found: [string, Tech][] = [], current = { ...s.current };
  for (const n of useWorldStore.getState().nations.keys()) {
    if (!(n === me ? ours : theirs) || !isSovereign(n)) continue;
    if (n !== me) choose(n, week);
    const list = underWay(n); if (!list.length) continue;
    const pace = sciencePace(n) * placesOf(n).pace; const free = computingOf(n); let think = free.made - free.used + list.reduce((k, p) => k + (PROJECTS[p.id]?.thinks ?? 0), 0);
    current[n] = list.map((p): Going => {
      const x = techById.get(p.id)!, thinks = PROJECTS[p.id]?.thinks ?? 0, uses = usesOf(p.id), short = ground.short(n, uses);
      if (thinks > think) return { id: p.id, points: p.points, waits: 'Computing' };
      if (short) return { id: p.id, points: p.points, waits: STOCKS[short].label.toLowerCase() };
      if (!ground.pay(n, labMoney(n, x) * placesOf(n).pace)) return { id: p.id, points: p.points, waits: 'money' };
      think -= thinks; ground.take(n, uses);
      // a joint programme (S7c): each partner works on the same thing, and what one finds the other has
      const work = 1 + partnersOn(n, p.id).reduce((k, q) => k + (goingOn(q, p.id) ? (TECH.joint * sciencePace(q)) / pace : 0), 0), points = p.points + (x.cost * pace * work) / baseTurns(x);
      if (points >= x.cost - 1e-6) found.push([n, x]);
      return { id: p.id, points };
    });
  }
  useResearchStore.setState((st) => ({ current: { ...st.current, ...current }, counted: [week, half] }));
  for (const [n, x] of found) {
    const fame = foundOut(n, x.id); learn(n, x.id); madeKnown.tell(n, x);
    if (n === me) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'ECONOMIC', kind: 'works', severity: 'INFO', topic: 'build.research', headline: `Research complete: ${x.name}`, detail: `${x.says}${opened(x) ? ` It opens: ${opened(x)}.` : ''}${fame}` });
  }
}
/** Told of whatever a country finds out by its own work (store/armsWishes: whoever could use it comes to ask). */
export const madeKnown: { tell: (n: string, x: Tech) => void; /** What a country keeps to itself is not stolen so easily. */ hidden: (n: string, id: string) => boolean } = { tell: () => {}, hidden: () => false };
/** An AI country fills its places with what is of most use to it for its size and can begin. */
function choose(n: string, week: number): void {
  let room = placesOf(n); if (room.used >= room.all) return;
  const can = TECHS.filter((x) => !STUDIED_AT[x.id] && !isNuclearTech(x.id) && !goingOn(n, x.id) && !knows(n, x.id) && !lockedBecause(n, x)); if (!can.length) return;
  const use = usefulness(n), free = computingOf(n); let think = free.made - free.used;
  for (const x of can.sort((a, b) => a.cost / use(a) - b.cost / use(b) || (a.id < b.id ? -1 : 1))) {
    // one place is left to its factories, when it has any; what they do not take in eight turns the universities do
    if (room.used >= Math.max(1, room.all - (week % 8 && (ground.plant(n, 'VEHICLE') || ground.plant(n, 'AIRCRAFT')) ? 1 : 0))) return;
    const thinks = PROJECTS[x.id]?.thinks ?? 0; if (thinks > think || ground.short(n, usesOf(x.id))) continue;
    if (startResearch(x.id, n).ok) { think -= thinks; room = { ...room, used: room.used + 1 }; }
  }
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
  ok(Object.keys(PROJECTS).every((k) => ids.has(k)), 'every demand belongs to a project that exists');
  // No cycle: repeatedly learn what can be learned; everything must be reached.
  const known = new Set<string>();
  for (let i = 0; i < TECHS.length; i++) for (const x of TECHS) if (x.needs.every((n) => known.has(n))) known.add(x.id);
  ok(known.size === TECHS.length, 'the tree has no cycle');
  return true;
}
