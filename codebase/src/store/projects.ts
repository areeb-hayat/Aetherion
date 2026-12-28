/**
 * National projects (docs/SPEC_SHIP.md 9): great works in stages. Each stage is built fast, cheap or safe; a stage that goes wrong costs turns and money. A finished
 * project changes values the game already has: growth, support, our name, unrest, and buildings that stand on the map. Other countries build them too, by the same rules.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { GREAT_IDS, GREAT_STAGES, PROJECT, PROJECTS, PROJECT_IDS, WAYS, type Ground, type ProjectId, type Way } from '@/config/projects';
import { OUR_WONDER, type WonderForm } from '@/config/ourWonder';
import type { LandmarkModel } from '@/features/living/landmarks';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { TECHS } from '@/config/research';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { neighbours } from '@/sim/graph';
import { isCoastal } from '@/sim/infrastructure';
import { nationLedger } from '@/sim/nationLedger';
import { unit } from '@/sim/people';
import { WORKS_RULES } from '@/config/works';
import { jobKinds } from '@/sim/worksChannel';
import { askMore, startWork, stopWork } from '@/store/works';
import { addBoost } from '@/store/boosts';
import { freeZone, useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { syncWonders } from '@/store/ownLandmarks';
import { useEconomyStore } from '@/store/economyStore';
import { pushUnrest } from '@/store/emblemStore';
import { deed } from '@/store/home';
import { useNotificationStore } from '@/store/notificationStore';
import { gainPrestige } from '@/store/prestige';
import { notYet } from '@/store/age';
import { PROJECT_AGE } from '@/config/ages';
import { knows } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { Province, Severity } from '@/types';

const WEEK = 168;
export interface Run { id: string; what: ProjectId; nation: string; pid: number; stage: number; way: Way; from: number; until: number; paid: number; spent: number; /** The stage is done and the next waits for our choice since this hour. */ waits?: number; /** This stage has gone wrong once. */ hitch?: true; /** Our own wonder: what it will be. */ own?: OwnPlan }
/** `city`: as the zone of the city is called on the map. */
export interface OwnPlan { form: WonderForm; piece: LandmarkModel; name: string; city: string; says: string }
export interface OwnWonder extends OwnPlan { nation: string; pid: number; at: number }
interface State { runs: Run[]; done: Record<string, Partial<Record<ProjectId, number>>>; /** Where the finished ones stand: "country|project". */ at: Record<string, number>; fame: Record<string, number>; /** Wonders we built ourselves. */ wonders: OwnWonder[]; week: number; seq: number }
const fresh = (): State => ({ runs: [], done: {}, at: {}, fame: {}, wonders: [], week: -1, seq: 0 });
export const useProjects = create<State>()(persist(fresh, { name: 'aetherion-projects', version: 1, storage: deferredStorage<State>() }));
useProjects.subscribe(syncWonders);
export const resetProjects = (): void => useProjects.setState(fresh(), true);

const S = () => useProjects.getState(), now = () => useSimStore.getState().gameHours;
const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const outputOf = (n: string): number => { const own = useEconomyStore.getState().ledger; return (own && own.id === n ? own : nationLedger(n))?.gdp ?? 0; };
const say = (h: number, headline: string, detail: string, severity: Severity, pid?: number) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'ECONOMIC', kind: 'works', severity, headline, detail, pid, topic: 'build.projects', about: [playerActor() ?? ''] });

/* ---- where it can stand ------------------------------------------------------------------------------------------------- */

const land = (n: string): Province[] => { const w = useWorldStore.getState().provinces; return provincesOf(n).map((p) => w.get(p)!).filter((p) => p && !p.isSea && controllerOf(p.id) === n); };
const byPeople = (a: Province, b: Province) => b.data.population - a.data.population || a.id - b.id;
/** The best place a country has for it, or none: a landlocked country gets no great port. */
export function siteFor(n: string, ground: Ground): Province | null {
  const all = land(n);
  if (!all.length) return null;
  const T = (p: Province, ...t: string[]) => t.includes(p.data.terrain), top = [...all].sort(byPeople);
  switch (ground) {
    case 'capital': case 'city': return top[0];
    case 'coast': return top.find(isCoastal) ?? null;
    case 'river': return top.find((p) => freeZone('Dam', p.id).zone) ?? top.find((p) => T(p, 'HILLS', 'MOUNTAINS')) ?? null;
    case 'desert': return all.filter((p) => T(p, 'DESERT')).sort((a, b) => (b.data.area ?? 0) - (a.data.area ?? 0) || a.id - b.id)[0] ?? null;
    // wide fields with people on them, not a suburb
    case 'farm': { const wide = all.map((p) => p.data.area ?? 0).sort((a, b) => b - a)[Math.floor(all.length * 0.3)] ?? 0; return top.find((p) => T(p, 'GRASSLAND', 'SAVANNA', 'STEPPE') && (p.data.area ?? 0) >= wide) ?? top.find((p) => T(p, 'GRASSLAND', 'SAVANNA', 'STEPPE')) ?? null; }
    // open ground in the middle of the country, away from the crowd
    case 'empty': { const [x, y] = all.reduce(([a, b], p) => [a + p.centroid[0] / all.length, b + p.centroid[1] / all.length], [0, 0]); const quiet = [...all].sort((a, b) => a.data.population - b.data.population).slice(0, Math.max(1, Math.ceil(all.length / 2))); return all.length < 8 ? null : quiet.sort((a, b) => Math.hypot(a.centroid[0] - x, a.centroid[1] - y) - Math.hypot(b.centroid[0] - x, b.centroid[1] - y))[0]; }
  }
}

/* ---- what is offered, and what it takes ---------------------------------------------------------------------------------- */

export const runsOf = (n: string): Run[] => S().runs.filter((r) => r.nation === n);
export const doneBy = (n: string): Partial<Record<ProjectId, number>> => S().done[n] ?? {};
/** One stage: what it costs this country, and the turns it takes at this length of campaign. */
export function stageOf(n: string, what: ProjectId, way: Way): { cost: number; turns: number } {
  const d = PROJECTS[what], w = WAYS[way];
  return { cost: Math.max(d.great ? PROJECT.leastGreat : PROJECT.least, outputOf(n) * d.share) * w.cost, turns: Math.max(2, Math.round(d.turns * w.turns)) };
}
/** Why it cannot be begun now; null when it can. */
export function whyNotProject(n: string, what: ProjectId): string | null {
  const d = PROJECTS[what];
  if (doneBy(n)[what] !== undefined) return 'Finished';
  if (runsOf(n).some((r) => r.what === what)) return 'Under way';
  { const wait = notYet(PROJECT_AGE[what] ?? 0); if (wait) return wait; }
  if (d.tech && !knows(n, d.tech)) return `Needs research: ${TECHS.find((t) => t.id === d.tech)?.name ?? ''}`;
  if (d.own) { const last = Math.max(...S().wonders.filter((w) => w.nation === n).map((w) => w.at)), left = OUR_WONDER.apart - (now() - last) / 8766; if (left > 0) return `${Math.ceil(left)} more ${left <= 1 ? 'year' : 'years'} until the next: one in ${OUR_WONDER.apart}`; }
  if (runsOf(n).length >= PROJECT.atOnce) return 'Two projects are under way already';
  return null;
}
/** What this country could build, the great works first; what its land does not allow is left out. */
export function offered(n: string): { what: ProjectId; at: Province; why: string | null }[] {
  return PROJECT_IDS.flatMap((what) => { const at = siteFor(n, PROJECTS[what].ground); return at && doneBy(n)[what] === undefined ? [{ what, at, why: whyNotProject(n, what) }] : []; });
}
/** The road to a victory by progress: finished stages of the three great works, with the part of the one being built. */
export function greatProgress(n: string): number {
  let k = 0;
  for (const id of GREAT_IDS) {
    if (doneBy(n)[id] !== undefined) { k += PROJECTS[id].stages.length; continue; }
    const r = runsOf(n).find((x) => x.what === id);
    if (r) k += r.stage + partOf(r);
  }
  return k / GREAT_STAGES;
}
export const partOf = (r: Run): number => (r.waits !== undefined ? 0 : Math.max(0, Math.min(1, (now() - r.from) / Math.max(1, r.until - r.from))));

/** Everything that stands or grows, ours and others', where the map shows it. */
export function projectsOnMap(): { what: ProjectId; nation: string; pid: number; run?: Run; name?: string }[] {
  const s = S();
  return [...s.runs.map((run) => ({ what: run.what, nation: run.nation, pid: run.pid, run, name: run.own?.name })), ...s.wonders.map((w) => ({ what: 'wonder' as const, nation: controllerOf(w.pid), pid: w.pid, name: w.name })), ...Object.entries(s.at).map(([key, pid]) => { const [nation, what] = key.split('|'); return { what: what as ProjectId, nation, pid }; })];
}

/* ---- orders -------------------------------------------------------------------------------------------------------------- */

type Result = { ok: boolean; reason?: string };
const begin = (id: string, n: string, cost: number, turns: number): Result => startWork({ id, kind: 'project', nation: n, cost, days: turns * 7 });
jobKinds.project = {
  until: (id) => { const r = S().runs.find((x) => x.id === id); return r && r.waits === undefined ? r.until : null; }, pid: (id) => S().runs.find((x) => x.id === id)?.pid,
  shift: (ids, h) => useProjects.setState((s) => ({ runs: s.runs.map((r) => (ids.has(r.id) ? { ...r, from: r.from + h, until: r.until + h } : r)) })),
  name: (id) => { const r = S().runs.find((x) => x.id === id); return r ? `${headOf(r)}: ${lower(PROJECTS[r.what].stages[r.stage])}` : 'A great project'; },
};
export function startProject(what: ProjectId, way: Way, nation?: string, own?: OwnPlan & { pid: number }): Result {
  const n = nation ?? playerActor() ?? '', why = whyNotProject(n, what), at = own ? useWorldStore.getState().provinces.get(own.pid) : siteFor(n, PROJECTS[what].ground);
  if (PROJECTS[what].own && !own) return { ok: false, reason: 'Choose what it will be first' };
  if (why) return { ok: false, reason: why };
  if (!at) return { ok: false, reason: 'We have no ground for it' };
  const { cost, turns } = stageOf(n, what, way), t = now();
  const went = begin(`project:${S().seq + 1}`, n, cost, turns);
  if (!went.ok) return went;
  useProjects.setState((s) => ({ seq: s.seq + 1, runs: [...s.runs, { id: `project:${s.seq + 1}`, what, nation: n, pid: at.id, stage: 0, way, from: t, until: t + turns * WEEK, paid: cost, spent: cost, ...(own ? { own: { form: own.form, piece: own.piece, name: own.name, city: own.city, says: own.says } } : {}) }] }));
  return { ok: true };
}
/** The next stage, our way. */
export function nextStage(id: string, way: Way): Result {
  const r = S().runs.find((x) => x.id === id);
  if (!r || r.waits === undefined) return { ok: false, reason: 'Nothing waits for a word' };
  const { cost, turns } = stageOf(r.nation, r.what, way), t = now();
  const went = begin(id, r.nation, cost, turns);
  if (!went.ok) return went;
  patch(id, { way, from: t, until: t + turns * WEEK, paid: cost, spent: r.spent + cost, waits: undefined, hitch: undefined });
  return { ok: true };
}
export function dropProject(id: string): Result {
  const r = S().runs.find((x) => x.id === id);
  if (!r) return { ok: false, reason: 'It is gone' };
  useProjects.setState((s) => ({ runs: s.runs.filter((x) => x.id !== id) }));
  // of what was paid for this stage, half comes back
  if (r.waits === undefined) stopWork(id, WORKS_RULES.back);
  if (r.nation === playerActor()) deed(PROJECT.dropped, `We gave up ${nameOf(r)}`);
  return { ok: true };
}
/** What it is called in a sentence. */
export const nameOf = (r: Run): string => r.own?.name ?? lower(PROJECTS[r.what].label);
/** And at the head of one. */
export const headOf = (r: Run): string => r.own?.name ?? PROJECTS[r.what].label;
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const patch = (id: string, p: Partial<Run>) => useProjects.setState((s) => ({ runs: s.runs.map((r) => (r.id === id ? { ...r, ...p } : r)) }));

/* ---- the week ------------------------------------------------------------------------------------------------------------ */

/** Raised standing for countries we do not play is kept here until the victories count it. */
export const takeFame = (): Record<string, number> => { const f = S().fame; if (Object.keys(f).length) useProjects.setState({ fame: {} }); return f; };

function finishStage(r: Run, h: number): void {
  const d = PROJECTS[r.what], us = r.nation === playerActor(), last = r.stage + 1 >= d.stages.length, left = d.leaves?.[r.stage];
  if (left) stand(r, left, h);
  if (us) { deed(PROJECT.stage.support, `${d.stages[r.stage]}: ${nameOf(r)}`); gainPrestige(PROJECT.stage.fame, headOf(r)); } else addFame(r.nation, PROJECT.stage.fame);
  if (!last) {
    patch(r.id, { stage: r.stage + 1, waits: h, from: h, until: h, hitch: undefined });
    if (us) say(h, `${headOf(r)}: ${lower(d.stages[r.stage])}, done`, `Next: ${lower(d.stages[r.stage + 1])}. How shall we build it?`, 'MEDIUM', r.pid);
    return;
  }
  if (r.own) useProjects.setState((s) => ({ runs: s.runs.filter((x) => x.id !== r.id), wonders: [...s.wonders, { ...r.own!, nation: r.nation, pid: r.pid, at: h }] }));
  else useProjects.setState((s) => ({ runs: s.runs.filter((x) => x.id !== r.id), done: { ...s.done, [r.nation]: { ...s.done[r.nation], [r.what]: h } }, at: { ...s.at, [`${r.nation}|${r.what}`]: r.pid } }));
  if (d.growth) addBoost(r.nation, d.label, d.growth[0], d.growth[1], h);
  if (!us) { addFame(r.nation, d.fame ?? 1); return; }
  if (d.support) deed(d.support, `${headOf(r)}: finished`);
  if (d.fame) gainPrestige(d.fame, `${headOf(r)} is finished`);
  if (d.calm) pushUnrest(r.nation, -d.calm);
  if (r.own) { say(h, `${r.own.name} stands`, `The last stone is laid in ${r.own.city}, and people come from everywhere to see it. It is ours, and it will be here when we are not.`, 'HIGH', r.pid); return; }
  say(h, `${d.label} is finished`, `${d.says} It stands at ${place(r.pid)}.`, 'HIGH', r.pid);
}
const addFame = (n: string, by: number) => useProjects.setState((s) => ({ fame: { ...s.fame, [n]: (s.fame[n] ?? 0) + by } }));
/** Buildings a stage leaves behind: on the chosen ground, then on the ground beside it. */
function stand(r: Run, [code, many]: readonly [string, number], h: number): void {
  const w = useWorldStore.getState().provinces, near = [r.pid, ...neighbours(r.pid)].filter((p) => w.get(p)?.nationId === r.nation && !w.get(p)?.isSea);
  useBuildingStore.setState((s) => {
    const sites = { ...s.sites }; let seq = s.seq;
    for (let i = 0; i < many; i++) { const pid = near[i % near.length]; if (pid === undefined) break; sites[pid] = [...(sites[pid] ?? []), { id: `${pid}:${code}#${++seq}`, code, pid, nation: r.nation, since: h, doneAt: h, zone: freeZone(BUILDING_BY_CODE.get(code)!.name, pid).zone?.id, cost: 0, days: 0 }]; }
    return { sites, seq };
  });
}

/** Once a turn. A stage may go wrong once; one that waits too long for a word goes on the safe way. */
export function projectsWeek(h: number): void {
  const week = Math.floor(h / WEEK);
  if (S().week === week) return;
  useProjects.setState({ week });
  const us = playerActor();
  for (const r of [...S().runs]) {
    if (controllerOf(r.pid) !== r.nation) continue; // the enemy holds the ground: work stands still (store/works puts it back)
    if (r.waits !== undefined) {
      if (r.nation !== us) nextStage(r.id, unit(`${r.id}:${r.stage}`) < 0.4 ? 'fast' : 'safe');
      else if (h - r.waits >= PROJECT.waits * WEEK) nextStage(r.id, 'safe');
      continue;
    }
    const risk = WAYS[r.way].risk;
    if (!r.hitch && risk > 0 && partOf(r) >= 0.5 && unit(`${r.id}:${r.stage}:hitch`) < risk) {
      const more = Math.max(1, Math.round(((r.until - r.from) / WEEK) * PROJECT.setback.turns)), cost = r.paid * PROJECT.setback.cost;
      askMore(r.id, cost); if (r.nation === us) { say(h, `${headOf(r)}: a setback`, `Corners were cut on ${lower(PROJECTS[r.what].stages[r.stage])}. It takes ${turnsText(more)} longer and costs ${money(cost)} more.`, 'MEDIUM', r.pid); }
      patch(r.id, { hitch: true, until: r.until + more * WEEK, spent: r.spent + cost });
      continue;
    }
    if (h >= r.until) finishStage(r, h);
  }
}
