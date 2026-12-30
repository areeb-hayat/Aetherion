/**
 * ============================================================================
 *  AETHERION — REGIME MODEL  (pure math; state lives in regimeStore)
 * ============================================================================
 *  Two ways a government ends, and one number underneath both of them.
 *
 *    LEGITIMACY  is DERIVED, never stored — the same choice `sim/unrest` makes
 *                for provinces, and for the same reason: a number that is
 *                recomputed from the world cannot drift out of step with it.
 *                It is what the population thinks, and it decides ELECTIONS.
 *
 *    LOYALTY     is legitimacy plus whatever the government has bought, and it
 *                is what the ARMY thinks. The gap between the two is the whole
 *                subject of GDD 21.1: a government the people have finished
 *                with can survive indefinitely if the officers are paid, and a
 *                popular one can still be shot if they are not.
 *
 *  Everything here is a pure function of a `RegimeFacts` struct the caller
 *  fills. Nothing imports a store, and the same struct is built the same way
 *  for the player and for every AI power — a coup that could not happen to the
 *  player is not a mechanic, it is set dressing.
 */
import { REGIME, FAMILY, type RegimeFamily } from '@/config/regime';
import { felt, hardship, soften, PRIDE, prideWords } from '@/sim/moods';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const L = REGIME.legitimacy;
const C = REGIME.coup;
const E = REGIME.election;

/** Everything the model needs about a nation. Built from figures that are
 *  already cheap to read for ANY nation (no province scan), which is what lets
 *  the regime pass run over the whole acting world once a month. */
export interface RegimeFacts {
  government: string;
  /** Development index 0..1 (sim/economy.devIndex). */
  dev: number;
  /** Realised annual growth rate, e.g. −0.03. */
  growth: number;
  atWar: boolean;
  /** Unrest points the war is worth (diplomacyStore.warStanding.weariness). */
  warWeariness: number;
  /** The front, oriented toward THIS nation: positive is winning. 0 at peace. */
  front: number;
  /** Provinces this campaign has taken off it at a peace table. */
  provincesLost: number;
  /** Provinces under separatist control. */
  insurgencies: number;
  /** Distinct powers sanctioning it. */
  sanctioners: number;
  /** Treasury empty or under structural adjustment. */
  fiscalCrisis: boolean;
  /** Years this government has been in power. */
  yearsInPower: number;
  /** Loyalty the government has bought and not yet spent (decays in the store). */
  boughtLoyalty: number;
  /** How angry the OFFICER CLASS is, 0..100 (GDD Ch.13, `sim/pops`).
   *
   *  Ch.21 shipped with loyalty as legitimacy plus whatever had been paid for,
   *  which made the army a scalar with no constituency behind it. It has one
   *  now: officers who mind military pay and a war going badly, and who do not
   *  mind a long war at all — the asymmetry GDD 13.1 puts in their row. */
  officerMilitancy?: number;
  /** Standing lost to a humiliating settlement the government signed by decree
   *  (GDD 28.6, diplomacyStore.regimeEffects). Territory actually handed over
   *  is already counted by `provincesLost`; this is what a treaty costs BEYOND
   *  the map — the bill, and the fact of having signed it. */
  humiliation?: number;
  /** How proud of its wars the country is, or ashamed (sim/moods PRIDE). */
  pride?: number;
  /** It is not a peace that rankles but a war begun without a good reason. */
  badWar?: boolean;
  /** The country, where there is one: its people change their mind slowly (sim/moods). */
  who?: string;
  /** What foreign operations are doing to this government right now (GDD
   *  19.1, `sim/covert`): legitimacy a disinformation campaign has cost it,
   *  points an interfering power has taken off its margin at the vote, and
   *  officer loyalty bought away by someone else's money. */
  meddling?: number;
  electionMeddling?: number;
  subversion?: number;
  /** Legitimacy points the government's own policy dials are worth (GDD 13/21,
   *  `sim/policy`): welfare is popular with voters, repression is not. */
  policy?: number;
  /** Support earned by what we did for people, or lost by doing nothing (store/home): the country we play only. */
  earned?: number;
  /** Support a harsh government wins for a while by pressing a minority (store/peoples). */
  ranks?: number;
}

/* -- runtime channel: what a purge is still costing -------------------------
 * regimeStore writes it; politicsStore reads it into every UnrestContext. It
 * lives HERE, in the pure module neither store imports the other through,
 * because politicsStore counting insurgencies for regimeStore and regimeStore
 * raising unrest for politicsStore is a cycle if either imports the other. */
let purgeUnrest: ReadonlyMap<string, number> = new Map();
export function setPurgeUnrest(entries: Iterable<readonly [string, number]>) {
  purgeUnrest = new Map(entries);
}
/** Unrest points a recent purge is still adding to every province `id` holds. */
export function purgeUnrestOf(id: string): number {
  return (purgeUnrest.get(id) ?? 0) + (flagUnrest.get(id) ?? 0);
}
/** The purge of the officers alone: what the classes that serve the state mind. */
export const officerPurgeOf = (id: string): number => purgeUnrest.get(id) ?? 0;

/** Unrest a flag change is still costing (store/emblemStore writes it; same cycle reason as the purge). */
let flagUnrest: ReadonlyMap<string, number> = new Map();
export function setFlagUnrest(entries: Iterable<readonly [string, number]>) {
  flagUnrest = new Map(entries);
}

/** Who is under austerity — an IMF programme or a treasury running on fumes.
 *
 *  `economyStore` is the only place that knows, and `sim/popsView` cannot ask
 *  it: the economy store reads the pop model to price a strike, so the call
 *  back would be a cycle. Published here for the same reason the purge and the
 *  legitimacy cache are. */
let austere: ReadonlySet<string> = new Set();
export function setAusterity(ids: Iterable<string>) {
  austere = new Set(ids);
}
export const isAustere = (id: string) => austere.has(id);

/** The world's legitimacy, as of the last regime pass.
 *
 *  GDD 28.6 decides a treaty's ratification on the government that has to
 *  ratify it, so `diplomacyStore` needs this figure — and cannot ask
 *  `regimeStore` for it, because regimeStore reads the diplomacy store and the
 *  call back would be a cycle. Same arrangement as the purge above, and the
 *  same reason.
 *
 *  It is up to a month stale, which is the regime pass's own cadence. For a
 *  ratification vote that is not an approximation worth removing: a parliament
 *  does not turn on last Tuesday.
 *
 *  It is also NET OF ANY WAR the government is fighting — see
 *  `regimeStore.publishLegitimacy` for why that is the only defensible basis
 *  for a vote on ending one. */
let legitimacyCache: ReadonlyMap<string, number> = new Map();
export function setLegitimacyCache(entries: Iterable<readonly [string, number]>) {
  legitimacyCache = new Map(entries);
}
/** Legitimacy of `id`'s government, or the neutral middle for a state the
 *  regime pass does not cover (it runs over the powers with a foreign policy). */
export function cachedLegitimacy(id: string): number {
  return legitimacyCache.get(id) ?? L.fallbackBase;
}

export function familyOf(government: string): RegimeFamily {
  return FAMILY[government] ?? 'HYBRID';
}

/** Years between elections, or 0 for a regime that does not hold them. */
export function termYears(government: string): number {
  return E.termYears[familyOf(government)];
}

export const holdsElections = (government: string) => termYears(government) > 0;

/* -- legitimacy -------------------------------------------------------------
 * What the population thinks of the people in charge, 0..100. */

/** What makes it so, in the order it is reckoned: for whoever asks why. */
export interface LegitimacyPart { label: string; points: number }
export function legitimacyParts(f: RegimeFacts): LegitimacyPart[] { const out: LegitimacyPart[] = []; reckon(f, out); return out; }
export const legitimacyOf = (f: RegimeFacts): number => reckon(f);

/** What the state of things calls for, before people get used to it. */
export const rawLegitimacy = (f: RegimeFacts): number => reckon(f, undefined, false);

function reckon(f: RegimeFacts, parts?: LegitimacyPart[], slow = true): number {
  let v = L.base[f.government] ?? L.fallbackBase;
  parts?.push({ label: 'Our kind of government', points: v });
  let bad = 0;
  const was = { v }, note = (label: string, crisis = false) => { if (crisis && v < was.v) bad += was.v - v; if (parts && v !== was.v) parts.push({ label, points: v - was.v }); was.v = v; };

  // The floor under every government: a rich state survives what a poor one
  // does not.
  v -= (1 - clamp(f.dev, 0, 1)) * L.underdevelopment;
  note('A poor country');

  // The year's verdict. Symmetric — a boom is worth as much as a slump costs,
  // because a government that delivers one says so constantly.
  v += clamp(f.growth / L.growthFullAt, -1, 1) * L.growthSwing;
  note('The economy', true);

  // War. The grind, not the declaration; and a war being WON is worth standing.
  if (f.atWar) {
    v -= Math.min(L.warWeariness, f.warWeariness);
    note('Tired of the war', true);
    v += clamp(f.front / L.frontFullAt, -1, 1) * L.victoryBonus;
    note('How the war goes', true);
  }

  if (f.pride) { v += f.pride * (f.pride > 0 ? PRIDE.support : PRIDE.shame); note(prideWords(f.pride), true); }

  // Ground lost at a peace table, separatists in control, the world's sanctions.
  v -= Math.min(L.lostGroundMax, f.provincesLost * L.perProvinceLost);
  note('Land we lost', true);
  v -= Math.min(L.insurgencyMax, f.insurgencies * L.perInsurgency);
  note('Rebels', true);
  v -= Math.min(L.sanctionMax, f.sanctioners * L.perSanctioner);
  note('Sanctions', true);

  // A settlement the country was made to swallow. GDD 28.6: "the leader's
  // personal prestige is now tied to the treaty."
  v -= f.humiliation ?? 0;
  note(f.badWar ? 'A war without a good reason' : 'A bitter peace', true);

  // Someone else's disinformation campaign.
  v -= f.meddling ?? 0;
  note('Foreign lies', true);

  // the same bad year is not blamed on them eight times over
  const borne = soften(bad, L.crisis.knee, L.crisis.share);
  v += bad - borne;
  note('One crisis, not many');
  v += borne * (1 - hardship(f.pride ?? 0));
  note('Winners bear hardship');

  // What the government's own dials are worth in the country's eyes.
  v += f.policy ?? 0;
  note('Our laws');

  v += f.ranks ?? 0;
  note('The majority closes ranks');
  v += f.earned ?? 0;
  note((f.earned ?? 0) < 0 ? 'Little done for them' : 'What we did for them');

  // The benefit of the doubt, its expiry, and then the slow reverse: people
  // tire of a government for no better reason than having had it a while, and
  // that — not a six per cent contraction — is why most governments lose.
  if (f.yearsInPower < L.honeymoonYears) {
    v += L.honeymoon * (1 - f.yearsInPower / L.honeymoonYears);
  } else {
    v -= Math.min(L.incumbencyMax, (f.yearsInPower - L.honeymoonYears) * L.incumbencyPerYear);
  }
  note(f.yearsInPower < L.honeymoonYears ? 'A new government' : 'Long in power');
  if (slow && f.who) { v = felt('support', f.who, clamp(v, 0, 100)); note('People change their mind slowly'); }

  return clamp(Math.round(v), 0, 100);
}

/** The legitimacy a government of this KIND in a country this rich has before
 *  anything has happened to it — the archetype and the development index and
 *  nothing else.
 *
 *  It is the reference an election is judged against, so that both cancel: what
 *  survives the subtraction is the government's own record. */
export function structuralLegitimacy(government: string, dev: number): number {
  const base = L.base[government] ?? L.fallbackBase;
  return clamp(Math.round(base - (1 - clamp(dev, 0, 1)) * L.underdevelopment), 0, 100);
}

/** What the ARMY thinks: legitimacy, plus what has been paid for, less what
 *  the officer class itself is angry about (GDD Ch.13).
 *
 *  The third term is what makes a coup a decision by SOMEBODY. A government can
 *  be perfectly legitimate and still be removed by an officer corps it has
 *  underpaid, purged, or marched into a war it is losing — and none of those
 *  three reach the population's view of it. */
export function loyaltyOf(f: RegimeFacts): number {
  return clamp(
    legitimacyOf(f) + f.boughtLoyalty - (f.officerMilitancy ?? 0) * L.officerWeight - (f.subversion ?? 0),
    0,
    100,
  );
}

/* -- coup pressure (GDD 21.1) -----------------------------------------------
 * loyalty_deficit × economic_stress × war_performance_modifier, as written. */

export function coupPressure(f: RegimeFacts): number {
  const deficit = clamp((C.loyaltyFloor - loyaltyOf(f)) / C.loyaltyFloor, 0, 1);
  if (deficit <= 0) return 0;

  let stress: number = Math.max(C.stressFloor, deficit * C.deficitStress);
  if (f.growth < 0) stress += clamp(-f.growth / C.contractionFullAt, 0, 1) * (1 - C.stressFloor);
  if (f.fiscalCrisis) stress += C.fiscalStress;
  stress = clamp(stress, 0, 1);

  // A war going badly is what puts officers in a room together. A war going
  // well is the best protection a weak government can buy, which is why more
  // than one has started one.
  let war = 1;
  if (f.atWar) war = f.front < 0 ? C.losingWarMult : f.front > 0 ? C.winningWarMult : 1;

  return clamp(deficit * stress * war * C.familyMult[familyOf(f.government)], 0, 1);
}

/** Is there a plot? (The store holds WHEN it started; this is the condition.) */
export const plotting = (pressure: number) => pressure >= C.plotThreshold;

/* -- elections --------------------------------------------------------------
 * The count is deterministic: the same country in the same state votes the
 * same way. A player has to be able to see a defeat coming and govern against
 * it, which a die roll would make impossible. */

export interface ElectionResult {
  held: boolean;
  /** Points above (or below) the line the incumbent finished on. */
  margin: number;
  /** Whether the machine was worth anything — reported so the panel can say so
   *  rather than quietly counting it. */
  rigged: boolean;
}

/** GDD Phase 3's "Interest Group Clout vote allocation" (Ch.13).
 *
 *  An election is not a referendum on the country's mood in general — it is
 *  decided by the people who actually turn out, weighted by how much weight
 *  this constitution gives them. `cloutMilitancy` is that number; the caller
 *  supplies it because computing it needs the eight classes and this module is
 *  pure. Absent, the election falls back to legitimacy alone, which is what it
 *  did before Ch.13. */
export function electionResult(f: RegimeFacts, cloutMilitancy?: number): ElectionResult {
  const thumb = familyOf(f.government) === 'HYBRID' ? E.hybridThumb : 0;
  const bar = structuralLegitimacy(f.government, f.dev) - E.slack;
  // What the government is judged on: its standing, less what the classes that
  // vote are angry about. A government can be doing well by every national
  // measure and have lost the constituency that decides.
  const legitimacy = legitimacyOf(f) - (cloutMilitancy ?? 0) * E.cloutWeight - (f.electionMeddling ?? 0);
  const margin = legitimacy + thumb - bar;
  return { held: margin >= 0, margin, rigged: thumb > 0 && legitimacy < bar && margin >= 0 };
}

/** What a successful coup installs — the same thing whatever it replaced,
 *  including another junta. What differs is what the new one INHERITS, and that
 *  is `successorFloor`. */
export const successorOf = (): string => C.installs;

/* -- what this model does NOT do --------------------------------------------
 * ponytail: named ceilings, each blocked on a system rather than on effort.
 *
 *   • GDD 21's escalation ladder ends in FULL CIVIL WAR — the map splitting
 *     into loyalist and revolutionary fronts. `sim/war` fights between two
 *     nations, and a civil war is one nation on both sides of a front; it needs
 *     the war model to accept a belligerent that is a set of PROVINCES.
 *   • GDD 21.1's "foreign powers may have funded the coup, gaining deep
 *     influence over the new regime" needs Ch.19 intelligence — there is no
 *     covert-action channel to fund one THROUGH.
 *   • The GDD's third emergency lever, PROMOTIONS, is folded into paying the
 *     officers. A separate lever needs named generals, which is Ch.13's POP
 *     system (Military Officers as a class with their own loyalty).
 *   • An AI government under a plot cannot defend itself: the player has two
 *     levers and the world has none, so every AI plot that starts succeeds.
 *     The fix is small and deliberate — it wants a modelled AI treasury to
 *     spend from, which does not exist (`nationLedger` is derived, not held).
 *   • A new government inherits everything and changes nothing but its
 *     archetype. GDD 13.2's "election loss shifts all policy sliders" needs
 *     policy sliders.
 */

/* -- self-check -------------------------------------------------------------- */

export function regimeSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`regime self-check failed: ${what}`);
  };

  const calm = (government: string): RegimeFacts => ({
    government,
    dev: 0.85,
    growth: 0.02,
    atWar: false,
    warWeariness: 0,
    front: 0,
    provincesLost: 0,
    insurgencies: 0,
    sanctioners: 0,
    fiscalCrisis: false,
    yearsInPower: 3,
    boughtLoyalty: 0,
  });

  /* -- the families ------------------------------------------------------ */
  ok(familyOf('Parliamentary Democracy') === 'ELECTORAL', 'a democracy holds elections');
  ok(familyOf('One-Party State') === 'CLOSED', 'a one-party state does not');
  ok(termYears('One-Party State') === 0, 'and has no term to run out');
  ok(familyOf('Ruritanian Directorate') === 'HYBRID', 'an unknown archetype is treated cautiously');

  /* -- legitimacy -------------------------------------------------------- */
  // A prosperous democracy at peace is in no trouble at all, and a model in
  // which it were would be a model of somewhere else.
  const good = calm('Parliamentary Democracy');
  const goodTimes = legitimacyOf(good);
  ok(electionResult(good).held, `a prosperous democracy at peace is re-elected (${goodTimes})`);

  // The same country after a decade that went wrong is not.
  const bad = {
    ...calm('Parliamentary Democracy'),
    growth: -0.04,
    atWar: true,
    warWeariness: 18,
    front: -25,
    provincesLost: 6,
    insurgencies: 2,
  };
  const badDecade = legitimacyOf(bad);
  ok(!electionResult(bad).held, `a lost war and a slump unseat it (${badDecade})`);
  ok(badDecade < goodTimes - 30, 'and the gap between those two decades is large');

  // The bar is a referendum on the TERM: the archetype and the development
  // index are on BOTH sides of it and cancel. The same record in a poor country
  // and a rich one gets the same verdict, which is the whole point of measuring
  // against `structuralLegitimacy` rather than an absolute number.
  ok(
    electionResult({ ...good, dev: 0.15 }).held === electionResult({ ...good, dev: 0.95 }).held,
    'a government is judged on its record, not on how rich the country it inherited was',
  );

  // Poverty is a structural drag, not an event: the same politics in a poor
  // country stands on less.
  ok(
    legitimacyOf({ ...calm('Presidential Republic'), dev: 0.15 }) <
      legitimacyOf({ ...calm('Presidential Republic'), dev: 0.9 }),
    'the same government stands on less in a poor country',
  );

  // A war being WON is worth standing. This is the asymmetry that makes a
  // foreign adventure a rational move for a weak government.
  const winning = { ...calm('Authoritarian'), atWar: true, warWeariness: 10, front: 45 };
  const losing = { ...winning, front: -45 };
  ok(legitimacyOf(winning) > legitimacyOf(losing), 'a war going well is worth standing');

  /* -- coups ------------------------------------------------------------- */
  // A consolidated democracy in good times is not couped, and no amount of
  // arithmetic here should ever say otherwise.
  ok(coupPressure(calm('Parliamentary Democracy')) === 0, 'nobody plots against a popular government');

  // A transitional state in a slump, losing a war, with the treasury empty:
  // this is the case the chapter is about.
  const collapsing: RegimeFacts = {
    ...calm('Transitional'),
    dev: 0.2,
    growth: -0.06,
    atWar: true,
    warWeariness: 22,
    front: -40,
    fiscalCrisis: true,
    yearsInPower: 4,
  };
  ok(plotting(coupPressure(collapsing)), `a collapsing state is plotted against (${coupPressure(collapsing).toFixed(2)})`);

  // ...and the SAME collapse inside a consolidated democracy is survivable,
  // because courts and a next election are reasons to wait.
  const sameCollapseDemocracy = { ...collapsing, government: 'Parliamentary Democracy' };
  ok(
    coupPressure(sameCollapseDemocracy) < coupPressure(collapsing),
    'the same collapse is more survivable where there is a next election',
  );

  // Paying the officers is what the lever is FOR: it has to actually move the
  // number it is sold as moving.
  const paid = { ...collapsing, boughtLoyalty: C.payOfficersLoyalty + C.purgeLoyalty };
  ok(coupPressure(paid) < coupPressure(collapsing), 'buying loyalty lowers the pressure');

  // A war going well protects a government that is otherwise in trouble.
  ok(
    coupPressure({ ...collapsing, front: 40 }) < coupPressure({ ...collapsing, front: -40 }),
    'and so does a war that is being won',
  );

  /* -- elections --------------------------------------------------------- */
  ok(electionResult(calm('Federal Republic')).held, 'a good decade is rewarded');
  const slump = { ...calm('Federal Republic'), growth: -0.05, insurgencies: 3, provincesLost: 4 };
  ok(!electionResult(slump).held, 'a bad one is not');

  // The thumb on the scale is worth exactly what it says and no more. Compared
  // ACROSS archetypes it says nothing — a hybrid regime's base is lower than a
  // republic's by about what the thumb is worth, so the two margins land on top
  // of each other and the test passes or fails on a coincidence. The real claim
  // is about ONE government: a hybrid regime holds a vote it lost.
  const hybridStall = { ...calm('Hybrid Regime'), growth: 0, yearsInPower: 5 };
  ok(!electionResult({ ...hybridStall, government: 'Republic' }).held, 'a stalled term is a lost election');
  const stallResult = electionResult(hybridStall);
  ok(stallResult.held && stallResult.rigged, 'and holds the election anyway, by counting it itself');

  // ...and it does not save one the country has finished with.
  const hopeless = { ...hybridStall, growth: -0.09, dev: 0.15, sanctioners: 6, insurgencies: 5 };
  ok(!electionResult(hopeless).held, 'but rigging a hopeless election does not save it');

  /* -- succession -------------------------------------------------------- */
  ok(successorOf() === C.installs, 'a coup installs a junta');
  return true;
}
