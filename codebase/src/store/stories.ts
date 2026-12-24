/**
 * Crises and stories (docs/SPEC_SHIP.md 9): one chain at a time, set off by the real state of the world. A question of it is asked like any other decision
 * (store/dilemmas); the answer decides the next one, some turns later. How it ended is remembered: by the people, in the chronicle, and in the words of the next one.
 */
import { WORK } from '@/config/buildingWork';
import { workingAt } from '@/store/buildingWork';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { HOME } from '@/config/home';
import { STORIES, STORY, STORY_IDS, type Next, type StoryFx, type StoryId, type Tone } from '@/config/stories';
import { gameDate } from '@/lib/format';
import { homePolitics, setDeskRoom } from '@/sim/homeChannel';
import { nationLedger } from '@/sim/nationLedger';
import { getNationStat } from '@/features/menu/nationStats';
import { unit } from '@/sim/people';
import { capitalProvinceOf } from '@/sim/territory';
import { applyFx, dilemmas, raise, setStories, type Dilemma, type Fx } from '@/store/dilemmas';
import { freeZone } from '@/store/buildings';
import { coupView } from '@/store/coups';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { paceNow } from '@/store/pace';
import { ageAt } from '@/store/age';
import { STORY_AGE } from '@/config/ages';
import { siteFor } from '@/store/projects';
import { refugeesOf } from '@/store/refugees';
import { useSimStore } from '@/store/simStore';
import { pairKey } from '@/sim/diplomacy';
import { growthPace, growthRate, yearsElapsed } from '@/sim/growth';
import { neighbours } from '@/sim/graph';
import { latitudeOf } from '@/sim/movement';
import { legitimacyOf } from '@/sim/regime';
import { useRegimeStore } from '@/store/regimeStore';
import { stockView } from '@/store/stockpiles';
import { useTimeline } from '@/store/timeline';
import { borderingNations } from '@/store/unitStore';
import { useVictories } from '@/store/victories';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const WEEK = 168;
export interface Live { id: StoryId; step: string; pid: number; other?: string; from: number; /** The hour the next question is put. */ next: number; asked?: true; /** Our answers so far. */ path: string[] }
export interface Told { id: StoryId; end: Tone; at: number; says: string; title: string; answers: number }
interface State { live: Live | null; past: Told[]; after: number; week: number }
const fresh = (): State => ({ live: null, past: [], after: -1, week: -1 });
export const useStories = create<State>()(persist(fresh, { name: 'aetherion-stories', version: 1, storage: deferredStorage<State>() }));
export const resetStories = (): void => useStories.setState(fresh(), true);

const S = () => useStories.getState(), nm = (n?: string) => (n ? useWorldStore.getState().nations.get(n)?.name ?? '' : '');
const place = (pid: number | null) => (pid === null ? '' : useWorldStore.getState().provinces.get(pid)?.name ?? '');
const booksOf = (n: string) => { const own = useEconomyStore.getState().ledger; return own && own.id === n ? own : nationLedger(n); };
const speed = () => Math.max(0.6, paceNow().speed);
const fill = (s: string, x: { pid: number; other?: string }, n: string) => s.replace(/\{place\}/g, place(x.pid)).replace(/\{capital\}/g, place(capitalProvinceOf(n))).replace(/\{other\}/g, nm(x.other)).replace(/\{us\}/g, nm(n));

/* ---- what the state of the world calls for ------------------------------------------------------------------------------- */

const DRY = new Set(['DESERT', 'STEPPE', 'SAVANNA']);
interface Ripe { weight: number; pid: number; other?: string }
/** How much the world calls for each story now; null: it could not happen here. */
export function ripe(id: StoryId, n: string, h: number): Ripe | null {
  const w = useWorldStore.getState().provinces, d = useDiplomacyStore.getState(), city = siteFor(n, 'city'), l = booksOf(n), own = provincesOf(n);
  if (!city || !l || ageAt(h) < (STORY_AGE[id] ?? 0)) return null;
  const at = (weight: number, pid = city.id, other?: string): Ripe => ({ weight, pid, other }), row = (s: string) => stockView(n).find((r) => r.id === s);
  const second = () => own.map((p) => w.get(p)!).filter((p) => p && !p.isSea).sort((a, b) => b.data.population - a.data.population)[1]?.id ?? city.id;
  const near = () => [...borderingNations(n)].filter((x) => x !== n && !d.wars[pairKey(n, x)]);
  const growth = growthRate(n, yearsElapsed(h)) / growthPace(), month = new Date(Date.UTC(2026, 0, 1) + h * 3.6e6).getUTCMonth(), south = city.centroid[1] < 0, cool = Math.abs(latitudeOf(city.id)) > 30, people = (x: string) => getNationStat(x)?.population ?? 0;
  switch (id) {
    case 'drought': { const farm = siteFor(n, 'farm'), dry = own.filter((p) => DRY.has(w.get(p)?.data.terrain ?? '')).length / Math.max(1, own.length), food = row('FOOD'); return farm && (dry > 0.08 || food?.turnsLeft !== null) ? at(0.4 + dry + (food?.short ? 1.5 : food?.turnsLeft !== null ? 0.7 : 0), farm.id) : null; }
    case 'flood': { const r = riverSite(n); return r ? at(0.6 * (workingAt(n, WORK.dam.code).includes(r.id) ? WORK.dam.floods : 1), r.id) : null; }
    case 'strike': return at(0.4 + Math.max(0, 55 - support(n)) / 30 + (growth < 0 ? 0.6 : 0), second());
    case 'sickness': { const pid = second(); return at((0.45 + (1 - l.development) * 0.5) * (workingAt(n, WORK.hospital.code).includes(pid) ? WORK.hospital.fever : 1), pid); }
    case 'refugees': { const here = refugeesOf(n).hostedFrom[0], war = near().find((x) => Object.values(d.wars).some((y) => y.attacker === x || y.defender === x)), weak = near().sort((a, b) => coupView(b).pressure - coupView(a).pressure)[0], other = here?.from ?? war ?? (weak && coupView(weak).pressure > 0.2 ? weak : undefined); return other ? at(here || war ? 1.4 : 0.6, edge(n, other) ?? city.id, other) : null; }
    case 'scandal': return at(0.35 + Math.max(0, 55 - support(n)) / 25);
    case 'plot': { const p = coupView(n).pressure; return p > 0.08 ? at(0.3 + p * 4) : null; }
    case 'hunger': { const poor = near().filter((x) => people(x) > 1e6 && (booksOf(x)?.gdp ?? 1e15) / people(x) < 9000).map((x) => [x, booksOf(x)?.development ?? 1] as const).sort((a, b) => a[1] - b[1])[0]; return poor && poor[1] < 0.55 && poor[1] < l.development + 0.1 ? at(0.8, city.id, poor[0]) : null; }
    case 'blackout': { const gas = row('POWER'), cold = !cool ? false : south ? month >= 4 && month <= 7 : month >= 10 || month <= 1; return cold || gas?.turnsLeft !== null ? at((cold ? 0.6 : 0) + (gas?.short ? 1.5 : gas?.turnsLeft !== null ? 0.6 : 0), second()) : null; }
    case 'hacking': { const foes = [...new Set([...useVictories.getState().rivals.map((r) => r.id), ...near()])].filter((x) => people(x) > 1e6).map((x) => [x, d.opinionOf(x, n)] as const).sort((a, b) => a[1] - b[1])[0]; return foes && foes[1] < 0 ? at(0.5 + Math.max(0, -foes[1]) / 60, city.id, foes[0]) : null; }
    case 'bank': { const debt = l.debt / Math.max(1, l.gdp); return debt > 0.45 || growth > 0.055 ? at(0.3 + debt) : null; }
    case 'leak': return l.development > 0.35 ? at(0.5, second()) : null;
  }
}
const support = (n: string) => legitimacyOf(useRegimeStore.getState().factsFor(n, useSimStore.getState().gameHours));
/** A province of ours that touches theirs. */
function edge(n: string, other: string): number | null {
  const theirs = new Set(provincesOf(other));
  return provincesOf(n).find((p) => [...neighbours(p)].some((q) => theirs.has(q))) ?? null;
}

/** The biggest town on a river, or none. */
function riverSite(n: string) {
  const p = siteFor(n, 'river'); return p && freeZone('Dam', p.id).zone ? p : null;
}

/* ---- telling it ----------------------------------------------------------------------------------------------------------- */

const keyOf = (id: StoryId, step: string) => `story:${id}:${step}`;
export const stepOf = (tpl: string): { id: StoryId; step: string } | null => { const [k, id, step] = tpl.split(':'); return k === 'story' && STORIES[id as StoryId]?.steps[step] ? { id: id as StoryId, step } : null; };
/** The answers in another order each time: the first is not always the kind one. */
const turned = <T,>(list: readonly T[], key: string): T[] => { const k = Math.floor(unit(`story:${key}`) * list.length); return [...list.slice(k), ...list.slice(0, k)]; };
// until the first story has begun one place at the desk is kept for it
setDeskRoom(() => HOME.atOnce - (S().live || S().past.length ? 0 : 1));
const roomFor = () => dilemmas().length + homePolitics().asking() < HOME.atOnce;
const gdpOf = (n: string) => booksOf(n)?.gdp ?? 0;
/** What an answer does, in the words of the decisions (store/dilemmas). */
export function toFx(x: StoryFx | undefined, n: string, other?: string): Fx {
  if (!x) return {};
  const use = x.stock ? stockView(n).find((r) => r.id === x.stock![0]) : undefined;
  return { treasury: x.pay ? x.pay * gdpOf(n) : undefined, unrest: x.unrest, support: x.support, fame: x.fame, boost: x.growth ? ['', x.growth[0], x.growth[1]] : undefined, stock: x.stock && use ? [x.stock[0], Math.round(x.stock[1] * Math.max(use.used, use.made, 1))] : undefined, opinion: x.other && other ? [[other, x.other]] : undefined, sack: x.sack };
}
function ask(l: Live, n: string, h: number): void {
  const def = STORIES[l.id], step = def.steps[l.step], before = l.step === def.first ? S().past.find((p) => p.id === l.id) : undefined;
  raise({ tpl: keyOf(l.id, l.step), nation: n, slot: step.from, title: fill(step.title, l, n), body: `${fill(step.body, l, n)}${before ? ` Nobody has forgotten the last time: ${before.title.toLowerCase()}.` : ''}`, options: turned(step.options, `${l.from}:${l.step}`).map((o) => ({ id: o.id, label: o.label, says: fill(o.says, l, n) })), default: step.quiet, ctx: { other: l.other } }, h);
  useStories.setState({ live: { ...l, asked: true } });
}
const pick = (to: Next, l: Live, n: string): string => (typeof to === 'string' ? to : unit(`${n}:${l.id}:${l.from}:${l.step}`) < to[1] ? to[0] : to[2]);
/** An answer was given (or the matter lapsed): what comes next. */
function answered(d: Dilemma, option: string, h: number): void {
  const l = S().live, at = stepOf(d.tpl);
  if (!l || !at || at.id !== l.id || at.step !== l.step) return;
  const o = STORIES[l.id].steps[l.step].options.find((x) => x.id === option); if (!o) return;
  const to = pick(o.to, l, d.nation), path = [...l.path, o.label];
  if (to.startsWith('end:')) return finish({ ...l, path }, to.slice(4) as Tone, d.nation, h);
  const [a, b] = STORY.gap, wait = Math.max(1, Math.round((a + unit(`${d.id}:gap`) * (b - a)) / speed()));
  useStories.setState({ live: { ...l, step: to, asked: undefined, path, next: h + wait * WEEK } });
}
function finish(l: Live, end: Tone, n: string, h: number): void {
  const def = STORIES[l.id], e = def.ends[end], title = fill(e.title, l, n), says = fill(e.says, l, n), [a, b] = STORY.rest;
  const done = applyFx(n, { ...toFx(e.fx, n, l.other), boost: e.fx.growth ? [title, ...e.fx.growth] : undefined }, h, title);
  useStories.setState((s) => ({ live: null, after: h + Math.round((a + unit(`${n}:${h}:rest`) * (b - a)) / speed()) * WEEK, past: [{ id: l.id, end, at: h, says, title, answers: l.path.length }, ...s.past].slice(0, STORY.keep) }));
  useTimeline.getState().record({ at: h, name: title, category: 'politics', nations: [n], pid: l.pid, importance: 2, summary: says, detail: `${l.path.join('. ')}. ${says}`, links: [] });
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', kind: 'home', severity: 'HIGH', headline: title, detail: `${says} ${done}.`, pid: l.pid, about: [n] });
}
setStories({
  options: (tpl) => { const at = stepOf(tpl); return at ? STORIES[at.id].steps[at.step].options.map((o) => ({ id: o.id, label: o.label, says: o.says, odds: typeof o.to === 'string' ? undefined : o.to[1], fx: (n: string, c: { other?: string }) => { const f = toFx(o.fx, n, c.other); return f.boost ? { ...f, boost: [STORIES[at.id].label, f.boost[1], f.boost[2]] } : f; } })) : null; },
  answered,
});

/** Once a turn: the next question of the running story, or a new story. */
export function storiesWeek(h: number): void {
  const n = playerActor(), week = Math.floor(h / WEEK), s = S();
  if (!n || s.week === week) return;
  if (s.after < 0) { useStories.setState({ week, after: h + Math.max(1, Math.min(STORY.first, Math.round(STORY.first / speed()))) * WEEK }); return; }
  useStories.setState({ week });
  if (s.live) {
    const open = dilemmas(n).some((d) => d.tpl === keyOf(s.live!.id, s.live!.step));
    if (!s.live.asked && h >= s.live.next && roomFor()) ask(s.live, n, h);
    else if (s.live.asked && !open) useStories.setState({ live: { ...s.live, asked: undefined, next: h } }); // (the question was lost: it is put again)
    return;
  }
  if (h < s.after || !roomFor()) return;
  const id = nextStory(n, h); if (!id) return;
  const r = ripe(id, n, h)!, l: Live = { id, step: STORIES[id].first, pid: r.pid, other: r.other, from: h, next: h, path: [] };
  useStories.setState({ live: l }); ask(l, n, h);
}
/** One of those the world calls for, the loudest most often. */
export function nextStory(n: string, h: number): StoryId | null {
  const rest = (STORY.again / speed()) * WEEK, list = STORY_IDS.flatMap((id) => { const last = S().past.find((p) => p.id === id); if (last && h - last.at < rest) return []; const r = ripe(id, n, h); return r && r.weight > 0 ? [{ id, w: r.weight }] : []; });
  let x = unit(`${n}:${Math.floor(h / WEEK)}:story`) * list.reduce((t, y) => t + y.w, 0);
  for (const y of list) { x -= y.w; if (x <= 0) return y.id; }
  return list.at(-1)?.id ?? null;
}
/** The running story, for the screen. */
export function storyNow(): { label: string; icon: (typeof STORIES)[StoryId]['icon']; path: string[]; pid: number; turns: number | null; from: number } | null {
  const l = S().live; if (!l) return null;
  return { label: STORIES[l.id].label, icon: STORIES[l.id].icon, path: l.path, pid: l.pid, from: l.from, turns: l.asked ? null : Math.max(1, Math.ceil((l.next - useSimStore.getState().gameHours) / WEEK)) };
}
