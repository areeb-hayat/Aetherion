/** The great events of the world, one in each age (config/ages): what strikes, whom, and until when. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AGES, EVENT, EVENTS, EVENT_IDS, type AgeId, type EventId } from '@/config/ages';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { publishWorldPrices } from '@/sim/market';
import { latitudeOf } from '@/sim/movement';
import { nationLedger } from '@/sim/nationLedger';
import { unit } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { ageAt, ageStart } from '@/store/age';
import { addBoost } from '@/store/boosts';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { pushUnrestMany } from '@/store/emblemStore';
import { useNotificationStore } from '@/store/notificationStore';
import { paceNow } from '@/store/pace';
import { doneBy } from '@/store/projects';
import { knows } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import { useWorldStore } from '@/store/worldStore';

const WEEK = 168;
export interface Struck { id: EventId; age: AgeId; from: number; until: number; nation?: string; /** We had not what softens it when it struck; should we get it, the rest of the time goes easier. */ missed?: true }
interface State {
  week: number;
  /** Drawn when the campaign begins: which of an age's events comes. */
  luck: number;
  /** The last age we were told of. */
  shown: AgeId;
  past: Struck[];
  /** What waits to be read: a new age, or an event. */
  card: { age: AgeId } | { event: EventId } | null;
}
/** The one draw of a campaign, made when it begins and saved with it. The checks replay a campaign with the same draw. */
export const draw = { luck: (): number => Math.floor(Math.random() * 1e6) };
const fresh = (): State => ({ week: -1, luck: draw.luck(), shown: 0, past: [], card: null });
export const useWorldEvents = create<State>()(persist(fresh, { name: 'aetherion-world-events', version: 1, storage: deferredStorage<State>(), onRehydrateStorage: () => () => publishEvents() }));
export const resetWorldEvents = (): void => { useWorldEvents.setState(fresh(), true); publishWorldPrices({}); };

const S = () => useWorldEvents.getState(), nm = (n?: string) => (n ? useWorldStore.getState().nations.get(n)?.name ?? '' : '');
const gdp = (n: string) => nationLedger(n)?.gdp ?? 0;
export const wordsOf = (e: Struck, s: string): string => s.replace(/\{nation\}/g, nm(e.nation));
/** What goes on now. */
export const running = (h: number = useSimStore.getState().gameHours): Struck[] => S().past.filter((e) => h < e.until);
/** World prices follow from what goes on: told to the market again after loading. */
export function publishEvents(h: number = useSimStore.getState().gameHours): void {
  const sum: Record<string, number> = {};
  for (const e of running(h)) for (const [c, by] of Object.entries(EVENTS[e.id].price ?? {})) sum[c] = (sum[c] ?? 0) + by;
  publishWorldPrices(sum);
}
/** The turn the great event of an age comes. */
export const eventTurn = (i: AgeId): number => Math.round(ageStart(i) + ((i < 2 ? ageStart(i + 1) : paceNow().turns) - ageStart(i)) * AGES[i].event);

/** What of ours changes how an event treats us, and by how much growth a year. */
const SOFTENS: Partial<Record<EventId, { has: (n: string) => boolean; by: number }>> = {
  plague: { has: (n) => doneBy(n).health !== undefined, by: -EVENT.plague.growth * EVENT.plague.healthy }, machine: { has: (n) => knows(n, EVENT.machine.knows), by: EVENT.machine.growth - EVENT.machine.rest },
};
/** One strikes: growth, unrest and prices change for those it concerns. */
export function strike(id: EventId, h: number): Struck {
  const D = EVENTS[id], us = playerActor() ?? '', all = [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n) && gdp(n) > 0), boost = (n: string, by: number, years: number) => addBoost(n, D.label, by, years, h);
  const e: Struck = { id, age: D.age, from: h, until: h + Math.max(8, Math.round(D.turns / paceNow().speed)) * WEEK };
  if (id === 'grain') pushUnrestMany(all.filter((n) => (nationLedger(n)?.development ?? 1) < EVENT.grain.poor).map((n) => [n, EVENT.grain.unrest]));
  if (id === 'plague') for (const n of all) boost(n, EVENT.plague.growth * (doneBy(n).health !== undefined ? EVENT.plague.healthy : 1), EVENT.plague.years);
  if (id === 'giant') {
    const g = EVENT.giant, d = useDiplomacyStore.getState(); e.nation = all.filter((n) => n !== us).sort((a, b) => gdp(b) - gdp(a))[0];
    boost(e.nation, g.growth, g.years); pushUnrestMany([[e.nation, g.unrest]]);
    for (const n of all) if (n !== e.nation && d.opinionOf(n, e.nation) > 30) boost(n, g.friends, g.years);
  }
  if (id === 'heat') for (const n of all) { const c = capitalProvinceOf(n), at = c === null ? 40 : Math.abs(latitudeOf(c)); if (at < EVENT.heat.hot) boost(n, EVENT.heat.loss, EVENT.heat.years); else if (at > EVENT.heat.cold) boost(n, EVENT.heat.gain, EVENT.heat.years); }
  if (id === 'machine') for (const n of all) boost(n, knows(n, EVENT.machine.knows) ? EVENT.machine.growth : EVENT.machine.rest, EVENT.machine.years);
  if (us && SOFTENS[id] && !SOFTENS[id]!.has(us)) e.missed = true;
  useWorldEvents.setState((s) => ({ past: [...s.past, e], card: { event: id } })); publishEvents(h);
  const detail = `${wordsOf(e, D.says)} ${D.does.map((x) => wordsOf(e, x)).join('. ')}.`;
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'GLOBAL', kind: 'race', severity: 'HIGH', headline: D.label, detail, topic: 'nation.goal', about: [us] });
  useTimeline.getState().record({ at: h, name: D.label, category: 'economy', nations: e.nation ? [e.nation] : [us], pid: (e.nation ? capitalProvinceOf(e.nation) : null) ?? undefined, importance: 3, summary: D.does.map((x) => wordsOf(e, x)).join('. '), detail, links: [] });
  return e;
}
/** Which of its events an age brings in this campaign. */
export const dueIn = (i: AgeId): EventId => { const of = EVENT_IDS.filter((x) => EVENTS[x].age === i); return of[Math.floor(unit(`event:${S().luck}:${i}`) * of.length)]; };

export function worldEventsWeek(h: number): void {
  const week = Math.floor(h / WEEK), s = S(), age = ageAt(h);
  if (!playerActor() || s.week === week) return;
  useWorldEvents.setState({ week });
  if (age > s.shown) {
    useWorldEvents.setState({ shown: age, card: { age } });
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'GLOBAL', kind: 'race', severity: 'MEDIUM', headline: `${AGES[age].label} begins`, detail: AGES[age].says, topic: 'nation.goal', about: [playerActor()!] });
    useTimeline.getState().record({ at: h, name: `${AGES[age].label} begins`, category: 'politics', nations: [playerActor()!], importance: 3, summary: AGES[age].says, detail: AGES[age].says, links: [] });
  }
  const us = playerActor()!;
  for (const e of running(h)) if (e.missed && SOFTENS[e.id]?.has(us)) {
    addBoost(us, EVENTS[e.id].label, SOFTENS[e.id]!.by, ((e.until - h) / WEEK / 52) * paceNow().speed, h);
    useWorldEvents.setState((x) => ({ past: x.past.map((q) => (q.from === e.from ? { ...q, missed: undefined } : q)) }));
  }
  for (const e of s.past) if (h >= e.until && h - e.until < WEEK) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'GLOBAL', kind: 'race', severity: 'LOW', headline: `${EVENTS[e.id].label}: it is over`, detail: `It lasted ${turnsText(Math.round((e.until - e.from) / WEEK))}.`, topic: 'nation.goal', about: [playerActor()!] });
  if (week >= eventTurn(age) && !s.past.some((e) => e.age === age)) strike(dueIn(age), h);
  else publishEvents(h);
}
