/**
 * Winning (docs/SPEC_DOMINATION.md 15): half of the world's land and half of its people, held by one country and its vassals. Counted once a turn for every country that
 * matters, from what is really on the map. The name other countries have in the world is kept here too, and what the ending needs to tell the story.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { GAME, VICTORY, fameStep } from '@/config/victories';
import { bindsToFight } from '@/config/diplomacy';
import { gameDate } from '@/lib/format';
import { getNationStat } from '@/features/menu/nationStats';
import { whole, type Bits } from '@/sim/bits';
import { inDefencePact, isRival, pairKey } from '@/sim/diplomacy';
import { nationLedger } from '@/sim/nationLedger';
import { distanceKm } from '@/sim/movement';
import { capitalProvinceOf } from '@/sim/territory';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { sovereigns } from '@/store/orgStore';
import { wantsOut } from '@/store/peoples';
import { peopleOf } from '@/store/provinceLife';
import { usePoliticsStore } from '@/store/politicsStore';
import { prestigeOf } from '@/store/prestige';
import { sharesBorder } from '@/store/pretexts';
import { takeFame } from '@/store/projects';
import { infamyOf, lordOf } from '@/store/statecraft';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const WEEK = 168;
/** What a country has, measured once a turn: its output, its part of the world's land and people (vassals counted in, land it only occupies at half), and its name. */
export interface Facts { gdp: number; land: number; people: number; fame: number }
export interface Won { nation: string; at: number }
interface Point { at: number; gdp: number; land: number; name: number }
interface State {
  start: { at: number; gdp: number; land: number; people: number } | null;
  /** The countries we are measured against. */ rivals: string[];
  facts: Record<string, Facts>; fame: Record<string, number>; story: Point[];
  /** How far up the warnings each country has gone. */ told: Record<string, number>;
  /** Who owned what when we began, by province number: the owner and how many in a row. */ then: string;
  won: Won | null; /** We play on after the end. */ on: boolean; week: number;
}
const fresh = (): State => ({ start: null, rivals: [], facts: {}, fame: {}, story: [], told: {}, then: '', won: null, on: false, week: -1 });
export const useVictories = create<State>()(persist(fresh, { name: 'aetherion-victories', version: 2, storage: deferredStorage<State>(), migrate: fresh }));
export const resetVictories = (): void => useVictories.setState(fresh(), true);

const S = () => useVictories.getState(), D = () => useDiplomacyStore.getState();
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const gdpOf = (n: string): number => { const own = useEconomyStore.getState().ledger; return (own && own.id === n ? own : nationLedger(n))?.gdp ?? 0; };

/** The owners of all land today, short enough to keep in a save. */
function owners(): string {
  const runs: [string, number][] = [];
  for (const p of [...useWorldStore.getState().provinces.values()].filter((x) => !x.isSea).sort((a, b) => a.id - b.id)) { const last = runs[runs.length - 1]; if (last?.[0] === p.nationId) last[1]++; else runs.push([p.nationId ?? '', 1]); }
  return runs.map(([n, k]) => `${n}:${k}`).join(',');
}
/** ...and read back: the owner of each province on the first day. */
export function ownersThen(): Map<number, string> {
  const ids = [...useWorldStore.getState().provinces.values()].filter((x) => !x.isSea).map((p) => p.id).sort((a, b) => a - b), out = new Map<number, string>(); let i = 0;
  for (const part of S().then.split(',')) { const m = /^(.*):(\d+)$/.exec(part); if (m) for (let k = Number(m[2]); k > 0; k--) out.set(ids[i++], m[1]); }
  return out;
}

const openingFame = (n: string): number => { const s = getNationStat(n), g = s ? s.population * s.gdpPerCapita : 0; return Math.round(25 + 45 * Math.min(1, Math.sqrt(g / 8e12))); };
/** The name another country has in the world, 0 to 100 (ours is store/prestige). */
export const nameInWorld = (n: string): number => S().fame[n] ?? openingFame(n);
/** Whom we are measured against: countries of about our weight, sooner a neighbour or an old enemy; the last place goes to the strongest country that is not in yet. */
export function pickRivals(us: string, many: number): string[] {
  // each country is weighed once: a sort asks for the same one dozens of times
  const once = (f: (n: string) => number) => { const m = new Map<string, number>(); return (n: string): number => { let v = m.get(n); if (v === undefined) m.set(n, (v = f(n))); return v; }; };
  const gdp = once(gdpOf), g = gdp(us), home = capitalProvinceOf(us), far = (n: string) => { const c = capitalProvinceOf(n); return home !== null && c !== null ? distanceKm(home, c) : 9000; };
  const all = sovereigns().filter((n) => n !== us && !lordOf(n) && gdp(n) > 0 && !bindsToFight(D().treaties[pairKey(us, n)] ?? []));
  const fit = once((n) => -Math.abs(Math.log(gdp(n) / Math.max(1, g))) + (isRival(us, n) ? 1.6 : 0) + (sharesBorder(us, n) ? 0.6 : 0) - (inDefencePact(us, n) ? 0.8 : 0) - far(n) / 9000);
  const picked = [...all].sort((a, b) => fit(b) - fit(a) || (a < b ? -1 : 1)).slice(0, many - 1), top = [...all].sort((a, b) => gdp(b) - gdp(a)).find((n) => !picked.includes(n));
  return [...picked, ...(top ? [top] : [])];
}

/** Each country's part of the world's land and people as they are today. A vassal's ground is its lord's; ground somebody else stands on counts half for each; a province that wants a country of its own
 *  counts half for its owner; what has broken away counts for nobody. */
export const holdings = (): Held => whole(holdingsSteps());
type Held = Map<string, { land: number; people: number }>;
function* holdingsSteps(): Bits<Held> {
  const broken = usePoliticsStore.getState().breakaways, control = useUnitStore.getState().control, out = new Map<string, { land: number; people: number }>(), lords = new Map<string, string>();
  const top = (n: string) => { let l = lords.get(n); if (l === undefined) lords.set(n, (l = lordOf(n) ?? n)); return l; };
  const give = (n: string, a: number, p: number) => { const l = top(n), e = out.get(l); if (e) { e.land += a; e.people += p; } else out.set(l, { land: a, people: p }); };
  let land = 0, people = 0, i = 0;
  for (const p of useWorldStore.getState().provinces.values()) {
    if (++i % 600 === 0) yield;
    if (p.isSea || !p.nationId || !(p.data.population > 0)) continue;
    const a = p.data.area ?? 0, k = peopleOf(p.id), by = control[p.id]; land += a; people += k;
    if (broken[p.id]) continue;
    if (by && by !== p.nationId) { give(by, a * GAME.occupied, k * GAME.occupied); give(p.nationId, a * (1 - GAME.occupied), k * (1 - GAME.occupied)); } else { const part = wantsOut(p.id) ? GAME.unhappy : 1; give(p.nationId, a * part, k * part); }
  }
  for (const e of out.values()) { e.land /= land || 1; e.people /= people || 1; }
  return out;
}
/** Every country that is counted: ours, our rivals, the richest, and whoever holds much of the world. */
const field = (us: string, held: Map<string, { land: number; people: number }>): string[] => {
  const rich = [...useWorldStore.getState().nations.keys()].filter((n) => (getNationStat(n)?.gdpPerCapita ?? 0) > 0).map((n) => { const s = getNationStat(n)!; return [n, s.population * s.gdpPerCapita] as const; }).sort((a, b) => b[1] - a[1]).slice(0, VICTORY.field).map(([n]) => n);
  return [...new Set([us, ...S().rivals, ...rich, ...[...held].filter(([, x]) => x.land > 0.03 || x.people > 0.03).map(([n]) => n)])].filter((n) => useWorldStore.getState().nations.has(n));
};

/** How far a country is, 0 to 1: both halves are needed, so the smaller part counts. */
export function progressOf(n: string): number { const f = S().facts[n]; return f ? clamp(Math.min(f.land / GAME.land, f.people / GAME.people)) : 0; }
export const share = (x: number): string => `${x >= 0.1 ? Math.round(x * 100) : (x * 100).toFixed(1)}%`;
export const standsOf = (n: string): string => { const f = S().facts[n]; return f ? `${share(f.land)} of the land, ${share(f.people)} of the people` : ''; };
export interface Standing { nation: string; progress: number; land: number; people: number; stands: string; us: boolean }
/** We and the others, the furthest first; ours is always in it. */
export function table(many = 5): Standing[] {
  const us = playerActor() ?? '', f = S().facts, all = Object.keys(f).map((n): Standing => ({ nation: n, progress: progressOf(n), land: f[n].land, people: f[n].people, stands: standsOf(n), us: n === us })).sort((a, b) => b.land + b.people - a.land - a.people || (a.nation < b.nation ? -1 : 1));
  const top = all.slice(0, many); return top.some((x) => x.us) || !f[us] ? top : [...top.slice(0, many - 1), all.find((x) => x.us)!];
}

const say = (h: number, headline: string, detail: string, high: boolean) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DIPLOMATIC', kind: 'race', severity: high ? 'HIGH' : 'MEDIUM', headline, detail, topic: 'nation.goal', about: [playerActor() ?? ''] });
function warn(us: string, h: number, first: boolean): void {
  const told = { ...S().told };
  for (const n of Object.keys(S().facts)) {
    const p = progressOf(n), level = VICTORY.warnAt.filter((x) => p >= x).length;
    if (level > (told[n] ?? 0) && !first) say(h, n === us ? 'We are close to holding half of the world' : `${nm(n)} is on its way to rule the world`, `${standsOf(n)}. Half of both wins. ${n === us ? 'Hold on to it.' : 'Arm those it means to take, or take from it.'}`, level >= 2);
    if (level > (told[n] ?? 0)) told[n] = level;
  }
  useVictories.setState({ told });
}

/** Once a turn: count, keep the story, and see whether somebody has won. */
export const victoriesWeek = (h: number): void => whole(victoriesSteps(h));
export function* victoriesSteps(h: number): Bits {
  const week = Math.floor(h / WEEK), us = playerActor(), s0 = S();
  if (!us || s0.week === week || gdpOf(us) <= 0) return;
  const first = !s0.start;
  if (first) useVictories.setState({ rivals: pickRivals(us, GAME.rivals), then: owners() });
  const held = yield* holdingsSteps(), who = field(us, held), F = VICTORY.fame, fame = { ...S().fame }, got = takeFame(), began = new Set(Object.values(D().wars).map((w) => w.attacker)), facts: Record<string, Facts> = {};
  for (const n of who) {
    if (n !== us) {
      const was = fame[n] ?? openingFame(n), month = fameStep(was, F.month) + (began.has(n) ? F.atWar : 0) + F.infamy * infamyOf(n) - Math.max(0, was - F.fadeFrom) * F.fade;
      fame[n] = Math.max(0, Math.min(F.most, was + (month * 7) / 30 + fameStep(was, got[n] ?? 0)));
    }
    facts[n] = { gdp: gdpOf(n), land: held.get(n)?.land ?? 0, people: held.get(n)?.people ?? 0, fame: n === us ? prestigeOf() : fame[n] };
  }
  const mine = facts[us];
  useVictories.setState((s) => ({ week, fame, facts, start: s.start ?? { at: h, gdp: mine.gdp, land: mine.land, people: mine.people }, story: week % 4 ? s.story : [...s.story, { at: h, gdp: mine.gdp, land: mine.land, name: mine.fame }].slice(-400) }));
  warn(us, h, first);
  if (S().won) return;
  const winner = who.find((n) => progressOf(n) >= 1);
  if (winner) useVictories.setState({ won: { nation: winner, at: h } });
}
export const playOn = (): void => useVictories.setState({ on: true });
