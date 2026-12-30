/**
 * Crises and stories (docs/SPEC_SHIP.md 9): two chains at a time at most, set off by the real state of the world. A question of it is asked like any other decision
 * (store/dilemmas); the answer decides the next one, some turns later. How it ended is remembered: by the people, in the chronicle, and in the words of the next one.
 */
import { useDisasters } from '@/store/disasterState';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { HOME } from '@/config/home';
import { STORIES, STORY, STORY_IDS, LONG_IDS, type LongId, type Next, type ShortId, type StoryFx, type StoryId, type Tone } from '@/config/stories';
import { gameDate } from '@/lib/format';
import { homePolitics, setDeskRoom } from '@/sim/homeChannel';
import { nationLedger } from '@/sim/nationLedger';
import { getNationStat } from '@/features/menu/nationStats';
import { unit } from '@/sim/people';
import { capitalProvinceOf } from '@/sim/territory';
import { applyFx, dilemmas, raise, setStories, type Dilemma, type Fx } from '@/store/dilemmas';
import { coupView } from '@/store/coups';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { siteFor } from '@/store/projects';
import { refugeesOf } from '@/store/refugees';
import { useSimStore } from '@/store/simStore';
import { pairKey } from '@/sim/diplomacy';
import { growthRate, yearsElapsed } from '@/sim/growth';
import { neighbours } from '@/sim/graph';
import { latitudeOf } from '@/sim/movement';
import { legitimacyOf } from '@/sim/regime';
import { useRegimeStore } from '@/store/regimeStore';
import { stockView } from '@/store/stockpiles';
import { useTimeline } from '@/store/timeline';
import { coolDown } from '@/store/flashpoints';
import { causesOf, type Cause, type Mark } from '@/store/storyCauses';
import { borderingNations } from '@/store/unitStore';
import { useVictories } from '@/store/victories';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const WEEK = 168;
export interface Live { id: StoryId; step: string; pid: number; other?: string; third?: string; word?: string; from: number; /** The hour the next question is put. */ next: number; asked?: true; /** Our answers so far. */ path: string[] }
export interface Told { id: StoryId; end: Tone; at: number; says: string; title: string; answers: number }
interface State { live: Live[]; past: Told[]; after: number; week: number; /** What we did that may come back. */ marks: Record<string, Mark> }
const fresh = (): State => ({ live: [], past: [], after: -1, week: -1, marks: {} });
export const useStories = create<State>()(persist(fresh, { name: 'aetherion-stories', version: 2, storage: deferredStorage<State>() }));
export const resetStories = (): void => useStories.setState(fresh(), true);

const S = () => useStories.getState(), nm = (n?: string) => (n ? useWorldStore.getState().nations.get(n)?.name ?? '' : '');
const place = (pid: number | null) => (pid === null ? '' : useWorldStore.getState().provinces.get(pid)?.name ?? '');
const booksOf = (n: string) => { const own = useEconomyStore.getState().ledger; return own && own.id === n ? own : nationLedger(n); };
const fill = (s: string, x: { pid: number; other?: string; third?: string; word?: string }, n: string) => s.replace(/\{place\}/g, place(x.pid)).replace(/\{capital\}/g, place(capitalProvinceOf(n))).replace(/\{other\}/g, nm(x.other)).replace(/\{third\}/g, nm(x.third)).replace(/\{(people|lost)\}/g, x.word ?? '').replace(/\{us\}/g, nm(n));

/* ---- what the state of the world calls for ------------------------------------------------------------------------------- */

type Ripe = Cause;
const LONG_SET: ReadonlySet<StoryId> = new Set(LONG_IDS);
let causes: { key: string; of: (id: ShortId) => Cause | null } | null = null;
/** Every cause of today, looked up once. */
const causeNow = (n: string, h: number): ((id: ShortId) => Cause | null) => { const key = `${n}|${h}|${useWorldStore.getState().sovereigntyRev}`; if (causes?.key !== key) causes = { key, of: causesOf(n, h, S().marks) }; return causes.of; };
/** How much the world calls for each story now; null: it could not happen here. */
export const ripe = (id: StoryId, n: string, h: number): Ripe | null => (LONG_SET.has(id) ? longRipe(id as LongId, n, h) : causeNow(n, h)(id as ShortId));
function longRipe(id: LongId, n: string, h: number): Ripe | null {
  const w = useWorldStore.getState().provinces, d = useDiplomacyStore.getState(), city = siteFor(n, 'city'), l = booksOf(n), own = provincesOf(n);
  if (!city || !l) return null;
  const at = (weight: number, pid = city.id, other?: string): Ripe => ({ weight, pid, other }), row = (s: string) => stockView(n).find((r) => r.id === s);
  const second = () => own.map((p) => w.get(p)!).filter((p) => p && !p.isSea).sort((a, b) => b.data.population - a.data.population)[1]?.id ?? city.id;
  const near = () => [...borderingNations(n)].filter((x) => x !== n && !d.wars[pairKey(n, x)]);
  const growth = growthRate(n, yearsElapsed(h)), month = new Date(Date.UTC(2026, 0, 1) + h * 3.6e6).getUTCMonth(), south = city.centroid[1] < 0, cool = Math.abs(latitudeOf(city.id)) > 30, people = (x: string) => getNationStat(x)?.population ?? 0;
  switch (id) {
    // these three are told only while one of them is really there (store/disasters)
    case 'drought': case 'flood': case 'sickness': { const kind = id === 'sickness' ? 'fever' : id, x = useDisasters.getState().list.find((y) => y.nation === n && y.kind === kind && y.struck && !y.over); return x ? at(1.5, x.pid) : null; }
    case 'strike': return at(0.4 + Math.max(0, 55 - support(n)) / 30 + (growth < 0 ? 0.6 : 0), second());
    case 'refugees': { const here = refugeesOf(n).hostedFrom[0], war = near().find((x) => Object.values(d.wars).some((y) => y.attacker === x || y.defender === x)), weak = near().sort((a, b) => coupView(b).pressure - coupView(a).pressure)[0], other = here?.from ?? war ?? (weak && coupView(weak).pressure > 0.2 ? weak : undefined); return other ? at(here || war ? 1.4 : 0.6, edge(n, other) ?? city.id, other) : null; }
    case 'scandal': return at(0.35 + Math.max(0, 55 - support(n)) / 25);
    case 'plot': { const p = coupView(n).pressure; return p > 0.08 ? at(0.3 + p * 4) : null; }
    case 'hunger': { const poor = near().filter((x) => people(x) > 1e6 && (booksOf(x)?.gdp ?? 1e15) / people(x) < 9000).map((x) => [x, booksOf(x)?.development ?? 1] as const).sort((a, b) => a[1] - b[1])[0]; return poor && poor[1] < 0.55 && poor[1] < l.development + 0.1 ? at(0.8, city.id, poor[0]) : null; }
    case 'blackout': { const gas = row('POWER'), cold = !cool ? false : south ? month >= 4 && month <= 7 : month >= 10 || month <= 1; return cold || gas?.turnsLeft !== null ? at((cold ? 0.6 : 0) + (gas?.short ? 1.5 : gas?.turnsLeft !== null ? 0.6 : 0), second()) : null; }
    case 'hacking': { const foes = [...new Set([...useVictories.getState().rivals, ...near()])].filter((x) => people(x) > 1e6).map((x) => [x, d.opinionOf(x, n)] as const).sort((a, b) => a[1] - b[1])[0]; return foes && foes[1] < 0 ? at(0.5 + Math.max(0, -foes[1]) / 60, city.id, foes[0]) : null; }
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


/* ---- telling it ----------------------------------------------------------------------------------------------------------- */

const keyOf = (id: StoryId, step: string) => `story:${id}:${step}`;
export const stepOf = (tpl: string): { id: StoryId; step: string } | null => { const [k, id, step] = tpl.split(':'); return k === 'story' && STORIES[id as StoryId]?.steps[step] ? { id: id as StoryId, step } : null; };
/** The answers in another order each time: the first is not always the kind one. */
const turned = <T,>(list: readonly T[], key: string): T[] => { const k = Math.floor(unit(`story:${key}`) * list.length); return [...list.slice(k), ...list.slice(0, k)]; };
// until the first story has begun one place at the desk is kept for it
setDeskRoom(() => HOME.atOnce - (S().live.length || S().past.length ? 0 : 1));
const roomFor = () => dilemmas().length + homePolitics().asking() < HOME.atOnce;
const gdpOf = (n: string) => booksOf(n)?.gdp ?? 0;
/** What an answer does, in the words of the decisions (store/dilemmas). */
export function toFx(x: StoryFx | undefined, n: string, c: { other?: string; pid?: number; third?: string } = {}): Fx {
  if (!x) return {};
  const use = x.stock ? stockView(n).find((r) => r.id === x.stock![0]) : undefined;
  return { treasury: x.pay ? x.pay * gdpOf(n) : undefined, unrest: x.unrest, support: x.support, fame: x.fame, boost: x.growth ? ['', x.growth[0], x.growth[1]] : undefined, stock: x.stock && use ? [x.stock[0], Math.round(x.stock[1] * Math.max(use.used, use.made, 1))] : undefined, opinion: [...(x.other && c.other ? [[c.other, x.other] as [string, number]] : []), ...(x.third && c.third ? [[c.third, x.third] as [string, number]] : [])], sack: x.sack, mood: x.here && c.pid !== undefined ? [c.pid, Math.round(-x.here * STORY.here)] : undefined, calms: x.cool && c.other && c.third ? [c.other, c.third] : undefined };
}
/** The story as it stands now, in its place in the list. */
const putLive = (l: Live): void => useStories.setState((s) => ({ live: s.live.some((x) => x.id === l.id) ? s.live.map((x) => (x.id === l.id ? l : x)) : [...s.live, l] }));
function ask(l: Live, n: string, h: number): void {
  const def = STORIES[l.id], step = def.steps[l.step], before = l.step === def.first ? S().past.find((p) => p.id === l.id) : undefined;
  raise({ tpl: keyOf(l.id, l.step), nation: n, slot: step.from, title: fill(step.title, l, n), body: `${fill(step.body, l, n)}${before ? ` Nobody has forgotten the last time: ${before.title.toLowerCase()}.` : ''}`, options: turned(step.options, `${l.from}:${l.step}`).map((o) => ({ id: o.id, label: fill(o.label, l, n), says: fill(o.says, l, n) })), default: step.quiet, ctx: { other: l.other, pid: l.pid, third: l.third } }, h);
  putLive({ ...l, asked: true });
}
const pick = (to: Next, l: Live, n: string): string => (typeof to === 'string' ? to : unit(`${n}:${l.id}:${l.from}:${l.step}`) < to[1] ? to[0] : to[2]);
/** An answer was given (or the matter lapsed): what comes next. */
function answered(d: Dilemma, option: string, h: number): void {
  const at = stepOf(d.tpl), l = S().live.find((x) => x.id === at?.id);
  if (!l || !at || at.step !== l.step) return;
  const o = STORIES[l.id].steps[l.step].options.find((x) => x.id === option); if (!o) return;
  if (o.fx?.mark) useStories.setState((s) => ({ marks: { ...s.marks, [o.fx!.mark!]: { at: h, pid: l.pid, other: l.other } } }));
  if (o.fx?.cool && l.other && l.third) coolDown(l.other, l.third, h, nm(d.nation));
  const to = pick(o.to, l, d.nation), path = [...l.path, fill(o.label, l, d.nation)];
  if (to.startsWith('end:')) return finish({ ...l, path }, to.slice(4) as Tone, d.nation, h);
  const [a, b] = STORY.gap, wait = Math.max(1, Math.round((a + unit(`${d.id}:gap`) * (b - a))));
  putLive({ ...l, step: to, asked: undefined, path, next: h + wait * WEEK });
}
function finish(l: Live, end: Tone, n: string, h: number): void {
  const def = STORIES[l.id], e = def.ends[end], title = fill(e.title, l, n), says = fill(e.says, l, n);
  const done = applyFx(n, { ...toFx(e.fx, n, l), boost: e.fx.growth ? [title, ...e.fx.growth] : undefined }, h, title);
  useStories.setState((s) => ({ live: s.live.filter((x) => x.id !== l.id), past: [{ id: l.id, end, at: h, says, title, answers: l.path.length }, ...s.past].slice(0, STORY.keep) }));
  useTimeline.getState().record({ at: h, name: title, category: 'politics', nations: [n], pid: l.pid, importance: 2, summary: says, detail: `${l.path.join('. ')}. ${says}`, links: [] });
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', kind: 'home', severity: 'HIGH', headline: title, detail: `${says} ${done}.`, pid: l.pid, about: [n] });
}
setStories({
  options: (tpl) => { const at = stepOf(tpl); return at ? STORIES[at.id].steps[at.step].options.map((o) => ({ id: o.id, label: o.label, says: o.says, odds: typeof o.to === 'string' ? undefined : o.to[1], fx: (n: string, c: { other?: string; pid?: number; third?: string }) => { const f = toFx(o.fx, n, c); return f.boost ? { ...f, boost: [STORIES[at.id].label, f.boost[1], f.boost[2]] } : f; } })) : null; },
  answered, running: () => S().live.length > 0,
});

/** Once a turn: the next question of the running story, or a new story. */
export function storiesWeek(h: number): void {
  const n = playerActor(), week = Math.floor(h / WEEK), s = S();
  if (!n || s.week === week) return;
  if (s.after < 0) { useStories.setState({ week, after: h + Math.max(1, Math.min(STORY.first, Math.round(STORY.first))) * WEEK }); return; }
  useStories.setState({ week });
  for (const l of s.live) {
    const open = dilemmas(n).some((d) => d.tpl === keyOf(l.id, l.step));
    if (!l.asked && h >= l.next) { if (roomFor()) ask(l, n, h); } else if (l.asked && !open) putLive({ ...l, asked: undefined, next: h }); // (the question was lost: it is put again)
  }
  if (h < s.after || s.live.length >= STORY.live || !roomFor()) return;
  const id = nextStory(n, h); if (!id) return;
  const { pid, other, third, word } = ripe(id, n, h)!, l: Live = { id, step: STORIES[id].first, pid, other, third, word, from: h, next: h, path: [] }, [a, b] = STORY.rest;
  const back = STORIES_BACK[id]; if (back) useStories.setState((x) => { const marks = { ...x.marks }; delete marks[back]; return { marks }; });
  useStories.setState({ after: h + Math.round(a + unit(`${n}:${h}:rest`) * (b - a)) * WEEK }); putLive(l); ask(l, n, h);
}
/** What came back is over then. */
const STORIES_BACK: Partial<Record<StoryId, string>> = { sonofspy: 'betrayed', whiteshirt: 'whiteflag', otherbomb: 'physicist' };
/** One of those the world calls for, the loudest most often. */
export function nextStory(n: string, h: number): StoryId | null {
  const rest = (STORY.again) * WEEK, list = STORY_IDS.flatMap((id) => { if (S().live.some((l) => l.id === id)) return []; const last = S().past.find((p) => p.id === id); if (last && h - last.at < rest) return []; const r = ripe(id, n, h); return r && r.weight > 0 ? [{ id, w: r.weight }] : []; });
  let x = unit(`${n}:${Math.floor(h / WEEK)}:story`) * list.reduce((t, y) => t + y.w, 0);
  for (const y of list) { x -= y.w; if (x <= 0) return y.id; }
  return list.at(-1)?.id ?? null;
}
/** The running stories, for the screen. */
export const storiesNow = (): { id: StoryId; label: string; icon: (typeof STORIES)[StoryId]['icon']; path: string[]; pid: number; turns: number | null; from: number }[] =>
  S().live.map((l) => ({ id: l.id, label: storyLabel(l.id, l.pid), icon: STORIES[l.id].icon, path: l.path, pid: l.pid, from: l.from, turns: l.asked ? null : Math.max(1, Math.ceil((l.next - useSimStore.getState().gameHours) / WEEK)) }));
/** Its name, with the place in it where it has one. */
export const storyLabel = (id: StoryId, pid?: number): string => STORIES[id].label.replace('{place}', pid === undefined ? 'the town' : place(pid));
