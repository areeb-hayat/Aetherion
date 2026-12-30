/**
 * What the other countries do between wars, and to us (S11; spec 8 and 20.6; numbers in config/aiDictionary).
 * Every acting country has its say once in four turns, a few of them each day: first the treaties they no longer want, then the threats they made, then at most
 * one act each, chosen from the same catalogue the player has and paid for out of their own treasuries. What is done to us waits for our answer
 * on the desk; pressure comes at once, with its reason. Everything is read off the state of the world and the seeded luck, so a reloaded campaign goes the same way.
 */
import { isNuclearTech } from '@/config/nuclear';
import { pactsOf } from '@/sim/pairIndex';
import type { Bits } from '@/sim/bits';
import { AI_DEALS, AI_STATE, DEMAND_ORDER } from '@/config/aiDictionary';
import { MEDIATE, PACTS, VERBS } from '@/config/diplomacyDictionary';
import { ACTIONS, bindsToFight, TREATY_LABEL, type TreatyType } from '@/config/diplomacy';
import { BASES } from '@/config/overseas';
import { WAR_RULES } from '@/config/war';
import { TIER } from '@/config/dealsDictionary';
import { TECHS } from '@/config/research';
import { ACTING_POWERS, watchlist, wouldFight } from '@/sim/aiForeignPolicy';
import { treatyVerdict, type Demand, type DemandId } from '@/sim/dialogue';
import { diplomacyView, makeProposal } from '@/sim/dialogueEngine';
import { dirKey, isRival, pairKey } from '@/sim/diplomacy';
import { fearOf } from '@/sim/fearChannel';
import { forcesOf } from '@/sim/military';
import { nationLedger } from '@/sim/nationLedger';
import { willTalk } from '@/sim/peace';
import { unit } from '@/sim/people';
import { controls, effectiveForeignPolicyNation, isSovereign } from '@/sim/sovereignty';
import { statecraft } from '@/sim/statecraftChannel';
import { quarrelTurn, warOpen } from '@/store/quarrel';
import { flashWeek } from '@/store/flashpoints';
import { pathTurn } from '@/store/peacePath';
import { recallTurn } from '@/store/embargo';
import { tradeBondTurn } from '@/store/tradeBond';
import { reachBetween, sideOf } from '@/sim/war';
import { capitalProvinceOf } from '@/sim/territory';
import { aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { planAct } from '@/store/aiPlans';
import { greatRestraint, rankOf, speaksNow, temperOf, type Temper } from '@/store/aiTemper';
import { borderNations } from '@/store/borders';
import { useDialogueStore } from '@/store/dialogueStore';
import { absorbTurns, teach } from '@/store/dealItems';
import { dealsNow } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { baseCost, openBase, useOverseasStore, type BaseKind } from '@/store/overseas';
import { siteIn, sitesFor } from '@/store/leaseTerms';
import { knows, licencePrice } from '@/store/research';
import { warm } from '@/store/bonds';
import { priceOf } from '@/config/influence';
import { canPay, payInfluence } from '@/store/influence';
import { useSimStore } from '@/store/simStore';
import { borderLand, breakPact, callOdds, demandOdds, demandProblem, giveNotice, inCrisis, lordOf, mediateWar, nm, onStatecraftTurn, privateDemand, resting, sendUltimatum, setRest, useStatecraft, warScore } from '@/store/statecraft';
import { adoptDoctrine, doctrineOf, exerciseTogether } from '@/store/training';
import { T } from '@/store/tradeState';
import { getNationStat } from '@/features/menu/nationStats';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';

const D = () => useDiplomacyStore.getState();
const now = () => useSimStore.getState().gameHours;
const me = () => playerActor() ?? '';
const TURN_H = 168;
const revenue = (n: string) => nationLedger(n)?.revenue.total ?? 0;
const byId = new Map(ACTIONS.map((a) => [a.id, a]));
const A = AI_STATE;
const free = (n: string) => isSovereign(n) && controls(n).diplomacy === 'full' && effectiveForeignPolicyNation(n) === n && !lordOf(n);

/* ---- can it, and what would it cost ---------------------------------------------------------------------------------------------- */

/** What an act costs whoever does it: what it costs us for our size, and no more in cash than the other side can use. */
export const costOf = (actor: string, them: string, verb: string): number => Math.min((VERBS[verb]?.money ?? 0) * revenue(actor), (A.most[verb] ?? Infinity) * revenue(them));
/** The same rules the player's button has, read for another country. */
export function mayDo(actor: string, them: string, verb: string): boolean {
  const def = byId.get(verb), s = D();
  if (!def || resting(`ai:${actor}>${them}:${verb}`) || (s.cooldowns[`${dirKey(actor, them)}:${verb}`] ?? 0) > now()) return false;
  const m = s.pairMods(actor, them), r = def.requires ?? {}, mine = s.opinionOf(actor, them);
  if (m.atWar || (r.notSevered && m.severed) || (r.severed && !m.severed) || (r.minOpinion != null && mine < r.minOpinion) || (r.maxOpinion != null && mine > r.maxOpinion)) return false;
  if ((r.treaty && !m.treaties.includes(r.treaty)) || (r.noTreaty && m.treaties.includes(r.noTreaty))) return false;
  if (!canPay(actor, priceOf(verb)) || statecraft().verbBlock(actor, them, verb)) return false;
  const cost = costOf(actor, them, verb);
  return cost <= 0 || cost + A.keep * revenue(actor) <= aiMoney(actor);
}
/** Do it, and pay for it. To us, a friendly act waits for our yes. */
function perform(actor: string, them: string, verb: string, motive: string): boolean {
  if (them === me() && byId.get(verb)?.kind === 'positive') return offerUs(actor, verb, motive);
  const cost = costOf(actor, them, verb);
  if (cost > 0 && !aiPay(actor, cost)) return false;
  setRest(`ai:${actor}>${them}:${verb}`, Math.max(A.rest, VERBS[verb]?.turns ?? 0));
  D().aiAct(actor, them, verb, motive);
  if ((verb === 'gift' || verb === 'crisis_aid') && them !== me()) aiReceive(them, cost);
  return true;
}
const HEAD: Record<string, string> = {
  gift: 'offers us a gift', crisis_aid: 'offers us aid', improve: 'wants to be on better terms', envoy: 'would send us an envoy', exchange: 'proposes a cultural exchange', summit: 'invites us to a summit',
  share_intel: 'offers us what its services know', extradite: 'would hand back those who fled us', joint_exercise: 'proposes a joint exercise',
};
/** Put a friendly act to us, unless somebody did not long ago. */
export function offerUs(actor: string, verb: string, motive: string): boolean {
  const key = verb === 'joint_exercise' ? 'ai:us:drill' : 'ai:us:kind';
  if (!HEAD[verb] || resting(key) || useDialogueStore.getState().pending.some((p) => p.from === actor)) return false;
  setRest(key, verb === 'joint_exercise' ? A.us.drill : A.us.kind);
  setRest(`ai:${actor}>${me()}:${verb}`, Math.max(A.rest, VERBS[verb]?.turns ?? 0));
  const drill = verb === 'joint_exercise';
  useDialogueStore.getState().open(makeProposal({
    kind: 'GESTURE', from: actor, to: me(), act: verb, motive, at: now(), ...(drill ? {} : { silentYes: true as const }),
    headline: `${nm(actor)} ${HEAD[verb]}`, detail: `It is ${motive}.`, consequence: drill ? 'If we say nothing the exercise does not happen.' : 'If we say nothing we have accepted.',
  }));
  return true;
}

/* ---- treaties it no longer wants --------------------------------------------------------------------------------------------------- */

const strength = (a: string, b: string) => forcesOf(a).total / Math.max(1e-9, forcesOf(b).total);
const treatiesOf = (n: string): [string, TreatyType][] => pactsOf(D().treaties, n).flatMap(([who, l]) => l.map((t): [string, TreatyType] => [who, t]));
export function reviewTreaties(n: string, t: Temper): boolean {
  for (const [them, kind] of treatiesOf(n)) {
    if (kind === 'VASSAL' || !isSovereign(them)) continue;
    const regard = D().opinionOf(n, them), need = PACTS[kind].needs, rec = useStatecraft.getState().pacts[`${pairKey(n, them)}|${kind}`];
    if (rec?.notice) continue;
    const B = A.betray, sworn = kind === 'NAP' || bindsToFight([kind]);
    // torn up at once, because it pays: a promise not to attack that stands between a bold, faithless government and a weaker neighbour it hates
    if (sworn && regard <= B.regard && t.bold >= B.bold && t.false >= B.false && strength(n, them) >= B.edge && reachBetween(n, them) <= WAR_RULES.ai.reachLimit && !resting('ai:betrayal')) {
      setRest('ai:betrayal', B.rest);
      breakPact(n, them, kind, 'It thinks it is strong enough to do without it. ');
      return true;
    }
    // a promise signed out of fear outlives the fear by nothing
    const feared = kind === 'ALLIANCE' || kind === 'NAP' ? Math.min(20, 0.4 * fearOf(n, them)) : 0;
    if (regard < need.regard - A.leave.under - feared) { giveNotice(n, them, kind, `It thinks ${Math.round(need.regard - regard)} points less of us than such a treaty needs. `); return true; }
  }
  return false;
}

/* ---- threats ------------------------------------------------------------------------------------------------------------------------ */

/** The first thing it could ask for, in the order a country cares about. */
export function wantFrom(n: string, them: string, t: Temper): Demand | null {
  const list = (id: DemandId): Demand | null => {
    if (id === 'CEDE_LAND' || id === 'DEMILITARISE') {
      if (id === 'CEDE_LAND' && (t.bold < A.ultimatum.land || D().opinionOf(n, them) > A.ultimatum.regard)) return null;
      const pids = borderLand(n, them).slice(0, id === 'CEDE_LAND' ? 1 : 3);
      return pids.length ? { id, pids } : null;
    }
    if (id === 'HALT_PROGRAMME') return D().grounds[dirKey(n, them)] === 'nuclear' ? { id } : null;
    return { id };
  };
  for (const id of DEMAND_ORDER) { const d = list(id); if (d && !demandProblem(n, them, [d])) return d; }
  return null;
}
/** A threat it made was refused: act on it, or let everyone see it was a bluff. */
function makeGood(n: string): boolean {
  for (const u of useStatecraft.getState().ultimatums) {
    if (u.from !== n || u.state !== 'refused' || D().wars[pairKey(n, u.to)]) continue;
    if (warOpen(n, u.to) && wouldFight(n, u.to, A.ultimatum.act)) { D().aiAct(n, u.to, 'declare_war', 'making good on a threat that was refused'); return true; }
  }
  return false;
}
export function threaten(n: string, them: string, t: Temper): boolean {
  const U = A.ultimatum, toUs = them === me();
  if (t.bold < U.bold && !Object.values(D().annexations).some((a) => a.from === n && a.to === them)) return false;
  if (D().opinionOf(n, them) > U.regard || reachBetween(n, them) > WAR_RULES.ai.reachLimit || resting(toUs ? 'ai:us:demand' : 'ai:ultimatum') || resting(`ai:${n}>${them}:threat`)) return false;
  if (!D().hasCasusBelli(n, them) && !(D().sanctions[dirKey(them, n)] ?? []).length) return false;
  const want = wantFrom(n, them, t);
  if (!want) return false;
  // the cautious ask in private first
  if (t.bold < U.land && demandOdds(n, them, [want], true).chance >= A.demand.chance && privateDemand(them, want, n).ok) { if (toUs) setRest('ai:us:demand', A.us.demand); return true; }
  // no empty threats: it expects them to give in, or it could win
  if (!(demandOdds(n, them, [want]).chance >= U.chance && !greatRestraint(n, them)) && !wouldFight(n, them, U.edge)) return false;
  if (!sendUltimatum(them, [want], U.turns, n).ok) return false;
  setRest(`ai:${n}>${them}:threat`, U.pairRest);
  setRest(toUs ? 'ai:us:demand' : 'ai:ultimatum', toUs ? A.us.demand : U.worldRest);
  return true;
}

/* ---- one act ------------------------------------------------------------------------------------------------------------------------- */

interface Idea { score: number; them: string; verb: string; why: string }
/** Everything it might do about one country, each with how much it wants to. */
export function ideasAbout(n: string, them: string, t: Temper): Idea[] {
  const s = D(), mine = s.opinionOf(n, them), theirs = s.opinionOf(them, n), fear = fearOf(n, them), out: Idea[] = [];
  const add = (verb: string, score: number, why: string) => { const s1 = score > 0 ? score + planAct(n, verb) : 0; if (s1 > 0) out.push({ score: s1, them, verb, why }); };
  if (mine >= A.aid.mine && inCrisis(them)) add('crisis_aid', 30 + 40 * t.warm + mine / 4, 'helping a friend in trouble');
  if (theirs < A.gift.theirsUnder) {
    if (fear >= A.gift.fear && theirs < 0) add('gift', 20 + 0.4 * fear, 'buying the goodwill of a country it fears');
    else if (mine >= A.gift.mine) add('gift', 6 + 24 * t.warm + (mine - theirs) / 4, 'courting a country it wants on its side');
  }
  if (mine >= A.talk.mine && theirs < A.talk.theirsUnder) {
    add('summit', 26 * t.warm + mine / 5, 'hoping its leader can talk to ours');
    add('exchange', 14 * t.warm + mine / 8, 'looking for friends abroad');
    add('envoy', 18 * t.warm + mine / 6, 'mending fences');
  }
  if (mine >= A.intel.mine && Object.values(s.wars).some((w) => sideOf(w, them) && !sideOf(w, n))) add('share_intel', 20 + mine / 5, 'helping a friend at war');
  if (T().controls[dirKey(n, them)] && mine > A.controls.off) add('lift_controls', 25 + (mine - A.controls.off), 'thinking better of us than it did');
  if (T().borders[dirKey(n, them)] && mine > A.border.open) add('open_border', 25 + (mine - A.border.open), 'thinking better of us than it did');
  if (T().skies[dirKey(n, them)] && mine > A.border.open) add('open_sky', 20 + (mine - A.border.open), 'thinking better of us than it did');
  if (mine >= A.extradite.mine || fear >= A.extradite.fear) add('extradite', 32 + mine / 10 + fear / 10, 'wanting no quarrel over people who fled us');
  // pressure, which nobody puts on a country they are afraid of
  if (fear < 45) {
    if (mine <= A.expel.mine) add('expel_diplomats', 12 + 20 * t.bold - mine / 8, 'tired of agents behind embassy doors');
    if (mine <= A.asylum.mine && inCrisis(them)) add('asylum', 20 + 30 * t.warm - mine / 8, 'taking in people who flee us');
    if (mine <= A.controls.on && mine > -90) add('export_controls', 10 + 20 * t.bold - mine / 6, 'keeping its weapons out of hands it does not trust');
    if (mine <= A.border.shut && t.bold >= A.border.bold && borderNations(n).has(them)) add('close_border', 8 + 24 * t.bold - mine / 8, 'shutting out a neighbour it cannot stand');
    if (mine <= A.border.shut && t.bold >= A.border.bold && !borderNations(n).has(them) && !T().skies[dirKey(n, them)]) add('close_sky', 4 + 16 * t.bold - mine / 8, 'keeping aircraft it does not trust out of its sky');
    if (mine <= A.force.mine && t.bold >= A.force.bold && isRival(n, them)) add('show_of_force', 10 + 26 * t.bold - mine / 8, 'reminding a rival how strong it is');
    if ((s.sanctions[dirKey(n, them)] ?? []).length === 0 && mine < 60) add('press_smugglers', 24, 'closing the holes in its sanctions');
  }
  return out;
}
export function oneAct(n: string, targets: readonly string[], t: Temper): boolean {
  const all = targets.flatMap((x) => ideasAbout(n, x, t)).sort((a, b) => b.score - a.score || (a.them < b.them ? -1 : a.them > b.them ? 1 : a.verb < b.verb ? -1 : 1));
  for (const i of all) if (i.score >= A.worthIt && mayDo(n, i.them, i.verb) && perform(n, i.them, i.verb, i.why)) return true;
  return false;
}
/** Whether a neighbour that fights beside `n` stands between it and an enemy it cannot reach by land: the only case for asking passage. */
export const needsPassage = (n: string, them: string): boolean => borderNations(n).has(them) && Object.values(D().wars).some((w) => {
  const a = sideOf(w, n), foe = a === 'attacker' ? w.defender : w.attacker;
  return !!a && a === sideOf(w, them) && !borderNations(n).has(foe) && borderNations(them).has(foe);
});
/** A treaty the monthly round does not think of: a defence pact with whoever shares an enemy, passage through a neighbour that fights beside it and stands between it and the enemy. */
function lateTreaty(n: string, them: string): boolean {
  const s = D(), shared = needsPassage(n, them);
  const enemy = watchFoes(n).find((f) => f !== them && isRival(them, f));
  for (const [kind, want, verb, why] of [['DEFENCE', !!enemy, 'defence_pact', enemy ? `afraid of ${nm(enemy)}, as we are` : ''], ['TRANSIT', shared, 'transit', 'fighting the same enemy']] as const) {
    if (!want || !canPay(n, priceOf(verb)) || s.pairMods(n, them).treaties.includes(kind) || resting(`ai:${n}>${them}:${verb}`) || !treatyVerdict(n, them, kind, diplomacyView()).accept || !treatyVerdict(them, n, kind, diplomacyView()).accept) continue;
    setRest(`ai:${n}>${them}:${verb}`, 26);
    if (them === me()) {
      if (resting('ai:us:kind')) continue;
      setRest('ai:us:kind', A.us.kind);
      useDialogueStore.getState().open(makeProposal({ kind: 'TREATY', from: n, to: them, treaty: kind, at: now(), headline: `${nm(n)} proposes a ${TREATY_LABEL[kind].toLowerCase()}`, detail: `It is ${why}.`, consequence: PACTS[kind].oblige }));
    } else s.aiAct(n, them, verb, why);
    return true;
  }
  return false;
}
const foes = new Map<string, string[]>();
const watchFoes = (n: string): string[] => { let l = foes.get(n); if (!l) foes.set(n, l = [...borderNations(n)].filter((x) => isRival(n, x)).sort()); return l; };

/* ---- wars: hosting talks, calling for help, giving up --------------------------------------------------------------------------------- */

function warsTurn(turn: number): void {
  const s = D(), us = me();
  for (const [pk, w] of Object.entries(s.wars)) {
    if (s.peace[pk]) continue;
    const old = (now() - w.since) / TURN_H, ours = w.attacker === us || w.defender === us;
    // the side that is losing asks for peace, and gets it when the other has what it came for (our own wars: it asks us, on the desk)
    if (!ours && old >= A.sue.after) {
      const gap = warScore(pk, 'attacker') - warScore(pk, 'defender'), loser = gap < 0 ? w.attacker : w.defender;
      if (Math.abs(gap) >= A.sue.behind && (willTalk(w, loser) || Math.abs(gap) >= 2 * A.sue.behind) && (Math.abs(gap) >= A.sue.content || willTalk(w, gap < 0 ? w.defender : w.attacker)) && D().agreeCeasefire(pk, loser, now())) continue;
    }
    if (ours || old < MEDIATE.after || resting(`host:${pk}`)) continue;
    const host = ACTING_POWERS.filter((n) => n !== us && free(n) && !sideOf(w, n) && canPay(n, priceOf('host')) && rankOf(n) <= A.host.rank && temperOf(n).warm >= A.host.warm && s.opinionOf(w.attacker, n) >= MEDIATE.regard && s.opinionOf(w.defender, n) >= MEDIATE.regard)
      .sort((a, b) => temperOf(b).warm - temperOf(a).warm || (a < b ? -1 : 1))[turn % 3];
    if (host) mediateWar(pk, host);
  }
  // somebody attacked who thinks well of us asks for our help, sworn or not
  if (!us || resting('ai:us:call')) return;
  for (const [pk, w] of Object.entries(s.wars)) {
    if (sideOf(w, us) || !free(w.defender) || now() - w.since < TURN_H || resting(`call:${pk}>${us}`)) continue;
    const o = callOdds(pk, us, w.defender); // how it would look to us, by the rule every ally is asked under
    if (!o.supplies || s.opinionOf(w.defender, us) < TIER.regard[2]) continue;
    setRest('ai:us:call', A.us.call); setRest(`call:${pk}>${us}`, 26);
    useDialogueStore.getState().open(makeProposal({ kind: 'CALL', from: w.defender, to: us, war: pk, at: now(), headline: `${nm(w.defender)} asks for our help`, detail: `${nm(w.attacker)} has attacked it. We can join, send supplies, or stay out.`, consequence: 'We promised it nothing: staying out only disappoints it.' }));
    return;
  }
}

/* ---- doctrine, exercises, bases, knowledge and money among themselves ------------------------------------------------------------------- */

/** An army that keeps losing, or that a neighbour has outgrown, learns to defend. */
export function rethinkDoctrine(n: string): boolean {
  const now_ = doctrineOf(n), F = A.doctrine;
  if (now() < F.notBefore * TURN_H || now_.locked || now_.learnt < 1 || now_.id === 'depth' || now_.id === 'people') return false;
  const losing = Object.entries(D().wars).some(([pk, w]) => (w.attacker === n || w.defender === n) && warScore(pk, w.attacker === n ? 'defender' : 'attacker') - warScore(pk, w.attacker === n ? 'attacker' : 'defender') >= F.behind);
  const small = watchFoes(n).some((f) => strength(f, n) >= F.outmatched);
  return (losing || (small && now_.id === 'manoeuvre')) && adoptDoctrine('depth', n).ok;
}
function trainWith(n: string, targets: readonly string[]): boolean {
  if (resting(`ai:${n}:drill`) || !canPay(n, priceOf('joint_exercise'))) return false;
  const them = targets.find((x) => D().opinionOf(n, x) >= A.drill.mine && D().opinionOf(x, n) >= A.drill.mine && !D().pairMods(n, x).atWar);
  if (!them) return false;
  setRest(`ai:${n}:drill`, 26);
  payInfluence(n, priceOf('joint_exercise'));
  return them === me() ? offerUs(n, 'joint_exercise', 'keen to train beside an army it trusts') : exerciseTogether(n, them);
}

/** A strong country looks for ground abroad: near a rival, on the land of someone who likes it. Rent and works out of its own treasury. */
export function seekBase(n: string): boolean {
  const L = AI_DEALS.lease, O = useOverseasStore.getState(), h = now(), us = me();
  const fresh = O.bases.filter((b) => !b.seed && b.owner !== us);
  if (rankOf(n) > L.rank || fresh.filter((b) => b.owner === n).length >= L.own || fresh.filter((b) => h - b.since < 52 * TURN_H).length >= L.worldYear) return false;
  const rivals = ACTING_POWERS.filter((r) => r !== n && isRival(n, r)), home = capitalProvinceOf(n);
  // how much closer to one of its rivals it would stand there than at home
  const near = (x: string) => Math.min(9, ...rivals.map((r) => reachBetween(x, r) / Math.max(1e-6, reachBetween(n, r))));
  const hosts = watchlist(n, Math.floor(h / 24), us || null).filter((x) => free(x) && rankOf(x) > rankOf(n) && near(x) < L.closer && !rivals.includes(x) && !O.bases.some((b) => b.owner === n && b.host === x) && !D().pairMods(n, x).atWar
    && D().opinionOf(x, n) + (bindsToFight(D().pairMods(n, x).treaties) ? BASES.alliedBonus : 0) >= BASES.consentAt + BASES.perSize * (L.size - 1) + BASES.protestPerTier * L.size)
    .sort((a, b) => near(a) - near(b) || (a < b ? -1 : 1));
  const host = hosts[0];
  if (!host || home === null) return false;
  const kinds: BaseKind[] = unit(n, host, 'base') < 0.5 ? ['NAVAL', 'AIR'] : ['AIR', 'NAVAL'];
  for (const kind of kinds) {
    const cap = capitalProvinceOf(host), s = sitesFor(host, kind)[0], at = s && s.province !== cap ? siteIn(s.province, host, kind, s.zone) : s;
    if (!at || typeof at === 'string') continue;
    const rent = Math.ceil((Math.max(BASES.lease.least * L.size, at.land) * L.over) / 1e5) * 1e5;
    if (baseCost(kind, L.size) + rent * 2 > L.share * aiMoney(n)) return false;
    if (host === us) {
      if (resting('ai:us:lease')) return false;
      setRest('ai:us:lease', A.us.lease);
      useDialogueStore.getState().open(makeProposal({
        kind: 'LEASE', from: n, to: us, at: h, lease: { kind, tier: L.size, province: at.province, zone: at.zone, rent, turns: L.turns, land: at.land },
        headline: `${nm(n)} asks for a base in ${at.name}`, detail: `${kind === 'AIR' ? 'An air' : 'A naval'} post, for ${money(rent)} a year over ${turnsText(L.turns)}.`, consequence: 'The ground earns us nothing else meanwhile, and its enemies may strike it.',
      }));
      return true;
    }
    return !!openBase({ by: n, host, kind, tier: L.size, province: at.province, zone: at.zone, rent, until: h + L.turns * TURN_H, land: at.land });
  }
  return false;
}
/** It teaches a friend something it knows, for money. */
export function sellKnowledge(n: string, targets: readonly string[]): boolean {
  const K = AI_DEALS.tech;
  if (resting('ai:tech')) return false;
  for (const x of targets) {
    if (x === me() || !free(x) || D().opinionOf(n, x) < K.regard || D().opinionOf(x, n) < K.regard) continue;
    const busy = dealsNow().learning.some((l) => l.nation === x);
    const t = busy ? undefined : TECHS.filter((y) => !isNuclearTech(y.id) && knows(n, y.id) && !knows(x, y.id) && y.needs.every((q) => knows(x, q)) && !dealsNow().licensed[n]?.includes(y.id)).sort((a, b) => a.cost - b.cost || (a.id < b.id ? -1 : 1))[0];
    const price = t ? licencePrice(t) : 0;
    if (!t || !aiPay(x, price)) continue;
    aiReceive(n, price);
    teach(x, t.id, absorbTurns(x, t), n);
    setRest('ai:tech', K.worldRest);
    return true;
  }
  return false;
}
/** Money for a friend whose treasury is empty. */
export function helpOut(n: string, targets: readonly string[]): boolean {
  const H = AI_DEALS.help, x = targets.find((y) => y !== me() && free(y) && D().opinionOf(n, y) >= H.regard && aiMoney(y) < 0.01 * revenue(y) && !resting(`ai:${n}>${y}:help`));
  const sum = x ? Math.min(H.share * (getNationStat(n)?.gdp ?? 0), 0.05 * revenue(x)) : 0;
  if (!x || sum <= 0 || !aiPay(n, sum)) return false;
  aiReceive(x, sum);
  warm(x, n, VERBS.gift.regard! / 2);
  setRest(`ai:${n}>${x}:help`, 26);
  return true;
}

/* ---- the turn ---------------------------------------------------------------------------------------------------------------------------- */

/** What one country does with its say. */
export function haveSay(n: string, turn: number): void {
  if (n === me() || !free(n)) return;
  const t = temperOf(n);
  if (makeGood(n) || reviewTreaties(n, t)) return;
  const seen = watchlist(n, turn * 7, null).filter((x) => x !== me()), us = me(), near = [...borderNations(n)].filter((x) => free(x) && !seen.includes(x)).sort();
  const noticed = us && (borderNations(n).has(us) || Math.abs(D().opinionOf(n, us)) >= A.notices.regard || rankOf(n) <= A.notices.rank);
  const targets = [...seen.filter((x) => isSovereign(x) && x !== n), ...near.filter((x) => x !== us), ...(noticed ? [us] : [])];
  if (targets.some((x) => threaten(n, x, t))) return;
  rethinkDoctrine(n);
  if (targets.some((x) => lateTreaty(n, x)) || oneAct(n, targets, t)) return;
  if (trainWith(n, targets) || seekBase(n) || sellKnowledge(n, targets)) return;
  helpOut(n, targets);
}
export function aiStatecraftTurn(h: number): void {
  const turn = Math.floor(h / TURN_H);
  foes.clear();
  // what has rested long enough is forgotten
  if (turn % 13 === 0) useStatecraft.setState((s) => ({ rest: Object.fromEntries(Object.entries(s.rest).filter(([, until]) => until > h)) }));
  flashWeek(h); quarrelTurn(h); pathTurn(h); recallTurn(h);
  tradeBondTurn(turn, Object.entries(D().treaties).filter(([, l]) => l.includes('TRADE')).map(([k]) => k));
  warsTurn(turn);
}
onStatecraftTurn(aiStatecraftTurn);
/** The day's speakers (sim/aiScheduler). */
export function* aiSayDay(day: number): Bits {
  for (const [i, n] of ACTING_POWERS.entries()) if (speaksNow(i, day)) { yield; haveSay(n, Math.floor(day / 7)); }
}
