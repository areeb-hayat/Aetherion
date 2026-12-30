/**
 * THE OTHER COUNTRIES' PLANS AND MISTAKES (docs/SPEC_REALISM.md 15.1 and 15.2; numbers and words in config/aiPlans). Every free country follows one plan for some years; the builders, the recruiters
 * and the diplomats ask here what it is after. A country judges the odds of a war through its leader's eyes and its spies' reports, so it can be wrong, always for a reason; what it cost teaches it.
 * One call a week for each country, a few countries a day. The chance in it is the campaign's own draw (store/worldEvents), so two campaigns go their own ways and a loaded one goes the same way.
 */
import { agentNet } from '@/sim/agentChannel';
import { seenNuclear } from '@/sim/nuclearChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CLAIMS, MISTAKE, MISTAKES, PLAN, PLANS, type MistakeId, type PlanId } from '@/config/aiPlans';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { YEAR_HOURS } from '@/config/economy';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { isRival, pairKey } from '@/sim/diplomacy';
import { nationLedger } from '@/sim/nationLedger';
import { coverageOf, overallCoverage } from '@/sim/intelligence';
import { liveTies } from '@/sim/intelView';
import { forcesOf, invalidateForces } from '@/sim/military';
import { armySize, publishSizes } from '@/sim/unitChannel';
import { unit } from '@/sim/people';
import { effectiveForeignPolicyNation, hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { temperOf, rankOf, type Temper } from '@/store/aiTemper';
import { aiIncome, aiMoney, aiPay } from '@/store/aiTreasury';
import { borderNations } from '@/store/borders';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { pushUnrestMany } from '@/store/emblemStore';
import { useNotificationStore } from '@/store/notificationStore';
import { holderOf } from '@/store/peopleStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useTimeline } from '@/store/timeline';
import { scoreOf, useWarLedger } from '@/store/warLedger';
import { useWorldStore } from '@/store/worldStore';
import { hard } from '@/store/hardness';

const TURN_H = 168;
/** What this file asks of others that ask things of it: told by them (sim/aiForeignPolicy, store/nuclearStore). */
export const told: { odds: (n: string, them: string) => number; /** Whether an army of the one can come to the other at all. */ reach: (a: string, b: string) => boolean; /** Whether it would go to war over this if it could today. */ wantsWar: (a: string, b: string) => boolean; couldSeekBomb: (n: string) => boolean; seekBomb: (n: string, other: string) => void } = { odds: () => 1, reach: () => true, wantsWar: () => false, couldSeekBomb: () => false, seekBomb: () => undefined };
export interface Plan { id: PlanId; foe?: string; since: number; until: number; nth: number }
export interface Mistake { who: string; kind: MistakeId; foe?: string; at: number; /** The odds it saw, and the odds there were. */ saw: number; were: number; /** Found out: it has hurt, and the world has read it. */ told?: number }
interface State {
  plans: Record<string, Plan>; past: Record<string, PlanId[]>;
  /** What hurt, by country and kind: how much of the readiness to do it again is gone, 0 to 1, and since when. */
  hurt: Record<string, Partial<Record<MistakeId, { by: number; at: number }>>>;
  errors: Mistake[]; /** When each last showed its strength. */ shown: Record<string, number>; /** What each economy was on the first day, to let its forces follow it. */ began: Record<string, number>; /** Its forces against the first day's, while they stand in their barracks (sim/military). */ size: Record<string, number>; week: number; /** The campaign's draw. */ seed: number;
}
const fresh = (): State => ({ plans: {}, past: {}, hurt: {}, errors: [], shown: {}, began: {}, size: {}, week: -1, seed: 0 });
export const useAiPlans = create<State>()(persist(fresh, { name: 'aetherion-ai-plans', version: 1, storage: deferredStorage<State>(), onRehydrateStorage: () => (s) => { if (s) publishSizes(s.size); invalidateForces(); } }));
export const resetAiPlans = (): void => { useAiPlans.setState(fresh(), true); judged = null; publishSizes({}); invalidateForces(); };

const S = () => useAiPlans.getState(), D = () => useDiplomacyStore.getState(), now = () => useSimStore.getState().gameHours, luck = (...k: (string | number)[]) => unit('plan', S().seed, ...k);
const nm = (n?: string) => (n ? useWorldStore.getState().nations.get(n)?.name ?? n : ''), gdpOf = (n: string) => nationLedger(n)?.gdp ?? 0;
const words = (s: string, m: Record<string, string | undefined>) => s.replace(/\{(\w+)\}/g, (_, k: string) => nm(m[k])).replace(/^./, (x) => x.toUpperCase());

/* ---- which plan --------------------------------------------------------------------------------------------------------------------- */

const strength = (a: string, b: string) => forcesOf(a).total / Math.max(1e-9, forcesOf(b).total);
/** Who took land from it and still holds it, or holds land it has always called its own. */
function robberOf(n: string): string | undefined {
  const took = new Map<string, number>();
  for (const a of Object.values(D().annexations)) if (a.from === n && isSovereign(a.to)) took.set(a.to, (took.get(a.to) ?? 0) + 1);
  const best = [...took].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0]; if (best) return best;
  const claim = CLAIMS[n]; return claim && isSovereign(claim) ? claim : undefined;
}
/** The neighbour it fears or hates most. */
const threatTo = (n: string): string | undefined => [...borderNations(n)].filter((x) => isSovereign(x) && (isRival(n, x) || D().opinionOf(n, x) < 0)).map((x) => [x, (isRival(n, x) ? 20 : 0) - D().opinionOf(n, x) + 14 * Math.log10(Math.max(0.05, strength(x, n)))] as const).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0];
function lostLately(n: string): boolean {
  return Object.values(useWarLedger.getState().wars).some((w) => w.endedAt !== undefined && now() - w.endedAt < 2 * YEAR_HOURS && (w.attacker === n || w.defender === n) && lostBy(w) === n);
}
const lostBy = (w: { attacker: string; defender: string; key: string }): string | null => { const r = useWarLedger.getState().wars[w.key]; if (!r) return null; const gap = scoreOf(r, 'attacker') - scoreOf(r, 'defender'); return Math.abs(gap) < 8 ? null : gap < 0 ? w.attacker : w.defender; };

/** What speaks for each plan, 0 to about 100. */
export function reasonsFor(n: string, t: Temper): { id: PlanId; foe?: string; points: number }[] {
  const foe = threatTo(n), robber = robberOf(n), out: { id: PlanId; foe?: string; points: number }[] = [], small = forcesOf(n).total < 1.5, beaten = lostLately(n);
  out.push({ id: 'rich', points: 44 + 24 * (1 - t.bold) + ((nationLedger(n)?.development ?? 0.5) < 0.5 ? 8 : 0) });
  out.push({ id: 'quiet', points: 22 + 30 * t.warm + (beaten ? 34 : 0) + (small ? 12 : 0) - 24 * t.bold });
  if (foe) out.push({ id: 'arm', foe, points: 18 + 40 * t.bold + (isRival(n, foe) ? 14 : 0) + Math.min(18, Math.max(0, 14 * Math.log10(Math.max(1, strength(foe, n))))) + (S().plans[foe]?.id === 'arm' || S().plans[foe]?.id === 'regain' ? 12 : 0) });
  if (robber) out.push({ id: 'regain', foe: robber, points: 26 + 46 * t.bold - (strength(robber, n) > 6 ? 22 : 0) - (beaten ? 20 : 0) });
  if (![...borderNations(n)].some((x) => isSovereign(x) && strength(x, n) > 1.8) && rankOf(n) <= 60) out.push({ id: 'lead', points: 30 + 30 * holderOf(n, 'head').stats.ambition + (rankOf(n) <= 12 ? 12 : 0) });
  if (foe && forcesOf(n).warheads === 0 && told.couldSeekBomb(n) && t.bold >= PLAN.bomb.bold && gdpOf(n) >= PLAN.bomb.gdp && forcesOf(foe).warheads > 0 && seenNuclear.share(n, foe) > 0) out.push({ id: 'bomb', foe, points: 26 + 34 * t.bold });
  return out;
}
function choose(n: string, h: number): Plan {
  const t = temperOf(n), past = S().past[n] ?? [], nth = S().plans[n] ? S().plans[n].nth + 1 : 0, [a, b] = PLAN.years;
  const of = reasonsFor(n, t).filter((r) => !(past[0] === r.id && past[1] === r.id)).map((r) => ({ ...r, points: r.points + PLAN.luck * luck(n, r.id, nth) - (past[0] === r.id ? PLAN.again : 0) })).sort((x, y) => y.points - x.points || (x.id < y.id ? -1 : 1))[0];
  // the first plans of a campaign end one by one, not all in the same week
  const years = (a + (b - a) * luck(n, 'years', nth)) * (nth === 0 ? 0.35 + 0.65 * luck(n, 'first') : 1);
  return { id: of.id, foe: of.foe, since: h, until: h + Math.round(years * 52) * TURN_H, nth };
}
export const plans = (n: string): Plan | undefined => S().plans[n];
/** What a plan says about acts of its kind. */
export const planAct = (n: string, verb: string): number => { const p = S().plans[n]; return p ? PLANS[p.id].acts[verb] ?? 0 : 0; };
/** Added to the odds it sees before it goes to war with `them`. */
export const planWar = (n: string, them: string): number => { const p = S().plans[n]; return p ? (p.foe === them ? PLANS[p.id].war.foe : PLANS[p.id].war.other) : 0; };
/** How large its forces are to be, against the first day's: its economy has moved, and its plan asks for more or less. */
export function armyShare(n: string): number {
  const p = S().plans[n], g0 = S().began[n]; if (!p) return 1;
  const war = Object.keys(D().wars).some((k) => k.split('|').includes(n));
  return Math.max(PLAN.army[0], Math.min(PLAN.army[1], (war ? Math.max(1.15, PLANS[p.id].army) : PLANS[p.id].army) * (g0 > 0 ? Math.max(0.5, gdpOf(n) / g0) ** PLAN.follows : 1)));
}
/** A unit of the first day was let go: its forces are smaller by that part. */
export function shrank(n: string, part: number): void { const size = { ...S().size, [n]: Math.max(0.3, armySize(n) * (1 - part)) }; useAiPlans.setState({ size }); publishSizes(size); invalidateForces(); }
/** A month of growing or shrinking, for a country whose forces are not on the map one by one: those on the map raise and dismiss units (store/recruit). */
function resize(all: readonly string[], us: string | null): void {
  const out = new Set(useUnitStore.getState().units.map((u) => u.nation)), size = { ...S().size }; let moved = false;
  for (const n of all) {
    if (n === us || out.has(n)) continue;
    const is = size[n] ?? 1, want = armyShare(n), step = want > is ? Math.min(want - is, PLAN.grows / 12) : Math.max(want - is, -PLAN.shrinks / 12);
    if (Math.abs(step) < 0.002 || (step > 0 && !aiPay(n, (step / is) * forcesOf(n).stock * PLAN.pays))) continue;
    size[n] = is + step; moved = true;
  }
  if (moved) { useAiPlans.setState({ size }); publishSizes(size); invalidateForces(); }
}
/** Why a plan has lost its point before its time; null while it holds. */
function over(n: string, p: Plan): boolean {
  if (p.foe && (!isSovereign(p.foe) || (D().treaties[pairKey(n, p.foe)] ?? []).some((t) => t === 'ALLIANCE' || t === 'DEFENCE'))) return true;
  if (p.id === 'regain' && robberOf(n) !== p.foe) return true;
  if (p.id === 'bomb' && forcesOf(n).warheads > 0) return true;
  return (p.id === 'rich' || p.id === 'quiet') && now() - p.since > 26 * TURN_H && Object.values(D().wars).some((w) => w.defender === n);
}

/* ---- what we know of it ------------------------------------------------------------------------------------------------------------- */

export interface PlanSeen { sure: 'known' | 'guess' | 'none'; says: string; icon?: (typeof PLANS)[PlanId]['icon'] }
/** What our service makes of a country: its plan, a guess from what it does, or nothing. */
export function planSeen(n: string, us = playerActor() ?? ''): PlanSeen {
  const p = S().plans[effectiveForeignPolicyNation(n)], level = agentNet.level(us, effectiveForeignPolicyNation(n)); if (!p || !us || n === us) return { sure: 'none', says: '' };
  const c = coverageOf(us, n, Math.floor(now() / YEAR_HOURS), liveTies()), seen = Math.max(c.HUMINT ?? 0, 0.9 * (Object.values(c).reduce((a, b) => a + b, 0) / Math.max(1, Object.values(c).length)));
  if (level === null ? seen >= PLAN.known : level >= 5) return { sure: 'known', says: words(PLANS[p.id].says, { foe: p.foe }), icon: PLANS[p.id].icon };
  if (seen < PLAN.guessed || now() - p.since < 26 * TURN_H) return { sure: 'none', says: 'We do not know what it is after. Agents at level 5 would tell us.' };
  // what can be read from its barracks alone: more soldiers, fewer, or neither
  const g = PLANS[p.id].army >= 1.3 ? 'It is raising soldiers. Against whom, we cannot say' : PLANS[p.id].army <= 0.95 ? 'It lets its soldiers go and builds. It seems to want peace' : 'It is busy, and says little about why';
  return { sure: 'guess', says: g };
}

/* ---- how it sees the odds, and errs ------------------------------------------------------------------------------------------------- */

/** How much of its readiness to err this way is left after what it learnt. */
export function prone(n: string, kind: MistakeId): number { const h = S().hurt[n]?.[kind]; return h ? 1 - Math.max(0, h.by - (MISTAKE.forgets * (now() - h.at)) / YEAR_HOURS) : 1; }
/** The odds of a war as `n` sees them, for true odds of 1: its pride or its fear, and what its spies did not know. */
let judged: { turn: number; at: Map<string, { by: number; why: 'pride' | 'blind' }> } | null = null;
export function judges(n: string, them: string): { by: number; why: 'pride' | 'blind' } {
  const turn = Math.floor(now() / TURN_H); if (!judged || judged.turn !== turn) judged = { turn, at: new Map() };
  const key = `${n}>${them}`, had = judged.at.get(key); if (had) return had;
  const t = temperOf(n), sense = 1.25 - 0.5 * holderOf(n, 'defence').stats.competence, lean = (t.bold - 0.5) * 2;
  const pride = (lean > 0 ? MISTAKE.pride * lean * prone(n, 'pride') : MISTAKE.fright * lean) * sense * hard().errs;
  const blur = MISTAKE.blur * (1 - Math.min(1, overallCoverage(n, them, Math.floor(now() / YEAR_HOURS), liveTies()))) * (2 * luck(n, them, 'blur', Math.floor(turn / 26)) - 1) * prone(n, 'blind') * sense * hard().errs;
  const shown = paraded(them) ? 1 / MISTAKE.parade.by : 1, out = { by: Math.max(0.4, (1 + pride) * (1 + blur) * shown), why: blur > pride ? 'blind' as const : 'pride' as const };
  judged.at.set(key, out); return out;
}
/** It has just shown its strength (or we have ours): for a while everybody takes it for more than it is. */
export const paradeOf = (n: string): void => { useAiPlans.setState((s) => ({ shown: { ...s.shown, [n]: now() } })); judged = null; };
const paraded = (n: string): boolean => { const at = S().shown[n]; return at !== undefined && now() - at < MISTAKE.parade.turns * TURN_H; };

/** An error is made; the world hears of it only once it has hurt. */
export function errs(m: Omit<Mistake, 'at'>): void { if (S().errors.some((x) => x.who === m.who && x.kind === m.kind && x.foe === m.foe && !x.told)) return; useAiPlans.setState((s) => ({ errors: [{ ...m, at: now() }, ...s.errors].slice(0, MISTAKE.keep) })); }
/** It has hurt: the news tells why, and the country learns. */
export function hurts(m: Mistake): void {
  const h = now(), M = MISTAKES[m.kind], left = prone(m.who, m.kind), says = words(M.says, { who: m.who, foe: m.foe }), us = playerActor();
  useAiPlans.setState((s) => ({ errors: s.errors.map((x) => (x === m ? { ...x, told: h } : x)), hurt: { ...s.hurt, [m.who]: { ...s.hurt[m.who], [m.kind]: { by: 1 - left * MISTAKE.learns, at: h } } } }));
  judged = null;
  useTimeline.getState().record({ at: h, name: says, category: m.kind === 'purse' ? 'economy' : 'war', nations: [m.who, ...(m.foe ? [m.foe] : [])], importance: 2, summary: says, detail: `It ${M.learns}.`, links: [] });
  if (us && us !== m.who && (m.foe === us || borderNations(us).has(m.who) || rankOf(m.who) <= 10)) useNotificationStore.getState().push({ id: `err:${m.who}:${m.kind}:${m.at}`, gameDate: gameDate(h), category: 'DIPLOMATIC', severity: m.foe === us ? 'MEDIUM' : 'INFO', headline: says, detail: `It ${M.learns}.` });
}
/** A country goes to war on its own judgement: was it wrong? `were`: the true odds. */
export function wentToWar(n: string, them: string, were: number): void {
  const j = judges(n, them), other = Object.values(D().wars).some((w) => (w.attacker === n && w.defender !== them) || (w.defender === n && w.attacker !== them));
  // whether it was an error shows only in how it goes (lookBack)
  errs({ who: n, kind: other ? 'second' : j.why, foe: them, saw: were * j.by, were });
}
function lookBack(): void {
  const wars = useWarLedger.getState().wars;
  for (const m of S().errors) {
    if (m.told || m.kind === 'purse' || m.kind === 'friend' || m.kind === 'fright') continue;
    const w = Object.values(wars).filter((x) => x.attacker === m.who && x.defender === m.foe && x.since >= m.at - TURN_H).sort((a, b) => b.since - a.since)[0]; if (!w) { if (now() - m.at > YEAR_HOURS) hurtless(m); continue; }
    const behind = scoreOf(w, 'defender') - scoreOf(w, 'attacker'), long = (w.endedAt ?? now()) - w.since > 40 * TURN_H;
    if (behind >= MISTAKE.behind || (long && behind >= 0)) hurts(m); else if (w.endedAt !== undefined) hurtless(m);
  }
}
const hurtless = (m: Mistake) => useAiPlans.setState((s) => ({ errors: s.errors.filter((x) => x !== m) }));

/** A country that keeps nothing back: how many times a price it wants to hold before it builds. */
export function purseOf(n: string): number { const t = temperOf(n), P = MISTAKE.purse; return t.bold >= P.bold && holderOf(n, 'finance').stats.competence < P.competence && luck(n, 'spender', Math.floor(now() / (4 * YEAR_HOURS))) < 0.6 * prone(n, 'purse') ? P.back : PLAN.purse; }
/** It has just built something with all it had. */
export function spentAll(n: string): void {
  const P = MISTAKE.purse; if (purseOf(n) !== P.back || aiIncome(n).revenue < P.revenue || aiMoney(n) > P.broke * aiIncome(n).revenue || S().errors.some((m) => m.who === n && m.kind === 'purse' && now() - m.at < P.every * TURN_H)) return;
  errs({ who: n, kind: 'purse', saw: 0, were: 0 }); const m = S().errors.find((x) => x.who === n && x.kind === 'purse' && !x.told); if (!m) return;
  pushUnrestMany([[n, P.unrest]]); hurts(m);
}

/* ---- the week ----------------------------------------------------------------------------------------------------------------------- */

const governed = (): string[] => [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n) && !hasNoGovernment(n)).sort();
/** A day's share of the countries: who has no plan, whose time is up, and whose plan has lost its point thinks again. */
export function plansDay(h: number, seed: number): void {
  if (S().seed !== seed) useAiPlans.setState({ seed });
  const day = Math.floor(h / 24), week = Math.floor(day / 7), us = playerActor(), all = governed(), first = Object.keys(S().plans).length === 0;
  const next: Record<string, Plan> = {}, past: Record<string, PlanId[]> = {}, began: Record<string, number> = {};
  all.forEach((n, i) => {
    if (n === us || (!first && i % 7 !== day % 7)) return;
    if (S().began[n] === undefined) began[n] = gdpOf(n);
    const p = S().plans[n], look = (week + i) % PLAN.look === 0;
    if (p && h < p.until && !(look && over(n, p))) return;
    if (p) past[n] = [p.id, ...(S().past[n] ?? [])].slice(0, 6);
    if (past[n]) useAiPlans.setState((s) => ({ past: { ...s.past, [n]: past[n] } }));
    next[n] = choose(n, h);
    if (next[n].id === 'bomb' && luck(n, 'bomb', next[n].nth) < PLAN.bomb.luck) told.seekBomb(n, next[n].foe!);
  });
  if (Object.keys(next).length || Object.keys(began).length) useAiPlans.setState((s) => ({ plans: { ...s.plans, ...next }, began: { ...began, ...s.began } }));
  // a war that began since yesterday: did whoever began it know what it was doing?
  for (const w of Object.values(D().wars)) if (w.attacker !== us && h - w.since < 24 && h >= w.since) wentToWar(w.attacker, w.defender, told.odds(w.attacker, w.defender));
  if (S().week !== week) { useAiPlans.setState({ week }); lookBack(); if (week % 4 === 2) resize(all, us); }
}
/** What it builds next: its plan's own list first. */
export const planBuilds = (n: string, usual: readonly string[]): string[] => { const p = S().plans[n]; return p ? [...PLANS[p.id].builds, ...usual.filter((c) => !PLANS[p.id].builds.includes(c))].filter((c) => BUILDING_BY_CODE.has(c)) : [...usual]; };
