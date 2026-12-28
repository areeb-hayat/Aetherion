/**
 * The quarrel between two countries (docs/SPEC_CLEAR_PLAY.md 9b): Calm, Strained, Sanctions, Crisis, War. Deeds bring it up, whoever drives it takes it a step
 * further when it wants to and thinks it worth it, and it falls back by itself when nobody does. No other country starts a war but out of a Crisis; to answer
 * an attack or a friend's call waits for nothing. We are told at every step, and what would calm it stands on the letter.
 */
import { bindsToFight } from '@/config/diplomacy';
import { GROUNDS, type GroundId } from '@/config/diplomacyDictionary';
import { priceOf } from '@/config/influence';
import { QUARREL, STEP_LABEL, type Step } from '@/config/quarrel';
import { gameDate } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { dirKey, hostilityCasusBelli, inDefencePact, isRival, pairKey, sharesAnyBloc } from '@/sim/diplomacy';
import type { Demand } from '@/sim/dialogue';
import { fearOf } from '@/sim/fearChannel';
import { unit } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { statecraft } from '@/sim/statecraftChannel';
import { dependencyOn } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { greatRestraint, safeFrom, temperOf } from '@/store/aiTemper';
import { told, useAiPlans } from '@/store/aiPlans';
import { trustMoved } from '@/store/bonds';
import { groundOf, playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { canPay, lacksInfluence, payInfluence } from '@/store/influence';
import { useNotificationStore } from '@/store/notificationStore';
import { sharesBorder } from '@/store/pretexts';
import { liftedOf, quarrelOf, setQuarrel, useQuarrels, type Quarrel } from '@/store/quarrelState';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import type { Severity } from '@/types';

const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
const TURN_H = 168, nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
export const QUARREL_NOTICE = 'quarrel:';

export const stepOf = (a: string, b: string): Step => (D().wars[pairKey(a, b)] ? 4 : quarrelOf(a, b)?.step ?? 0);
const age = (q: Quarrel, h = hours()): number => (h - q.since) / TURN_H;
/** Turns before it can go a step up. */
export const turnsToNext = (a: string, b: string): number => { const q = quarrelOf(a, b); return q ? Math.max(0, Math.ceil(QUARREL.up - age(q) - 1e-9)) : 0; };

/** Why, in a sentence of ours: what the one who drives it holds against the other stands in its own words. */
export const whyWords = (q: Quarrel): string => (/^they /.test(q.why) ? `“${q.why}”, says ${nm(q.by)}` : q.why);
/* ---- the letter ------------------------------------------------------------------------------------------------------------------- */

function tell(a: string, b: string, q: Quarrel | null, was: Step): void {
  const us = me(), them = a === us ? b : b === us ? a : ''; if (!them) return;
  const say = (severity: Severity, headline: string, detail: string, id: string = crypto.randomUUID()) => useNotificationStore.getState().push({ id, gameDate: gameDate(hours()), category: 'DIPLOMATIC', severity, headline, detail });
  if (!q) return say('INFO', `The quarrel with ${nm(them)} is over`, 'Nothing stands between us any more.');
  if (q.step < was) return say('INFO', `The quarrel with ${nm(them)} cools`, `It is back to ${STEP_LABEL[q.step]}. If nobody stirs it, it goes on cooling.`);
  if (q.by === us) return; // we did it: we know
  say(q.step > 1 ? 'CRITICAL' : 'HIGH', `Our quarrel with ${nm(them)} comes to ${STEP_LABEL[q.step]}`, `Reason: ${whyWords(q)}. If nothing changes: ${STEP_LABEL[q.step + 1]} in ${turnsText(QUARREL.up)} at the earliest.`, `${QUARREL_NOTICE}${them}:${q.step}:${hours()}`);
}
function put(a: string, b: string, step: Step, by: string, why: string, asks?: Demand[], aim = false): void {
  const was = quarrelOf(a, b), other = by === a ? b : a, g = by && step > 0 ? groundOf(by, other) : null, had = g && g.id !== 'refusedUltimatum' && g.good > GROUNDS[was?.had ?? 'none'].good ? g.id : was?.had;
  const q: Quarrel | null = step < 1 || step > 3 ? null : { step: step as 1 | 2 | 3, by, since: hours(), began: was?.began ?? hours(), why, ...(aim ? { aim: true as const } : {}), ...(had ? { had } : {}), ...(asks ?? was?.asks ? { asks: asks ?? was?.asks } : {}) };
  setQuarrel(a, b, q);
  if (was || q) tell(a, b, q, was?.step ?? 0);
}

/* ---- what brings it up ------------------------------------------------------------------------------------------------------------- */

/** A hostile deed: the quarrel goes towards `to`, one step at a time and never faster than the rule, or straight there. */
export function stir(by: string, them: string, to: 1 | 2 | 3, why: string, straight = false, asks?: Demand[]): void {
  if (by === them || !isSovereign(by) || !isSovereign(them) || D().wars[pairKey(by, them)]) return;
  const q = quarrelOf(by, them), now = q?.step ?? 0;
  if (now >= to) { if (q && asks) setQuarrel(by, them, { ...q, asks, why, by }); return; }
  if (!straight && q && age(q) < QUARREL.up - 1e-9) return;
  put(by, them, straight ? to : (now + 1) as Step, by, why, asks);
}
const DEED: Record<string, (by: string) => string> = {
  denounce: (x) => `${x} spoke against the other before the world`, expel_diplomats: (x) => `${x} sent the other's diplomats home`, close_border: (x) => `${x} closed the border`, close_sky: (x) => `${x} closed its sky`,
  export_controls: (x) => `${x} sells no weapons to the other`, show_of_force: (x) => `${x} showed its strength at the border`, sanctions: (x) => `${x} put sanctions on the other`, embargo: (x) => `${x} stopped all trade`, sever_ties: (x) => `${x} cut its ties`,
};
/** Every act between two countries comes past here once it is done (store/statecraft verbDone). */
export function deedDone(by: string, them: string, verb: string): void {
  const heat = QUARREL.heats[verb], calm = QUARREL.calms[verb], q = quarrelOf(by, them);
  // one of a crowd that bans goods to an aggressor or a bomb builder has no quarrel of its own with it, nor has a country that no army could ever come from
  const crowd = heat === 2 && !q && by !== me() && !isRival(by, them) && (!(told.reach(by, them) || told.reach(them, by)) || Object.values(D().wars).some((w) => w.attacker === them) || Object.keys(D().sanctions).filter((k) => k.endsWith(`>${them}`) && k !== dirKey(by, them)).length >= QUARREL.crowd);
  if (verb === 'show_of_force' && q?.step === 2) { stir(by, them, 3, `${by === me() ? 'we' : nm(by)} showed strength at the border`); return; }
  if (heat && !crowd) { stir(by, them, heat, q ? q.why : by === me() ? DEED[verb]('We').replace("the other's", 'their').replace(/ (to |on )?the other/, (_m, p) => ` ${p ?? ''}them`) : DEED[verb](nm(by)).replace("the other's", them === me() ? 'our' : 'the other\'s').replace('the other', them === me() ? 'us' : 'the other'), verb === 'embargo'); return; }
  // between two others a kind word is lost on one that is set on more
  if (calm && q && calm.includes(q.step) && (by === me() || them === me() || (!q.aim && age(q) >= QUARREL.up - 1e-9))) ease(by, them);
}
/** One step back, or all the way. */
export function ease(a: string, b: string, whole = false): void {
  const q = quarrelOf(a, b); if (!q) return;
  put(a, b, whole ? 0 : (q.step - 1) as Step, q.by, q.why);
  quiet(a, b, QUARREL.rest);
}
const quiet = (a: string, b: string, turns: number): void => useDiplomacyStore.setState((s) => ({ cooldowns: { ...s.cooldowns, [`quarrel:${pairKey(a, b)}`]: hours() + turns * TURN_H } }));
/** Something calmed it not long ago: the other governments leave it alone for a while. (A hostile deed still counts.) */
export const resting = (a: string, b: string): boolean => (D().cooldowns[`quarrel:${pairKey(a, b)}`] ?? -1) > hours();

/* ---- whether it goes on ------------------------------------------------------------------------------------------------------------- */

const bound = (a: string, b: string): boolean => { const t = D().pairMods(a, b).treaties; return t.includes('NAP') || bindsToFight(t) || inDefencePact(a, b) || sharesAnyBloc(a, b); };
/** The part of its trade a country would lose with this one. */
export const tradeAtStake = (n: string, them: string): number => dependencyOn(n, them, tradeView());
export interface Want { score: number; need: number; /** In words, the heaviest first. */ parts: { says: string; v: number }[] }
/** How much `n` wants to take the quarrel a step further, and why. */
export function wants(n: string, them: string, step: 1 | 2 | 3): Want {
  const W = QUARREL.want, t = temperOf(n), q = quarrelOf(n, them), plan = useAiPlans.getState().plans[n];
  const parts = [
    { says: 'It dislikes them', v: (W.regard * Math.max(0, -D().opinionOf(n, them))) / 100 }, { says: 'How bold its government is', v: W.bold * t.bold },
    { says: 'What it asked for was refused', v: q?.asks && q.by === n ? W.asked : 0 }, { says: 'Its plans are against them', v: plan?.foe === them ? W.plan : 0 },
    { says: 'The trade it would lose', v: -W.trade * tradeAtStake(n, them) }, { says: 'It fears them', v: (-W.fear * fearOf(n, them)) / 100 }, { says: 'The peace they have been making', v: (-W.path * liftedOf(n, them)) / 10 },
  ].filter((p) => Math.abs(p.v) >= 0.005).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  return { score: parts.reduce((s, p) => s + p.v, 0), need: W.from[step], parts };
}
/** The best reason it has for a war, a refused demand aside: that alone is none. */
export function reasonFor(a: string, b: string): { id: GroundId; good: number } {
  const g = groundOf(a, b); if (g.id !== 'refusedUltimatum') return g;
  const live = statecraft().liveGround(a, b), held = Object.values(D().annexations).some((x) => x.from === a && x.to === b);
  const all: GroundId[] = ['none', quarrelOf(a, b)?.by === a ? quarrelOf(a, b)!.had ?? 'none' : 'none', ...(live && live !== 'refusedUltimatum' ? [live] : []), ...(held ? ['annexed' as const] : []), ...(hostilityCasusBelli(D().opinionOf(a, b)) ? ['hostility' as const] : [])];
  return all.map((id) => ({ id, good: GROUNDS[id].good })).sort((x, y) => y.good - x.good)[0];
}
/** A war can only come out of a Crisis that has lasted, with a good reason and a bold government. */
export function warOpen(a: string, b: string): boolean {
  const q = quarrelOf(a, b);
  return !!q && q.step === 3 && age(q) >= QUARREL.up - 1e-9 && reasonFor(a, b).good >= QUARREL.reason && temperOf(a).bold >= QUARREL.bold;
}
/** It wants a war and is not there yet: it takes the quarrel a step further, if a step may be taken now. True if it did. */
export function pressOn(n: string, them: string, why: string, aim = false): boolean {
  const q = quarrelOf(n, them), was = q?.step ?? 0;
  if (resting(n, them) || was === 3 || (q && age(q) < QUARREL.up - 1e-9)) return false;
  if (was === 1 && !(D().sanctions[dirKey(n, them)] ?? []).length) {
    if (!canPay(n, priceOf('sanctions'))) return false;
    D().aiAct(n, them, 'sanctions', why); // (the deed itself takes the quarrel there)
    const now = quarrelOf(n, them);
    if ((now?.step ?? 0) > was) { if (aim) setQuarrel(n, them, { ...now!, aim: true }); return true; }
  }
  put(n, them, (was + 1) as Step, n, why, undefined, aim);
  return true;
}
/** Once a turn: each quarrel goes on, or rests, or cools. */
export function quarrelTurn(h: number): void {
  const all = Object.entries(useQuarrels.getState().quarrels);
  for (const [k, q] of all) {
    const [a, b] = k.split('|'), other = q.by === a ? b : a;
    if (D().wars[k] || !isSovereign(a) || !isSovereign(b)) { setQuarrel(a, b, null); continue; }
    if (age(q, h) < QUARREL.up - 1e-9) continue;
    let went = false;
    // set on a war, and still for it: a step, and out of a Crisis the war itself
    if (q.aim && q.by !== me()) {
      // (one bad week does not turn it round: only when the quarrel cools is the aim gone with it)
      if (!told.wantsWar(q.by, other)) { /* it waits */ }
      else if (q.step < 3) went = pressOn(q.by, other, q.why, true);
      else if (warOpen(q.by, other)) { D().aiAct(q.by, other, 'declare_war', q.why); continue; }
    }
    if (went) continue;
    for (const [n, them] of [[q.by, other], [other, q.by]] as const) {
      if (n === me() || q.step === 3 || bound(n, them) || statecraft().warBlock(n, them)) continue;
      const w = wants(n, them, q.step); if (w.score < w.need) continue;
      if (q.step === 2 && (!(isRival(n, them) || sharesBorder(n, them)) || safeFrom(n, them) || greatRestraint(n, them) || told.odds(n, them) < QUARREL.crisisOdds)) continue;
      if ((went = pressOn(n, them, q.why))) break;
    }
    const now = quarrelOf(a, b);
    if (!went && now && age(now, h) >= QUARREL.cools - 1e-9) { put(a, b, (now.step - 1) as Step, now.by, now.why); quiet(a, b, QUARREL.tired); }
  }
}

/* ---- what we can do about it ---------------------------------------------------------------------------------------------------------- */

export type Calming = 'talks' | 'host' | 'apart';
/** Whoever would host our talks: a country both of us like, the warmest first. */
export function hostFor(them: string): string | null {
  const us = me(), w = useWorldStore.getState().nations;
  return [...w.keys()].filter((n) => n !== us && n !== them && isSovereign(n) && D().opinionOf(us, n) >= 0 && D().opinionOf(them, n) >= 0 && D().opinionOf(n, us) >= 0).sort((a, b) => D().opinionOf(them, b) + D().opinionOf(b, us) - D().opinionOf(them, a) - D().opinionOf(a, us) || (a < b ? -1 : 1))[0] ?? null;
}
/** How likely they are to agree. */
export function calmOdds(them: string, how: Calming): number {
  const T = QUARREL.talks, t = temperOf(them), us = me();
  return Math.max(0.05, Math.min(0.95, T.base + T.warm * (t.warm - 0.5) + T.bold * (t.bold - 0.5) + (how === 'host' ? T.host : 0) + trustMoved(them, us) / 400 + tradeAtStake(them, us)));
}
export const calmPrice = (how: Calming): number => priceOf(how === 'host' ? 'host' : how === 'talks' ? 'envoy' : 'summit');
export function calm(them: string, how: Calming): { ok: boolean; says: string } {
  const us = me(), q = quarrelOf(us, them), price = calmPrice(how), poor = lacksInfluence(us, price), k = `calm:${them}:${how}`;
  if (!q) return { ok: false, says: 'There is no quarrel' };
  if (poor) return { ok: false, says: poor };
  payInfluence(us, price, { why: `${how === 'apart' ? 'Offered to pull back' : 'Asked for talks'}: ${nm(them)}`, at: hours() });
  const host = how === 'host' ? hostFor(them) : null, yes = unit(us, k, Math.floor(hours() / TURN_H)) < calmOdds(them, how);
  if (!yes) return { ok: false, says: how === 'apart' ? 'They will not move their army' : 'They will not talk now' };
  if (how === 'apart') { const until = hours() + QUARREL.apart * TURN_H; useDiplomacyStore.setState((s) => ({ cooldowns: { ...s.cooldowns, ...Object.fromEntries([`${us}>${them}`, `${them}>${us}`].map((x) => [`${x}:declare_war`, Math.max(until, s.cooldowns[`${x}:declare_war`] ?? 0)])) } })); }
  ease(us, them);
  return { ok: true, says: how === 'apart' ? `Both armies pull back. Neither side can attack for ${turnsText(QUARREL.apart)}` : host ? `${nm(host)} hosts the talks, and they help` : 'They come to the table' };
}
/** What the skipped steps cost us if we attack now: nothing if we answer an attack or a call. */
const ANSWERS = new Set<GroundId>(['attacked', 'defendAlly', 'coalition', 'authorised', 'theirTroops', 'struckBase', 'shipSunk', 'blockade']);
export const skipped = (a: string, b: string, ground: GroundId): number => (ANSWERS.has(ground) ? 0 : 3 - Math.min(3, stepOf(a, b)));
