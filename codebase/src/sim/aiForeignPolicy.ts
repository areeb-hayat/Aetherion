/**
 * ============================================================================
 *  AETHERION — AI FOREIGN POLICY  (the world conducts its own diplomacy)
 * ============================================================================
 *  Until now, every relation in the world was frozen unless the PLAYER moved
 *  it: opinions decayed toward their baseline and nothing else ever happened.
 *  Rivals never fell out further, partners never signed anything, and nobody
 *  ever reacted to the player except through the player's own actions.
 *
 *  This fills the LOD slot the scheduler has been reserving. It is deliberately
 *  NOT a general utility engine (that arrives with the military system, GDD
 *  Ch.03) — it is the smallest thing that makes the world's relations move:
 *
 *    - Only the powers named in `blocs.json` act. A nation with no bloc, no
 *      rival and no partner has no foreign policy worth simulating, so most of
 *      the world's polities cost nothing at all.
 *    - Each acting power WATCHES a handful of nations — its rivals, its
 *      partners, a rotating window of its bloc, and the player. No N x N scan.
 *    - A power thinks roughly monthly and takes AT MOST ONE action, drawn from
 *      the same catalogue the player uses, gated by the same requirements.
 *    - WAR IS NOW ON THE MENU, because sim/war can resolve one. It is the last
 *      thing considered and the hardest to reach: a standing casus belli, a
 *      decisive advantage AFTER the defender's edge and the distance to be
 *      crossed, no treaty, no shared bloc, and a target whose nuclear
 *      deterrent it can answer. A power that clears all of that goes to war
 *      about as often as one really does.
 *
 *  Deterministic: the same world state on the same game-day yields the same move.
 */
import { priceOf } from '@/config/influence';
import { canPay } from '@/store/influence';
import { QUARREL } from '@/config/quarrel';
import { resting, tradeAtStake, turnsToNext } from '@/store/quarrel';
import { quarrelOf } from '@/store/quarrelState';
import { seenNuclear } from '@/sim/nuclearChannel';
import { fearOf } from '@/sim/fearChannel';
import { FEAR } from '@/config/fear';
import { wwpiNow } from '@/sim/wwpiChannel';
import { declareBlock } from '@/sim/escalationChannel';
import '@/sim/escalationNow'; // registers the gate
import { ACTIONS, WAR, bindsToFight, type ActionDef } from '@/config/diplomacy';
import { pactsOf } from '@/sim/pairIndex';
import { greatRestraint, safeFrom, warMood } from '@/store/aiTemper';
import { judges, planAct, planWar, prone, told } from '@/store/aiPlans';
import BLOCS_JSON from '@/config/blocs.json';
import { dirKey, baselineOpinion, pactPartnersOf } from '@/sim/diplomacy';
import { effectiveForeignPolicyNation, isSovereign, controls } from '@/sim/sovereignty';
import { useDiplomacyStore, warSize } from '@/store/diplomacyStore';
import { statecraft } from '@/sim/statecraftChannel';
import { WAR_COST, WORLD } from '@/config/diplomacyDictionary';
import { useSimStore } from '@/store/simStore';
import { FLASH } from '@/config/flashpoints';
import { flash } from '@/sim/flash';
import { WAR_RULES } from '@/config/war';
import { coalitionStrength, newWar, reachBetween, sideOf } from '@/sim/war';
import { sanctionPressure } from '@/sim/coalition';
import { treatyVerdict } from '@/sim/dialogue';
import { diplomacyView } from '@/sim/dialogueEngine';
import { COALITION } from '@/config/coalition';
import { forcesOf } from '@/sim/military';

export interface AiMove {
  actor: string;
  target: string;
  action: ActionDef;
  /** Why it moved — carried into the dispatch when the player is the target. */
  motive: string;
}

/* ---- who acts, and who they watch (built once from the config) ------------ */

const blocs = BLOCS_JSON.blocs as Record<string, { kind: string; members: string[] }>;
const rivalries = BLOCS_JSON.rivalries as { a: string; b: string }[];
const partnerships = BLOCS_JSON.partnerships as { a: string; b: string }[];

/** Explicit counterparties: everyone a nation has a named relationship with. */
const counterparts = new Map<string, string[]>();
const link = (a: string, b: string) => {
  if (!counterparts.has(a)) counterparts.set(a, []);
  const list = counterparts.get(a)!;
  if (!list.includes(b)) list.push(b);
};
for (const r of [...rivalries, ...partnerships]) {
  link(r.a, r.b);
  link(r.b, r.a);
}

/** Bloc mates, in declaration order — sampled through a rotating window rather
 *  than scanned, so a 32-member alliance costs what a 3-member one costs. */
const blocMates = new Map<string, string[]>();
for (const bloc of Object.values(blocs)) {
  for (const m of bloc.members) {
    if (!blocMates.has(m)) blocMates.set(m, []);
    const list = blocMates.get(m)!;
    for (const other of bloc.members) if (other !== m && !list.includes(other)) list.push(other);
  }
}

/** Bloc membership by KIND. A treaty that only restates a bloc a pair already
 *  shares is not diplomacy, it is paperwork: NATO members do not need to ally
 *  each other, and EU members already have a trade agreement. Skipping those is
 *  what keeps the world's treaty list meaningful instead of quadratic. */
const kindMates = new Map<string, Map<string, Set<string>>>(); // kind -> nation -> mates
for (const bloc of Object.values(blocs)) {
  if (!kindMates.has(bloc.kind)) kindMates.set(bloc.kind, new Map());
  const byNation = kindMates.get(bloc.kind)!;
  for (const m of bloc.members) {
    if (!byNation.has(m)) byNation.set(m, new Set());
    for (const other of bloc.members) if (other !== m) byNation.get(m)!.add(other);
  }
}
const sharesBlocKind = (a: string, b: string, kind: string) => !!kindMates.get(kind)?.get(a)?.has(b);
export const sharesAnyBloc = (a: string, b: string) => [...kindMates.keys()].some((k) => sharesBlocKind(a, b, k));

/** The powers with a foreign policy: everyone named anywhere in blocs.json. */
export const ACTING_POWERS: string[] = [...new Set([...blocMates.keys(), ...counterparts.keys()])].sort();

const MATE_WINDOW = 4;

/** Who `actor` is thinking about today. Small and rotating, never the world. */
export function watchlist(actor: string, day: number, player: string | null): string[] {
  const mates = blocMates.get(actor) ?? [];
  const offset = mates.length ? (day * MATE_WINDOW) % mates.length : 0;
  const window = mates.slice(offset, offset + MATE_WINDOW);
  if (window.length < MATE_WINDOW) window.push(...mates.slice(0, MATE_WINDOW - window.length));
  const seen = new Set<string>([actor]);
  const out: string[] = [];
  for (const id of [...(counterparts.get(actor) ?? []), ...window, ...(player ? [player] : [])]) {
    const eff = effectiveForeignPolicyNation(id);
    if (seen.has(eff)) continue;
    seen.add(eff);
    out.push(eff);
  }
  return out;
}

/* ---- what a power will consider doing ------------------------------------- */

/** The AI's menu. `declare_war` is last for a reason — see `appetite`. */
const MENU = ['improve', 'trade_agreement', 'non_aggression', 'alliance', 'denounce', 'sanctions', 'lift_sanctions', 'declare_war'];
const MENU_ACTIONS = MENU.map((id) => ACTIONS.find((a) => a.id === id)).filter((a): a is ActionDef => !!a);

type Store = ReturnType<typeof useDiplomacyStore.getState>;

/** The same requirement gate the player's actions pass, minus the parts that
 *  only make sense for a treasury the AI does not keep. */
function permitted(def: ActionDef, actor: string, them: string, s: Store, now: number, player: string | null): boolean {
  // A treaty binds BOTH sides, and the player has not been asked. Until the
  // dialogue engine exists (GDD Ch.06), the AI only ever offers treaties to
  // other AI powers; with the player it is limited to what needs no consent.
  if (def.effect.addTreaty && them === player) return false;
  if (!def.effect.war && !canPay(actor, priceOf(def.id))) return false;
  // Saturation: at the extremes there is nothing left to build or break, and
  // repeating the gesture only pins every rivalry to exactly -100. An action's
  // weight falls mostly on how THEY see US, so both views have to be checked —
  // guarding only the actor's own view still lets one side hammer the other to
  // the floor while feeling merely cool about it.
  const mine = s.opinionOf(actor, them);
  const theirs = s.opinionOf(them, actor);
  if (def.kind === 'negative' && (mine <= -85 || theirs <= -85)) return false;
  if (def.kind === 'positive' && (mine >= 88 || theirs >= 92)) return false;
  if ((s.cooldowns[`${dirKey(actor, them)}:${def.id}`] ?? 0) > now) return false;
  const req = def.requires ?? {};
  const mods = s.pairMods(actor, them);
  if (mods.atWar) return false;
  if (req.notSevered && mods.severed) return false;
  if (req.severed && !mods.severed) return false;
  if (req.treaty && !mods.treaties.includes(req.treaty)) return false;
  if (req.noTreaty && mods.treaties.includes(req.noTreaty)) return false;
  const sanctionsInForce = s.sanctions[dirKey(actor, them)] ?? [];
  if (req.sanction && !sanctionsInForce.includes(req.sanction)) return false;
  if (req.noSanction && sanctionsInForce.includes(req.noSanction)) return false;
  if (req.minOpinion != null && mine < req.minOpinion) return false;
  if (req.maxOpinion != null && mine > req.maxOpinion) return false;
  // A treaty needs THEIR consent too, and it is decided by the same function
  // that decides it for the player — one rule for the whole world, rather
  // than the opinion-threshold approximation that used to stand here.
  if (def.effect.addTreaty && !treatyVerdict(actor, them, def.effect.addTreaty, diplomacyView()).accept) {
    return false;
  }
  // The war gate LAST: it is the most expensive question here, and every cheap
  // reason to say no has already been asked.
  if (def.effect.war && !warPermitted(actor, them, s)) return false;
  return true;
}

/** The live war in which `id` is the AGGRESSOR, if there is one. Only an
 *  aggressor draws a coalition response — a state defending itself is not what
 *  sanctions are for. */
function aggressionBy(id: string) {
  for (const war of Object.values(useDiplomacyStore.getState().wars)) {
    if (war.attacker === id) return war;
  }
  return null;
}

/** Who would come to `them`'s defence, close enough to matter. The bound
 *  partners of a mutual defence pact, filtered by the same reach the war model
 *  uses — a guarantee from the far side of the world deters nobody, and the
 *  strength calculation would already have discounted it to nearly nothing. */
function defendersOf(them: string): string[] {
  return pactPartnersOf(them).filter((p) => p !== them && reachBetween(p, them) <= WAR_RULES.ai.reachLimit);
}

/** The gate on war, kept apart from the ordinary requirement checks because
 *  it is a different kind of decision. Everything here is a REASON NOT TO —
 *  a state at war has to have run out of them. */
function warPermitted(actor: string, them: string, s: Store): boolean {
  return s.hasCasusBelli(actor, them) && allowed(actor, them, s);
}
/** Would it go for them, had it a reason? (store/flashpoints asks before anything happens) */
export const couldFight = (actor: string, them: string): boolean => !safeFrom(actor, them) && allowed(actor, them, useDiplomacyStore.getState()) && !declareBlock(actor, them, false);
/** What it would see in such a war once its blood is up: the odds, less the trade it would lose. */
export const angryOdds = (actor: string, them: string): number => seenOdds(actor, them) - QUARREL.tradeInWar * tradeAtStake(actor, them) - busy(actor);
/** Nothing forbids it, whatever the reason. */
function allowed(actor: string, them: string, s: Store): boolean {
  if (statecraft().warBlock(actor, them)) return false; // a vassal starts no wars, a border kept free of troops is no road (S7)
  // You do not invade someone you are bound to, or someone in your own camp.
  const mods = s.pairMods(actor, them);
  if (mods.atWar) return false;
  if (mods.treaties.length > 0) return false;
  if (sharesAnyBloc(actor, them)) return false;
  // Nor someone whose retaliation you cannot answer — and retaliation is the
  // COALITION's. Attacking a NATO member means attacking the United States,
  // and the deterrent that matters is the strongest one on the other side.
  // This is the whole reason deterrence is held apart from combat power in the
  // Hardware Registry.
  const mine = forcesOf(actor);
  // a bomb that was never tested deters only those who found it out
  let theirDeterrence = forcesOf(them).deterrence * seenNuclear.share(actor, them);
  for (const partner of defendersOf(them)) {
    theirDeterrence = Math.max(theirDeterrence, forcesOf(partner).deterrence * seenNuclear.share(actor, partner));
  }
  // (owner, 2026-12-29: "countries are always scared to go to war with nuclear countries even if they have nukes": our own takes away only half of the fear)
  if (theirDeterrence - mine.deterrence / 2 > WAR_RULES.ai.deterrenceVeto) return false;
  // Nor someone on the other side of the world.
  if (reachBetween(actor, them) > WAR_RULES.ai.reachLimit) return false;
  // Nor, between two of the strongest, without a good reason (22.10).
  return !greatRestraint(actor, them);
}

/** Its strength at the front against everyone who would stand on the other side. */
export function warOdds(actor: string, them: string): number {
  const prospect = newWar(actor, them, 0);
  prospect.defenderAllies = defendersOf(them);
  return coalitionStrength(prospect, 'attacker', 0) / coalitionStrength(prospect, 'defender', 0);
}
told.odds = warOdds;
told.reach = (a, b) => reachBetween(a, b) <= WAR_RULES.ai.reachLimit;
/** The odds as it sees them itself: its leader's pride or fear, what its spies missed, and how much it wants this war (store/aiPlans). */
export const seenOdds = (actor: string, them: string): number => warOdds(actor, them) * judges(actor, them).by;
/** Could it act on a threat to `them`: allowed, in no world crisis, and not hopeless? (store/aiStatecraft) */
export function wouldFight(actor: string, them: string, least: number): boolean {
  const band = wwpiNow().band;
  return band !== 'CRISIS' && band !== 'EMERGENCY' && !safeFrom(actor, them) && warPermitted(actor, them, useDiplomacyStore.getState()) && seenOdds(actor, them) >= least && !declareBlock(actor, them, false);
}

/** How much it wants a war, over what holds it back: at 0 or below it does not. Appetite is the margin over the reluctance threshold, measured on the strength that will ACTUALLY BE AT THE FRONT:
 *  after the defender's edge, the ground to cross, and everyone treaty-bound to turn up on the other side. That last clause is what makes an alliance a deterrent. */
function warMargin(actor: string, them: string): number {
  // GDD 4.2: in a crisis every AI freezes non-critical escalation.
  if (wwpiNow().band === 'CRISIS' || wwpiNow().band === 'EMERGENCY') return -1;
  // the trade it would lose is weighed against what it would win
  const odds = seenOdds(actor, them) - QUARREL.tradeInWar * tradeAtStake(actor, them);
  if (!Number.isFinite(odds)) return -1;
  // A terrified power near parity may strike first (pre-emption).
  // whose soldiers were shot, or whose land was taken, looks at the odds alone
  const margin = flash.hot(actor, them) ? odds + Math.max(0, planWar(actor, them)) - busy(actor) - FLASH.odds : odds + planWar(actor, them) - busy(actor) - WAR.aiPowerRatioToAttack / warMood(actor, them) + (fearOf(actor, them) >= FEAR.preemptAt && odds > 0.7 ? FEAR.preemptMargin : 0);
  // GDD 4.1: the same four locks the player faces. Tested last: it is the dear check.
  return margin > 0 && declareBlock(actor, them, false) ? -1 : margin;
}
told.wantsWar = (a, b) => !safeFrom(a, b) && warPermitted(a, b, useDiplomacyStore.getState()) && warMargin(a, b) > 0;

/** One war at a time, unless the leader is sure of himself and has not learnt better: how much a war it is already in weighs against another. */
const busy = (actor: string): number => (Object.values(useDiplomacyStore.getState().wars).some((w) => sideOf(w, actor)) ? 0.9 - 0.7 * Math.max(0, judges(actor, actor).by - 1) * prone(actor, 'second') : 0);

/** How badly `actor` wants to do this to `them`, and why. One rule per action,
 *  because the actions are not interchangeable: a non-aggression pact is what
 *  uneasy neighbours sign, an alliance is what close friends OUTSIDE an existing
 *  bloc sign, and a denunciation is what you do to someone you already loathe. */
function appetite(def: ActionDef, actor: string, them: string, s: Store): { score: number; motive: string } {
  const my = s.opinionOf(actor, them);
  const base = baselineOpinion(actor, them);
  switch (def.id) {
    case 'improve':
      // Repair: the relation has drifted below where history puts it.
      return { score: base - my - 12, motive: 'repairing a relationship that had fallen below its historic level' };
    case 'lift_sanctions':
      // Sanctions come off when relations have genuinely thawed — not merely
      // because the sanctions themselves depressed the relation below baseline,
      // which would make every sanction oscillate on and off for ever.
      return { score: my - 10, motive: 'easing economic pressure as relations thaw' };
    case 'trade_agreement':
      // Commerce crosses bloc lines; inside an economic bloc it is redundant.
      if (sharesBlocKind(actor, them, 'economic')) return { score: -1, motive: '' };
      return { score: my - 25, motive: 'seeking commercial advantage' };
    case 'non_aggression':
      // The uneasy middle: too wary to be friends, too exposed to risk a war.
      if (sharesAnyBloc(actor, them)) return { score: -1, motive: '' };
      return { score: 22 - Math.abs(my - 5) + fearOf(actor, them) * FEAR.pactPerFear, motive: fearOf(actor, them) >= FEAR.allianceAt ? 'seeking a pact with a power it fears' : 'insuring an uneasy border against surprise' };
    case 'alliance':
      // Only outside an existing military bloc — NATO members are already allied.
      if (sharesBlocKind(actor, them, 'military')) return { score: -1, motive: '' };
      { const fr = fearOf(actor, them); const bandwagon = fr >= FEAR.bandwagonAt ? FEAR.allianceBandwagon : 0; const over = my - QUARREL.ally.from + bandwagon; if (over <= 0) return { score: -1, motive: '' };
        const bound = [actor, them].reduce((k, x) => k + pactsOf(s.treaties, x).filter(([, l]) => bindsToFight(l)).length, 0);
        return { score: over - QUARREL.ally.each * bound, motive: bandwagon ? 'bandwagoning with the power it cannot beat' : 'binding a close partner into mutual defence' }; }
    case 'denounce':
      // Appeasement: nobody provokes a power they are afraid of.
      if (fearOf(actor, them) >= FEAR.appeaseAt) return { score: -1, motive: '' };
      return { score: -my - 45, motive: 'answering a relationship that has turned hostile' };
    case 'sanctions': {
      if (fearOf(actor, them) >= FEAR.appeaseAt) return { score: -1, motive: '' };
      // A step beyond words, so it needs more than coldness to justify.
      const notorious = Math.max(0, statecraft().infamy(them) - WORLD.coalition.infamy) * WORLD.sanctionPerInfamy;
      const bilateral = { score: -my - 62 + notorious, motive: 'bringing economic pressure to bear' };
      // ...unless there is a WAR. GDD 5.2's central realism fix: an asset
      // freeze is not an automatic global response, it is a COALITION action,
      // and how much of the world takes it depends on how isolated the
      // aggressor is. Before this, a war of aggression against a third party
      // produced no economic response from anyone who did not already have a
      // grudge — which is to say, from nobody.
      const war = aggressionBy(them);
      if (!war) return bilateral;
      const pressure = sanctionPressure(war.support ?? 0.5);
      // An aggressor with the mandate faces nobody. This is the band the old
      // model could not represent at all, and it is the one that makes the
      // other three mean something.
      if (pressure <= 0) return { score: -1, motive: '' };
      // Nobody sanctions the side they are fighting for.
      if (sideOf(war, actor) === 'attacker') return { score: -1, motive: '' };
      return {
        score: bilateral.score + pressure * COALITION.sanctions.warBoost * Math.min(1, warSize(war.attacker, war.defender) + (war.unprovoked ? WAR_COST.angerNoReason : 0)),
        motive: 'joining the international response to a war of aggression',
      };
    }
    case 'declare_war': {
      // a quarrel goes one step at a time, and once begun for a war it goes on by itself (store/quarrel)
      const q = quarrelOf(actor, them);
      if (q && ((q.aim && q.by === actor) || turnsToNext(actor, them) > 0)) return { score: -1, motive: '' };
      if (resting(actor, them)) return { score: -1, motive: '' };
      const margin = warMargin(actor, them);
      if (margin <= 0) return { score: -1, motive: '' };
      return {
        score: margin * WAR_RULES.ai.appetiteScale,
        motive: 'pressing a claim it believes it can win by force',
      };
    }
    default:
      return { score: -1, motive: '' };
  }
}

/** The single best move for one power today, or null if it is content. */
export function chooseMove(actor: string, day: number, player: string | null): AiMove | null {
  if (!isSovereign(actor) || controls(actor).diplomacy === 'none') return null;
  const limited = controls(actor).diplomacy === 'limited';
  const s = useDiplomacyStore.getState();
  const now = useSimStore.getState().gameHours;
  let best: AiMove | null = null;
  let bestScore = 0; // a strictly positive appetite is required to act at all
  for (const them of watchlist(actor, day, player)) {
    if (them === actor) continue;
    for (const def of MENU_ACTIONS) {
      if (limited && def.kind !== 'positive') continue;
      if (!permitted(def, actor, them, s, now, player)) continue;
      const { score: raw, motive } = appetite(def, actor, them, s), lean = raw === -1 || raw < -40 || def.effect.war ? 0 : planAct(actor, def.id);
      const score = raw + (def.id === 'alliance' ? lean * prone(actor, 'friend') : lean);
      if (score > bestScore) {
        bestScore = score;
        best = { actor, target: them, action: def, motive };
      }
    }
  }
  return best;
}

/* ---- Self-check ----------------------------------------------------------
 * Runs on a DEV boot next to the growth model's. It guards the two things that
 * would break quietly: an empty world of actors (a config rename), and war
 * creeping onto the menu (which nothing could resolve). */
export function foreignPolicySelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`foreign-policy self-check failed: ${what}`);
  };
  ok(ACTING_POWERS.length > 50, `blocs.json yields actors (${ACTING_POWERS.length})`);
  ok(MENU_ACTIONS.length === MENU.length, 'every menu action exists in the catalogue');
  // War is on the menu now, and it is the hardest thing on it to reach: no
  // casus belli, no war, whatever the balance of forces says.
  ok(MENU_ACTIONS.some((a) => a.effect.war), 'war is available to the world, not only the player');
  const s = useDiplomacyStore.getState();
  ok(!warPermitted('USA', 'CAN', s), 'nobody invades a neighbour they have no quarrel with');
  ok(!warPermitted('DEU', 'FRA', s), 'nor an ally inside their own bloc');
  // An alliance is a DETERRENT: the same target is a far worse prospect once
  // the states bound to defend it are counted.
  ok(defendersOf('EST').includes('USA'), 'the model knows who would defend Estonia');
  ok(defendersOf('CHE').length === 0, 'and that nobody is bound to defend a neutral');

  const list = watchlist('USA', 0, 'DEU');
  ok(!list.includes('USA'), 'a power never watches itself');
  ok(list.length <= 40 && list.length > 0, `watchlist stays small (${list.length})`);
  ok(new Set(list).size === list.length, 'watchlist has no duplicates');
  return true;
}
