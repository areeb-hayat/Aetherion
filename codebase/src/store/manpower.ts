/**
 * The people a war takes (S12, war spec 22.2 and 22.7): the pool of service age, how far the country is called up, whether its factories work for the war, and what a
 * war costs once it is over. The same rules for every country. Saved with the campaign ('aetherion-manpower').
 */
import { work } from '@/sim/buildingChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { AFTER_WAR, MOBILISE, PROPAGANDA, SERVICE, WAR_ECONOMY, type Level, type Story } from '@/config/govern';
import { YEAR_HOURS } from '@/config/economy';
import { TURN_DAYS } from '@/config/stockpiles';
import { MANPOWER, ORBAT, type UnitType } from '@/config/units';
import { atHome, newLandLost, PEACETIME, setHomeSource, type HomeView } from '@/sim/homeChannel';
import { populationNow } from '@/sim/nationLedger';
import { policyOf } from '@/sim/policy';
import { domainOfType } from '@/sim/units';
import { isSovereign } from '@/sim/sovereignty';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { getNationStat } from '@/features/menu/nationStats';
import { spendTreasury } from '@/engine/engineSingleton';
import { unit } from '@/sim/people';
import { aiPay } from '@/store/aiTreasury';
import { temperOf } from '@/store/aiTemper';
import { moveTrust } from '@/store/bonds';
import { losePrestige } from '@/store/prestige';
import { peoples } from '@/sim/peoples';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { pushUnrestMany } from '@/store/emblemStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { landBorder, useUnitStore } from '@/store/unitStore';
import { useWarLedger } from '@/store/warLedger';
import { mourned } from '@/store/warMood';
import { useWorldStore } from '@/store/worldStore';
import { gameDate, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';

const TURN = TURN_DAYS * 24;
/** Where it stands, where it is going, and when it gets there. */
interface Step { now: Level; to: Level; at: number }
interface Works { on: boolean; to: boolean; at: number; since: number }
export interface Bill { nation: string; foe: string; perYear: number; until: number }
interface State {
  level: Record<string, Step>;
  works: Record<string, Works>;
  /** What each government tells its people about the war (none: nothing). */
  story: Record<string, Story>;
  /** Soldiers lost and not yet replaced by those who grow up; as of an hour. */
  lost: Record<string, { v: number; at: number }>;
  /** Soldiers lost in a war that is still on, by "country|war", for the bill afterwards. */
  fallen: Record<string, number>;
  /** Soldiers of the first day's units that were sold or disbanded: they can be called again. */
  home: Record<string, number>;
  bills: Bill[];
  /** Wars whose bill has been drawn up. */
  billed: string[];
  month: number;
}
const fresh = (): State => ({ level: {}, works: {}, story: {}, lost: {}, fallen: {}, home: {}, bills: [], billed: [], month: 0 });
export const useManpower = create<State>()(persist(fresh, { name: 'aetherion-manpower', version: 1, storage: deferredStorage<State>() }));
export const resetManpower = () => useManpower.setState(fresh(), true);

const S = () => useManpower.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor();
const name = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const news = (severity: 'INFO' | 'MEDIUM' | 'HIGH', headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DOMESTIC', severity, headline, detail });

/* ---- the pool -------------------------------------------------------------------------------------------------------------------------- */

/** Soldiers one unit of this kind takes. */
export const crewSize = (type: UnitType): number => { const d = domainOfType(type); return d === 'land' ? ORBAT.brigadeSlice : MANPOWER[d as 'air'] ?? 0; };

let drawnMemo: { units: unknown; m: Map<string, number> } | null = null;
/** Everyone in the units raised in this campaign, forming ones too. */
function drawn(nation: string): number {
  const units = useUnitStore.getState().units;
  if (drawnMemo?.units !== units) {
    const m = new Map<string, number>();
    for (const u of units) if (u.upkeep !== undefined) m.set(u.nation, (m.get(u.nation) ?? 0) + crewSize(u.type));
    drawnMemo = { units, m };
  }
  return drawnMemo.m.get(nation) ?? 0;
}

/** A unit is gone, its people are not (one raised in this campaign is counted by `drawn`, and leaves it by itself). */
export function peopleHome(n: string, u: { type: UnitType; upkeep?: number }): void { if (u.upkeep === undefined) useManpower.setState((s) => ({ home: { ...s.home, [n]: (s.home[n] ?? 0) + crewSize(u.type) } })); }
const draft = (n: string) => Math.max(0, Math.min(2, policyOf(n)?.CONSCRIPTION ?? 0));
export const levelOf = (n: string): Level => S().level[n]?.now ?? 0;
export const goingTo = (n: string): Step | null => { const s = S().level[n]; return s && s.to !== s.now ? s : null; };

export interface Pool { cap: number; serving: number; lost: number; left: number }
export function poolOf(n: string): Pool {
  const cap = populationNow(n) * (1 - newLandLost(n)) * MANPOWER.workingShare * SERVICE.share[draft(n)] * MOBILISE.levels[levelOf(n)].pool * (1 + work.duty(n, 'men')) * peoples.willing(n);
  const l = S().lost[n], lost = l ? Math.max(0, l.v - (cap * SERVICE.refill * (now() - l.at)) / YEAR_HOURS) : 0, serving = drawn(n);
  return { cap, serving, lost, left: Math.max(0, cap - serving - lost + (S().home[n] ?? 0)) };
}
const thousands = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : v >= 1000 ? `${Math.round(v / 1000)} thousand` : String(Math.round(v)));
/** Why `n` cannot find the people for one more unit, or null. A country with nobody raised yet always finds its first. */
export function poolShort(n: string, type: UnitType): string | null {
  const need = crewSize(type), p = poolOf(n);
  if (need <= p.left || p.serving + p.lost === 0) return null;
  return `Too few people of service age: it takes ${thousands(need)}, ${thousands(p.left)} are left. ${levelOf(n) < 2 ? 'Call more up' : 'Draft more'}, or let the losses heal`;
}

/** What battles cost in soldiers (store/timeline, as a battle ends). */
export function soldiersLost(n: string, men: number, war?: string): void {
  mourned(n, men);
  if (men <= 0 || !n) return;
  const p = poolOf(n), dead = men * SERVICE.dead;
  useManpower.setState((s) => ({ lost: { ...s.lost, [n]: { v: p.lost + dead, at: now() } }, ...(war ? { fallen: { ...s.fallen, [`${n}|${war}`]: (s.fallen[`${n}|${war}`] ?? 0) + dead } } : {}) }));
}

/** The spirit a new unit starts with, by how its people were found: conscripts lose heart sooner. */
export const newcomers = (n: string): number => SERVICE.spirit[draft(n)];

/* ---- calling up, and the factories ----------------------------------------------------------------------------------------------------- */

/** Call up, or send home: it moves one step in a few turns. */
export function mobilise(to: Level, n = me()!): { ok: boolean; reason?: string } {
  if (!n || !isSovereign(n)) return { ok: false, reason: 'Only a free country can' };
  const cur = S().level[n] ?? { now: 0 as Level, to: 0 as Level, at: 0 };
  if (cur.to === to) return { ok: false, reason: cur.now === to ? 'That is how things stand' : 'Under way already' };
  useManpower.setState((s) => ({ level: { ...s.level, [n]: { now: cur.now, to, at: now() + MOBILISE.turns * TURN } } }));
  if (n === me()) news('MEDIUM', `${to > cur.now ? 'We call the country up' : 'We send reservists home'}: ${MOBILISE.levels[to].label.toLowerCase()}`, `${MOBILISE.levels[to].says} Each step takes ${turnWord(MOBILISE.turns * TURN_DAYS)}.`);
  return { ok: true };
}
export const worksOf = (n: string): Works | undefined => S().works[n];
/** Turn the factories over to the war, or back. */
export function warFactories(on: boolean, n = me()!): { ok: boolean; reason?: string } {
  if (!n || !isSovereign(n)) return { ok: false, reason: 'Only a free country can' };
  const w = S().works[n] ?? { on: false, to: false, at: 0, since: 0 };
  if (w.to === on) return { ok: false, reason: w.on === on ? 'That is how things stand' : 'Under way already' };
  useManpower.setState((s) => ({ works: { ...s.works, [n]: { ...w, to: on, at: now() + WAR_ECONOMY.turns * TURN } } }));
  if (n === me()) news('MEDIUM', on ? 'Our factories turn to war work' : 'Our factories go back to peacetime work', `It takes ${turnWord(WAR_ECONOMY.turns * TURN_DAYS)}.`);
  return { ok: true };
}

/** What it tells its people (22.3). */
export const storyOf = (n: string): Story => S().story[n] ?? 0;
export function tellPeople(to: Story, n = me()!): { ok: boolean; reason?: string } {
  if (!n || !isSovereign(n)) return { ok: false, reason: 'Only a free country can' };
  if (storyOf(n) === to) return { ok: false, reason: 'That is what we say already' };
  useManpower.setState((s) => { const story = { ...s.story }; if (to) story[n] = to; else delete story[n]; return { story }; });
  return { ok: true };
}
export const storyPerYear = (n: string): number => PROPAGANDA.modes[storyOf(n)].share * outputOf(n);
/** Monthly: it is paid for, others believe us less, and a lie may come out. */
function storyMonth(month: number, us: string | null): [string, number][] {
  const push: [string, number][] = [], F = PROPAGANDA.found, wars = Object.values(useDiplomacyStore.getState().wars);
  const doubt = (n: string, by: number) => { for (const o of ACTING_POWERS) if (o !== n) moveTrust(o, n, -by); };
  for (const [n, mode] of Object.entries(S().story).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const row = PROPAGANDA.modes[mode], cost = storyPerYear(n) / 12;
    if (n === us) spendTreasury(cost, 'home'); else aiPay(n, cost);
    push.push([n, -row.calm]);
    doubt(n, row.trust);
    if (mode !== 2) continue;
    const losing = wars.some((w) => (w.attacker === n && w.attackerExhaustion > w.defenderExhaustion) || (w.defender === n && w.defenderExhaustion > w.attackerExhaustion));
    if (unit('lie', n, month) >= (losing ? F.losing : F.chance)) continue;
    tellPeople(0, n);
    push.push([n, F.unrest]);
    doubt(n, F.trust);
    if (n === us) { losePrestige(F.prestige, 'caught lying about the war'); news('HIGH', 'Our lie about the war has come out', 'The newspapers have the real figures. People are furious, and other countries believe us less.'); }
  }
  return push;
}

setHomeSource((n): HomeView => {
  const s = S(), l = s.level[n]?.now ?? 0, w = s.works[n]?.on, heart = PROPAGANDA.modes[storyOf(n)].heart;
  if (!l && !w && !heart) return PEACETIME;
  const L = MOBILISE.levels[l];
  return { output: (1 - L.output) * (w ? 1 - WAR_ECONOMY.output : 1), raise: L.raise, fear: L.fear, arms: w ? WAR_ECONOMY.arms : 1, shells: w ? WAR_ECONOMY.shells : 1, heart };
});
export { atHome };

/* ---- the bill afterwards ----------------------------------------------------------------------------------------------------------------- */

const perHead = (n: string) => getNationStat(n)?.gdpPerCapita ?? 0;
const outputOf = (n: string) => perHead(n) * populationNow(n);
/** What past wars cost `n` a year now: pensions and rebuilding. */
export const afterWarPerYear = (n: string): number => S().bills.reduce((t, b) => t + (b.nation === n && b.until > now() ? b.perYear : 0), 0);

function drawBills(): void {
  const ended = Object.values(useWarLedger.getState().wars).filter((w) => w.endedAt !== undefined && !S().billed.includes(`${w.key}@${w.since}`)).sort((a, b) => (a.key < b.key ? -1 : 1));
  for (const w of ended) {
    const years = Math.min(AFTER_WAR.mostYears, (w.endedAt! - w.since) / YEAR_HOURS), bills: Bill[] = [], fallen = { ...S().fallen };
    for (const [n, foe] of [[w.attacker, w.defender], [w.defender, w.attacker]] as const) {
      const men = fallen[`${n}|${w.key}`] ?? 0, perYear = (men * AFTER_WAR.perLost * perHead(n)) / AFTER_WAR.years + outputOf(n) * AFTER_WAR.rebuild * years;
      delete fallen[`${n}|${w.key}`];
      if (perYear <= 0) continue;
      bills.push({ nation: n, foe, perYear, until: w.endedAt! + AFTER_WAR.years * YEAR_HOURS });
      if (n === me()) news('MEDIUM', `The war with ${name(foe)} is over; its bills are not`, `Pensions${men ? ` for ${thousands(men)} soldiers lost` : ''} and rebuilding: ${money(perYear / 52)} a turn for ${AFTER_WAR.years} years.`);
    }
    useManpower.setState((s) => ({ bills: [...s.bills, ...bills], fallen, billed: [...s.billed, `${w.key}@${w.since}`] }));
  }
}

/* ---- time ------------------------------------------------------------------------------------------------------------------------------------ */

/** Those who share a land border with it. */
const neighbours = (n: string): string[] => ACTING_POWERS.filter((o) => o !== n && landBorder(n, o));

/** Daily: steps that are due. Monthly: the streets, what the others decide, and old bills. */
export function manpowerDay(h: number): void {
  const s = S(), us = me();
  for (const [n, l] of Object.entries(s.level)) {
    if (l.now === l.to || h < l.at) continue;
    const step = (l.now + Math.sign(l.to - l.now)) as Level;
    useManpower.setState((x) => ({ level: { ...x.level, [n]: { now: step, to: l.to, at: step === l.to ? h : h + MOBILISE.turns * TURN } } }));
    // the neighbours see it
    const worse = MOBILISE.levels[step].regard - MOBILISE.levels[l.now].regard;
    if (worse < 0) useDiplomacyStore.getState().applyDeltas([...neighbours(n)], n, worse);
    if (n === us) news('MEDIUM', `Our country is at ${MOBILISE.levels[step].label.toLowerCase()} strength`, `${MOBILISE.levels[step].says} ${thousands(poolOf(n).left)} more can be called.`);
    else if (step === 2 && us && neighbours(us).includes(n)) news('HIGH', `${name(n)} calls up its whole country`, 'Our neighbour is arming. It may be meant for us.');
  }
  for (const [n, w] of Object.entries(S().works)) if (w.on !== w.to && h >= w.at) {
    useManpower.setState((x) => ({ works: { ...x.works, [n]: { on: w.to, to: w.to, at: h, since: h } } }));
    if (n === us) news('MEDIUM', w.to ? 'Our factories work for the war' : 'Our factories work for the shops again', w.to ? 'More weapons and shells, fewer goods, and streets that tire of it.' : 'Goods come back; weapons are made at the old pace.');
  }
  const month = Math.floor(h / 720);
  if (month <= s.month) return;
  useManpower.setState((x) => ({ month, bills: x.bills.filter((b) => b.until > h) }));
  drawBills();
  const push = storyMonth(month, us), all = S();
  for (const n of new Set([...Object.keys(all.level), ...Object.keys(all.works)])) {
    const w = all.works[n], u = MOBILISE.levels[levelOf(n)].unrest + (w?.on ? Math.min(WAR_ECONOMY.worst, WAR_ECONOMY.unrest + (WAR_ECONOMY.more * (h - w.since)) / 720) : 0);
    if (u > 0) push.push([n, u]);
  }
  pushUnrestMany(push.sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  for (const b of all.bills) if (b.nation !== us && b.until > h) aiPay(b.nation, b.perYear / 12);
  aiCallsUp(h, us);
}

/** The others: partly when at war, wholly when it goes badly, home again when it is over. */
function aiCallsUp(h: number, us: string | null): void {
  const worst = new Map<string, { tired: number; since: number }>();
  for (const w of Object.values(useDiplomacyStore.getState().wars)) for (const [n, t] of [[w.attacker, w.attackerExhaustion], [w.defender, w.defenderExhaustion]] as const) {
    const had = worst.get(n);
    worst.set(n, { tired: Math.max(had?.tired ?? 0, t), since: Math.min(had?.since ?? Infinity, w.since) });
  }
  for (const n of [...new Set([...worst.keys(), ...Object.keys(S().level), ...Object.keys(S().works), ...Object.keys(S().story)])].sort()) {
    if (n === us || !isSovereign(n)) continue;
    const war = worst.get(n), pool = war ? poolOf(n) : null;
    const want: Level = !war ? 0 : war.tired >= MOBILISE.ai.full || (pool && pool.left < MOBILISE.ai.empty * pool.cap) ? 2 : 1;
    if (want !== (S().level[n]?.to ?? 0)) mobilise(want, n);
    const works = !!war && h - war.since > WAR_ECONOMY.ai * TURN;
    if (works !== (S().works[n]?.to ?? false)) warFactories(works, n);
    const P = PROPAGANDA.ai, story: Story = !war || war.tired < P.from ? 0 : temperOf(n).false >= P.lie ? 2 : 1;
    if (story !== storyOf(n)) tellPeople(story, n);
  }
}
