/**
 * Agents abroad (docs/SPEC_CLEAR_PLAY.md 9d): a level from 0 to 5 in each country, paid for by the turn. It climbs with money and slips without; what stands in its way
 * and what helps is shown; every turn there is a chance to be caught, said before we pay. The others have theirs, among us too, by the same rules.
 */
import { work } from '@/sim/buildingChannel';
import { useQuarrels } from '@/store/quarrelState';
import { AGENTS, LEVEL_OF_US, LEVEL_SHOWS, type AgentLevel } from '@/config/agents';
import { DESIGNS } from '@/config/armsDictionary';
import { bindsToFight } from '@/config/diplomacy';
import { STEP_LABEL } from '@/config/quarrel';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { TECHS } from '@/config/research';
import { gameDate, money } from '@/lib/format';
import { agentNet } from '@/sim/agentChannel';
import type { Bits } from '@/sim/bits';
import { inDefencePact, sharesAnyBloc } from '@/sim/diplomacy';
import { governmentFor } from '@/sim/economy';
import { yearsElapsed } from '@/sim/growth';
import { counterIntel, sharersOf } from '@/sim/intelligence';
import { liveTies } from '@/sim/intelView';
import { nationLedger } from '@/sim/nationLedger';
import { rivalsOf } from '@/sim/orbat';
import { unit } from '@/sim/people';
import { familyOf } from '@/sim/regime';
import { domainOfType } from '@/sim/units';
import { costOfLevel } from '@/store/agentCost';
import { sitesCoded } from '@/store/buildings';
import { dropHeld, levelOf, netOf, setNet, useAgents, type Net, type Sight } from '@/store/agentState';
import { planSeen, told as aiTold, useAiPlans } from '@/store/aiPlans';
import { temperOf } from '@/store/aiTemper';
import { aiPay } from '@/store/aiTreasury';
import { dealsNow } from '@/store/dealState';
import { armyOf } from '@/store/dealItems';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { speakers } from '@/store/influenceIncome';
import { useNotificationStore } from '@/store/notificationStore';
import { lineOf, plantsOf } from '@/store/plants';
import { losePrestige } from '@/store/prestige';
import { sharesBorder } from '@/store/pretexts';
import { stepOf, stir } from '@/store/quarrel';
import { quarrelOf } from '@/store/quarrelState';
import { adjust } from '@/store/reputation';
import { underWay } from '@/store/research';
import { postureOf } from '@/store/security';
import { useSimStore } from '@/store/simStore';
import { onStatecraftTurn } from '@/store/statecraft';
import { tradeFacts } from '@/store/stockTrade';
import { holderOf, unitsOn, worldBases } from '@/store/worldBases';
import { useWorldStore } from '@/store/worldStore';

const S = () => useAgents.getState(), D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, turnNow = () => Math.floor(hours() / 168 + 1e-6);
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, us = () => playerActor() ?? '', years = () => Math.floor(yearsElapsed(hours()));
agentNet.isPlayer = (n) => n === playerActor();
export const AGENT_NOTICE = 'agent:';

/* ---- what helps, what hinders ------------------------------------------------------------------------------------------------------- */

/** How well a country catches foreign hands at home, 0 to 1: its service against theirs, and how much it spends on Guard. */
export const guardOf = (home: string, foreign: string): number => Math.max(0, Math.min(1, counterIntel(home, foreign, years()) + 0.12 * (postureOf(home).intel - (familyOf(governmentFor(home)) === 'CLOSED' ? 2 : 1))));
export interface Part { says: string; times: number }
/** Everything that makes it faster or slower, each with what it does. */
export function paceParts(who: string, whom: string): Part[] {
  const P = AGENTS.pace, f = familyOf(governmentFor(whom)), out: Part[] = [], g = guardOf(whom, who);
  if (f === 'CLOSED') out.push({ says: 'A closed country', times: P.closed }); else if (f === 'HYBRID') out.push({ says: 'A half-closed country', times: P.hybrid });
  if (D().pairMods(who, whom).severed || D().pairMods(who, whom).atWar) out.push({ says: 'No embassy there', times: P.noEmbassy });
  if (sharesBorder(who, whom)) out.push({ says: 'We share a border', times: P.border });
  const friend = sharersOf(who, liveTies()).find((x) => x !== whom && levelOf(x, whom) >= 2); if (friend) out.push({ says: `${nm(friend)} shares what it knows`, times: P.friends });
  out.push({ says: g > 0.6 ? 'Its own service is strong' : g > 0.35 ? 'Its own service watches' : 'Its own service is weak', times: 1 - P.guard * g + 0.3 });
  const office = work.duty(who, 'agents'); if (office > 0) out.push({ says: 'Our intelligence offices', times: 1 + office });
  return out;
}
export const paceOf = (who: string, whom: string): number => paceParts(who, whom).reduce((n, p) => n * p.times, 1);
const hurryOf = (at: number, pay: number): number => 1 + AGENTS.hurry * Math.max(0, pay - Math.floor(at) - 1);
/** Turns to the next level at what is paid now; null if none is paid for. */
export function turnsUp(who: string, whom: string, pay = netOf(who, whom)?.pay ?? 0): number | null {
  const at = netOf(who, whom)?.at ?? 0, l = Math.floor(at + 1e-9); if (pay <= l || l >= AGENTS.most) return null;
  return Math.max(1, Math.ceil(((l + 1 - at) * AGENTS.turns[l]) / (paceOf(who, whom) * hurryOf(at, pay)) - 1e-6));
}
/** The chance to be caught in a turn, at what is paid. */
export function dangerOf(who: string, whom: string, pay = netOf(who, whom)?.pay ?? 0): number {
  const at = netOf(who, whom)?.at ?? 0, l = Math.floor(at + 1e-9), working = Math.min(AGENTS.most, pay > l ? l + 1 : l); if (!working) return 0;
  return Math.min(0.5, AGENTS.danger[working] * (AGENTS.guard.from + AGENTS.guard.by * guardOf(whom, who)) * (pay > l ? hurryOf(at, pay) : 1));
}
/** "About 1 in 30 a turn." */
export const dangerWords = (p: number): string => (p <= 0 ? 'none' : p < 0.002 ? 'less than 1 in 500 a turn' : `about 1 in ${Math.round(1 / p)} a turn`);

/* ---- what we know ---------------------------------------------------------------------------------------------------------------------- */

/** What a country lets its friends know without any agent. */
export function openLevel(whom: string, who = us()): AgentLevel {
  const t = D().pairMods(who, whom).treaties;
  return bindsToFight(t) || inDefencePact(who, whom) || sharesAnyBloc(who, whom) ? AGENTS.open.sworn : t.includes('TRADE') ? AGENTS.open.trade : 0;
}
/** The level we know a country at: by our agents, or because it tells us. */
export const knownAt = (whom: string): number => (whom === us() ? AGENTS.most : Math.max(levelOf(us(), whom), openLevel(whom)));
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`, list = (l: readonly string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/** What agents at this level see today. */
export function look(whom: string, level: number): Sight {
  const turn = turnNow(), lines: string[] = [];
  if (level === 1) {
    const l = nationLedger(whom), a = armyOf(whom).units, of = (d: string) => a.filter((u) => domainOfType(u.type) === d && u.strength > 0).length;
    if (l) lines.push(`It makes ${money(l.gdp)} a year`);
    lines.push(`Its army: ${list([count(of('land'), 'brigade'), count(of('air'), 'squadron'), ...(of('naval') ? [count(of('naval'), 'ship')] : [])])}`);
  } else if (level === 2) {
    const f = tradeFacts(whom), lacks = f ? STOCK_IDS.filter((r) => f.need(r) >= 1) : [], extra = f ? STOCK_IDS.filter((r) => f.spare('them', r, true) >= 1) : [], say = (l: readonly StockId[]) => list(l.slice(0, 4).map((r) => STOCKS[r].label.toLowerCase()));
    lines.push(lacks.length ? `Short of ${say(lacks)}` : 'Short of nothing'); if (extra.length) lines.push(`Has too much ${say(extra)}`);
    return { turn, lines, lacks: [...lacks] };
  } else if (level === 3) {
    for (const o of dealsNow().arms.filter((x) => (x.buyer === whom || x.seller === whom) && x.left > 0 && x.buyer !== us() && x.seller !== us()).slice(0, 3)) lines.push(o.buyer === whom ? `Buys ${o.total} ${DESIGNS[o.design]?.name ?? 'weapons'} from ${nm(o.seller)}` : `Makes ${o.total} ${DESIGNS[o.design]?.name ?? 'weapons'} for ${nm(o.buyer)}`);
    const made = [...new Set(plantsOf(whom).filter((p) => lineOf(p.id).level > 0).map((p) => DESIGNS[lineOf(p.id).design]?.name).filter(Boolean))] as string[], cur = underWay(whom)[0];
    lines.push(made.length ? `Its factories make ${list(made.slice(0, 3))}` : 'It has no arms factory at work'); if (cur) lines.push(`It studies ${(TECHS.find((t) => t.id === cur.id)?.name ?? '').toLowerCase()}`);
  } else if (level === 4) {
    let n = 0, top = { pid: -1, n: 0 }; for (const [pid, l] of worldBases()) for (const b of l) if (holderOf(b) === whom) { n++; const k = unitsOn(b).length; if (k > top.n) top = { pid, n: k }; }
    const sams = armyOf(whom).units.filter((u) => (u.type === 'SAM_LONG' || u.type === 'SAM_MEDIUM') && u.strength > 0).length;
    lines.push(`We know what stands on its ${count(n, 'base')}`); if (top.pid >= 0) lines.push(`The fullest is at ${useWorldStore.getState().provinces.get(top.pid)?.name ?? ''}: ${count(top.n, 'unit')}`);
    lines.push(sams ? `It has ${count(sams, 'air defence battery', 'air defence batteries')}` : 'It has no air defence batteries', 'Its brigades are on our map');
  } else if (level === 5) {
    const p = planSeen(whom), q = quarrelOf(us(), whom); if (p.says) lines.push(p.says);
    lines.push(aiTold.wantsWar(whom, us()) ? 'It would go to war with us' : q && q.by === whom ? `It does not mean to go beyond ${STEP_LABEL[Math.min(3, q.step + (q.aim ? 1 : 0))]}` : 'It does not mean to attack us');
  }
  return { turn, lines };
}
export interface Page { level: number; shows: string; /** Now, as it was, or not at all. */ state: 'now' | 'old' | 'none'; lines: string[]; /** Turns old. */ old: number }
/** All we have on a country, level by level: what we see today, what we once saw and how old it is, what we have no idea of. */
export function dossier(whom: string): Page[] {
  const at = knownAt(whom), had = S().known[whom] ?? {};
  return [1, 2, 3, 4, 5].map((level) => { const live = at >= level ? look(whom, level) : null, x = live ?? had[level]; return { level, shows: LEVEL_SHOWS[level], state: live ? 'now' as const : x ? 'old' as const : 'none' as const, lines: x?.lines ?? [], old: x && !live ? Math.max(0, turnNow() - x.turn) : 0 }; });
}
/** What they are short of, as far as we know; null if nobody of ours knows. */
export const lacksKnown = (whom: string): { lacks: readonly string[]; old: number } | null => { const at = knownAt(whom), x = at >= 2 ? look(whom, 2) : S().known[whom]?.[2]; return x ? { lacks: x.lacks ?? [], old: at >= 2 ? 0 : turnNow() - x.turn } : null; };

/* ---- orders ------------------------------------------------------------------------------------------------------------------------------- */

/** Pay for this level from now on. */
export function payFor(whom: string, level: number): { ok: boolean; reason?: string } {
  const me = us(), l = Math.max(0, Math.min(AGENTS.most, Math.round(level))), had = netOf(me, whom); if (!me || whom === me) return { ok: false, reason: 'No agents are needed at home' };
  if (l > (had?.pay ?? 0) && useSimStore.getState().treasury < costOfLevel(whom, l)) return { ok: false, reason: 'The treasury cannot pay for it' };
  setNet(me, whom, !l && !(had && had.at > 0) ? null : { at: had?.at ?? 0, pay: l }); return { ok: true };
}
/** One of theirs sits in our prison: what becomes of him. */
export function sendOff(id: string, how: 'expel' | 'public'): { ok: boolean; says: string } {
  const h = S().held.find((x) => x.id === id && x.by === us()); if (!h) return { ok: false, says: 'He is no longer here' };
  dropHeld(id); if (how === 'public') goPublic(h.by, h.from);
  return { ok: true, says: how === 'public' ? `The world hears of it, and ${nm(h.from)} loses by it` : 'He is put on the next plane' };
}
function loses(n: string, by: number, why: string): void { if (n === us()) losePrestige(by, why); else adjust(n, null, -by, why, hours()); }
/** Shown to the world: whoever sent him loses its good name a little, and likes us less for it. */
function goPublic(by: string, from: string): void {
  loses(from, -AGENTS.held.name, `An agent of ${from === us() ? 'ours' : 'theirs'} was shown to the world`);
  D().applyDeltas(speakers().filter((x) => x !== by && x !== from), from, AGENTS.held.world); D().applyDelta(from, by, AGENTS.held.public);
}

/* ---- the turn -------------------------------------------------------------------------------------------------------------------------------- */

const say = (severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL', headline: string, detail: string, id: string = crypto.randomUUID(), quiet = false) => useNotificationStore.getState().push({ id, gameDate: gameDate(hours()), category: 'INTELLIGENCE', severity, headline, detail, ...(quiet ? { quiet: true } : {}) });
/** Caught: regard and standing fall, two levels are gone, and an open quarrel may go a step on. */
export function caught(who: string, whom: string, doing = ''): void {
  const C = AGENTS.caught, n = netOf(who, whom), t = turnNow(), step = stepOf(whom, who), level = Math.floor((n?.at ?? 0) + 1e-9), me = us();
  if (n) setNet(who, whom, { at: Math.max(0, level - C.level), pay: who === me ? Math.max(0, Math.min(n.pay, level - C.level + 1)) : n.pay });
  D().applyDelta(whom, who, C.regard); loses(who, C.standing, `Our agents were caught in ${nm(whom)}`);
  if (step > 0 && step < 3) stir(whom, who, (step + 1) as 2 | 3, who === me ? 'our agent was caught there' : `an agent of ${nm(who)} was caught`);
  const id = `${who}:${whom}:${t}${useAgents.getState().held.some((h) => h.id === `${who}:${whom}:${t}`) ? `:${useAgents.getState().held.length}` : ''}`, went = step < stepOf(whom, who) ? ` Our quarrel comes to ${STEP_LABEL[stepOf(whom, who)]}.` : '';
  if (whom === me) {
    useAgents.setState((s) => ({ held: [...s.held, { id, by: me, from: who, turn: t }].slice(-20), found: { ...s.found, [who]: { level, turn: t } } }));
    say('CRITICAL', `An agent of ${nm(who)} in the ministry`, `Our Guard caught him${doing ? ` at ${doing}` : ''}. ${level >= 1 ? `They knew ${LEVEL_OF_US[Math.min(5, level)]}.` : 'He had only begun.'}${went}`, `${AGENT_NOTICE}${id}`);
  } else if (who === me) {
    const m = temperOf(whom), how = unit(whom, who, 'held', t) < 0.5 ? 'hold' : m.bold > 0.5 ? 'public' : 'expel';
    if (how === 'hold') useAgents.setState((s) => ({ held: [...s.held, { id, by: whom, from: me, turn: t }] })); else if (how === 'public') goPublic(whom, me);
    say('HIGH', `Our agent was caught in ${nm(whom)}`, `${how === 'hold' ? 'They hold him, and may give him back for something.' : how === 'public' ? 'They show him to the world.' : 'They sent him home.'} They think ${-C.regard} less of us, and we lose ${C.standing + (how === 'public' ? -AGENTS.held.name : 0)} standing. We are back at level ${Math.max(0, level - C.level)}.${went}`);
  }
}
/** One turn of one network. `paid`: its money came. */
function grow(who: string, whom: string, n: Net, paid: boolean): void {
  const pay = paid ? n.pay : 0, l = Math.floor(n.at + 1e-9); let at = n.at;
  if (pay > l && l < AGENTS.most) at = Math.min(pay, at + (paceOf(who, whom) * hurryOf(at, pay)) / AGENTS.turns[l]); else if (pay < at) at = Math.max(pay, at - 1 / AGENTS.slips);
  if (at !== n.at || (!at && !n.pay)) setNet(who, whom, at <= 1e-9 && !n.pay ? null : { at, pay: n.pay });
  if (who === us() && Math.floor(at + 1e-9) > l) say('MEDIUM', `Our agents in ${nm(whom)}: level ${l + 1}`, `We now know ${LEVEL_SHOWS[l + 1].replace(/^./, (c) => c.toLowerCase())}.`, undefined, true);
}
/** Whom another country watches, and how closely. */
export function aiNets(n: string, all: readonly string[] = speakers()): [string, number][] {
  const A = AGENTS.ai, plan = useAiPlans.getState().plans[n], want = new Map<string, number>(), put = (x: string, l: number) => { if (x !== n) want.set(x, Math.max(want.get(x) ?? 0, l)); };
  // only a neighbour, or one with whom there is a war or a quarrel, can be worth watching for its own sake
  const hot = new Set([...Object.keys(D().wars), ...Object.keys(useQuarrels.getState().quarrels)].flatMap((k) => { const [a, b] = k.split('|'); return a === n ? [b] : b === n ? [a] : []; }));
  for (const x of all) { if (x === n || (!hot.has(x) && !sharesBorder(n, x))) continue; const m = D().pairMods(n, x); if ( bindsToFight(m.treaties) || sharesAnyBloc(n, x)) continue; if (m.atWar || stepOf(n, x) >= 1) put(x, A.plan); else if (sharesBorder(n, x) && D().opinionOf(n, x) < A.under) put(x, A.dislikes); }
  for (const x of rivalsOf(n)) put(x, A.rival); if (plan?.foe) put(plan.foe, A.plan);
  const purse = (A.purse * (nationLedger(n)?.gdp ?? 0)) / 52, out: [string, number][] = []; let left = purse;
  for (const [x, l] of [...want].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, A.most)) { let k = l; while (k > 0 && costOfLevel(x, k) > left) k--; if (k) { left -= costOfLevel(x, k); out.push([x, k]); } }
  return out;
}
/** The agents a campaign opens with. */
export function seedAgents(): void {
  const me = us(); if (!me || S().turn >= 0) return;
  const nets: Record<string, Net> = {}, B = AGENTS.start, great = [...speakers()].sort((a, b) => (nationLedger(b)?.gdp ?? 0) - (nationLedger(a)?.gdp ?? 0)).slice(0, 3), foes = new Set(rivalsOf(me));
  for (const n of speakers()) if (n !== me) for (const [x, l] of aiNets(n)) nets[`${n}>${x}`] = { at: familyOf(governmentFor(x)) === 'CLOSED' ? 1 : Math.max(1, l - 1), pay: l }; // nobody opens the game deep inside a closed country
  for (const x of speakers()) { const l = x === me ? 0 : foes.has(x) ? B.rival : sharesBorder(me, x) ? B.near : great.includes(x) ? B.great : 0; if (l > openLevel(x, me)) nets[`${me}>${x}`] = { at: l, pay: l }; }
  useAgents.setState({ nets, turn: turnNow() });
}
/** The one report of the turn: the newest thing of the highest level that we have not been told. */
function report(): void {
  const t = turnNow(), me = us(), known = { ...S().known }, news: { about: string; level: number; says: string }[] = [], key = (x: { about: string; level: number; says: string }) => `${x.about}:${x.level === 1 || x.level === 4 ? x.level : x.says}`;
  for (const k of Object.keys(S().nets)) {
    if (!k.startsWith(`${me}>`)) continue; const whom = k.slice(me.length + 1), at = levelOf(me, whom); if (!at) continue;
    const next = { ...known[whom] };
    // (its size, and that its bases lie open to us, are told once a year; the rest whenever it is new)
    for (let l = 1; l <= at; l++) { const x = look(whom, l); for (const line of l === 1 || l === 4 ? [x.lines.join('. ')] : x.lines) news.push({ about: whom, level: l, says: line }); next[l] = x; }
    known[whom] = next;
  }
  const said = Object.fromEntries(Object.entries(S().told).filter(([, at]) => t - at < 52)), best = news.filter((x) => said[key(x)] === undefined).sort((a, b) => b.level - a.level || (a.about < b.about ? -1 : 1))[0];
  if (best) said[key(best)] = t;
  useAgents.setState((s) => ({ known, told: said, ...(best ? { reports: [{ turn: t, about: best.about, says: best.says }, ...s.reports].slice(0, 40) } : {}) }));
  if (best) say('INFO', `From our agents in ${nm(best.about)}`, `${best.says}.`, undefined, true);
}
/** How many caught agents a country's police can hold. */
export const cellsOf = (n: string): number => AGENTS.cells.each * sitesCoded(AGENTS.cells.code).filter((s) => s.nation === n && s.doneAt <= hours()).length;
/** Those there is no cell for slip away; the longest held keep theirs. */
export function cellsTurn(turn: number): void {
  const seen = new Map<string, number>(), gone = S().held.filter((h) => { const k = (seen.get(h.by) ?? 0) + 1; seen.set(h.by, k); return turn - h.turn >= AGENTS.cells.slips && k > cellsOf(h.by); }); if (!gone.length) return;
  useAgents.setState((s) => ({ held: s.held.filter((h) => !gone.includes(h)) }));
  for (const h of gone) if (h.by === us()) say('MEDIUM', `The agent of ${nm(h.from)} has slipped away`, `No police station had a cell for him. Each one holds ${AGENTS.cells.each}.`); else if (h.from === us()) say('INFO', `Our agent is back from ${nm(h.by)}`, 'They had no cell for him.');
}
export function* agentsTurn(h: number): Bits {
  const me = us(); if (!me) return; if (S().turn < 0) seedAgents();
  const turn = Math.floor(h / 168 + 1e-6); if (S().turn >= turn) return;
  const all = speakers(), live = new Set(all), of = new Map<string, [string, Net][]>();
  for (const [i, n] of all.entries()) if (n !== me && (i + turn) % AGENTS.ai.looks === 0) { const want = new Map(aiNets(n, all)); for (const k of Object.keys(S().nets)) if (k.startsWith(`${n}>`)) { const x = k.slice(n.length + 1); if (!want.has(x)) setNet(n, x, { at: netOf(n, x)!.at, pay: 0 }); } for (const [x, l] of want) setNet(n, x, { at: netOf(n, x)?.at ?? 0, pay: l }); if (i % 24 === 23) yield; }
  for (const [k, v] of Object.entries(S().nets)) { const [a, b] = k.split('>'); if (!live.has(a) || !live.has(b)) { setNet(a, b, null); continue; } (of.get(a) ?? of.set(a, []).get(a)!).push([b, v]); }
  yield;
  let k = 0;
  for (const [who, nets] of of) {
    const paid = who === me ? useSimStore.getState().treasury >= 0 : aiPay(who, nets.reduce((n, [x, v]) => n + costOfLevel(x, v.pay), 0));
    if (who === me) { if (!paid && !S().unpaid && nets.some(([, v]) => v.pay > 0)) say('HIGH', 'Our agents are not paid', 'The treasury is empty. What we know slips away until there is money again.'); if (S().unpaid === paid) useAgents.setState({ unpaid: !paid }); }
    for (const [whom, v] of nets) { const p = paid ? dangerOf(who, whom, v.pay) : 0; grow(who, whom, v, paid); if (p > 0 && unit(who, whom, 'agent', turn) < p) caught(who, whom); }
    if (++k % 12 === 0) yield;
  }
  cellsTurn(turn); useAgents.setState({ turn }); report();
}
onStatecraftTurn(agentsTurn);

/* ---- what they know of us --------------------------------------------------------------------------------------------------------------------- */

/** What our Guard believes the others know of us: whom it caught, and whom it has marked and left alone. */
export function watchers(): { who: string; level: number; sure: boolean; turns: number }[] {
  const me = us(), out: { who: string; level: number; sure: boolean; turns: number }[] = [];
  for (const k of Object.keys(S().nets)) { if (!k.endsWith(`>${me}`)) continue; const who = k.slice(0, -me.length - 1), level = levelOf(who, me), f = S().found[who]; if (f) out.push({ who, level: f.level, sure: true, turns: turnNow() - f.turn }); else if (level > 0 && unit(who, me, 'marked', Math.floor(turnNow() / 26)) < guardOf(me, who)) out.push({ who, level, sure: false, turns: 0 }); }
  return out.sort((a, b) => b.level - a.level || (a.who < b.who ? -1 : 1));
}
