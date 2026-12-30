/**
 * ============================================================================
 *  AETHERION — COALITION WARFARE  (GDD Ch.05, who else fights)
 * ============================================================================
 *  Wars were strictly bilateral. Estonia could be invaded and the thirty-one
 *  other members of NATO would file a dispatch about it — every alliance in
 *  `blocs.json` was decoration the moment anyone actually shot at anyone.
 *
 *  A war now recruits, over the first three game-days, in the GDD's three
 *  passes. The staging is not only a way to spread the cost: it IS the model,
 *  because each pass reads a board the one before it changed.
 *
 *      day 0  OBLIGATION   who is BOUND — a mutual defence pact, or a shared
 *                          military bloc. Nobody is ever bound to an aggressor;
 *                          alliances are defensive. A bound state that stays
 *                          home has BETRAYED its partners, and pays for it
 *                          with every treaty partner it has, for a generation.
 *      day 1  INTEREST     who WANTS in, now that the obligated have declared.
 *                          Hatred of a belligerent, loyalty to one, and the
 *                          distance to the fighting.
 *      day 2  NERVE        who DARES, now that the sides are visible. Volunteers
 *                          think better of a fight that is merely fair; small
 *                          states bandwagon toward whoever is plainly winning.
 *
 *  Everything here reads the world and returns a verdict. Committing a verdict
 *  is diplomacyStore's (`joinWar`), the way `aiForeignPolicy` proposes moves
 *  and `aiAct` makes them — which is what keeps the store from importing this.
 */
import { peoples } from '@/sim/peoples';
import { roll } from '@/sim/luck';
import { isDeclaredNeutral } from '@/config/neutrality';
import { COALITION } from '@/config/coalition';
import { joinBlock } from '@/sim/escalationChannel';
import { inDefencePact, pactPartnersOf } from '@/sim/diplomacy';
import { bindsToFight } from '@/config/diplomacy';
import { statecraft } from '@/sim/statecraftChannel';
import { WORLD } from '@/config/diplomacyDictionary';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { getNationStat } from '@/features/menu/nationStats';
import { isSovereign, effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { belligerents, coalitionStrength, reachBetween, sideOf, type Side, type War } from '@/sim/war';
import { forcesOf } from '@/sim/military';

/* ---- verdicts -------------------------------------------------------------- */

export type Verdict =
  /** It enters the war on `side`. */
  | { kind: 'join'; side: Side; bound: boolean; reason: string }
  /** It was BOUND and is staying home, invoking the defensive clause its
   *  treaty gave it for a hopeless war. Costs the small price. */
  | { kind: 'clause'; reason: string }
  /** It was BOUND, had no clause to invoke, and stayed home anyway. This is
   *  the expensive one, and it is meant to be. */
  | { kind: 'betray'; reason: string }
  /** Not its war. */
  | { kind: 'none' };

const NONE: Verdict = { kind: 'none' };

/** Is `id` obliged to defend `defender`? A bilateral ALLIANCE treaty, or a
 *  shared military bloc. Note the asymmetry: this question is only ever asked
 *  about a DEFENDER, because that is the only side a pact obliges. */
export function boundToDefend(id: string, defender: string, attacker = ''): boolean {
  if (inDefencePact(id, defender)) return true;
  return bindsToFight(useDiplomacyStore.getState().pairMods(id, defender).treaties) || statecraft().coalitionBinds(id, defender, attacker);
}

/** The war as it would stand if EVERY state bound to defend the defender
 *  turned up — the board an Article 5 decision is actually taken against.
 *
 *  This is the correction the self-check forced, and it is the difference
 *  between an alliance and a suicide pact. Asked one country at a time, against
 *  the board as it stands, Russia-Estonia is 52:1 and every NATO member
 *  invokes the hopeless clause: nobody defends anybody, ever, because the first
 *  to answer would be answering alone. Nobody decides it that way. Article 5 is
 *  invoked on the alliance as a whole, and the question each member is really
 *  answering is whether the ALLIANCE can win — which it can, which is the
 *  entire reason the institution exists. */
function prospect(war: War): War {
  const already = new Set([war.defender, ...war.defenderAllies, war.attacker, ...war.attackerAllies]);
  const bound = pactPartnersOf(war.defender).filter(
    (id) => !already.has(id) && reachBetween(id, war.defender) <= COALITION.interest.reachLimit,
  );
  return bound.length ? { ...war, defenderAllies: [...war.defenderAllies, ...bound] } : war;
}

/** The balance a side faces, as `theirs / mine`. Above 1 it is losing. */
export function oddsAgainst(war: War, side: Side, years: number): number {
  const mine = coalitionStrength(war, side, years);
  const theirs = coalitionStrength(war, side === 'attacker' ? 'defender' : 'attacker', years);
  if (mine <= 0) return Infinity;
  return theirs / mine;
}

/** What `id` does about this war, on `pass`. Pure — the caller commits it. */
export function evaluate(war: War, id: string, pass: number, years: number): Verdict {
  if (sideOf(war, id)) return NONE; // already in it
  if (!isSovereign(id) || effectiveForeignPolicyNation(id) !== id) return NONE;
  // GDD Ch.07: a declared neutral "refuses to join any war".
  if (isDeclaredNeutral(id)) return NONE;
  const d = useDiplomacyStore.getState();
  const I = COALITION.interest;

  /* -- pass 1: who is BOUND --------------------------------------------- */
  if (pass === COALITION.passes.obligation) {
    if (!boundToDefend(id, war.defender, war.attacker)) return NONE;
    // The clause exists for exactly this: a war already lost. Honouring a pact
    // into annihilation is not what anybody signed, and a model that demanded
    // it would make alliances a liability rather than an asset.
    //
    // Judged against the coalition AS IT WOULD BE — see `prospect`. Judged one
    // country at a time against the board as it stands, every alliance in the
    // game dissolves on contact, because the first member to answer would be
    // answering alone.
    const odds = oddsAgainst(prospect(war), 'defender', years);
    if (odds > COALITION.hopelessRatio) {
      return { kind: 'clause', reason: 'the war was already lost when it was asked' };
    }
    // Nor does a pact bind you to fight someone you have separately promised
    // not to fight. The two promises conflict and the older one is not
    // automatically the stronger — but standing aside on those grounds is a
    // clause, not a betrayal.
    if (I.napBinds && d.pairMods(id, war.attacker).treaties.includes('NAP')) {
      return { kind: 'clause', reason: 'a non-aggression pact with the aggressor stands in the way' };
    }
    if (reachBetween(id, war.defender) > I.reachLimit) {
      return { kind: 'clause', reason: 'the war is beyond anywhere its forces can reach' };
    }
    // And the one route to a BETRAYAL: a state that is bound, has no clause to
    // invoke, does not value the partner it is bound to, AND has no quarrel of
    // its own with the aggressor. That is the pact that was a pact in name
    // only, tested at the one moment it was supposed to matter.
    //
    // The first version tested the ODDS instead of the second clause — desert
    // if the war looks losable — and the check caught what that costs: judged
    // against `prospect`, a strong alliance never looks losable, so a NATO
    // member could never desert and the whole Honor System was unreachable.
    // Desertion is not about arithmetic. It is about a state being asked to
    // fight for someone it does not care about, against someone it has nothing
    // against.
    if (
      d.opinionOf(id, war.defender) < COALITION.honor.reluctanceOpinion &&
      d.opinionOf(id, war.attacker) > COALITION.interest.hostileEnough
    ) {
      return { kind: 'betray', reason: 'an alliance it never meant to honour' };
    }
    return { kind: 'join', side: 'defender', bound: true, reason: 'honouring its defence pact' };
  }

  /* -- pass 2: who WANTS in --------------------------------------------- */
  if (pass === COALITION.passes.interest) {
    if (reachBetween(id, war.defender) > I.reachLimit) return NONE;
    const wanted = wantedSide(war, id);
    if (!wanted) return NONE;
    // A promise not to fight someone is a promise not to fight them.
    const foe = wanted.side === 'defender' ? war.attacker : war.defender;
    if (I.napBinds && d.pairMods(id, foe).treaties.includes('NAP')) return NONE;
    if (bindsToFight(d.pairMods(id, foe).treaties)) return NONE;
    // And you do not volunteer into a fight that is merely fair.
    if (oddsAgainst(war, wanted.side, years) > 1 / COALITION.volunteerRatio) return NONE;
    return { kind: 'join', side: wanted.side, bound: false, reason: wanted.reason };
  }

  /* -- pass 3: who DARES ------------------------------------------------- */
  if (pass === COALITION.passes.nerve) {
    // Bandwagoning. By now the shape of the war is public, and a small state
    // with a grievance and no stake in the other side joins the winner. This
    // is the pass that makes a coalition SNOWBALL, which is the thing a
    // three-pass engine exists to produce.
    const winning: Side = oddsAgainst(war, 'attacker', years) < 1 ? 'attacker' : 'defender';
    if (reachBetween(id, war.defender) > I.reachLimit) return NONE;
    const foe = winning === 'defender' ? war.attacker : war.defender;
    const opinionOfFoe = d.opinionOf(id, foe);
    if (opinionOfFoe > I.hostileEnough) return NONE;
    if (d.pairMods(id, foe).treaties.length > 0) return NONE;
    const odds = oddsAgainst(war, winning, years);
    if (odds > 1 / COALITION.volunteerRatio) return NONE;
    return {
      kind: 'join',
      side: winning,
      bound: false,
      reason: 'joining the winning side against an old enemy',
    };
  }
  return NONE;
}

/** Which side a state would WANT, on the merits, or null.
 *
 *  The two sides are deliberately NOT symmetric, and this is where "alliances
 *  are defensive" stops being a slogan about pass 1 and becomes true of the
 *  whole model:
 *
 *    TO DEFEND, either reason will do — a quarrel with the invader, or simple
 *    loyalty to the invaded. Coming to a friend's aid when they are attacked is
 *    the ordinary thing, and the model should let it be ordinary.
 *
 *    TO INVADE, loyalty is NOT enough. A state joins a friend's war of
 *    aggression only if it has its own quarrel with the target. Measured
 *    without this, the first forty years produced an American invasion of Cuba
 *    joined by sixteen NATO members — every ally that liked Washington enough,
 *    which was all of them. Warmth toward an aggressor buys it sympathy, a
 *    veto at the right table, and no soldiers. */
function wantedSide(war: War, id: string): { side: Side; reason: string } | null {
  const d = useDiplomacyStore.getState();
  const I = COALITION.interest;
  const ofAtt = d.opinionOf(id, war.attacker);
  const ofDef = d.opinionOf(id, war.defender);

  // peoples of one blood or one faith feel an attack on the other as one on themselves: likely, never certain (docs/SPEC_DOMINATION.md 14A.2)
  const near = peoples.kin(id, war.defender) - peoples.kin(id, war.attacker), kin = near >= I.kinFrom && ofDef > I.hostileEnough / 2 && roll(`kin|${id}|${war.attacker}|${war.defender}|${war.since}`) < near;
  const forDefender = kin || ofAtt <= I.hostileEnough || ofDef >= I.friendlyEnough;
  const forAttacker = !kin && ofDef <= I.hostileEnough && ofAtt >= I.friendlyEnough;
  if (forDefender === forAttacker) return null; // both, or neither: stay out
  if (forDefender) {
    return {
      side: 'defender',
      reason: kin ? 'standing by its own kin' : ofAtt <= I.hostileEnough ? 'seizing the chance against an old enemy' : 'standing by a friend under attack',
    };
  }
  return { side: 'attacker', reason: 'settling its own account with the defender' };
}

/* ---- how the world lines up ----------------------------------------------- */

/** The aggressor's share of GLOBAL SUPPORT, 0..1 (GDD 5.2).
 *
 *  Weighted by ECONOMY, because that is what makes a sanction bite: a coalition
 *  of the willing that between them buy nothing is not a sanctions regime.
 *  Everyone who has taken a side counts fully for that side; everyone else
 *  counts for whichever belligerent they think better of, and not at all if
 *  they are indifferent to both.
 *
 *  Computed ONCE per war, when the coalitions settle on day 2, and carried on
 *  the war from then on — the alternative is 276 opinion lookups a game-day per
 *  war, for a figure that describes a lineup that has stopped moving. */
export function globalSupport(war: War): number {
  const d = useDiplomacyStore.getState();
  const gdp = (id: string) => getNationStat(id)?.gdp ?? 0;
  let att = 0;
  let def = 0;
  for (const id of belligerents(war, 'attacker')) att += gdp(id);
  for (const id of belligerents(war, 'defender')) def += gdp(id);

  for (const [id] of useWorldStore.getState().nations) {
    if (sideOf(war, id) || !isSovereign(id) || effectiveForeignPolicyNation(id) !== id) continue;
    const lean = d.opinionOf(id, war.attacker) - d.opinionOf(id, war.defender) + (war.cause === undefined ? 0 : WORLD.reason * (war.cause - 0.5));
    if (Math.abs(lean) < 10) continue; // genuinely uncommitted
    // GDD Ch.27: nobody backs an attack with no grounds for liking the one
    // who made it. Only those bound to it (the coalition, above) stand with
    // an unprovoked aggressor; a friendly bystander sits on the fence.
    if (lean > 0 && war.unprovoked) continue;
    if (lean > 0) att += gdp(id);
    else def += gdp(id);
  }
  const total = att + def;
  return total > 0 ? att / total : 0.5;
}

/** How much of the world moves against an aggressor with this much support —
 *  0 (it holds the mandate) to 1 (it is isolated). The band table of GDD 5.2,
 *  turned into the one number the sanctions logic needs. */
export function sanctionPressure(support: number): number {
  const S = COALITION.sanctions;
  if (support < S.isolated) return 1;
  if (support < S.split) return 0.6;
  if (support < S.core) return 0.25;
  return 0;
}

/* ---- the daily pass -------------------------------------------------------- */

/** Run whichever coalition pass each live war is due, and commit the verdicts.
 *
 *  Called once a game-day by the scheduler. A war is only recruiting for its
 *  first three days, so this costs nothing at all in the ordinary case — the
 *  loop below exits immediately for every war older than that, which is nearly
 *  all of them nearly all of the time.
 *
 *  `candidates` is handed in rather than imported (the scheduler passes
 *  `ACTING_POWERS`) for one reason: `aiForeignPolicy` needs `sanctionPressure`
 *  from this module to make sanctions a coalition action, and it cannot have it
 *  if this module imports that one. */
export function coalitionTick(gameHours: number, years: number, candidates: readonly string[]) {
  const d = useDiplomacyStore.getState();
  const wars = Object.entries(d.wars);
  if (wars.length === 0) return;
  const today = Math.floor(gameHours / 24);
  const P = COALITION.passes;
  const lastPass = Math.max(P.obligation, P.interest, P.nerve);

  for (const [pk, war] of wars) {
    const age = today - Math.floor(war.since / 24);
    // GDD 27.3: unprovoked aggression keeps "shrinking the coalition supporting
    // you" — its support is re-read every week, as the bleed lands.
    if (war.unprovoked && age > lastPass && age % 7 === 0) {
      useDiplomacyStore.getState().setWarSupport(pk, globalSupport(war));
      continue;
    }
    if (age < 0 || age > lastPass) continue;

    // those no treaty calls are few, and the nearest come first
    const asked = candidates.slice(0, COALITION.maxCandidates), chosen = new Map<string, number>([['attacker', 0], ['defender', 0]]);
    if (age !== P.obligation) {
      const far = new Map(asked.map((n) => [n, reachBetween(n, war.defender)]));
      asked.sort((a, b) => far.get(a)! - far.get(b)! || (a < b ? -1 : 1));
      for (const [side, list] of [['attacker', war.attackerAllies], ['defender', war.defenderAllies]] as const) for (const n of list) if (!inDefencePact(n, war[side]) && !bindsToFight(d.pairMods(n, war[side]).treaties)) chosen.set(side, chosen.get(side)! + 1);
    }
    for (const id of asked) {
      // Re-read the war each time: a verdict committed a moment ago changed the
      // balance, and the next state to be asked should see that. This is what
      // makes a coalition SNOWBALL within a pass rather than all of it being
      // decided against the opening board.
      const current = useDiplomacyStore.getState().wars[pk];
      if (!current) break;
      if (id === playerActor()) continue; // the player is asked (store/statecraft), never marched in
      const v = evaluate(current, id, age, years);
      if (v.kind === 'join') {
        // GDD 4.1: a state that joins by CHOICE steps the war up a rung and faces
        // the same locks; one bound by a pact answers its obligation regardless.
        if (!v.bound && (chosen.get(v.side)! >= COALITION.interest.volunteers || joinBlock(pk, id, v.side))) continue;
        if (!v.bound) chosen.set(v.side, chosen.get(v.side)! + 1);
        useDiplomacyStore.getState().joinWar(pk, v.side, id, v.bound, v.reason, gameHours);
      } else if (v.kind === 'clause') {
        useDiplomacyStore.getState().standAside(id, current.defender, true, v.reason, gameHours);
      } else if (v.kind === 'betray') {
        useDiplomacyStore.getState().standAside(id, current.defender, false, v.reason, gameHours);
      }
    }

    // The lineup has stopped moving: fix what the world thinks of it, once.
    if (age === lastPass) {
      const settled = useDiplomacyStore.getState().wars[pk];
      if (settled) useDiplomacyStore.getState().setWarSupport(pk, globalSupport(settled));
    }
  }
}

/* ---- Self-check ------------------------------------------------------------
 * The promises: alliances are defensive, a pact actually binds, nobody marches
 * into a hopeless war, an ally is worth what it can reach, and the world's
 * response to an aggressor depends on who is with it. */
export function coalitionSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`coalition self-check failed: ${what}`);
  };

  /* -- the pact table --------------------------------------------------- */
  ok(inDefencePact('EST', 'USA'), 'NATO binds Estonia and the United States');
  ok(inDefencePact('DEU', 'FRA'), 'and Germany and France');
  ok(inDefencePact('RUS', 'BLR'), 'the CSTO binds Russia and Belarus');
  ok(!inDefencePact('EST', 'RUS'), 'opposing blocs bind nobody to each other');
  ok(pactPartnersOf('EST').length > 20, `and a NATO member has many (${pactPartnersOf('EST').length})`);
  // An ECONOMIC bloc is not a defence pact. The EU has 27 members and this is
  // the single most load-bearing exclusion in the file: counting it would put
  // most of Europe into every war twice over.
  ok(!inDefencePact('IRL', 'DEU'), 'the EU is not a mutual defence pact');
  ok(!inDefencePact('BRA', 'CHN'), 'nor is BRICS');

  if (!useWorldStore.getState().loaded) return true;

  /* -- alliances are DEFENSIVE ------------------------------------------ */
  // Russia invades Estonia: NATO is bound. Estonia invades Russia: it is not.
  const invaded: War = {
    attacker: 'RUS', defender: 'EST', attackerAllies: [], defenderAllies: [],
    since: 0, front: 0, attackerExhaustion: 0, defenderExhaustion: 0,
  };
  const P = COALITION.passes;
  const usa = evaluate(invaded, 'USA', P.obligation, 0);
  ok(usa.kind === 'join' && usa.side === 'defender' && usa.bound,
    `an attacked ally is defended (${usa.kind})`);
  ok(evaluate(invaded, 'RUS', P.obligation, 0).kind === 'none', 'the aggressor does not join against itself');
  ok(evaluate(invaded, 'BRA', P.obligation, 0).kind === 'none', 'and a bystander owes nothing');

  const aggressor: War = { ...invaded, attacker: 'EST', defender: 'RUS' };
  ok(
    evaluate(aggressor, 'USA', P.obligation, 0).kind === 'none',
    'NOBODY is bound to an ally that started the war — alliances are defensive',
  );
  // And that holds through the INTEREST pass too, which is where it was first
  // untrue: liking the aggressor is not a reason to join an invasion. A NATO
  // member with no quarrel of its own with Cuba does not invade Cuba.
  const cuba: War = { ...invaded, attacker: 'USA', defender: 'CUB' };
  const v2 = evaluate(cuba, 'PRT', P.interest, 0);
  ok(
    v2.kind !== 'join' || v2.side === 'defender',
    `loyalty to an aggressor does not buy it an army (${v2.kind === 'join' ? v2.side : v2.kind})`,
  );

  /* -- nobody marches into a hopeless war ------------------------------- */
  // The same pact, against odds nothing can fix: the clause, not a betrayal.
  const hopeless: War = { ...invaded, attacker: 'USA', defender: 'ISL' };
  const v = evaluate(hopeless, 'LUX', P.obligation, 0);
  ok(v.kind === 'clause' || v.kind === 'join', `a bound state either fights or invokes its clause (${v.kind})`);

  /* -- an ally is worth what it can reach -------------------------------- */
  const alone: War = { ...invaded };
  const withUsa: War = { ...invaded, defenderAllies: ['USA'] };
  ok(
    coalitionStrength(withUsa, 'defender', 0) > coalitionStrength(alone, 'defender', 0),
    'an ally adds strength at the front',
  );
  // ...and distance decides how much. The test is the FRACTION of its own
  // strength an ally manages to land at the front: Poland is next door to
  // Estonia and Australia is not, so Poland delivers more of what it has —
  // whatever the two armies are worth in absolute terms.
  const base = coalitionStrength(alone, 'defender', 0);
  const delivered = (id: string) =>
    (coalitionStrength({ ...invaded, defenderAllies: [id] }, 'defender', 0) - base) /
    Math.max(1e-9, forcesOf(id).total);
  ok(delivered('POL') > 0 && delivered('AUS') > 0, 'both allies bring something');
  ok(
    delivered('POL') > delivered('AUS'),
    `an ally is worth what it can reach (POL ${(delivered('POL') * 100).toFixed(0)}% vs AUS ${(delivered('AUS') * 100).toFixed(0)}%)`,
  );

  /* -- the Ally Honor System is priced ----------------------------------- */
  // Betrayal has to cost more than the war it avoided, or every AI deserts
  // every ally the moment the arithmetic turns and a treaty means nothing.
  const H = COALITION.honor;
  ok(H.betrayal < H.clauseInvoked, 'staying home without a clause costs more than invoking one');
  ok(
    H.betrayal + H.abandoned < H.enmity,
    'and abandoning a partner costs more than the enmity of having fought',
  );
  ok(H.gratitude > 0 && H.enmity < 0, 'joining is remembered by both sides');
  // Reachability — that a betrayal can actually happen — is proved in
  // `pnpm check`, where the opinion that triggers it can be set up.

  /* -- the world lines up ------------------------------------------------ */
  const support = globalSupport(invaded);
  ok(support >= 0 && support <= 1, `global support is a share (${support.toFixed(2)})`);
  // A great power CHANGING SIDES moves it, by its own weight.
  ok(
    globalSupport({ ...invaded, attackerAllies: ['DEU'] }) > support,
    'a great power joining the aggressor lifts its support',
  );
  // And one that merely FORMALISES where it already stood does not — Germany
  // was counted for Estonia by its lean before it committed anything. That is
  // the whole reason support is measured across the world rather than across
  // the belligerents: otherwise an aggressor could manufacture a mandate by
  // fighting alone, and every war would open with the world 50/50.
  ok(
    Math.abs(globalSupport({ ...invaded, defenderAllies: ['DEU'] }) - support) < 1e-9,
    'and a state that already leaned that way changes nothing by declaring it',
  );
  ok(sanctionPressure(0) === 1, 'an isolated aggressor faces the whole world');
  ok(sanctionPressure(1) === 0, 'one that holds the mandate faces nobody');
  ok(sanctionPressure(0.4) > sanctionPressure(0.6), 'and the pressure falls as support rises');
  return true;
}
