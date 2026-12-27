/**
 * ============================================================================
 *  AETHERION — ESCALATION LOCKS, READ OFF THE WORLD  (GDD 4.1)
 * ============================================================================
 *  `sim/escalation` is the judgment; this gathers its facts and registers the
 *  gate the diplomacy store and the coalition engine consult. One function
 *  serves the player and every AI.
 *
 *  What is not modelled: AI treasuries (an AI's reserves are its opening
 *  reserves grown with its economy), and supply-chain integrity beyond the
 *  sanctions on it.
 */
import { seenNuclear } from '@/sim/nuclearChannel';
import { LOCKS } from '@/config/escalation';
import { WAR_RULES } from '@/config/war';
import { COALITION } from '@/config/coalition';
import { getNationStat } from '@/features/menu/nationStats';
import { familyOf, cachedLegitimacy } from '@/sim/regime';
import { newWar, belligerents, coalitionStrength, reachBetween, sideOf, type Side, type War } from '@/sim/war';
import { pactPartnersOf } from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
import { growthMultiplier, startingTreasuryFor } from '@/sim/nationLedger';
import { levelOf } from '@/sim/wwpi';
import { locksFor, firstBlock, type Facts, type Lock } from '@/sim/escalation';
import { registerEscalationGate } from '@/sim/escalationChannel';
import { viewNow } from '@/store/wwpiStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { yearsElapsed } from '@/sim/growth';
import { isSovereign, effectiveForeignPolicyNation } from '@/sim/sovereignty';

/** A war as it would stand the moment `actor` opened it: the defender's
 *  pact-bound friends in reach on one side, and the attacker's own partners who
 *  have no love of the target on the other. */
export function prospectWar(actor: string, them: string, now: number): War {
  const d = useDiplomacyStore.getState();
  const w = newWar(actor, them, now);
  w.defenderAllies = pactPartnersOf(them).filter((p) => p !== them && p !== actor && reachBetween(p, them) <= WAR_RULES.ai.reachLimit);
  w.attackerAllies = pactPartnersOf(actor).filter(
    (p) => p !== actor && p !== them && !w.defenderAllies.includes(p) && reachBetween(p, them) <= COALITION.interest.reachLimit && d.opinionOf(p, them) <= COALITION.interest.hostileEnough,
  );
  return w;
}

/** Everything the locks need to know about `id` standing on `side` of `war`. */
export function factsFor(id: string, war: War, side: Side, causeKnown?: boolean): Facts {
  const d = useDiplomacyStore.getState();
  const day = Math.floor(useSimStore.getState().gameHours / 24);
  const years = yearsElapsed(day * 24);
  const stat = getNationStat(id);
  const foe = side === 'attacker' ? 'defender' : 'attacker';
  const rival = side === 'attacker' ? war.defender : war.attacker;
  const sanctioners = Object.keys(d.sanctions).filter((k) => k.endsWith('>' + id) && d.sanctions[k].length > 0).length;
  const me = useSessionStore.getState().playerNation;
  const grown = growthMultiplier(id);
  const det = (s: Side) => belligerents(war, s).reduce((m, n) => Math.max(m, forcesOf(n, years).deterrence * seenNuclear.share(id, n)), 0);
  return {
    rung: levelOf(war, viewNow(day)),
    legitimacy: cachedLegitimacy(id),
    democracy: familyOf(stat?.government ?? '') === 'ELECTORAL',
    victim: side === 'defender' && id === war.defender,
    cause: side === 'defender' ? true : (causeKnown ?? d.hasCasusBelli(id, rival)),
    unprovoked: side === 'attacker' && !!war.unprovoked,
    gdp: (stat?.gdp ?? 0) * grown,
    reserves: id === me ? useSimStore.getState().treasury : (startingTreasuryFor(id) ?? 0) * grown,
    sanctioners,
    mine: coalitionStrength(war, side, years),
    theirs: coalitionStrength(war, foe, years),
    detMine: det(side),
    detTheirs: det(foe),
  };
}

/** The locks `actor` faces opening a war on `them`. */
export function locksForDeclaring(actor: string, them: string, undeclared: boolean): { locks: Lock[]; rung: number } {
  const now = useSimStore.getState().gameHours;
  const war = prospectWar(actor, them, now);
  const d = useDiplomacyStore.getState();
  if (undeclared && !d.hasCasusBelli(actor, them)) war.unprovoked = true;
  const f = factsFor(actor, war, 'attacker');
  return { locks: locksFor(f), rung: f.rung };
}

/** The locks `joiner` faces entering a standing war on `side`. */
export function locksForJoining(war: War, joiner: string, side: Side): { locks: Lock[]; rung: number } {
  const wider: War = side === 'attacker' ? { ...war, attackerAllies: [...war.attackerAllies, joiner] } : { ...war, defenderAllies: [...war.defenderAllies, joiner] };
  const f = factsFor(joiner, wider, side);
  return { locks: locksFor(f), rung: f.rung };
}

/** The locks `id` faces pushing a war it is already in one rung higher. */
export function locksForNextStep(war: War, id: string): { locks: Lock[]; rung: number } | null {
  const side = sideOf(war, id);
  if (!side) return null;
  const f = factsFor(id, war, side);
  const next = Math.min(7, f.rung + 1);
  return { locks: locksFor({ ...f, rung: next }), rung: next };
}

registerEscalationGate({
  declare: (actor, them, undeclared) => {
    if (!isSovereign(actor) || effectiveForeignPolicyNation(actor) !== actor) return null;
    const b = firstBlock(locksForDeclaring(actor, them, undeclared).locks);
    return b ? b.why : null;
  },
  join: (pk, joiner, side) => {
    const war = useDiplomacyStore.getState().wars[pk];
    if (!war) return null;
    const b = firstBlock(locksForJoining(war, joiner, side).locks);
    return b ? b.why : null;
  },
});

export { LOCKS };
