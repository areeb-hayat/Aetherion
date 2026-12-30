/**
 * ============================================================================
 *  AETHERION — STATECRAFT  (slice S7; spec sections 6 and 20; numbers in config/diplomacyDictionary)
 * ============================================================================
 *  What two countries have promised, threatened and asked of each other: the terms of treaties, ultimatums and what follows a
 *  refusal, wars with limited aims, calls on friends, talks a third country hosts, land kept free of troops, limits on arms,
 *  vassals, a country's infamy and the coalitions that form against it. The diplomacy store still owns wars, treaties and
 *  regard; the peace table is store/peaceTable. Everything here turns once a turn, off the campaign clock, and is saved.
 */
import { seenNuclear } from '@/sim/nuclearChannel';
import { whole, type Bits } from '@/sim/bits';
import { SAFE_START } from '@/config/govern';
import { earlyDays } from '@/store/aiTemper';
import { errs, hurts, prone, useAiPlans, paradeOf} from '@/store/aiPlans';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { CALL, GROUNDS, LEADER, MEDIATE, PACT, PACTS, SCORE, TABLE, ULTIMATUM, VERBS, WAR_COST, WORLD, type GroundId } from '@/config/diplomacyDictionary';
import { ACTION_BY_ID, TREATY_LABEL, bindsToFight, givesPassage, type TreatyType } from '@/config/diplomacy';
import { WAR_SCORE } from '@/config/combatDictionary';
import { DIALOGUE } from '@/config/dialogue';
import { WAR_RULES } from '@/config/war';
import { COALITION } from '@/config/coalition';
import { PEACE } from '@/config/peace';
import { TIMELINE } from '@/config/timeline';
import { TURN_DAYS } from '@/config/stockpiles';
import { YEAR_HOURS } from '@/config/economy';
import { compliance, treatyVerdict, DEMAND_LABEL, type Demand } from '@/sim/dialogue';
import { diplomacyView, makeProposal, onProposal } from '@/sim/dialogueEngine';
import { useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { coalitionStrength, reachBetween, sideOf, type War } from '@/sim/war';
import { findChannel, frontFor, exhaustionOf } from '@/sim/peace';
import { forcesOf } from '@/sim/military';
import { fearOf } from '@/sim/fearChannel';
import { seatWork } from '@/sim/seats';
import { unmetOf } from '@/sim/stockChannel';
import { inDefencePact, isRival, pairKey, dirKey } from '@/sim/diplomacy';
import { QUARREL, PATH } from '@/config/quarrel';
import { quarrelOf, setQuarrel } from '@/store/quarrelState';
import { deedDone, stir } from '@/store/quarrel';
import { agree, given, pathDeed, thrownBack } from '@/store/peacePath';
import { setStatecraft } from '@/sim/statecraftChannel';
import { FREE, type TermItem } from '@/sim/peaceTerms';
import { peopleName } from '@/sim/peoples';
import { GOAL, GOALS, type GoalId, type WarGoal } from '@/config/warGoals';
import { ACTING_POWERS, warOdds } from '@/sim/aiForeignPolicy';
import { capitalProvinceOf } from '@/sim/territory';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { domainOfType } from '@/sim/units';
import { governmentFor } from '@/sim/economy';
import { unit } from '@/sim/people';
import { effectiveForeignPolicyNation, isSovereign } from '@/sim/sovereignty';
import { getNationStat } from '@/features/menu/nationStats';
import { spendTreasury } from '@/engine/engineSingleton';
import { forget, moveDread, moveTrust, warm } from '@/store/bonds';
import { useDiplomacyStore, playerActor, warSize } from '@/store/diplomacyStore';
import { adjust, trustOf } from '@/store/reputation';
import { priceOf } from '@/config/influence';
import { lacksInfluence, payInfluence } from '@/store/influence';
import { PRESTIGE, gainPrestige, losePrestige } from '@/store/prestige';
import { useWarLedger, scoreOf } from '@/store/warLedger';
import { valueOf } from '@/store/landWar';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useCovertStore } from '@/store/covertStore';
import { displacedFrom, giveAsylum, guestsFrom, handBack, shelters, useRefugeeStore } from '@/store/refugees';
import { REFUGEES } from '@/config/refugees';
import { usePoliticsStore } from '@/store/politicsStore';
import { holderOf, slotOf } from '@/store/peopleStore';
import { imposeGovernment } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { T } from '@/store/tradeState';
import { dependsOn, dutyBlock, tradeVerbBlock, tradeVerbDone, tradeVerbNote } from '@/store/tradeActs';
import { gameDate, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import type { Severity } from '@/types';

const TURN_H = TURN_DAYS * 24;
const turns = (n: number) => turnWord(n * TURN_DAYS);

export interface PactRec { /** We offered it ourselves this campaign. */ ours?: true; since: number; /** Hour it runs out; null: open-ended. */ until: number | null; notice?: { by: string; ends: number }; lord?: string; asked?: boolean }
export interface Ultimatum { id: string; from: string; to: string; demands: Demand[]; sentAt: number; answerAt: number; deadline: number; state: 'sent' | 'countered' | 'refused'; /** Refused: the hour by which we must act, or be seen not to. */ actBy?: number }
export interface Aims { who: string; demands: Demand[]; told?: boolean; /** What the war is for (config/warGoals); an older save has only the demands. */ goal?: GoalId }
/** Which goal a war begins with when nobody named one (store/warGoals sets this). */
export const goals: { choose: (a: string, b: string, ground: GroundId) => WarGoal; named: { by: string; on: string; goal: WarGoal } | null } = { choose: () => ({ id: 'revenge' }), named: null };
export const goalDemands = (g: WarGoal): Demand[] => (g.pids?.length ? [{ id: 'CEDE_LAND', pids: g.pids }] : []);
const goalOfDemands = (l: readonly Demand[]): GoalId => (l.some((d) => d.id === 'CEDE_LAND') ? 'land' : l.some((d) => d.id === 'VASSAL') ? 'vassal' : l.some((d) => d.id === 'REGIME') ? 'regime' : 'revenge');
export interface Coalition { target: string; members: string[]; since: number; until: number }
interface State {
  pacts: Record<string, PactRec>;
  ultimatums: Ultimatum[];
  aims: Record<string, Aims>;
  demil: Record<number, { owner: string; other: string; until: number }>;
  arms: Record<string, { cap: number; until: number; by: string }>;
  infamy: Record<string, { v: number; at: number }>;
  coalitions: Coalition[];
  /** Wars that ended in a settlement binding nobody, and when. */
  settled: Record<string, number>;
  heads: Record<string, number>;
  /** "a>b": a recognises the land that broke away from b. */
  recognised: Record<string, true>;
  lossesSeen: Record<string, [number, number]>;
  rest: Record<string, number>;
  seq: number;
  lastTurn: number;
}
const fresh = (): State => ({ pacts: {}, ultimatums: [], aims: {}, demil: {}, arms: {}, infamy: {}, coalitions: [], settled: {}, heads: {}, recognised: {}, lossesSeen: {}, rest: {}, seq: 0, lastTurn: -1 });
export const useStatecraft = create<State>()(persist(fresh, { name: 'aetherion-statecraft', version: 1, storage: deferredStorage() as never }));
export const resetStatecraft = () => { useStatecraft.setState(fresh()); opinionMemo.clear(); };

const S = () => useStatecraft.getState();
const D = () => useDiplomacyStore.getState();
const now = () => useSimStore.getState().gameHours;
const me = () => playerActor() ?? '';
export const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const gdp = (id: string) => getNationStat(id)?.gdp ?? 0;
const landName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'a province';
export const landList = (pids: readonly number[]) => pids.length === 0 ? '' : pids.length <= 3 ? pids.map(landName).join(', ') : `${pids.slice(0, 2).map(landName).join(', ')} and ${pids.length - 2} more provinces`;
export function news(severity: Severity, headline: string, detail: string): void {
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DIPLOMATIC', severity, headline, detail });
}
const resting = (k: string) => (S().rest[k] ?? 0) > now();
/** (in the first turns the others leave twice as long between one question to us and the next: S12, war spec 19) */
const setRest = (k: string, t: number) => useStatecraft.setState((s) => ({ rest: { ...s.rest, [k]: now() + (t * TURN_H) / (k.startsWith('ai:us:') && earlyDays() ? SAFE_START.questions : 1) } }));
export { resting, setRest };

/* ---- world opinion and infamy --------------------------------------------------------------------------------------------------- */

export function infamyOf(n: string): number {
  const f = S().infamy[n];
  return f ? f.v * WORLD.yearly ** (Math.max(0, now() - f.at) / YEAR_HOURS) : 0;
}
export function addInfamy(n: string, by: number): void {
  if (by > 0) useStatecraft.setState((s) => ({ infamy: { ...s.infamy, [n]: { v: Math.min(100, infamyOf(n) + by), at: now() } } }));
}
const opinionMemo = new Map<string, { day: number; rev: number; infamy: State['infamy']; v: number }>();
/** What the world thinks of a country, 0 to 100 (50: nobody minds it): the mean regard of the powers, less its infamy. */
export function worldOpinionOf(n: string): number {
  const d = D(), infamy = S().infamy, day = Math.floor(now() / 24), hit = opinionMemo.get(n);
  // Kept only while nothing it is made of has changed: looking at a screen must never alter what the world does next.
  if (hit && hit.day === day && hit.rev === d.rev && hit.infamy === infamy) return hit.v;
  const others = ACTING_POWERS.filter((o) => o !== n);
  const mean = others.reduce((t, o) => t + d.opinionOf(o, n), 0) / Math.max(1, others.length);
  const v = Math.max(0, Math.min(100, 50 + mean / 2 - infamyOf(n) / 4));
  opinionMemo.set(n, { day, rev: d.rev, infamy, v });
  return v;
}
export const worldWord = (v: number): string => WORLD.bands.find(([at]) => v < at)![1];

/* ---- leaders (20.8) --------------------------------------------------------------------------------------------------------------- */

const TRAIT: Record<string, 'corruption' | 'ambition' | 'charisma'> = {
  gift: 'corruption', crisis_aid: 'charisma', improve: 'charisma', envoy: 'charisma', summit: 'charisma', exchange: 'charisma',
  denounce: 'ambition', export_controls: 'ambition', close_border: 'ambition', close_sky: 'ambition', sanctions: 'ambition', embargo: 'ambition', expel_diplomats: 'ambition', show_of_force: 'ambition', asylum: 'ambition', extradite: 'charisma', sever_ties: 'ambition',
};
function bend(them: string, verb: string): number {
  const t = TRAIT[verb];
  return t && isSovereign(them) ? 1 + LEADER.bend * 2 * (holderOf(them, 'head').stats[t] - 0.5) : 1;
}

/* ---- the verbs' own rules ----------------------------------------------------------------------------------------------------------- */

const revoltsIn = (n: string): number => { const w = useWorldStore.getState().provinces; return Object.keys(usePoliticsStore.getState().breakaways).filter((p) => w.get(Number(p))?.nationId === n).length; };
/** Is a country in trouble: attacked, coming apart, or hungry? */
export const inCrisis = (n: string): boolean => Object.values(D().wars).some((w) => w.defender === n) || unmetOf(n, 'FOOD') > 0.1 || revoltsIn(n) >= 3;

/** One treaty at a time: after a signing the two countries let it settle before the next (playtest 2026-12-24: a pact, a treaty and an alliance with a great power in one turn, for nothing). */
const PAPER_REST = 4;
function paperRest(actor: string, them: string): string | null {
  if (actor !== me()) return null;
  const last = Math.max(-Infinity, ...(D().treaties[pairKey(actor, them)] ?? []).map((t) => (() => { const r = pactOf(actor, them, t); return r?.ours ? r.since : -Infinity; })())), left = Math.ceil((last + PAPER_REST * TURN_H - now()) / TURN_H);
  return left > 0 ? `We have just signed one treaty with them: ask again in ${turns(left)}` : null;
}
function verbBlock(actor: string, them: string, verb: string): string | null {
  switch (verb) {
    case 'non_aggression': if (bindsToFight(D().pairMods(actor, them).treaties)) return 'We are sworn to defend each other already'; return paperRest(actor, them);
    case 'trade_agreement': case 'alliance': case 'defence_pact': case 'transit': return paperRest(actor, them);
    case 'crisis_aid': return inCrisis(them) ? null : 'They are not in trouble: send a gift instead';
    case 'request_help': return !inCrisis(actor) && useSimStore.getState().treasury > 0 ? 'We are not in trouble' : actor === me() && useSimStore.getState().treasury > gdp(them) * CALL.supplies ? `We hold more than the ${money(gdp(them) * CALL.supplies)} they would send` : D().opinionOf(them, actor) < CALL.supplyAt ? 'They do not like us enough to pay' : null;
    case 'share_intel': return D().opinionOf(them, actor) < 0 ? 'They would not believe a word of it' : null;
    case 'show_of_force': return reachBetween(actor, them) > WAR_RULES.ai.reachLimit ? 'Too far away to frighten anyone' : forcesOf(actor).total < 0.5 * forcesOf(them).total ? 'We are too weak for it to frighten them' : null;
    case 'asylum': return shelters(actor, them) ? 'We shelter them already' : revoltsIn(them) === 0 && displacedFrom(useRefugeeStore.getState().camps, them) < REFUGEES.asylum.least ? 'Nobody is fleeing them' : null;
    case 'extradite': return shelters(actor, them) || guestsFrom(actor, them) > 0 ? null : 'Nobody who fled them is here';
    case 'recognise': return S().recognised[`${actor}>${them}`] ? 'We already recognise it' : revoltsIn(them) === 0 ? 'Nothing has broken away from them' : null;
    case 'unrecognise': return S().recognised[`${actor}>${them}`] ? null : 'We recognise no breakaway of theirs';
    default: return tradeVerbBlock(actor, them, verb);
  }
}
function verbDone(actor: string, them: string, verb: string): void {
  deedDone(actor, them, verb); pathDeed(actor, them, verb);
  if (verb === 'show_of_force') paradeOf(actor); // whoever watches takes it for stronger than it is
  const paper = ACTION_BY_ID.get(verb)?.effect.addTreaty;
  if (paper && actor === me()) setPact(pactKey(actor, them, paper), { ...freshPact(paper, now()), ours: true });
  tradeVerbDone(actor, them, verb);
  if (verb === 'request_help' && actor === me()) {
    const m = gdp(them) * CALL.supplies;
    spendTreasury(-m, 'diplomacy');
    news('INFO', `${nm(them)} sends help`, `${money(m)} arrives.`);
  }
  if (verb === 'asylum') giveAsylum(actor, them);
  if (verb === 'extradite') handBack(actor, them);
  if (verb === 'recognise') useStatecraft.setState((s) => ({ recognised: { ...s.recognised, [`${actor}>${them}`]: true } }));
  if (verb === 'unrecognise') useStatecraft.setState((s) => { const recognised = { ...s.recognised }; delete recognised[`${actor}>${them}`]; return { recognised }; });
  if (verb === 'expel_diplomats') { // the agents lose their cover, both ways
    const t = now();
    useCovertStore.setState((s) => ({ ops: s.ops.map((o) => ((o.actor === actor && o.target === them) || (o.actor === them && o.target === actor)) && o.until > t ? { ...o, until: t } : o) }));
  }
}

/* ---- treaties: terms, notice, breaking ------------------------------------------------------------------------------------------------ */

const pactKey = (a: string, b: string, t: TreatyType) => `${pairKey(a, b)}|${t}`;
export const pactOf = (a: string, b: string, t: TreatyType): PactRec | undefined => S().pacts[pactKey(a, b, t)];
const freshPact = (t: TreatyType, at: number): PactRec => ({ since: at, until: PACTS[t].turns ? at + PACTS[t].turns * TURN_H : null });
const setPact = (k: string, r: PactRec | null) => useStatecraft.setState((s) => { const pacts = { ...s.pacts }; if (r) pacts[k] = r; else delete pacts[k]; return { pacts }; });

export interface PactView { type: TreatyType; label: string; oblige: string; runs: string; notice: string; breaking: string; lord?: string }
/** Our treaties with `them` in plain words: what each obliges, how long it runs, and what leaving costs. */
export function pactsWith(them: string): PactView[] {
  const us = me();
  return (D().treaties[pairKey(us, them)] ?? []).map((t) => {
    const r = pactOf(us, them, t) ?? freshPact(t, now()), row = PACTS[t];
    return {
      type: t, label: TREATY_LABEL[t], oblige: row.oblige, lord: r.lord,
      runs: r.notice ? `Ends in ${turnWord((r.notice.ends - now()) / 24)}: ${r.notice.by === us ? 'we' : 'they'} gave notice` : r.until === null ? 'Runs until somebody ends it' : `Runs another ${turnWord((r.until - now()) / 24)}`,
      notice: t === 'VASSAL' ? 'A vassal cannot give notice' : `Give ${turns(row.notice)} notice: they like us a little less, and nobody can call it a betrayal`,
      breaking: `Break it now: we lose ${row.prestige} standing, their trust falls by ${row.trust}, and our word is worth less to everyone`,
    };
  });
}
export function giveNotice(by: string, them: string, t: TreatyType, why = ''): { ok: boolean; reason?: string } {
  const k = pactKey(by, them, t);
  if (!(D().treaties[pairKey(by, them)] ?? []).includes(t)) return { ok: false, reason: 'No such treaty' };
  if (t === 'VASSAL') return { ok: false, reason: 'A vassal cannot simply give notice' };
  const r = S().pacts[k] ?? freshPact(t, now());
  if (r.notice) return { ok: false, reason: 'Notice is already given' };
  setPact(k, { ...r, notice: { by, ends: now() + PACTS[t].notice * TURN_H } });
  D().applyDelta(them, by, -PACT.noticeRegard);
  if (by === me()) news('INFO', `We give notice on the ${TREATY_LABEL[t].toLowerCase()} with ${nm(them)}`, `It ends in ${turns(PACTS[t].notice)}. Until then it binds us.`);
  else if (them === me()) news('HIGH', `${nm(by)} gives notice on the ${TREATY_LABEL[t].toLowerCase()}`, `${why}It ends in ${turns(PACTS[t].notice)}.`);
  return { ok: true };
}
/** It ends in so many turns whatever its own notice says (an embargo). */
export function endTreatyIn(by: string, them: string, t: TreatyType, n: number): void { const k = pactKey(by, them, t), r = S().pacts[k] ?? freshPact(t, now()); setPact(k, { ...r, notice: { by, ends: Math.min(r.notice?.ends ?? Infinity, now() + n * TURN_H) } }); }
/** Torn up at once: trust and our name pay for it for years, and they have a reason to fight. */
export function breakPact(by: string, them: string, t: TreatyType, why = ''): { ok: boolean; reason?: string } {
  if (!(D().treaties[pairKey(by, them)] ?? []).includes(t)) return { ok: false, reason: 'No such treaty' };
  const row = PACTS[t], word = TREATY_LABEL[t].toLowerCase(), sworn = t === 'NAP' || bindsToFight([t]);
  D().endTreaty(by, them, t);
  setPact(pactKey(by, them, t), null);
  adjust(by, them, -row.name, `Tore up the ${word} with ${nm(them)}`, now(), -row.trust);
  D().applyDelta(them, by, -row.regard);
  if (sworn && them !== me()) { errs({ who: them, kind: 'friend', foe: by, saw: 0, were: 0 }); for (const m of useAiPlans.getState().errors) if (m.who === them && m.kind === 'friend' && !m.told) hurts(m); }
  if (sworn) { D().addCasusBelli(them, by, `Tearing up the ${word}`, 'brokenPact'); addInfamy(by, WORLD.infamy.brokenPact); thrownBack(by, them, false); stir(by, them, 1, `${by === me() ? 'we' : nm(by)} tore up the ${word}`); }
  if (by === me()) { losePrestige(row.prestige, `tore up the ${word} with ${nm(them)}`); news('HIGH', `We tear up the ${word} with ${nm(them)}`, 'It ends today. Every country has seen what our signature is worth.'); }
  else if (them === me()) news('CRITICAL', `${nm(by)} tears up the ${word}`, `${why}${sworn ? 'It ends today, and it gives us a reason to act.' : 'It ends today.'}`);
  return { ok: true };
}
/** Would `them` sign on for another term with `us`? */
export const wouldRenew = (us: string, them: string, t: TreatyType): boolean => treatyVerdict(us, them, t, diplomacyView(), PACT.renewEase).accept;
export function renewPact(a: string, b: string, t: TreatyType): void {
  const k = pactKey(a, b, t), r = S().pacts[k], row = PACTS[t];
  if (!r || !row.turns) return;
  setPact(k, { since: r.since, until: Math.max(now(), r.until ?? now()) + row.turns * TURN_H });
}
/** Tribute due next turn: what those under us pay, less what we pay our own overlord. */
export function nextTribute(nation: string): number {
  let n = 0;
  for (const [k, r] of Object.entries(S().pacts)) {
    if (!r.lord || !k.endsWith('|VASSAL')) continue;
    const [a, b] = k.split('|'), v = r.lord === a ? b : a, pay = gdp(v) * PACT.tribute * TURN_H / YEAR_HOURS;
    if (r.lord === nation) n += pay; else if (v === nation) n -= pay;
  }
  return n;
}
function pactTurn(h: number): void {
  const treaties = D().treaties, pacts = { ...S().pacts };
  let changed = false;
  const ends: [string, string, TreatyType, boolean][] = [], ask: [string, string, TreatyType][] = [], loose: [string, string][] = [];
  const seen = new Set<string>();
  for (const [pk, list] of Object.entries(treaties)) for (const t of list) {
    const k = `${pk}|${t}`, [a, b] = pk.split('|');
    seen.add(k);
    const r = pacts[k];
    if (!r) { pacts[k] = freshPact(t, h); changed = true; continue; }
    if (r.notice && h >= r.notice.ends) { ends.push([a, b, t, true]); continue; }
    if (r.until !== null && h >= r.until) { ends.push([a, b, t, false]); continue; }
    if (r.until !== null && !r.asked && !r.notice && r.until - h <= PACT.askBefore * TURN_H) { pacts[k] = { ...r, asked: true }; changed = true; ask.push([a, b, t]); }
    if (t === 'VASSAL' && r.lord) {
      const v = r.lord === a ? b : a, pay = gdp(v) * PACT.tribute * TURN_H / YEAR_HOURS;
      if (r.lord === me()) spendTreasury(-pay, 'peace'); else if (v === me()) spendTreasury(pay, 'peace');
      if (v !== me() && holdOn(v, r.lord).hold < PACT.breakFear) loose.push([v, r.lord]);
    }
  }
  for (const k of Object.keys(pacts)) if (!seen.has(k)) { delete pacts[k]; changed = true; }
  if (changed) useStatecraft.setState({ pacts });
  for (const [a, b, t] of ask) {
    const mine = a === me() ? b : b === me() ? a : null;
    if (!mine) { if (wouldRenew(a, b, t) && wouldRenew(b, a, t)) renewPact(a, b, t); continue; }
    if (wouldRenew(me(), mine, t)) useDialogueStore.getState().open(makeProposal({ kind: 'TREATY', from: mine, to: me(), treaty: t, renew: true, at: h, headline: `${nm(mine)} would renew our ${TREATY_LABEL[t].toLowerCase()}`, detail: `It runs out in ${turns(PACT.askBefore)}. They would sign for another ${turns(PACTS[t].turns)}. ${PACTS[t].oblige}`, consequence: 'Say no and it runs out when its term is up. Nobody loses face.' }));
    else news('INFO', `${nm(mine)} will let our ${TREATY_LABEL[t].toLowerCase()} run out`, `It ends in ${turns(PACT.askBefore)}. They do not think well enough of us to sign again.`);
  }
  for (const [a, b, t, notice] of ends) {
    D().endTreaty(a, b, t);
    setPact(`${pairKey(a, b)}|${t}`, null);
    if (a === me() || b === me()) news('INFO', `Our ${TREATY_LABEL[t].toLowerCase()} with ${nm(a === me() ? b : a)} has ended`, notice ? 'The notice has run.' : 'Its term is up.');
  }
  for (const [v, lord] of loose) goesFree(v, lord, holdOn(v, lord).friend);
}

/* ---- vassals, land without troops, limits on arms, prisoners ------------------------------------------------------------------------- */

/** Asked of every neighbour of every country: the vassals are read off the pacts once for each change of them. */
let lords: { of: object; by: Map<string, string> } | null = null;
export const lordOf = (n: string): string | null => {
  const pacts = S().pacts;
  if (lords?.of !== pacts) {
    const by = new Map<string, string>();
    for (const [k, r] of Object.entries(pacts)) if (r.lord && k.endsWith('|VASSAL')) for (const v of k.split('|', 2)) if (v !== r.lord && !by.has(v)) by.set(v, r.lord);
    lords = { of: pacts, by };
  }
  return lords.by.get(n) ?? null;
};
export function makeVassal(vassal: string, lord: string): void {
  const pk = pairKey(vassal, lord);
  useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pk]: [...new Set([...(s.treaties[pk] ?? []).filter((t) => t !== 'NAP' && t !== 'DEFENCE'), 'VASSAL' as TreatyType])] }, rev: s.rev + 1 }));
  setPact(`${pk}|VASSAL`, { since: now(), until: null, lord });
}
/** How firmly a lord holds his vassal: its fear of him, less where he is weak or a stronger friend stands behind it. */
export function holdOn(v: string, lord: string, friend = friendAgainst(v, lord)): { hold: number; friend?: string } {
  if (D().opinionOf(v, lord) >= PACT.content) return { hold: 100 };
  return { hold: fearOf(v, lord) - (seatWork.of(lord) !== undefined ? PACT.lordFell : 0) - (friend ? PACT.helped : 0), friend };
}
/** A stronger country that is the lord's rival and the vassal's friend; ours is asked for by hand (helpFree). */
function friendAgainst(v: string, lord: string): string | undefined {
  if (fearOf(v, lord) >= PACT.breakFear + PACT.helped + PACT.lordFell) return undefined;
  const strong = forcesOf(lord).total;
  return ACTING_POWERS.find((n) => n !== lord && n !== me() && isRival(n, lord) && D().opinionOf(v, n) >= PACT.friend && forcesOf(n).total > strong);
}
function goesFree(v: string, lord: string, friend?: string): void {
  breakPact(v, lord, 'VASSAL', friend ? `${nm(friend)} stands behind it. ` : 'It no longer fears us. ');
  if (friend) { D().applyDelta(v, friend, 10); D().applyDelta(lord, friend, -PACT.backed); }
}
/** Why we cannot help a vassal of somebody else to break free; null when we can. */
export function helpFreeWhyNot(v: string): string | null {
  const lord = lordOf(v); if (!lord) return 'It is nobody\'s vassal'; if (lord === me()) return 'It is our own vassal: set it free';
  if (D().opinionOf(v, me()) < PACT.friend) return `${nm(v)} does not trust us enough (${Math.round(D().opinionOf(v, me()))} of ${PACT.friend})`;
  if (forcesOf(me()).total <= forcesOf(lord).total) return `${nm(lord)} is stronger than we are`;
  const hold = holdOn(v, lord, me()).hold; return hold < PACT.breakFear ? null : `Even with us it fears ${nm(lord)} too much (${Math.round(hold)}, it must be under ${PACT.breakFear})`;
}
/** We stand behind a vassal of somebody else: it tears up the pact today, and its lord will not forget who helped. */
export function helpFree(v: string): { ok: boolean; reason?: string } {
  const lord = lordOf(v), no = helpFreeWhyNot(v) ?? lacksInfluence(me(), priceOf('helpFree')); if (no || !lord) return { ok: false, reason: no ?? '' };
  spend(me(), 'helpFree', `Helped ${nm(v)} to break free`); goesFree(v, lord, me()); D().addCasusBelli(lord, me(), `Taking ${nm(v)} from them`, 'brokenPact');
  news('HIGH', `${nm(v)} is free of ${nm(lord)}`, 'We stood behind it, and everybody saw it.'); return { ok: true };
}
/** Nobody's vassal any more, and no harm done: it was let go, or joined. */
export function endVassal(vassal: string, lord: string): void { D().endTreaty(vassal, lord, 'VASSAL'); setPact(`${pairKey(vassal, lord)}|VASSAL`, null); }
export function demilitarise(owner: string, other: string, pids: readonly number[]): void {
  useUnitStore.getState().ensureOrbat(owner);
  const until = now() + TABLE.demilTurns * TURN_H, out = new Set(pids);
  useStatecraft.setState((s) => ({ demil: { ...s.demil, ...Object.fromEntries(pids.map((p) => [p, { owner, other, until }])) } }));
  const home = provincesOf(owner).filter((p) => !out.has(p) && !demilitarised(p, owner));
  if (home.length) useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation !== owner || !out.has(u.location) || domainOfType(u.type) !== 'land' ? u : { ...u, zone: undefined, order: undefined, location: home.reduce((x, p) => (distanceKm(u.location, p) < distanceKm(u.location, x) ? p : x), home[0]) })), rev: s.rev + 1 }));
}
export function demilitarised(pid: number, nation: string): boolean {
  const r = S().demil[pid];
  return !!r && r.owner === nation && r.until > now() && !D().wars[pairKey(r.owner, r.other)];
}
const demilNow = (): string => { let out = ''; for (const [p, r] of Object.entries(S().demil)) if (demilitarised(Number(p), r.owner)) out += `${p},`; return out; };
const unitsOf = (n: string) => useUnitStore.getState().units.filter((u) => u.nation === n && u.strength > 0).length;
export function limitArms(nation: string, by: string): void {
  useUnitStore.getState().ensureOrbat(nation); // an army nobody has met yet is still an army
  useStatecraft.setState((s) => ({ arms: { ...s.arms, [nation]: { cap: Math.max(1, Math.floor(unitsOf(nation) * TABLE.armsKeep)), until: now() + TABLE.armsTurns * TURN_H, by } } }));
}
function armsLimit(nation: string): string | null {
  const r = S().arms[nation];
  if (!r || r.until <= now() || D().wars[pairKey(nation, r.by)] || unitsOf(nation) < r.cap) return null;
  return `The peace treaty with ${nm(r.by)} allows ${nation === me() ? 'us' : 'them'} ${r.cap} units`;
}
export const captivesOf = (captor: string, owner: string): number => useWarLedger.getState().captives[`${captor}>${owner}`] ?? 0;
/** Prisoners go home and fill the ranks of the units that lost most. */
export function sendHome(captor: string, owner: string): number {
  const men = captivesOf(captor, owner);
  if (!men) return 0;
  useWarLedger.setState((s) => { const captives = { ...s.captives }; delete captives[`${captor}>${owner}`]; return { captives }; });
  let left = men / TIMELINE.menPerBrigade;
  const fill = new Map<string, number>();
  for (const u of useUnitStore.getState().units.filter((x) => x.nation === owner && x.strength > 0 && domainOfType(x.type) === 'land').sort((x, y) => x.strength - y.strength || (x.id < y.id ? -1 : 1))) {
    if (left <= 0) break;
    const add = Math.min(left, 1 - u.strength);
    if (add > 0) { fill.set(u.id, add); left -= add; }
  }
  if (fill.size) useUnitStore.setState((s) => ({ units: s.units.map((u) => (fill.has(u.id) ? { ...u, strength: Math.min(1, u.strength + fill.get(u.id)!) } : u)), rev: s.rev + 1 }));
  return men;
}
/** Free the prisoners without being asked. */
export function releasePrisoners(them: string): { ok: boolean; reason?: string } {
  const men = sendHome(me(), them);
  if (!men) return { ok: false, reason: 'We hold none of their soldiers' };
  warm(them, me(), VERBS.release_prisoners.regard!); moveTrust(them, me(), VERBS.release_prisoners.trust!);
  news('INFO', `We send ${men.toLocaleString('en-US')} prisoners home to ${nm(them)}`, 'They will remember it, and the men will fill their ranks again.');
  return { ok: true };
}
export function transferByTreaty(from: string, to: string, pids: readonly number[], recognised: boolean): void {
  useWorldStore.getState().transfer(pids, to);
  useDiplomacyStore.setState((s) => {
    const annexations = { ...s.annexations }, casusBelli = { ...s.casusBelli }, grounds = { ...s.grounds };
    for (const p of pids) { if (annexations[p]?.from === to) delete annexations[p]; else annexations[p] = { from, to, since: now() }; }
    if (!recognised) { casusBelli[dirKey(from, to)] = `${pids.length} province${pids.length === 1 ? '' : 's'} taken by ${nm(to)}`; grounds[dirKey(from, to)] = 'annexed'; }
    return { annexations, casusBelli, grounds, rev: s.rev + 1 };
  });
}

/* ---- ultimatums and private demands (20.3) ---------------------------------------------------------------------------------------------- */

const share = (of: string, pids: readonly number[]) => pids.reduce((n, p) => n + valueOf(p), 0) / Math.max(1e-6, provincesOf(of).reduce((n, p) => n + valueOf(p), 0));
export const demandWords = (d: Demand): string => d.id === 'CEDE_LAND' ? `hand over ${landList(d.pids ?? [])}` : d.id === 'DEMILITARISE' ? `take its troops out of ${landList(d.pids ?? [])}` : DEMAND_LABEL[d.id];
/** The same, when it is asked of us. */
export const demandOfUs = (d: Demand): string => d.id === 'TRIBUTE' ? `pay ${money(gdp(me()) * DIALOGUE.ultimatum.tributeShare)}` : demandWords(d).replace('our vassal', 'their vassal').replace(/\bits\b/g, 'our').replace(/\bit\b/g, 'we');
export interface Odds { chance: number; says: string; reasons: { label: string; points: number }[] }
/** The chance `them` gives in to all of it, and what weighs in it. The dearest demand counts in full, each further one a little. */
export function demandOdds(from: string, them: string, demands: readonly Demand[], quiet = false): Odds {
  if (!demands.length) return { chance: 0, says: 'Nothing is demanded', reasons: [] };
  const view = { ...diplomacyView(), trustOf, fearOf }, land = (d: Demand) => (d.pids ? Math.max(0.5, Math.min(2, share(them, d.pids) * 10)) : 1);
  const each = demands.map((d) => compliance(from, them, d.id, view, land(d))).sort((a, b) => a.probability - b.probability), c = each[0];
  const fear = ULTIMATUM.fear * fearOf(them, from) / 100, word = ULTIMATUM.name * (trustOf(them, from) - 50) / 50, hard0 = -ULTIMATUM.ruthless * 2 * (holderOf(them, 'head').stats.ruthlessness - 0.5), hard = hard0 > 0 ? hard0 * prone(them, 'fright') : hard0;
  const more = -0.05 * (demands.length - 1), soft = quiet ? -ULTIMATUM.demand.less : 0;
  const bomb = forcesOf(them).warheads > 0 ? seenNuclear.share(from, them) * c.terms.cost * ULTIMATUM.bomb : 0, rival = isRival(from, them) ? -ULTIMATUM.rival : 0;
  const p = c.terms.power + c.terms.dependency + c.terms.coalition + c.terms.cost + c.terms.pride + fear + word + hard + more + soft + bomb + rival;
  const U = DIALOGUE.ultimatum, chance = Math.max(0, Math.min(1, (p - U.negotiate) / (U.comply - U.negotiate)));
  const reasons = [
    { label: 'What we could bring to bear', points: c.terms.power }, { label: 'What they buy from us', points: c.terms.dependency }, { label: 'Who stands with us, and with them', points: c.terms.coalition },
    { label: 'What it would cost them', points: c.terms.cost + more }, { label: 'Pride and old wrongs', points: c.terms.pride }, { label: 'How much they fear us', points: fear },
    { label: 'They have nuclear weapons', points: bomb }, { label: 'They would sooner fight an old rival than bend', points: rival },
    { label: word >= 0 ? 'They believe we mean it' : 'They think we bluff', points: word }, { label: hard >= 0 ? 'Their leader gives way easily' : 'Their leader does not bend', points: hard }, ...(quiet ? [{ label: 'There is no threat behind it', points: soft }] : []),
  ].filter((r) => Math.abs(r.points) >= 0.005).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  return { chance, says: chance >= 0.7 ? 'They will probably give in' : chance >= 0.35 ? 'It could go either way' : chance > 0.05 ? 'They will probably refuse' : 'They will refuse', reasons };
}
/** Their provinces along our border (and the one looked at), dearest first: what a demand for land usually names. */
export function borderLand(us: string, them: string, also?: number | null): number[] {
  const land = useWorldStore.getState().provinces, cap = capitalProvinceOf(them);
  const near = provincesOf(them).filter((p) => p !== cap && (p === also || neighbours(p).some((q) => land.get(q)?.nationId === us)));
  return near.sort((a, b) => Number(b === also) - Number(a === also) || valueOf(b) - valueOf(a) || a - b).slice(0, 12);
}
export function demandProblem(from: string, them: string, demands: readonly Demand[]): string | null {
  if (!isSovereign(them) || from === them || effectiveForeignPolicyNation(them) !== them) return 'Not a country that decides for itself';
  if (D().wars[pairKey(from, them)]) return 'We are already at war: use the peace table';
  if (!demands.length) return 'Demand something first';
  const list = D().treaties[pairKey(from, them)] ?? [];
  if (list.includes('NAP') || bindsToFight(list) || inDefencePact(from, them)) return 'A treaty binds us to them: end it first';
  for (const d of demands) {
    if (d.id === 'CEDE_LAND' || d.id === 'DEMILITARISE') {
      if (!d.pids?.length) return 'Choose the provinces first';
      if (d.pids.some((p) => useWorldStore.getState().provinces.get(p)?.nationId !== them)) return 'Not all of that is theirs to give';
      if (d.id === 'CEDE_LAND' && d.pids.includes(capitalProvinceOf(them) ?? -1)) return 'No country gives up its capital';
    }
    if (d.id === 'RETURN_LAND' && !Object.values(D().annexations).some((a) => a.from === from && a.to === them)) return 'They hold no land of ours';
    if (d.id === 'LIFT_SANCTIONS' && !(D().sanctions[dirKey(them, from)] ?? []).length) return 'They have no sanctions on us';
    if (d.id === 'VASSAL' && forcesOf(from).total < 10 * forcesOf(them).total) return 'Only a far weaker country can be made a vassal without a war';
    if (d.id === 'HALT_ADVANCE') return 'That is for a war';
  }
  return null;
}
/** Give them a deadline. They answer in a turn; refused, we have a few turns to act or be seen to have bluffed. */
export function sendUltimatum(them: string, demands: Demand[], deadlineTurns: number = 4, us = me()): { ok: boolean; reason?: string } {
  const bad = demandProblem(us, them, demands), k = `ultimatum:${us}>${them}`;
  if (bad) return { ok: false, reason: bad };
  if (S().ultimatums.some((u) => u.from === us && u.to === them)) return { ok: false, reason: 'They already have one from us' };
  if (resting(k)) return { ok: false, reason: 'Too soon after the last one' };
  const poor = lacksInfluence(us, priceOf('demand')); if (poor) return { ok: false, reason: poor };
  if ((D().cooldowns[`${dirKey(us, them)}:declare_war`] ?? 0) > now()) return { ok: false, reason: 'A peace treaty binds us both: no threat of war until it runs out' };
  const h = now(), [lo, hi] = ULTIMATUM.deadline, t = Math.max(lo, Math.min(hi, Math.round(deadlineTurns)));
  // (we answer for ourselves, on the desk: the turn after the deadline is only a safety net)
  const id = `U${S().seq + 1}`, toUs = them === me(), what = demands.map(toUs ? demandOfUs : demandWords).join('; ');
  useStatecraft.setState((s) => ({ seq: s.seq + 1, ultimatums: [...s.ultimatums, { id, from: us, to: them, demands, sentAt: h, answerAt: h + (toUs ? t + 1 : ULTIMATUM.answers) * TURN_H, deadline: h + t * TURN_H, state: 'sent' }] }));
  setRest(k, ULTIMATUM.rest); spend(us, 'demand', `Ultimatum to ${nm(them)}`);
  if (toUs) useDialogueStore.getState().open(makeProposal({ kind: 'ULTIMATUM', from: us, to: them, demands, ultimatum: id, at: h, expires: h + t * TURN_H, headline: `Ultimatum from ${nm(us)}`, detail: `It demands that we ${what}.`, consequence: `Refuse and a quarrel begins, which may go on to sanctions, a crisis and a war, a step every ${turns(QUARREL.up)} at the fastest. It has ${turns(ULTIMATUM.act)} to go further, or be seen to have bluffed.` }));
  else if (us !== me()) news('LOW', `${nm(us)} gives ${nm(them)} an ultimatum`, `It demands that it ${what}.`);
  if (us === me())   news('HIGH', `Ultimatum to ${nm(them)}`, `We demand that it ${demands.map(demandWords).join('; ')}. It has ${turns(t)}. If it refuses we have a good reason to fight; if we then do nothing, everyone will know we were bluffing.`);
  return { ok: true };
}
/** Ask quietly: no threat, so it works less often and a refusal costs only a little warmth. */
export function privateDemand(them: string, demand: Demand, us = me()): { ok: boolean; reason?: string } {
  const bad = demandProblem(us, them, [demand]), k = `demand:${us}>${them}`;
  if (bad) return { ok: false, reason: bad };
  if (resting(k)) return { ok: false, reason: 'We asked them not long ago' };
  const poor = lacksInfluence(us, priceOf('demand')); if (poor) return { ok: false, reason: poor };
  setRest(k, ULTIMATUM.demand.rest); spend(us, 'demand', `Asked something of ${nm(them)} in private`);
  if (them === me()) {
    useDialogueStore.getState().open(makeProposal({ kind: 'DEMAND', from: us, to: them, demands: [demand], at: now(), headline: `${nm(us)} asks something of us in private`, detail: `It wants us to ${demandOfUs(demand)}. There is no threat behind it.`, consequence: 'Refuse and they like us a little less. Nobody else will know.' }));
    return { ok: true };
  }
  const say = us === me();
  if (unit(us, them, 'demand', now()) < demandOdds(us, them, [demand], true).chance) { carryOut(them, us, [demand]); if (say) news('INFO', `${nm(them)} agrees quietly`, `It will ${demandWords(demand)}. Nobody else needs to know why.`); return { ok: true }; }
  D().applyDelta(them, us, ULTIMATUM.demand.regard);
  if (say) news('INFO', `${nm(them)} says no`, 'We asked in private, so the refusal stays private too.');
  return { ok: false, reason: 'They said no' };
}
/** `giver` does what was demanded for `to`. Every demand here is something the game carries out. */
export function carryOut(giver: string, to: string, demands: readonly Demand[]): void {
  for (const d of demands) switch (d.id) {
    case 'CEDE_LAND': transferByTreaty(giver, to, d.pids!, false); addInfamy(to, Math.min(WORLD.infamy.provinceMost, WORLD.infamy.province * d.pids!.length)); break;
    case 'DEMILITARISE': demilitarise(giver, to, d.pids!); break;
    case 'TRIBUTE': { const bill = gdp(giver) * DIALOGUE.ultimatum.tributeShare; if (to === me()) spendTreasury(-bill, 'peace'); else if (giver === me()) spendTreasury(bill, 'peace'); break; }
    case 'REGIME': imposeGovernment(giver, governmentFor(to), now(), `${nm(to)} demanded it, and the old government went.`); break;
    case 'VASSAL': makeVassal(giver, to); break;
    case 'LIFT_SANCTIONS': for (const [s, a] of [['SANCTIONS', 'lift_sanctions'], ['EMBARGO', 'lift_embargo']] as const) if ((D().sanctions[dirKey(giver, to)] ?? []).includes(s)) D().aiAct(giver, to, a); break;
    case 'RETURN_LAND': D().returnAnnexations(giver, to); break;
    case 'HALT_PROGRAMME': useNuclearStore.getState().dismantle(giver); break;
    case 'HALT_ADVANCE': break;
  }
}
const dropUltimatum = (id: string) => useStatecraft.setState((s) => ({ ultimatums: s.ultimatums.filter((u) => u.id !== id) }));
function gaveIn(u: Ultimatum, demands: readonly Demand[]): void {
  // it bent before somebody who could not have beaten it: told, and remembered
  if (u.to !== me() && warOdds(u.from, u.to) < 0.8) { errs({ who: u.to, kind: 'fright', foe: u.from, saw: 0, were: warOdds(u.from, u.to) }); for (const m of useAiPlans.getState().errors) if (m.who === u.to && m.kind === 'fright' && !m.told) hurts(m); }
  const Y = ULTIMATUM.yield;
  dropUltimatum(u.id);
  carryOut(u.to, u.from, demands);
  D().applyDelta(u.to, u.from, Y.regard); moveDread(u.to, u.from, Y.fear);
  adjust(u.to, null, Y.theirName, `Gave in to ${nm(u.from)}`, now());
  D().worldReaction(u.to, Y.worldOfThem);
  if (u.from === me()) { gainPrestige(Y.prestige, `${nm(u.to)} gave in to us`); news('CRITICAL', `${nm(u.to)} gives in`, `It will ${demands.map(demandWords).join('; ')}. The world saw it yield.`); }
}
/** What they asked of us and were refused, still open. */
export const stillAsked = (from: string, to: string): readonly Demand[] => S().ultimatums.find((u) => u.from === from && u.to === to && u.state === 'refused')?.demands ?? [];
/** We do it after all: the quarrel is over. */
export function giveAfterAll(from: string): { ok: boolean; says: string } { const u = S().ultimatums.find((x) => x.from === from && x.to === me() && x.state === 'refused'); if (!u) return { ok: false, says: 'Nothing is asked of us' }; gaveIn(u, u.demands); setQuarrel(from, u.to, null); return { ok: true, says: 'Good. The matter is closed' }; }
export function refused(u: Ultimatum): void {
  const actBy = now() + ULTIMATUM.act * TURN_H;
  useStatecraft.setState((s) => ({ ultimatums: s.ultimatums.map((x) => (x.id === u.id ? { ...x, state: 'refused', actBy } : x)) }));
  const why = `${u.to === me() ? 'we' : nm(u.to)} refused to ${u.demands.map(u.to === me() ? demandOfUs : demandWords).join('; ')}`;
  stir(u.from, u.to, 1, why, false, u.demands); // (first: it keeps the reason it had before this one)
  D().addCasusBelli(u.from, u.to, GROUNDS.refusedUltimatum.words, 'refusedUltimatum');

  if (u.to === me()) news('CRITICAL', `We refuse ${nm(u.from)}`, `A quarrel begins. It has ${turns(ULTIMATUM.act)} to go further; after that every country will know its threats are empty.`);
  if (u.from === me()) news('CRITICAL', `${nm(u.to)} refuses our ultimatum`, `We may go to war for what we demanded, and no more than that; the world will find it a fair reason. We have ${turns(ULTIMATUM.act)} to act, with sanctions at the least. After that everyone will know it was a bluff.`);
}
function bluffed(u: Ultimatum): void {
  const B = ULTIMATUM.bluff;
  dropUltimatum(u.id);
  if (D().grounds[dirKey(u.from, u.to)] === 'refusedUltimatum') D().dropCasusBelli(u.from, u.to);
  adjust(u.from, u.to, -B.name, `Threatened ${nm(u.to)} and did nothing`, now(), -B.trust);
  moveDread(u.to, u.from, B.fear); addInfamy(u.from, WORLD.infamy.bluff);
  D().worldReaction(u.from, B.world);
  if (u.from === me()) { losePrestige(B.prestige, `our bluff over ${nm(u.to)} was called`); news('HIGH', 'Our bluff is called', `${nm(u.to)} refused us and nothing followed. Our next threat will weigh less.`); }
  else if (u.to === me()) news('MEDIUM', `${nm(u.from)} was bluffing`, 'We refused it and nothing followed. Every country has seen it.');
}
function ultimatumTurn(h: number): void {
  for (const u of S().ultimatums) {
    // it went further, with sanctions or a crisis: nobody calls that a bluff
    if (u.state === 'refused') { if (h >= u.actBy!) { const q = quarrelOf(u.from, u.to); if (q && q.step >= 2 && q.by === u.from) dropUltimatum(u.id); else bluffed(u); } continue; }
    if (u.state === 'countered') { if (h >= u.deadline) refused(u); continue; }
    if (h >= u.answerAt) theyAnswer(u, h);
  }
}
/** What we put to somebody across the table is answered across the table (docs/SPEC_CLEAR_PLAY.md 9). */
export function answerAcross(them: string): 'gave in' | 'offers less' | 'refused' | null {
  const u = S().ultimatums.find((x) => x.from === me() && x.to === them && x.state === 'sent'); if (!u) return null;
  theyAnswer(u, now());
  const left = S().ultimatums.find((x) => x.id === u.id); return !left ? 'gave in' : left.state === 'countered' ? 'offers less' : 'refused';
}
function theyAnswer(u: Ultimatum, h: number): void {
    const { chance } = demandOdds(u.from, u.to, u.demands), luck = unit(u.from, u.to, 'ultimatum', u.sentAt);
    if (luck < chance) return gaveIn(u, u.demands);
    // near enough to talk: they offer the part that hurts least
    const less = luck < chance + 0.25 ? lesser(u) : null;
    if (!less) return refused(u);
    useStatecraft.setState((s) => ({ ultimatums: s.ultimatums.map((x) => (x.id === u.id ? { ...x, state: 'countered' } : x)) }));
    if (u.from === me()) useDialogueStore.getState().open(makeProposal({ kind: 'COUNTER', from: u.to, to: u.from, demands: less, ultimatum: u.id, at: h, headline: `${nm(u.to)} offers less than we demanded`, detail: `It would ${less.map(demandWords).join('; ')}, and nothing more.`, consequence: 'Say no and it counts as a refusal: we must act or be seen to have bluffed.' }));
    else gaveIn(u, less);
}
export function lesser(u: Ultimatum): Demand[] | null {
  if (u.demands.length > 1) return [[...u.demands].sort((a, b) => demandOdds(u.from, u.to, [b]).chance - demandOdds(u.from, u.to, [a]).chance)[0]];
  const d = u.demands[0];
  return d.pids && d.pids.length > 1 ? [{ ...d, pids: [...d.pids].sort((a, b) => valueOf(a) - valueOf(b)).slice(0, Math.floor(d.pids.length / 2)) }] : null;
}

/* ---- wars: reasons, limited aims, wear --------------------------------------------------------------------------------------------------- */

/** What the state of the world itself gives `a` as a reason against `b`. */
function liveGround(a: string, b: string): GroundId | null {
  const d = D(), out: GroundId[] = [];
  for (const w of Object.values(d.wars)) {
    if (w.attacker !== b || w.defender === a) continue;
    if (inDefencePact(a, w.defender) || bindsToFight(d.pairMods(a, w.defender).treaties)) out.push('defendAlly');
    if (S().coalitions.some((c) => c.target === b && c.members.includes(a))) out.push('coalition');
  }
  const on = d.sanctions[dirKey(b, a)] ?? [];
  if (on.includes('SANCTIONS') && on.includes('EMBARGO')) out.push('heavySanctions');
  else if (on.includes('EMBARGO') && dependsOn(a, b)) out.push('cutOff');
  if (T().borders[dirKey(b, a)]) out.push('closedBorder');
  for (const w of Object.values(d.wars)) {
    const foe = w.attacker === a ? w.defender : w.defender === a ? w.attacker : null;
    if (foe && foe !== b && !sideOf(w, b) && givesPassage(d.pairMods(b, foe).treaties)) out.push('harbouring');
  }
  if (shelters(b, a) && revoltsIn(a) > 0) out.push('harbouring');
  const pol = usePoliticsStore.getState(), land = useWorldStore.getState().provinces;
  if (useUnitStore.getState().units.some((u) => u.nation === b && u.strength > 0 && domainOfType(u.type) === 'land' && land.get(u.location)?.nationId === a) && !givesPassage(d.pairMods(a, b).treaties) && !inDefencePact(a, b)) out.push('theirTroops');
  if (S().recognised[`${a}>${b}`] && revoltsIn(b) > 0) out.push('persecution');
  else if (Object.keys(pol.breakaways).filter((p) => pol.ops[Number(p)] && land.get(Number(p))?.nationId === b && neighbours(Number(p)).some((q) => land.get(q)?.nationId === a)).length >= 3) out.push('persecution');
  return out.length ? out.reduce((x, y) => (GROUNDS[y].good > GROUNDS[x].good ? y : x)) : null;
}
function warBegan(pk: string, attacker: string, defender: string, ground: GroundId): void {
  setQuarrel(attacker, defender, null); thrownBack(attacker, defender, true);
  const h = now(), good = GROUNDS[ground].good;
  useWarLedger.getState().open(pk, { attacker, defender, since: h }, GROUNDS[ground].words);
  const u = S().ultimatums.find((x) => x.from === attacker && x.to === defender && x.state === 'refused'), said = goals.named?.by === attacker && goals.named.on === defender ? goals.named.goal : null;
  const goal: WarGoal = said ?? (u ? { id: goalOfDemands(u.demands), pids: u.demands.flatMap((d) => (d.id === 'CEDE_LAND' ? d.pids ?? [] : [])) } : goals.choose(attacker, defender, ground)); goals.named = null;
  addInfamy(attacker, (WORLD.infamy.war * Math.min(1, warSize(attacker, defender)) + WORLD.infamy.groundless * (1 - good)) * GOALS[goal.id].outrage);
  if (resuming(attacker, defender)) {
    adjust(attacker, defender, -PACTS.TRADE.name, `Went back to war with ${nm(defender)} after settling`, h, -WAR_COST.resume.trust);
    D().worldReaction(attacker, WAR_COST.resume.world);
  }
  useStatecraft.setState((s) => {
    const settled = { ...s.settled }, lossesSeen = { ...s.lossesSeen };
    delete settled[pk]; delete lossesSeen[pk];
    return { settled, lossesSeen, ultimatums: s.ultimatums.filter((x) => pairKey(x.from, x.to) !== pk), aims: { ...s.aims, [pk]: { who: attacker, goal: goal.id, demands: u && !said ? u.demands : goalDemands(goal) } } };
  });
  if (u && !said) for (const d of u.demands) useWarLedger.getState().addAim(pk, 'attacker', demandWords(d)); else useWarLedger.getState().addAim(pk, 'attacker', goalWords(goal.id, goal.pids));
  if (defender === me()) news('HIGH', `${nm(attacker)} has gone to war with us to ${goalWords(goal.id, goal.pids)}`, `${GOALS[goal.id].how}, and they have what they came for. The Wars page shows how far they are.`);
  callPlayer(pk, attacker, defender, h);
}
/** An ultimatum of theirs was refused and they mean it: the war that follows is for what they demanded. */
function limited(who: string, them: string, id: Demand['id']): void {
  const pids = Object.entries(D().annexations).filter(([, a]) => a.from === who && a.to === them).map(([p]) => Number(p));
  const demands: Demand[] = id === 'RETURN_LAND' && pids.length ? [{ id: 'CEDE_LAND', pids }] : [{ id }], pk = pairKey(who, them);
  if (!D().wars[pk]) return;
  useStatecraft.setState((s) => ({ aims: { ...s.aims, [pk]: { who, demands, goal: goalOfDemands(demands) } } }));
  useWarLedger.getState().addAim(pk, D().wars[pk].attacker === who ? 'attacker' : 'defender', demandWords(demands[0]));
}
export const resuming = (a: string, b: string): boolean => { const at = S().settled[pairKey(a, b)]; return at !== undefined && now() - at < WAR_COST.resume.turns * TURN_H; };
/** What a war is for, in a few words: "Take land: Punjab and Sindh". */
export const goalWords = (id: GoalId, pids: readonly number[] = []): string => `${GOALS[id].label.toLowerCase()}${GOALS[id].picks && pids.length ? `: ${landList([...pids])}` : ''}`;
/** How far the side that began the war has come with what it wants: 0 to 1. */
export function aimsHeld(pk: string, side: 'attacker' | 'defender'): number {
  const a = S().aims[pk], w = D().wars[pk];
  if (!a || !w || w[side] !== a.who) return 0;
  const foe = w[side === 'attacker' ? 'defender' : 'attacker'];
  if (a.goal === 'revenge') {
    const gone = (useWarLedger.getState().wars[pk]?.score[side].losses ?? 0) / WAR_SCORE.perBrigade; let have = 0;
    for (const u of useUnitStore.getState().units) if (u.nation === foe && u.strength > 0 && domainOfType(u.type) === 'land') have += u.strength;
    return gone > 0 ? Math.min(1, gone / (gone + have) / GOAL.army) : 0;
  }
  if (a.goal === 'vassal' || a.goal === 'regime') {
    const seat = capitalProvinceOf(foe), home = provincesOf(foe), taken = seat !== null && controllerOf(seat) === a.who; if (a.goal === 'regime' && taken) return 1;
    let all = 0, ours = 0; for (const p of home) { const v = valueOf(p); all += v; if (controllerOf(p) === a.who) ours += v; }
    const part = all > 0 ? ours / all : 0; return a.goal === 'regime' ? Math.min(0.9, part / GOAL.hold) : Math.min(1, part / (taken ? GOAL.holdWithSeat : GOAL.hold));
  }
  const pids = a.demands.flatMap((d) => (d.id === 'CEDE_LAND' ? d.pids ?? [] : []));
  const all = pids.reduce((n, p) => n + valueOf(p), 0);
  return all > 0 ? pids.filter((p) => controllerOf(p) === a.who).reduce((n, p) => n + valueOf(p), 0) / all : 0;
}
/** A side's war score as the table reads it: battles, ground, losses, sieges, blockades, strikes, and its aims. */
export function warScore(pk: string, side: 'attacker' | 'defender'): number {
  const r = useWarLedger.getState().wars[pk];
  return (r && r.endedAt === undefined ? scoreOf(r, side) : 0) + SCORE.aims * aimsHeld(pk, side);
}
/** Losses in the field and unrest at home wear a country out, beyond the days the war lasts (spec 20.3). */
function wearTurn(): void {
  const d = D(), units = new Map<string, number>(), lossesSeen: State['lossesSeen'] = {};
  if (!Object.keys(d.wars).length) { if (Object.keys(S().lossesSeen).length) useStatecraft.setState({ lossesSeen }); return; }
  for (const u of useUnitStore.getState().units) if (u.strength > 0 && domainOfType(u.type) === 'land') units.set(u.nation, (units.get(u.nation) ?? 0) + u.strength);
  const wars = { ...d.wars };
  for (const [pk, w] of Object.entries(d.wars)) {
    const r = useWarLedger.getState().wars[pk];
    const lost: [number, number] = r ? [(r.score.defender.losses ?? 0) / WAR_SCORE.perBrigade, (r.score.attacker.losses ?? 0) / WAR_SCORE.perBrigade] : [0, 0], was = S().lossesSeen[pk] ?? [0, 0];
    lossesSeen[pk] = lost;
    if (d.peace[pk] && d.peace[pk].stage !== 'CONTACT') continue;
    const wear = (n: string, i: 0 | 1) => {
      const gone = Math.max(0, lost[i] - was[i]), have = units.get(n) ?? 0;
      return SCORE.losses * (gone > 0 ? gone / (gone + have) : 0) + WAR_RULES.exhaustionPerDay * TURN_DAYS * SCORE.unrest * Math.min(1, revoltsIn(n) / Math.max(1, 0.05 * provincesOf(n).length));
    };
    const a = wear(w.attacker, 0), b = wear(w.defender, 1);
    if (a > 0 || b > 0) wars[pk] = { ...w, attackerExhaustion: Math.min(1, w.attackerExhaustion + a), defenderExhaustion: Math.min(1, w.defenderExhaustion + b) };
  }
  useDiplomacyStore.setState({ wars });
  useStatecraft.setState({ lossesSeen });
}
/** We hold all we declared the war for: say so once. The war goes on until somebody proposes to stop. */
function aimsTurn(): void {
  for (const [pk, a] of Object.entries(S().aims)) {
    const w = D().wars[pk];
    if (!w) { useStatecraft.setState((s) => { const aims = { ...s.aims }; delete aims[pk]; return { aims }; }); continue; }
    if (a.told || aimsHeld(pk, a.who === w.attacker ? 'attacker' : 'defender') < 1) continue;
    useStatecraft.setState((s) => ({ aims: { ...s.aims, [pk]: { ...a, told: true } } }));
    if (a.who === me()) news('HIGH', 'We have what we went to war for', `The war with ${nm(w.attacker === me() ? w.defender : w.attacker)} does not end by itself. We can offer to stop here, at the peace table (Wars): they must agree.`);
  }
}

/* ---- calls on friends (20.4) ---------------------------------------------------------------------------------------------------------------- */

const bound = (a: string, b: string) => inDefencePact(a, b) || bindsToFight(D().pairMods(a, b).treaties);
/** A country we are sworn to is attacked: we are asked, never marched in. */
function callPlayer(pk: string, attacker: string, defender: string, h: number): void {
  const us = me(), w = D().wars[pk];
  if (!us || !w || sideOf(w, us) || !bound(us, defender)) return;
  useDialogueStore.getState().open(makeProposal({ kind: 'CALL', from: defender, to: us, war: pk, at: h, headline: `${nm(defender)} calls on us`, detail: `${nm(attacker)} has attacked it, and our treaty says we fight beside it. We can join, send supplies (${money(gdp(us) * CALL.supplies)}), or stay out.`, consequence: `Stay out and we break our word: their trust in us falls by ${CALL.refuse.trust}, and every friend sees it.` }));
}
export function answerCall(p: Proposal, how: 'join' | 'supplies' | 'stay out'): void {
  const w = p.war ? D().wars[p.war] : undefined, us = p.to;
  if (!w || sideOf(w, us)) return;
  if (how === 'join') { D().joinWar(p.war!, w.defender === p.from ? 'defender' : 'attacker', us, true, 'keeping its word to a friend', now()); moveTrust(p.from, us, VERBS.alliance.trust!); return; }
  if (how === 'supplies') { spendTreasury(gdp(us) * CALL.supplies, 'diplomacy'); warm(p.from, us, VERBS.crisis_aid.regard! / 2); moveTrust(p.from, us, -CALL.decline.trust); news('INFO', `We send supplies to ${nm(p.from)}`, 'Not what the treaty says, but better than nothing.'); return; }
  if (!bound(us, p.from)) { moveTrust(p.from, us, -CALL.decline.trust); return; } // nothing was promised: they are only disappointed
  const R = CALL.refuse;
  adjust(us, p.from, -R.name, `Stayed out when ${nm(p.from)} was attacked`, now(), -R.trust);
  D().applyDelta(p.from, us, -R.regard);
  losePrestige(PACTS.ALLIANCE.prestige, `left ${nm(p.from)} to fight alone`);
  news('HIGH', `We leave ${nm(p.from)} to fight alone`, 'Our word was given and not kept.');
}
export interface CallOdds { join: boolean; supplies: boolean; score: number; says: string }
/** What a friend would do if we asked it into our war. */
export function callOdds(pk: string, friend: string, us = me()): CallOdds {
  const no = (says: string): CallOdds => ({ join: false, supplies: false, score: 0, says }), w = D().wars[pk], side = w ? sideOf(w, us) : null;
  if (!w || !side) return no('We are not in that war');
  if (sideOf(w, friend)) return no('It is already in the war');
  if (!isSovereign(friend)) return no('It does not decide for itself');
  const foe = side === 'attacker' ? w.defender : w.attacker, d = D();
  if (bound(friend, foe)) return no('It is sworn to our enemy');
  // a treaty of defence covers a war we were attacked in, not one we began
  const owed = side === 'defender' && bound(friend, us);
  const score = 0.6 * d.opinionOf(friend, us) + 0.6 * (trustOf(friend, us) - 50) + (owed ? CALL.bound : 0) - CALL.fear * Math.max(0, fearOf(friend, foe) - 20);
  const far = reachBetween(friend, foe) > COALITION.interest.reachLimit, theirs = coalitionStrength(w, side === 'attacker' ? 'defender' : 'attacker', 0), ours = coalitionStrength(w, side, 0) + forcesOf(friend).total;
  const hopeless = theirs / Math.max(1e-9, ours) > COALITION.hopelessRatio, nap = d.pairMods(friend, foe).treaties.includes('NAP');
  const join = score >= CALL.joinAt && !far && !hopeless && !nap, supplies = join || score >= CALL.supplyAt;
  return { join, supplies, score, says: join ? 'It would fight beside us' : far && supplies ? 'It is too far away to fight, but would send supplies' : nap && supplies ? 'It has a pact with our enemy, but would send supplies' : supplies ? 'It would send supplies, not soldiers' : owed ? 'It is sworn to us, and would still stay out' : 'It would stay out' };
}
export function callAlly(pk: string, friend: string, ask: 'join' | 'supplies'): { ok: boolean; reason?: string } {
  const us = me(), k = `call:${pk}>${friend}`, o = callOdds(pk, friend), w = D().wars[pk];
  if (!w || !sideOf(w, us) || sideOf(w, friend)) return { ok: false, reason: o.says };
  if (resting(k)) return { ok: false, reason: 'We asked them not long ago' };
  setRest(k, CALL.rest);
  if (ask === 'join' && o.join) { D().joinWar(pk, sideOf(w, us)!, friend, bound(friend, us), 'answering our call', now()); return { ok: true }; }
  if (o.supplies) {
    const m = gdp(friend) * CALL.supplies;
    spendTreasury(-m, 'diplomacy');
    news('INFO', `${nm(friend)} sends supplies`, `${money(m)} arrives.${ask === 'join' ? ' It will not send soldiers.' : ''}`);
    return { ok: ask === 'supplies', reason: ask === 'join' ? 'It sends supplies, not soldiers' : undefined };
  }
  if (sideOf(w, us) === 'defender' && bound(friend, us)) { adjust(friend, us, -CALL.refuse.name, `Stayed out when ${nm(us)} was attacked`, now(), -CALL.refuse.trust); news('HIGH', `${nm(friend)} stays out`, 'It was sworn to us and will not come. The world has seen what its word is worth.'); }
  else { moveTrust(us, friend, -CALL.decline.trust); news('INFO', `${nm(friend)} will not come`, o.says + '.'); }
  return { ok: false, reason: o.says };
}

/* ---- talks a third country hosts --------------------------------------------------------------------------------------------------------------- */

/** With a host, a country comes to the table a little sooner. */
const wouldSit = (w: War, id: string): boolean => { const s = sideOf(w, id); return !!s && (frontFor(w, s) <= PEACE.contact.desperateFront || exhaustionOf(w, s) >= PEACE.contact.minExhaustion - MEDIATE.ease); };
function mediationTurn(h: number): void {
  const us = me();
  for (const [pk, w] of Object.entries(D().wars)) {
    if ((w.attacker !== us && w.defender !== us) || D().peace[pk] || h - w.since < MEDIATE.after * TURN_H || resting(`mediator:${pk}`)) continue;
    const foe = w.attacker === us ? w.defender : w.attacker;
    if (!wouldSit(w, foe)) continue;
    const host = findChannel(w, us, D().peaceView()).mediator;
    if (!host) continue;
    setRest(`mediator:${pk}`, MEDIATE.every);
    useDialogueStore.getState().open(makeProposal({ kind: 'MEDIATION', from: host, to: us, war: pk, at: h, headline: `${nm(host)} offers to host peace talks`, detail: `${nm(foe)} would come. The guns stop where the armies stand while we talk, and both sides give a little more at a table somebody else keeps.`, consequence: 'Say no and the war goes on. They may ask again.' }));
  }
}
/** Pay for what we, or another country, do here. */
const spend = (n: string, act: string, why: string): void => payInfluence(n, priceOf(act), n === me() ? { why, at: now() } : undefined);
/** Offer to host the talks of a war that is not ours. */
export function mediateWar(pk: string, us = me()): { ok: boolean; reason?: string } {
  const w = D().wars[pk], k = `host:${pk}`, mine = us === me();
  if (!w) return { ok: false, reason: 'That war is over' };
  if (sideOf(w, us)) return { ok: false, reason: 'We are fighting in it' };
  if (D().peace[pk]) return { ok: false, reason: 'They are already talking' };
  if (resting(k)) return { ok: false, reason: 'We offered not long ago' };
  for (const id of [w.attacker, w.defender]) if (D().opinionOf(id, us) < MEDIATE.regard) return { ok: false, reason: `${nm(id)} does not think well enough of us` };
  if (!mine && (w.attacker === me() || w.defender === me())) return { ok: false, reason: 'We are asked, not moved' };
  const poor = lacksInfluence(us, priceOf('host')); if (poor) return { ok: false, reason: poor };
  spend(us, 'host', 'Offered to host peace talks');
  setRest(k, MEDIATE.rest);
  const no = [w.attacker, w.defender].find((id) => !wouldSit(w, id));
  if (no) { if (mine) news('INFO', `${nm(no)} does not want to talk yet`, 'It still believes it can win. A longer war may change its mind.'); return { ok: false, reason: `${nm(no)} does not want to talk yet` }; }
  D().agreeCeasefire(pk, w.defender, now());
  useDiplomacyStore.setState((s) => ({ peace: { ...s.peace, [pk]: { ...s.peace[pk], channel: 'MEDIATOR', mediator: us } } }));
  if (!mine) news('LOW', `${nm(us)} hosts talks between ${nm(w.attacker)} and ${nm(w.defender)}`, 'The guns are silent while they talk.');
  else news('HIGH', `We host the talks between ${nm(w.attacker)} and ${nm(w.defender)}`, 'If they sign, both will thank us and the world will notice. If the talks fail, some of the blame is ours.');
  return { ok: true };
}
function hosted(pk: string, host: string, signedIt: boolean): void {
  const [a, b] = pk.split('|');
  if (host !== me()) { if (signedIt) { warm(a, host, MEDIATE.both); warm(b, host, MEDIATE.both); } return; }
  if (!signedIt) { losePrestige(MEDIATE.loss, 'the talks we hosted failed'); return; }
  gainPrestige(MEDIATE.gain, `hosted the peace between ${nm(a)} and ${nm(b)}`);
  warm(a, host, MEDIATE.both); warm(b, host, MEDIATE.both);
}

/* ---- coalitions against an aggressor (20.4) ----------------------------------------------------------------------------------------------------- */

export const coalitionAgainst = (n: string): Coalition | undefined => S().coalitions.find((c) => c.target === n && c.until > now());
function coalitionTurn(h: number): void {
  const C = WORLD.coalition, d = D();
  const kept = S().coalitions.filter((c) => { const on = c.until > h && infamyOf(c.target) >= C.infamy * 0.6; if (!on && c.target === me()) news('INFO', 'The coalition against us has broken up', 'We gave it nothing new to fear.'); return on; });
  if (kept.length !== S().coalitions.length) useStatecraft.setState({ coalitions: kept });
  for (const target of Object.keys(S().infamy)) {
    if (infamyOf(target) < C.infamy || coalitionAgainst(target) || worldOpinionOf(target) > C.opinion) continue;
    const members = ACTING_POWERS.filter((n) => n !== target && n !== me() && isSovereign(n) && !lordOf(n) && reachBetween(n, target) <= COALITION.interest.reachLimit && !bound(n, target) && d.opinionOf(n, target) <= C.regard && fearOf(n, target) >= C.fear)
      .sort((x, y) => fearOf(y, target) - fearOf(x, target) || (x < y ? -1 : 1)).slice(0, C.most);
    if (members.length < C.least) continue;
    useStatecraft.setState((s) => ({ coalitions: [...s.coalitions, { target, members, since: h, until: h + C.turns * TURN_H }] }));
    news(target === me() ? 'CRITICAL' : 'LOW', target === me() ? 'A coalition forms against us' : `A coalition forms against ${nm(target)}`, `${members.map(nm).join(', ')} agree: whoever ${target === me() ? 'we attack' : 'it attacks'} next, they defend together. It lasts until ${target === me() ? 'we are' : 'it is'} feared less.`);
  }
}

/* ---- a new leader ----------------------------------------------------------------------------------------------------------------------------------- */

/** The change of leader is already dealt with; the next turn only notes who holds the office. */
const FORGOT = -1;
const newLeader = (n: string) => { leaveBehind([n]); useStatecraft.setState((s) => ({ heads: { ...s.heads, [n]: FORGOT } })); };
function leaderTurn(): void {
  const heads = { ...S().heads }, gone: string[] = [];
  for (const n of ACTING_POWERS) { const g = slotOf(n, 'head').gen; if (heads[n] !== undefined && heads[n] !== FORGOT && heads[n] !== g) gone.push(n); heads[n] = g; }
  if (!gone.length && Object.keys(S().heads).length) return;
  useStatecraft.setState({ heads });
  if (!gone.length) return;
  leaveBehind(gone);
}
/** A new leader keeps part of what the last one felt about others. */
function leaveBehind(gone: readonly string[]): void {
  for (const n of gone) forget(n, LEADER.keeps);
  useDiplomacyStore.setState((s) => {
    const deltas = { ...s.deltas };
    for (const k of Object.keys(deltas)) if (gone.includes(k.split('>')[0])) deltas[k] *= LEADER.keeps;
    return { deltas, rev: s.rev + 1 };
  });
}

/* ---- the signature ------------------------------------------------------------------------------------------------------------------------------------ */

/** Everything a country can be made to pay after a war, over the years it is paid. */
export const reparationsOf = (n: string): number => gdp(n) * WAR_RULES.indemnity.negotiated;
export const termWords = (t: TermItem, to: string): string => {
  const who = t.from === me() ? 'We' : nm(t.from), s = t.from === me() ? '' : 's';
  switch (t.kind) {
    case 'province': return `${who} ${t.to === FREE ? `let${s} ${landName(t.pid!)} go free` : `give${s} ${t.to ? `${nm(t.to)} ${landName(t.pid!)}` : `up ${landName(t.pid!)}`}`}`;
    case 'reparations': return `${who} pay${s} ${money(gdp(t.from) * WAR_RULES.indemnity.negotiated * (t.share ?? 1))} over ${PEACE.normalization.years} years`;
    case 'demilitarise': return `${who} keep${s} troops out of ${landName(t.pid!)}`;
    case 'arms': return `${who} keep${s} a smaller army for ${turns(TABLE.armsTurns)}`;
    case 'vassal': return `${who} become${s} a vassal of ${to === me() ? 'ours' : nm(to)}`;
    case 'regime': return `${who} change${s} government`;
    case 'prisoners': return `${who} send${s} the prisoners home`;
    case 'recognise': return `${who} accept${s} the new border for good`;
    case 'bases': return `${who} let${s} ${to === me() ? 'our' : `${nm(to)}'s`} aircraft use ${t.from === me() ? 'our' : 'its'} bases`;
    case 'truce': return `No war between ${who === 'We' ? 'us' : who} and ${to === me() ? 'us' : nm(to)} for ${Math.round((t.share ?? 1) * TABLE.truceYears)} years`;
    case 'rights': return `${who} give${s} the ${peopleName(t.c ?? '')} people their language and seats in government`;
  }
};
/** Whole terms in one breath: the places one side gives up are counted and named together, "Pakistan gives up 14 provinces: Astore, Badin and 12 more", not one sentence for each. */
export function termsText(items: readonly TermItem[], other: (id: string) => string): string {
  const NAMED = 6, said = new Set<string>(), out: string[] = [];
  for (const t of items) {
    const same = t.kind === 'province' || t.kind === 'demilitarise' ? items.filter((x) => x.kind === t.kind && x.from === t.from && x.to === t.to) : [t], k = `${t.kind}${t.from}${t.to ?? ''}`;
    if (same.length === 1) { out.push(termWords(t, other(t.from))); continue; }
    if (said.has(k)) continue;
    said.add(k);
    const mine = t.from === me(), who = mine ? 'We' : nm(t.from), s = mine ? '' : 's', names = same.map((x) => landName(x.pid!)), more = names.length - NAMED;
    const list = more > 0 ? `${names.slice(0, NAMED).join(', ')} and ${more} more` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    out.push(`${who} ${t.kind !== 'province' ? `keep${s} troops out of` : t.to === FREE ? `let${s} go free` : t.to ? `give${s} ${nm(t.to)}` : `give${s} up`} ${same.length} provinces: ${list}`);
  }
  return out.map((x) => `${x}.`).join(' ');
}
/** What the peace table itself carries out (it imports this store). */
export const signing: { also: (attacker: string, defender: string, items: readonly TermItem[], h: number) => void } = { also: () => {} };
function signed(pk: string, attacker: string, defender: string, items: readonly TermItem[], binding: boolean, h: number): void {
  const other = (id: string) => (id === attacker ? defender : attacker), us = me();
  for (const giver of [attacker, defender]) {
    const to = other(giver), mine = items.filter((t) => t.from === giver), of = (k: TermItem['kind']) => mine.filter((t) => t.kind === k);
    // the government first: a change of government lets old treaties lapse, and must not undo the new one
    if (of('regime').length) imposeGovernment(giver, governmentFor(to), h, `The peace with ${nm(to)} put it in office.`);
    if (of('demilitarise').length) demilitarise(giver, to, of('demilitarise').map((t) => t.pid!));
    if (of('arms').length) limitArms(giver, to);
    if (of('vassal').length) makeVassal(giver, to);
    if (of('prisoners').length) sendHome(giver, to);
    if (of('province').length) addInfamy(to, Math.min(WORLD.infamy.provinceMost, WORLD.infamy.province * of('province').length));
  }
  signing.also(attacker, defender, items, h);
  useStatecraft.setState((s) => { const aims = { ...s.aims }, settled = { ...s.settled }; delete aims[pk]; if (!binding) settled[pk] = h; return { aims, settled }; });
  if (us !== attacker && us !== defender) {
    const has = (k: TermItem['kind']) => items.find((t) => t.kind === k), v = has('vassal'), land = items.filter((t) => t.kind === 'province'), both = new Set(land.map((t) => t.from)).size > 1, loser = land[0]?.from ?? items[0]?.from;
    news('LOW', v ? `${nm(v.from)} becomes a vassal of ${nm(other(v.from))}` : both ? `${nm(attacker)} and ${nm(defender)} trade land for peace` : !items.length ? `${nm(attacker)} and ${nm(defender)} stop where they began` : `${nm(loser)} gives way to ${nm(other(loser))}`, `${items.length ? termsText(items, other) : 'Each keeps its own land.'}${binding ? '' : ' Neither gives up its claims: the war may come back.'}`);
    return;
  }
  const foe = other(us), got = items.filter((t) => t.from === foe && t.kind !== 'prisoners' && t.kind !== 'recognise').length, gave = items.filter((t) => t.from === us && t.kind !== 'prisoners' && t.kind !== 'recognise').length;
  if (got > gave) gainPrestige(PRESTIGE.gain.warWon, `won the war with ${nm(foe)} at the table`); else if (gave > got) losePrestige(PRESTIGE.loss.warLost, `gave ground in the peace with ${nm(foe)}`);
  news('CRITICAL', `Peace with ${nm(foe)}`, `${items.length ? termsText(items, other) : 'Nobody gives anything up.'} ${binding ? 'The treaty binds both sides.' : 'It binds nobody: either side could start again, and would pay for it in the eyes of the world.'}`);
}

/* ---- the turn -------------------------------------------------------------------------------------------------------------------------------------------- */

const extraTurns: ((h: number) => void | Bits)[] = [];
/** The peace table hangs its own weekly work here (it imports this store). */
export const onStatecraftTurn = (f: (h: number) => void | Bits) => { if (!extraTurns.includes(f)) extraTurns.push(f); };
export const statecraftDay = (h: number): void => whole(statecraftSteps(h));
/** The traders' part of the turn (deals and used arms) may wait until the market has had its week: then the world's stocks are counted once for both. */
let owed = false;
export function* tradersSteps(h: number): Bits { if (!owed) return; owed = false; for (const f of extraTurns) { const more = f(h); if (more) yield* more; yield; } }
export function* statecraftSteps(h: number, tradersToo = true): Bits {
  const turn = Math.floor(h / TURN_H);
  if (turn === S().lastTurn) return;
  useStatecraft.setState({ lastTurn: turn });
  pactTurn(h);
  yield;
  ultimatumTurn(h);
  wearTurn();
  aimsTurn();
  mediationTurn(h);
  coalitionTurn(h);
  leaderTurn();
  if (tradersToo) for (const f of extraTurns) { yield; const more = f(h); if (more) yield* more; }
  else owed = true;
  const s = S();
  if (Object.values(s.demil).some((r) => r.until <= h) || Object.values(s.arms).some((r) => r.until <= h)) useStatecraft.setState({ demil: Object.fromEntries(Object.entries(s.demil).filter(([, r]) => r.until > h)) as State['demil'], arms: Object.fromEntries(Object.entries(s.arms).filter(([, r]) => r.until > h)) });
}

given.land = (from, to, pids) => { transferByTreaty(from, to, pids, false); };
given.news = (a, b, step) => { const us = me(), them = a === us ? b : b === us ? a : ''; if (them) news('HIGH', `${PATH[step - 1].label}: we and ${nm(them)} take a step`, `${PATH[step - 1].does} It takes ${PATH[step - 1].lifts} parts in 100 off the old hatred, for good.`); else if (step >= 4) news('LOW', `${nm(a)} and ${nm(b)} make their peace`, PATH[step - 1].does); };
given.ask = (from, to, step) => useDialogueStore.getState().open(makeProposal({ kind: 'PATH', from, to, at: now(), headline: `${nm(from)} proposes: ${PATH[step - 1].label.toLowerCase()}`, detail: PATH[step - 1].does, consequence: 'Nothing is lost by waiting. They will ask again.' }));
onProposal('TREATY', (p, yes) => { if (p.renew && yes) { renewPact(p.from, p.to, p.treaty!); news('INFO', `Our ${TREATY_LABEL[p.treaty!].toLowerCase()} with ${nm(p.from)} is renewed`, PACTS[p.treaty!].oblige); } });
onProposal('PATH', (p, yes) => { if (yes) agree(p.from); });
onProposal('CALL', (p, yes) => answerCall(p, yes ? 'join' : 'stay out'));
onProposal('MEDIATION', (p, yes, h) => {
  if (!yes || !p.war || !D().agreeCeasefire(p.war, p.to, h)) return;
  useDiplomacyStore.setState((s) => ({ peace: { ...s.peace, [p.war!]: { ...s.peace[p.war!], channel: 'MEDIATOR', mediator: p.from } } }));
});
onProposal('ULTIMATUM', (p, yes) => { const u = S().ultimatums.find((x) => x.id === p.ultimatum); if (!u) return; if (yes) { gaveIn(u, u.demands); news('CRITICAL', `We give in to ${nm(p.from)}`, 'It has what it demanded. The world saw us yield.'); } else refused(u); });
onProposal('DEMAND', (p, yes) => { if (yes) { carryOut(p.to, p.from, p.demands!); warm(p.from, p.to, -ULTIMATUM.demand.regard); news('INFO', `We do as ${nm(p.from)} asked`, 'Nobody else needs to know why.'); } else D().applyDelta(p.from, p.to, ULTIMATUM.demand.regard); });
/** We answer an ultimatum with less than it asks. A government that likes to talk takes it; a hard one takes it as a refusal. */
export function offerLess(p: Proposal, chance: number): boolean | null {
  const u = S().ultimatums.find((x) => x.id === p.ultimatum), less = u && lesser(u);
  if (!u || !less) return null;
  if (unit(p.from, p.to, 'less', u.sentAt) < chance) { gaveIn(u, less); news('HIGH', `${nm(p.from)} takes less`, `We ${less.map(demandOfUs).join('; ')}, and the threat is lifted.`); return true; }
  refused(u);
  return false;
}
onProposal('COUNTER', (p, yes) => { const u = S().ultimatums.find((x) => x.id === p.ultimatum); if (!u) return; if (yes) gaveIn(u, p.demands!); else refused(u); });

setStatecraft({
  bend, newLeader, verbBlock, verbNote: tradeVerbNote, dutyBlock, liveGround, infamy: infamyOf, shame: addInfamy, resuming, armsLimit, demilitarised, demilNow, limited, warBegan, verbDone, signed, hosted,
  warBlock: (actor) => { const l = lordOf(actor); return l ? `We are a vassal: ${nm(l)} decides on war` : null; },
  coalitionBinds: (id, defender, attacker) => defender !== id && S().coalitions.some((c) => c.target === attacker && c.members.includes(id) && c.until > now()),
});
