/**
 * OUR AIMS AND OUR GLORY (docs/SPEC_REALISM.md 18.2 and 18.3). Every start has three to five aims of its own; each is read from the real state, weekly, and told once when it is reached. Glory is
 * what we made of the country, from where we began: a small poor country that rose counts for more than a great one that stood still.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AIM, AIMS, AIM_ICON, GLORY, type AimSpec } from '@/config/aims';
import { bindsToFight, givesPassage } from '@/config/diplomacy';
import { YEAR_HOURS } from '@/config/economy';
import type { TopicId } from '@/config/hud';
import { GREAT_IDS } from '@/config/projects';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { STOCK_AT } from '@/sim/stockpiles';
import { getNationStat } from '@/features/menu/nationStats';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { isRival, pairKey } from '@/sim/diplomacy';
import { coastalNations } from '@/sim/geography';
import { nationLedger, populationNow } from '@/sim/nationLedger';
import { legitimacyOf } from '@/sim/regime';
import { hasNoGovernment, isDependency, isSovereign } from '@/sim/sovereignty';
import { domainOfType } from '@/sim/units';
import { useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { deed } from '@/store/home';
import { livingView } from '@/store/living';
import { useNotificationStore } from '@/store/notificationStore';
import { sharesBorder } from '@/store/pretexts';
import { gainPrestige, prestigeOf } from '@/store/prestige';
import { doneBy } from '@/store/projects';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { flowsNow, stockOf } from '@/store/stockpiles';
import { useTimeline } from '@/store/timeline';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { progressOf, useVictories } from '@/store/victories';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { PaintedName } from '@/ui/icons/Painted';

export interface AimBase { spec: AimSpec; from: number; to: number; done?: number }
interface Start { at: number; income: number; rank: number; living: number; calm: number; name: number }
interface State { nation: string | null; at: number; aims: AimBase[]; start: Record<string, Start>; world: number; /** What we owned a week ago, and since when nothing was lost. */ land: number; whole: number; /** Who owned the land an aim asks for. */ asked: Record<string, number[]>; week: number }
const fresh = (): State => ({ nation: null, at: 0, aims: [], start: {}, world: 0, land: 0, whole: 0, asked: {}, week: -1 });
export const useAims = create<State>()(persist(fresh, { name: 'aetherion-aims', version: 1, storage: deferredStorage<State>() }));
export const resetAims = () => { useAims.setState(fresh(), true); ranked = null; };

const S = () => useAims.getState(), now = () => useSimStore.getState().gameHours, WEEK = 168, clamp = (x: number) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, D = () => useDiplomacyStore.getState();
const gdpOf = (n: string): number => { const own = useEconomyStore.getState().ledger; return own && own.id === n ? own.gdp : nationLedger(n)?.gdp ?? 0; };
const incomeOf = (n: string): number => gdpOf(n) / Math.max(1, populationNow(n));

let ranked: { week: number; of: string | undefined; ids: string[]; world: number } | null = null;
/** The world's economies, the largest first, and what the world earns a person. Counted once a week. */
function economies(): { ids: string[]; world: number } {
  const week = Math.floor(now() / WEEK), of = useEconomyStore.getState().ledger?.id;
  if (ranked && ranked.week === week && ranked.of === of) return ranked;
  const all = [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n) && !hasNoGovernment(n)).map((n) => [n, gdpOf(n)] as const).filter(([, g]) => g > 0).sort((a, b) => b[1] - a[1]);
  ranked = { week, of, ids: all.map(([n]) => n), world: all.reduce((t, [, g]) => t + g, 0) / Math.max(1, all.reduce((t, [n]) => t + populationNow(n), 0)) };
  return ranked;
}
export const rankOfEconomy = (n: string): number => { const i = economies().ids.indexOf(n); return i < 0 ? economies().ids.length + 1 : i + 1; };

/** How many of a hundred stand behind the government. */
const supportOf = (n: string): number => legitimacyOf(useRegimeStore.getState().factsFor(n, now()));

/* ---- which aims a country has ------------------------------------------------------------------------------------------------------- */

const treatiesOf = (n: string) => Object.entries(D().treaties).filter(([k, l]) => l.length && k.split('|').includes(n)).map(([k, l]) => [k.split('|').find((x) => x !== n)!, l] as const);
const sworn = (n: string) => treatiesOf(n).filter(([, l]) => bindsToFight(l)).length, trades = (n: string) => treatiesOf(n).filter(([, l]) => l.includes('TRADE')).length;
const ships = (n: string) => useUnitStore.getState().units.filter((u) => u.nation === n && u.strength > 0 && domainOfType(u.type) === 'naval').length;
const opened = (n: string, since: number) => Object.values(useBuildingStore.getState().sites).reduce((k, l) => k + l.filter((x) => x.nation === n && !x.seed && x.doneAt > since && x.doneAt <= now() && ['CIV-02', 'LIF-01'].includes(x.code)).length, 0);
/** Of what we use, how much our own ground makes. */
const ownShare = (n: string, id: StockId): number => { const f = flowsNow().get(n), k = STOCK_AT[id]; return f && f.base[k] > 0 ? f.made[k] / f.base[k] : 1; };
const turnsHeld = (n: string, id: StockId): number => { const f = flowsNow().get(n), use = f ? f.base[STOCK_AT[id]] : 0; return use > 0 ? stockOf(n, id) / use : 99; };
/** How far a landlocked country is from the sea: a neighbour that has a coast lets us pass, and trades with us. */
const seaway = (n: string): { v: number; by?: string } => {
  if (coastalNations().has(n)) return { v: 1 };
  return [...useWorldStore.getState().nations.keys()].filter((x) => isSovereign(x) && coastalNations().has(x) && sharesBorder(n, x)).map((x) => { const l = D().treaties[pairKey(n, x)] ?? []; return { v: (givesPassage(l) ? 0.5 : 0) + (l.includes('TRADE') ? 0.5 : 0), by: x }; }).sort((a, b) => b.v - a.v)[0] ?? { v: 0 };
};

/** What the country sets out to do: what is written for it, or what its situation asks for. */
export function aimsFor(n: string): AimSpec[] {
  const own = AIMS[n]; if (own) return [...own];
  const s = getNationStat(n), out: AimSpec[] = [], per = s?.gdpPerCapita ?? 0, rich = per >= AIM.rich, poor = per < AIM.poor;
  out.push({ k: 'income', by: poor ? AIM.by.poor : rich ? AIM.by.rich : AIM.by.middle });
  if (!coastalNations().has(n)) out.push({ k: 'sea' });
  const nations = [...useWorldStore.getState().nations.keys()], foe = nations.filter((x) => x !== n && isSovereign(x) && isRival(n, x)).sort((a, b) => Number(sharesBorder(n, b)) - Number(sharesBorder(n, a)))[0];
  if (foe) out.push({ k: 'peace', who: [foe] });
  out.push({ k: 'climb', by: poor ? 10 : rich ? 5 : 8 });
  if (rich) out.push({ k: 'store', stock: 'OIL', turns: 20 }, { k: 'name', at: 60 }); else out.push({ k: 'schools', n: 3 });
  if (!isDependency(n) && out.length < AIM.most) out.push({ k: 'markets', n: 4 });
  return out.slice(0, AIM.most);
}

const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], count = (n: number) => NUMBER[n] ?? String(n);
const list = (l: readonly string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`), low = (id: StockId) => STOCKS[id].label.toLowerCase();
/** The aim in plain words, as it stands on the card before the start. */
export function aimSays(a: AimSpec, n: string): string {
  switch (a.k) {
    case 'income': return a.by === 2 ? 'Double what each of us earns' : `Each of us earns ${Math.round((a.by - 1) * 100)}% more`;
    case 'climb': return `Climb ${count(a.by)} places among the world's economies`;
    case 'first': return (S().nation === n ? S().start[n]?.rank ?? rankOfEconomy(n) : rankOfEconomy(n)) === 1 ? 'Stay the largest economy on earth' : 'Become the largest economy on earth';
    case 'sea': return 'Win a way to the sea';
    case 'peace': return a.who.every((x) => isRival(n, x)) ? `Make peace with ${list(a.who.map(nm))}` : `Win the trust of ${list(a.who.map(nm))}`;
    case 'allies': return `Win ${count(a.n)} sworn allies more`;
    case 'markets': return `Sign ${count(a.n)} trade treaties more`;
    case 'grow': return a.stock === 'FOOD' ? 'Grow all our own food' : `Make all our own ${low(a.stock)}`;
    case 'store': return `Enough ${low(a.stock)} in store that nobody can cut us off`;
    case 'safe': return `${count(a.years)[0].toUpperCase()}${count(a.years).slice(1)} years without losing a province`;
    case 'works': return `Finish ${count(a.n)} national projects`;
    case 'great': return a.n === GREAT_IDS.length ? 'Finish all three great works' : `Finish ${a.n === 1 ? 'one great work' : `${count(a.n)} great works`}`;
    case 'name': return 'A name the whole world respects';
    case 'schools': return `Open ${count(a.n)} schools and universities`;
    case 'land': return a.says;
    case 'fleet': return `Build ${count(a.n)} ships more`;
    case 'living': return 'A better life for everybody';
    case 'calm': return 'A people that stands behind its government';
  }
}
/** Where we work on it. */
const GO: Record<AimSpec['k'], TopicId> = {
  income: 'build.steps', climb: 'build.steps', first: 'build.steps', sea: 'world.countries', peace: 'world.countries', allies: 'world.countries', markets: 'world.countries', grow: 'build.steps', store: 'trade', safe: 'army.forces', works: 'build.projects', great: 'build.projects',
  name: 'people.standing', schools: 'build.now', land: 'world.countries', fleet: 'army.recruit', living: 'nation.living', calm: 'nation.living',
};

/** The figure an aim is about, today. */
function figure(a: AimSpec, n: string): number {
  const s = S();
  switch (a.k) {
    case 'income': return incomeOf(n);
    case 'climb': return -rankOfEconomy(n);
    case 'first': { const next = economies().ids.find((x) => x !== n); return gdpOf(n) / Math.max(1, next ? gdpOf(next) : 1); }
    case 'sea': return seaway(n).v;
    case 'peace': return a.who.reduce((t, x) => t + friendly(n, x), 0) / a.who.length;
    case 'allies': return sworn(n);
    case 'markets': return trades(n);
    case 'grow': return ownShare(n, a.stock);
    case 'store': return turnsHeld(n, a.stock);
    case 'safe': return (now() - s.whole) / YEAR_HOURS;
    case 'works': return Object.keys(doneBy(n)).length;
    case 'great': return GREAT_IDS.filter((g) => doneBy(n)[g] !== undefined).length;
    case 'name': return prestigeOf();
    case 'schools': return opened(n, s.at);
    case 'land': { const all = a.who.flatMap((x) => s.asked[x] ?? []); return all.length ? all.filter((p) => useWorldStore.getState().provinces.get(p)?.nationId === n).length / all.length : 0; }
    case 'fleet': return ships(n);
    case 'living': return livingView(n).living;
    case 'calm': return supportOf(n);
  }
}
/** One old enemy: at war nothing; a treaty with us, or liking us well enough, is peace. */
function friendly(n: string, x: string): number {
  const d = D(); if (d.wars[pairKey(n, x)]) return 0;
  const op = d.opinionOf(x, n); if (op >= AIM.liked || (op > 0 && (d.treaties[pairKey(n, x)] ?? []).length)) return 1;
  return 0.9 * clamp((op + 100) / (100 + AIM.liked));
}
/** What it must become, from what it is on the first day. */
function markOf(a: AimSpec, from: number): number {
  switch (a.k) {
    case 'income': return from * a.by;
    case 'climb': return Math.min(-1, from + a.by);
    case 'allies': case 'markets': case 'fleet': return from + a.n;
    case 'store': return a.turns;
    case 'safe': return a.years;
    case 'works': case 'great': case 'schools': return a.n;
    case 'name': return Math.min(98, Math.max(a.at, from + 10));
    case 'living': return Math.min(97, from + a.by);
    case 'calm': return Math.min(92, Math.max(a.at, from + 8));
    default: return 1;
  }
}
/** Years that whoever begins as the largest economy must stay it. */
const STAY = 10;
const startOf = (n: string): Start => ({ at: now(), income: incomeOf(n), rank: rankOfEconomy(n), living: livingView(n).living, calm: supportOf(n), name: n === playerActor() ? prestigeOf() : useVictories.getState().facts[n]?.fame ?? 40 });
/** The first look at our country writes down where it began. */
function ensure(): State | null {
  const us = playerActor(); if (!us || useEconomyStore.getState().ledger?.id !== us) return null;
  if (S().nation === us) return S();
  const specs = aimsFor(us), asked: Record<string, number[]> = {}; for (const a of specs) if (a.k === 'land') for (const x of a.who) asked[x] = provincesOf(x).filter((p) => !useWorldStore.getState().provinces.get(p)?.isSea);
  // (written without telling anybody: it is first asked for while the screen is being drawn, and whoever asks reads it right after)
  Object.assign(S(), { ...fresh(), nation: us, at: now(), land: provincesOf(us).length, whole: now(), asked, world: economies().world, start: { [us]: startOf(us) } });
  Object.assign(S(), { aims: specs.map((spec) => { const from = figure(spec, us); return { spec, from, to: markOf(spec, from) }; }) });
  return S();
}

export interface AimView { says: string; icon: PaintedName; progress: number; done: boolean; stands: string; go: TopicId; kind: AimSpec['k'] }
const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
function viewOf(b: AimBase, us: string): AimView {
  const a = b.spec, v = figure(a, us), says = aimSays(a, us), done = b.done !== undefined;
  const part = a.k === 'first' ? (S().start[us]?.rank === 1 ? clamp((now() - S().at) / (STAY * 52 * WEEK)) * (v >= 1 ? 1 : 0.5) : clamp(v)) : a.k === 'climb' && b.to <= b.from ? 1 : ['peace', 'sea', 'land', 'grow', 'store'].includes(a.k) ? clamp(v / b.to) : clamp((v - b.from) / Math.max(1e-9, b.to - b.from));
  const words = (): string => {
    switch (a.k) {
      case 'income': return `${usd(v)} a person; ${usd(b.to)} is the mark`;
      case 'climb': return `Number ${-v} today; we began as number ${-b.from} and want to be number ${-b.to}`;
      case 'first': return v >= 1 ? `We are the largest today${S().start[us]?.rank === 1 ? `; ${STAY} years of it is the mark` : ''}` : `We make ${Math.round(v * 100)}% of what the largest makes`;
      case 'sea': { const s = seaway(us); return s.v >= 1 ? 'The road to the sea is open' : s.by && s.v > 0 ? `Half way: ${nm(s.by)} ${(D().treaties[pairKey(us, s.by)] ?? []).includes('TRADE') ? 'trades with us; we still need the right of passage' : 'lets us pass; we still need a trade treaty'}` : 'It takes a neighbour with a coast: a trade treaty and the right of passage'; }
      case 'peace': { const left = a.who.filter((x) => friendly(us, x) < 1); return left.length ? `${list(left.map(nm))}: ${left.some((x) => D().wars[pairKey(us, x)]) ? 'we are at war' : 'not yet our friend'}` : 'Old enemies no more'; }
      case 'allies': return `${v} sworn to us; ${b.to} is the mark`;
      case 'markets': return `${v} trade treaties; ${b.to} is the mark`;
      case 'grow': return `Our own ground gives ${Math.round(v * 100)}% of what we use`;
      case 'store': return `${v >= 99 ? 'More than enough' : `Enough for ${Math.floor(v)} weeks`}; ${b.to} weeks is the mark`;
      case 'safe': return S().whole > S().at ? `${Math.floor(v)} of ${b.to} years, counted again since we last lost ground` : `${Math.floor(v)} of ${b.to} years`;
      case 'works': case 'great': case 'schools': return `${v} of ${b.to} done`;
      case 'name': return `Our name stands at ${Math.round(v)}; ${b.to} is the mark`;
      case 'land': return `${Math.round(v * 100)}% of that ground is ours`;
      case 'fleet': return `${v} ships; ${b.to} is the mark`;
      case 'living': return `Life stands at ${Math.round(v)} of 100; ${Math.round(b.to)} is the mark`;
      case 'calm': return `Support stands at ${Math.round(v)} of 100; ${Math.round(b.to)} is the mark`;
    }
  };
  return { says, icon: a.k === 'store' && a.stock === 'FOOD' ? 'FOOD' as PaintedName : AIM_ICON[a.k], kind: a.k, progress: done ? 1 : part, done, stands: done ? `Reached on ${gameDate(b.done!)}` : words(), go: GO[a.k] };
}
/** Our aims, as they stand. */
export function aimsNow(): AimView[] { const s = ensure(); return s ? s.aims.map((b) => viewOf(b, s.nation!)) : []; }

/** Weekly, from the day's work: what was lost, what was reached. */
export function aimsWeek(h: number): void {
  const s = ensure(); if (!s) return;
  const us = s.nation!, week = Math.floor(h / WEEK); if (s.week >= week) return;
  const mine = provincesOf(us).filter((p) => !useWorldStore.getState().provinces.get(p)?.isSea), land = mine.length, gone = land < s.land || mine.some((p) => controllerOf(p) !== us);
  const start = { ...s.start }; for (const r of useVictories.getState().rivals) start[r] ??= startOf(r);
  useAims.setState({ week, land, start, ...(gone ? { whole: h } : {}) });
  const aims = S().aims; let changed = false;
  const next = aims.map((b) => {
    if (b.done !== undefined) return b;
    const v = viewOf(b, us); if (v.progress < 1) return b;
    changed = true;
    deed(AIM.support, `Reached: ${v.says.toLowerCase()}`);
    gainPrestige(AIM.fame, `an aim of ours: ${v.says.toLowerCase()}`);
    useTimeline.getState().record({ at: h, name: `${nm(us)}: ${v.says}`, category: 'politics', nations: [us], importance: 2, summary: `${v.says}: done.`, detail: v.stands, links: [] });
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity: 'CRITICAL', headline: `We did it: ${v.says.charAt(0).toLowerCase()}${v.says.slice(1)}`, detail: `${v.stands}. ${aims.length - aims.filter((x) => x.done !== undefined).length - 1 || 'None'} of our aims are left.`, topic: 'nation.goal' } as never);
    return { ...b, done: h };
  });
  if (changed) useAims.setState({ aims: next });
}

/* ---- glory ------------------------------------------------------------------------------------------------------------------------- */

export interface GloryPart { id: keyof typeof GLORY.parts; label: string; points: number; of: number; says: string }
export interface Glory { nation: string; total: number; parts: GloryPart[] }
/** What was made of a country since the start, 0 to 100. Our rivals are counted the same way; their aim is half of the world. */
export function gloryOf(n: string): Glory {
  const s = ensure(), b = s?.start[n], P = GLORY.parts; if (!s || !b) return { nation: n, total: 0, parts: [] };
  const world = economies().world / Math.max(1, s.world), grew = incomeOf(n) / Math.max(1, b.income), ratio = grew / Math.max(0.01, world), rank = rankOfEconomy(n), us = n === s.nation, name = us ? prestigeOf() : useVictories.getState().facts[n]?.fame ?? b.name;
  const aims = us ? s.aims.map((a) => viewOf(a, n)) : [], reached = aims.filter((a) => a.done).length, dLife = livingView(n).living - b.living, dCalm = supportOf(n) - b.calm;
  const part = (id: keyof typeof P, label: string, x: number, says: string): GloryPart => ({ id, label, points: Math.round(clamp(x) * P[id]), of: P[id], says });
  const parts = [
    part('aims', us ? 'Our aims' : 'Their aim', us ? aims.reduce((t, a) => t + (a.done ? 1 : 0.6 * a.progress), 0) / Math.max(1, aims.length) : progressOf(n), us ? `${reached} of ${aims.length} reached` : `${Math.round(progressOf(n) * 100)}% of the way to half the world`),
    part('richer', 'Richer people', 0.5 + (0.5 * Math.log(Math.max(0.01, ratio))) / Math.log(GLORY.richer), `Each person earns ${grew >= 1 ? `${Math.round((grew - 1) * 100)}% more` : `${Math.round((1 - grew) * 100)}% less`} than at the start; the world ${Math.round((world - 1) * 100)}% more`),
    part('climbed', 'A higher place', 0.4 + (0.6 * Math.log(b.rank / rank)) / GLORY.climbed, rank === b.rank ? `Number ${rank} among the economies, as at the start` : `From number ${b.rank} to number ${rank} among the economies`),
    part('people', 'Life at home', 0.5 + (0.5 * (dLife + dCalm)) / 2 / GLORY.people, `Life ${dLife >= 0 ? 'better' : 'worse'} by ${Math.abs(Math.round(dLife))}, support ${dCalm >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(dCalm))}`),
    part('name', 'A good name', 0.5 * (name / 100) + 0.5 * (0.4 + (name - b.name) / 50), `${Math.round(name)} of 100; we began at ${Math.round(b.name)}`.replace('we began', us ? 'we began' : 'they began')),
  ];
  return { nation: n, total: parts.reduce((t, p) => t + p.points, 0), parts };
}
/** We and our rivals, the most glorious first. */
export const gloryTable = (): Glory[] => { const s = ensure(); if (!s) return []; return [s.nation!, ...useVictories.getState().rivals.filter((x) => s.start[x])].map(gloryOf).sort((a, b) => b.total - a.total || (a.nation < b.nation ? -1 : 1)); };
