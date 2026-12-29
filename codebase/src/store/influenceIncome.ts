/** What a turn brings each country in Influence, line by line (config/influence SOURCES), and the turn itself. The card that explains it, the figure on the bar and the turn all read `influenceRows`. */
import { work } from '@/sim/buildingChannel';
import { bindsToFight } from '@/config/diplomacy';
import { GROUNDS } from '@/config/diplomacyDictionary';
import { INFLUENCE, SOURCES, type SourceId } from '@/config/influence';
import { LANDMARKS, WONDERS } from '@/config/landmarks';
import type { Bits } from '@/sim/bits';
import { laidOn, pactsOf } from '@/sim/pairIndex';
import { effectiveForeignPolicyNation, hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { dealsNow } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { influenceOf, useInfluence } from '@/store/influence';
import { heldBy } from '@/store/landmarks';
import { councilNow } from '@/store/orgStore';
import { rankInfluence } from '@/store/producers';
import { prestigeOf } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { nameInWorld } from '@/store/victories';
import { useWarLedger } from '@/store/warLedger';
import { useWorldStore } from '@/store/worldStore';
import { zoneHolder } from '@/store/zoneHold';

const D = () => useDiplomacyStore.getState();
const hours = () => useSimStore.getState().gameHours;
const TURN_H = 168;
/** Every country that speaks for itself. */
export const speakers = (): string[] => [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n) && !hasNoGovernment(n) && effectiveForeignPolicyNation(n) === n).sort();

/** The countries that think well of `n`. */
export const friendsOf = (n: string, all: readonly string[] = speakers()): string[] => all.filter((x) => x !== n && D().opinionAbove(x, n, INFLUENCE.friendOver));

/** What is asked of the whole world at once: exercises under way, landmarks held, and who sits on the Council. */
interface World { drills: Map<string, Set<string>>; sights: Map<string, number>; council: readonly string[]; bad: Set<string> }
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
const drillsNow = (): World['drills'] => { const m: World['drills'] = new Map(); for (const u of useUnitStore.getState().units) if (u.order?.kind === 'EXERCISE' && u.order.partner) { const s = m.get(u.nation); if (s) s.add(u.order.partner); else m.set(u.nation, new Set([u.order.partner])); } return m; };
/** Whoever began a war that still goes on and had no reason for it. */
const groundless = (): Set<string> => new Set(Object.keys(D().wars).flatMap((k) => { const r = useWarLedger.getState().wars[k]; return r && r.reason === GROUNDS.none.words ? [r.attacker] : []; }));
function lookRound(): World {
  const sights = new Map<string, number>();
  for (const l of LANDMARKS) bump(sights, controllerOf(l.pid)); for (const w of WONDERS) bump(sights, zoneHolder(w.zone));
  return { drills: drillsNow(), sights, council: councilNow(hours()), bad: groundless() };
}

export interface InfluenceRow { id: SourceId; label: string; /** How many of them there are. */ n: number; sum: number }
const line = (id: SourceId, n: number): InfluenceRow => { const s = SOURCES[id], raw = n * s.each; return { id, label: s.label, n, sum: s.each < 0 ? Math.max(s.most, raw) : Math.min(s.most, raw) }; };
function rowsOf(n: string, w: World, friends: number): InfluenceRow[] {
  const pacts = pactsOf(D().treaties, n), us = n === playerActor(), deals = dealsNow();
  const rows = [
    line('base', 1), line('standing', us ? prestigeOf() : nameInWorld(n)), line('friends', friends),
    line('allies', pacts.filter(([, l]) => l.some((t) => bindsToFight([t]))).length), line('treaties', pacts.reduce((k, [, l]) => k + l.length, 0)),
    line('exercises', w.drills.get(n)?.size ?? 0), line('wonders', w.sights.get(n) ?? 0), line('makers', rankInfluence(n)), line('institutes', work.duty(n, 'influence')), line('seat', w.council.includes(n) ? 1 : 0),
    line('sanctioned', laidOn(D().sanctions, n).length), line('badWar', w.bad.has(n) ? 1 : 0),
    line('debt', (us ? Object.values(deals.owing).some((o) => o.missed > 0) : deals.lent.some((l) => l.borrower === n && l.missed > 0)) ? 1 : 0),
  ].filter((r) => r.n > 0 && Math.abs(r.sum) > 1e-9);
  const sum = rows.reduce((k, r) => k + r.sum, 0);
  if (sum < INFLUENCE.least) rows.push({ id: 'least', label: SOURCES.least.label, n: 1, sum: INFLUENCE.least - sum });
  return rows;
}
/** Where a country's Influence comes from, a turn, counted now. */
export function influenceRows(n: string): InfluenceRow[] {
  const h = heldBy(n);
  return rowsOf(n, { drills: drillsNow(), sights: new Map([[n, h.landmarks.length + h.wonders.length]]), council: councilNow(hours()), bad: groundless() }, friendsOf(n).length);
}
const total = (rows: readonly InfluenceRow[]): number => rows.reduce((k, r) => k + r.sum, 0);
let kept: { key: string; units: unknown; n: string; v: number } | null = null;
/** ...and all of it together: asked by the bar after every click, so it is counted anew only when something has changed. */
export function influenceIncome(n: string): number {
  const units = useUnitStore.getState().units, key = `${n}:${hours()}:${D().rev}:${Math.round(prestigeOf() * 10)}`;
  if (!kept || kept.key !== key || kept.units !== units || kept.n !== n) kept = { key, units, n, v: total(influenceRows(n)) };
  return kept.v;
}
/** What the next turn really adds: nothing goes in above the most that can be held. */
export const influenceNext = (n: string): number => Math.min(INFLUENCE.most - influenceOf(n), influenceIncome(n));

/** A new turn has begun since they last came in. */
export const influenceDue = (h: number): boolean => useInfluence.getState().turn !== Math.floor(h / TURN_H);
/** Once a turn: everybody's points come in. */
export function* influenceSteps(h: number): Bits {
  const turn = Math.floor(h / TURN_H), was = useInfluence.getState();
  if (was.turn === turn) return;
  if (was.turn < 0 || turn < was.turn) { useInfluence.setState({ turn }); return; }
  const w = lookRound(), us = playerActor(), all = speakers(), income: Record<string, number> = {}, friends: Record<string, number> = {};
  for (const [i, n] of all.entries()) {
    const old = was.friends[n];
    friends[n] = n === us || old === undefined || i % INFLUENCE.recount === turn % INFLUENCE.recount ? friendsOf(n, all).length : old;
    income[n] = total(rowsOf(n, w, friends[n]));
    if (i % 8 === 7) yield;
  }
  useInfluence.setState((s) => ({ turn, income, friends, points: Object.fromEntries(all.map((n) => [n, Math.min(INFLUENCE.most, (s.points[n] ?? INFLUENCE.start) + income[n])])) }));
}
