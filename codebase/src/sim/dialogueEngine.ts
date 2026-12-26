/**
 * ============================================================================
 *  AETHERION — THE DIALOGUE ENGINE  (GDD Ch.06, the imperative half)
 * ============================================================================
 *  `sim/dialogue` decides. This does.
 *
 *  The split is not tidiness. `diplomacyStore.act` has to ask whether the other
 *  side would sign a treaty BEFORE it signs one on their behalf, and a module
 *  the store imports cannot import the store back. So the scoring is pure and
 *  takes its readers as arguments; everything that touches the world — applying
 *  an answer, issuing an offer, letting one lapse — lives here, where importing
 *  every store is exactly right.
 */
import { DIALOGUE } from '@/config/dialogue';
import type { TreatyType } from '@/config/diplomacy';
import {
  ceasefireAccepted,
  compliance,
  treatyVerdict,
  DEMAND_LABEL,
  type DemandId,
  type DiplomacyView,
} from '@/sim/dialogue';
import { sideOf } from '@/sim/war';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { getNationStat } from '@/features/menu/nationStats';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import type { Severity } from '@/types';
import { tradeView, withheldBy } from '@/sim/tradeView';
import { armsHeldBy } from '@/store/armsStore';
import { epochalGrievance } from '@/sim/memoryChannel';
import { dependencyOn } from '@/sim/trade';
import { fearOf } from '@/sim/fearChannel';
import { statecraft } from '@/sim/statecraftChannel';
import { moveDread, moveTrust } from '@/store/bonds';
import { ULTIMATUM } from '@/config/diplomacyDictionary';

/** A live view of the diplomatic state, for the pure scorers in `sim/dialogue`.
 *  Built fresh on each call: the store is the truth and these are all cheap
 *  reads over state it already holds. */
export function diplomacyView(): DiplomacyView {
  const d = useDiplomacyStore.getState();
  return {
    opinionOf: d.opinionOf,
    treatiesOf: (a, b) => d.pairMods(a, b).treaties,
    wars: Object.values(d.wars),
    annexations: d.annexations,
    hasCasusBelli: d.hasCasusBelli,
    // GDD Ch.11: what the issuer of an ultimatum could actually cut off.
    dependencyOf: (a, b) => dependencyOn(a, b, tradeView()),
    withheldBy,
    armsHeldBy,
    epochal: epochalGrievance,
    trustOf: statecraft().trust,
    fearOf,
  };
}

/** Kinds of offer another store answers for itself (store/statecraft, store/peaceTable): they sit above this file and register here. */
type Handler = (p: Proposal, accept: boolean, now: number) => void;
const handlers: Partial<Record<Proposal['kind'], Handler>> = {};
export const onProposal = (kind: Proposal['kind'], f: Handler) => { handlers[kind] = f; };

/* ---- answering ------------------------------------------------------------
 * What an answer MEANS. Everything above decides; this makes it so.
 *
 * Note on `aiAct`: it is the store's shared "apply this action by this actor to
 * this target" path — no treasury, no availability gate — and that is exactly
 * what an agreed treaty or a complied-with demand is. The name says AI because
 * that was its first caller; the behaviour is the right one here.
 */

/** The player has answered `p`. Applies the consequences of either answer and
 *  files the dispatch that says what just happened. */
export function answerProposal(p: Proposal, accept: boolean, now: number): void {
  const d = useDiplomacyStore.getState();
  const name = (id: string) =>
    useWorldStore.getState().nations.get(id)?.name ?? id;
  const say = (severity: Severity, headline: string, detail: string) =>
    useNotificationStore.getState().push({
      id: crypto.randomUUID(),
      gameDate: gameDate(now),
      category: 'DIPLOMATIC',
      severity,
      headline,
      detail,
    });

  const handler = handlers[p.kind];
  if (handler && (p.kind !== 'TREATY' || p.renew) && (p.kind !== 'ULTIMATUM' || p.ultimatum)) { handler(p, accept, now); return; }

  if (p.kind === 'TREATY' && p.treaty) {
    if (accept) {
      d.aiAct(p.from, p.to, TREATY_ACTION[p.treaty]);
      d.applyDelta(p.from, p.to, DIALOGUE.treaty.signedOpinion);
      say('INFO', `${TREATY_WORD[p.treaty]} signed with ${name(p.from)}`, 'The instrument is exchanged and takes effect at once.');
    } else {
      d.applyDelta(p.from, p.to, DIALOGUE.treaty.refusalOpinion);
      say('INFO', `${name(p.from)}'s offer declined`, 'The approach is not taken up. They will remember having asked.');
    }
    return;
  }

  if (p.kind === 'CEASEFIRE' && p.war) {
    if (accept) {
      // `p.from` proposed it, so they are the side that opened contact — which
      // is what decides the channel, and therefore whether the ceasefire is
      // monitored (GDD 28.2/28.4).
      d.agreeCeasefire(p.war, p.from, now);
      // The dispatch comes from the store; nothing to add.
    } else {
      say('HIGH', `Ceasefire with ${name(p.from)} rejected`, 'The guns do not stop. Whatever the war costs from here was chosen.');
    }
    return;
  }

  if (p.kind === 'ULTIMATUM' && p.demand) {
    if (accept) {
      complyWith(p, say, name);
    } else {
      defy(p, say, name);
    }
  }
}

/** Carry out a demand. Each one is something the simulation can actually do —
 *  a demand it cannot execute would be theatre. */
function complyWith(
  p: Proposal,
  say: (s: Severity, h: string, d: string) => void,
  name: (id: string) => string,
): void {
  const d = useDiplomacyStore.getState();
  const U = DIALOGUE.ultimatum;
  let what = '';

  if (p.demand === 'LIFT_SANCTIONS') {
    d.aiAct(p.to, p.from, 'lift_sanctions');
    what = 'The sanctions are lifted.';
  } else if (p.demand === 'RETURN_LAND') {
    const n = d.returnAnnexations(p.to, p.from);
    what = n > 0
      ? `${n} province${n === 1 ? '' : 's'} ${n === 1 ? 'is' : 'are'} handed back.`
      : 'There was nothing left to hand back.';
  } else if (p.demand === 'HALT_ADVANCE') {
    // The front freezes where it stands and the talks open (GDD 28.4).
    if (p.war) d.agreeCeasefire(p.war, p.from, useSimStore.getState().gameHours);
    what = 'Our forces halt where they stand. A ceasefire holds, and the warheads stay in their silos.';
  } else if (p.demand === 'HALT_PROGRAMME') {
    useNuclearStore.getState().dismantle(p.to);
    what = 'The centrifuges stop, the missile sites are opened to inspectors, and the programme is dismantled.';
  } else if (p.demand === 'TRIBUTE') {
    const bill = Math.max(0, (getNationStat(p.to)?.gdp ?? 0) * U.tributeShare);
    spendTreasury(bill, 'peace');
    what = `${money(bill)} is paid over.`;
  }

  // The quarrel is settled between the two of them, and everyone else has
  // watched a state be leaned on successfully.
  d.applyDelta(p.from, p.to, 22);
  d.worldReaction(p.to, U.complianceStanding);
  say('HIGH', `${name(p.to)} yields to ${name(p.from)}`, `${what} The crisis passes, and the world has seen what pressure buys.`);
}

/** Refuse a demand — and then the issuer has to act or be seen not to.
 *
 *  It acts if it HAD a real grievance to act on: an ultimatum backed by a casus
 *  belli is a threat, and one without is a bluff. Calling a bluff is free; the
 *  bluffer pays GDD 6.2's credibility price with everyone. */
function defy(
  p: Proposal,
  say: (s: Severity, h: string, d: string) => void,
  name: (id: string) => string,
): void {
  const d = useDiplomacyStore.getState();
  const U = DIALOGUE.ultimatum;
  d.worldReaction(p.to, U.defianceStanding);

  // A nuclear warning is not a bluff the diplomacy layer can call: the war is
  // already on, and what follows is nuclearStore's next daily pass.
  if (p.demand === 'HALT_ADVANCE') {
    say('CRITICAL', `We refuse ${name(p.from)}'s warning`, 'Our advance goes on. Their missiles are fuelled.');
    return;
  }

  if (d.hasCasusBelli(p.from, p.to)) {
    d.addCasusBelli(p.from, p.to, 'refusing our ultimatum', 'refusedUltimatum');
    useDiplomacyStore.getState().aiAct(p.from, p.to, 'declare_war', 'making good on an ultimatum it was defied over');
    statecraft().limited(p.from, p.to, p.demand!);
    say('CRITICAL', `${name(p.from)} declares war after being defied`, 'The demand was refused and the threat behind it was real.');
    return;
  }
  // The bluff is called.
  d.worldReaction(p.from, U.credibilityLoss);
  moveTrust(p.to, p.from, -ULTIMATUM.bluff.trust);
  moveDread(p.to, p.from, ULTIMATUM.bluff.fear);
  say(
    'HIGH',
    `${name(p.from)} backs down`,
    'The ultimatum is refused and nothing follows it. Every capital has now seen what its threats are worth.',
  );
}

const TREATY_ACTION: Record<TreatyType, string> = {
  ALLIANCE: 'alliance',
  TRADE: 'trade_agreement',
  NAP: 'non_aggression',
  DEFENCE: 'defence_pact',
  TRANSIT: 'transit',
  VASSAL: '',
};
const TREATY_WORD: Record<TreatyType, string> = {
  ALLIANCE: 'Alliance',
  TRADE: 'Trade agreement',
  NAP: 'Non-aggression pact',
  DEFENCE: 'Defence pact',
  TRANSIT: 'Right of passage',
  VASSAL: 'Vassalage',
};

/* ---- the daily pass -------------------------------------------------------
 * Offers lapse, and the world decides whether to put something to the player.
 */

/** Once a game-day: expire what has run out, and let one power ask for
 *  something. At most ONE new offer a day, world-wide — a desk that fills
 *  faster than a player reads it is a desk they stop reading. */
export function dialogueTick(now: number, candidates: readonly string[]): void {
  const store = useDialogueStore.getState();

  /* -- silence is an answer --------------------------------------------- */
  for (const p of [...store.pending]) {
    // a ceasefire asked for in a war that has since ended has nothing left to stop: it goes, and nobody is refused
    if (p.kind === 'CEASEFIRE' && p.war && !useDiplomacyStore.getState().wars[p.war]) { useDialogueStore.getState().take(p.id); continue; }
    if (now < p.expires) continue;
    const taken = useDialogueStore.getState().take(p.id);
    if (!taken) continue;
    // Lapsing is refusing. It costs what refusing costs, which is what stops a
    // player treating the desk as optional.
    answerProposal(taken, !!taken.silentYes, now);
  }

  const player = playerActor();
  if (!player) return;
  const day = Math.floor(now / 24);
  // Deciding whether anyone wants to ASK for something is the expensive half —
  // see `DIALOGUE.offerEveryDays`. Off the campaign clock, so a reloaded save
  // resumes the same cadence and a replayed campaign asks on the same days.
  if (day % DIALOGUE.offerEveryDays !== 0) return;
  const d = useDiplomacyStore.getState();

  /* -- a ceasefire, if the player is in a war worth stopping -------------- */
  for (const [pk, war] of Object.entries(d.wars)) {
    const side = sideOf(war, player);
    if (!side) continue;
    const foe = side === 'attacker' ? war.defender : war.attacker;
    const key = `${foe}>${player}:CEASEFIRE`;
    if (useDialogueStore.getState().onCooldown(key, now)) continue;
    if (useDialogueStore.getState().pending.some((x) => x.war === pk)) continue;
    if (!ceasefireAccepted(war, foe)) continue;
    useDialogueStore.getState().open(
      makeProposal({
        kind: 'CEASEFIRE',
        from: foe,
        to: player,
        war: pk,
        at: now,
        headline: `${nameOf(foe)} proposes a ceasefire`,
        detail:
          'They have had enough of this war and are willing to stop where the front stands. Nothing else is settled: no land changes hands and nobody pays.',
        consequence: 'Refuse and the fighting goes on, at whatever it is costing you.',
      }),
    );
    useDialogueStore.getState().setCooldown(key, now + DIALOGUE.ceasefire.cooldownDays * 24);
    return; // one offer a day
  }

  /* -- or a demand, from a power with leverage and a grievance ------------ */
  // Rotated off the campaign date like everything else here, so a replayed
  // campaign asks the same questions on the same days.
  if (candidates.length > 0) {
    const issuer = candidates[(day * 7) % candidates.length];
    if (issuer !== player && !useDialogueStore.getState().pending.some((x) => x.kind === 'ULTIMATUM')) {
      const demand = demandAgainst(issuer, player, d);
      const key = `${issuer}>${player}:ULTIMATUM`;
      if (demand && !useDialogueStore.getState().onCooldown(key, now)) {
        // A power issues a demand when it believes it will be met. The same
        // formula the target would use to decide (GDD 6.2) — which is what
        // makes an ultimatum a calculation rather than a tantrum, and what
        // makes it possible for one to be a MISTAKE.
        const c = compliance(issuer, player, demand, diplomacyView());
        if (c.probability > DIALOGUE.ultimatum.negotiate) {
          const backed = d.hasCasusBelli(issuer, player);
          useDialogueStore.getState().open(
            makeProposal({
              kind: 'ULTIMATUM',
              from: issuer,
              to: player,
              demand,
              at: now,
              headline: `${nameOf(issuer)} demands we ${DEMAND_LABEL[demand]}`,
              detail: `${nameOf(issuer)} has put a deadline on it and expects to be obeyed.`,
              consequence: backed
                ? 'Defy them and they have the standing grievance to go to war over it.'
                : 'Defy them and they must act or be seen not to. They may have nothing to act with.',
            }),
          );
          useDialogueStore.getState().setCooldown(key, now + DIALOGUE.expiryDays.ULTIMATUM * 24 * 4);
          return;
        }
      }
    }
  }

  /* -- or a treaty, from a power that would sign one ---------------------- */
  // Rotated off the CAMPAIGN DATE, like every other window in this simulation:
  // a reloaded save resumes the rotation it was on, and a replayed campaign
  // asks the same questions on the same days.
  if (candidates.length === 0) return;
  const who = candidates[day % candidates.length];
  if (who === player) return;
  if (useDialogueStore.getState().pending.some((x) => x.from === who)) return;

  // One treaty offer at a time from the WHOLE WORLD — see
  // `DIALOGUE.offerCooldownDays`. The per-pair cooldowns below still apply;
  // this is the gate that stops a hundred individually-patient powers from
  // producing an offer every five days between them.
  const WORLD = 'world:TREATY';
  if (useDialogueStore.getState().onCooldown(WORLD, now)) return;

  for (const treaty of ['ALLIANCE', 'TRADE', 'NAP'] as TreatyType[]) {
    const key = `${who}>${player}:${treaty}`;
    if (useDialogueStore.getState().onCooldown(key, now)) continue;
    if (d.pairMods(who, player).treaties.includes(treaty)) continue;
    if (d.pairMods(who, player).atWar) continue;
    // They must want it, and — since a treaty binds both — it must be
    // something they would sign if the player asked. Same verdict either way,
    // which is the property that makes this an offer rather than a trick.
    const v = treatyVerdict(player, who, treaty, diplomacyView());
    if (!v.accept) continue;
    useDialogueStore.getState().open(
      makeProposal({
        kind: 'TREATY',
        from: who,
        to: player,
        treaty,
        at: now,
        headline: `${nameOf(who)} proposes ${TREATY_ARTICLE[treaty]}`,
        detail: `${nameOf(who)} would sign ${TREATY_ARTICLE[treaty]} with us: ${v.reason}.`,
        consequence: 'Decline and the offer lapses; they will think a little less of us for it.',
      }),
    );
    useDialogueStore.getState().setCooldown(key, now + DIALOGUE.expiryDays.TREATY * 24 * 2);
    useDialogueStore.getState().setCooldown(WORLD, now + DIALOGUE.offerCooldownDays * 24);
    return;
  }
}

/** What `issuer` would actually demand of `target`, or null if it has no
 *  grievance worth a deadline. Ordered by what a state cares about most: land
 *  it has lost, then economic punishment, then money. */
function demandAgainst(
  issuer: string,
  target: string,
  d: ReturnType<typeof useDiplomacyStore.getState>,
): DemandId | null {
  if (Object.values(d.annexations).some((a) => a.from === issuer && a.to === target)) {
    return 'RETURN_LAND';
  }
  if ((d.sanctions[`${target}>${issuer}`] ?? []).length > 0) return 'LIFT_SANCTIONS';
  // Money is only demanded where there is already a quarrel. Otherwise every
  // great power would be shaking down every small one every month.
  if (d.hasCasusBelli(issuer, target)) return 'TRIBUTE';
  return null;
}

const TREATY_ARTICLE: Record<TreatyType, string> = {
  ALLIANCE: 'an alliance',
  TRADE: 'a trade agreement',
  NAP: 'a non-aggression pact',
  DEFENCE: 'a defence pact',
  TRANSIT: 'a right of passage',
  VASSAL: 'vassalage',
};

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

export function makeProposal(
  p: Omit<Proposal, 'id' | 'expires'> & { at: number; expires?: number },
): Proposal {
  return {
    ...p,
    id: crypto.randomUUID(),
    expires: p.expires ?? p.at + DIALOGUE.expiryDays[p.kind] * 24,
  };
}
