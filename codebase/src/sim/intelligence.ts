/**
 * ============================================================================
 *  AETHERION — INTELLIGENCE  (GDD Ch.19; pure math, no state of its own)
 * ============================================================================
 *  Who can see whom, in three disciplines, and what that is worth:
 *
 *      coverage(A, B, d)   A's view of B in discipline d, 0..1
 *      warningOf(B, A)     GDD 19's Strategic Warning Index: will B see A's
 *                          attack coming? Imagery OR signals can catch it.
 *      backchannel(A, B)   GDD 28.2: HUMINT depth > 40 opens a deniable line
 *                          straight to the enemy leadership.
 *
 *  Pure: the relationship facts come in as `Ties`, because the store that holds
 *  them (diplomacyStore) is also the thing that asks for a warning when a war
 *  is declared, and importing it back would be a cycle. `sim/intelView` builds
 *  the live one for everyone else.
 */
import { AGENTS } from '@/config/agents';
import { agentNet } from '@/sim/agentChannel';
import { work } from '@/sim/buildingChannel';
import { bindsToFight, type TreatyType } from '@/config/diplomacy';
import { INTEL, RECON_SATELLITES, DISCIPLINES, type Discipline } from '@/config/intelligence';
import { devIndex } from '@/config/economy';
import { perCapitaFor, governmentFor } from '@/sim/economy';
import { familyOf } from '@/sim/regime';
import { forcesOf } from '@/sim/military';
import { reachBetween } from '@/sim/war';
import { pactPartnersOf } from '@/sim/diplomacy';

/** What the relationship between two states allows. */
export interface Ties {
  /** No station: ties severed and the diplomats — the service's cover —
   *  expelled. War alone does NOT close it: expulsion is how a network is
   *  rolled up, and the agents a war strands behind the lines are exactly the
   *  ones GDD 28.2's wartime backchannel runs through. Counting war as closure
   *  halved every depth the moment fighting began and left the backchannel
   *  unreachable in the only situation it exists for. */
  closed: (a: string, b: string) => boolean;
  /** Bilateral ALLIANCE treaty partners of `a` (blocs are read here directly). */
  treatyAllies: (a: string) => readonly string[];
}

/** The ties a diplomacy state implies. Takes plain records rather than the
 *  store so the store itself can call it. */
export function tiesFrom(d: {
  severed: Record<string, boolean>;
  treaties: Record<string, readonly TreatyType[]>;
}): Ties {
  const allies = new Map<string, string[]>();
  for (const [pk, list] of Object.entries(d.treaties)) {
    if (!bindsToFight(list)) continue;
    const [a, b] = pk.split('|');
    allies.set(a, [...(allies.get(a) ?? []), b]);
    allies.set(b, [...(allies.get(b) ?? []), a]);
  }
  const pk = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  return {
    closed: (a, b) => !!d.severed[pk(a, b)],
    treatyAllies: (a) => allies.get(a) ?? [],
  };
}

/** A world with every embassy open and no treaties — for self-checks. */
export const OPEN_TIES: Ties = { closed: () => false, treatyAllies: () => [] };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* -- what each state brings ---------------------------------------------------- */

/** Intelligence spending, $/yr. See `INTEL.shareOfDefence`. */
export function intelBudget(id: string, years = 0): number {
  return INTEL.shareOfDefence * forcesOf(id, years).budget;
}

/** Technical capacity: money times the technology base it buys with. Signals
 *  and imagery are bought with both; the same capacity is what hides a state
 *  from the other side's (encryption, camouflage, decoys). */
function technical(id: string, years: number): number {
  return intelBudget(id, years) * devIndex(perCapitaFor(id));
}

/** A contest between looking and hiding, 0..1. Even money is a coin toss.
 *
 *  LOGISTIC in the log of the ratio, not the ratio itself. The linear form
 *  made the largest service omniscient: the US heard 100% of anyone small,
 *  and Taiwan had 7% warning of a Chinese invasion. Budgets span four orders
 *  of magnitude and returns on them diminish — the same reason the war model
 *  moves the front by the LOG of the power ratio. See `INTEL.contestDecade`. */
function contest(look: number, hide: number): number {
  if (look <= 0) return 0;
  if (hide <= 0) return 1;
  // log-odds = ln(look/hide) / (contestDecade · ln 10): one decade, one unit.
  return 1 / (1 + Math.pow(hide / look, 1 / (INTEL.contestDecade * Math.LN10)));
}

export function permeabilityOf(id: string): number {
  return INTEL.permeability[familyOf(governmentFor(id))];
}

/* -- one state's OWN view ----------------------------------------------------- */

function ownCoverage(a: string, b: string, d: Discipline, years: number, ties: Ties): number {
  if (a === b) return 1;
  switch (d) {
    case 'SIGINT':
      return contest(technical(a, years), technical(b, years));
    case 'GEOINT': {
      const platform = RECON_SATELLITES.has(a) ? 1 : INTEL.commercialImagery;
      return platform * contest(technical(a, years), technical(b, years));
    }
    case 'HUMINT': {
      const station = ties.closed(a, b) ? INTEL.noEmbassy : 1;
      const access = station / (1 + INTEL.humintReachSlope * reachBetween(a, b)), level = agentNet.level(a, b);
      // ours is what our agents there have come to (store/agents); a country that keeps some hears at least as much as its service would without
      if (level !== null && agentNet.isPlayer(a)) return AGENTS.hears[level];
      return Math.max(level === null ? 0 : AGENTS.hears[level], contest(intelBudget(a, years), intelBudget(b, years)) * permeabilityOf(b) * access);
    }
  }
}

/** COUNTER-INTELLIGENCE: how well `home`'s service catches `foreign`'s agents
 *  working on its OWN soil, 0..1.
 *
 *  Not `home`'s agents abroad — the first version asked that, and so Russia
 *  caught a US-funded coup in Moscow only as well as it could spy in
 *  Washington, which meant never. At home a service has every advantage:
 *  no distance, no embassy to lose, and the state behind it. A closed state
 *  watches everyone, so its budget counts for more — by exactly the factor
 *  its permeability keeps foreign agents out, read from the other side. */
export function counterIntel(home: string, foreign: string, years: number): number {
  return Math.min(1, contest(intelBudget(home, years) / permeabilityOf(home), intelBudget(foreign, years)) + work.guard(home));
}

/** How well `home`'s service watches its own officers, 0..1 (GDD 26.6).
 *
 *  The same counter-intelligence contest, against the plotters. The officers'
 *  secrecy is bought with the same kind of money as the service's watching,
 *  and in this game both scale with the defence budget — so what decides it is
 *  the constitution: a police state watches its barracks (0.65), a republic
 *  less (0.5). Never below a coin toss for a domestic plot. When a foreign
 *  service is paying for it, the plotters have that service's tradecraft too,
 *  and the watch is only as good as it is against THEM. */
export function plotWatch(home: string, sponsor: string | null, years: number): number {
  const domestic = counterIntel(home, home, years);
  return sponsor ? Math.min(domestic, counterIntel(home, sponsor, years)) : domestic;
}

/** Everyone who hands `a` what they see: military-bloc partners and ALLIANCE
 *  treaty partners. */
export function sharersOf(a: string, ties: Ties): string[] {
  return [...new Set([...pactPartnersOf(a), ...ties.treatyAllies(a)])];
}

/** `a`'s view of `b` in one discipline, 0..1 — its own, or what an ally passes
 *  on at a discount, whichever is better. An ally never shares its view of
 *  ITSELF: that is not intelligence, it is a briefing. */
export function coverage(a: string, b: string, d: Discipline, years: number, ties: Ties): number {
  let best = ownCoverage(a, b, d, years, ties);
  for (const ally of sharersOf(a, ties)) {
    if (ally === b) continue;
    best = Math.max(best, INTEL.allySharing * ownCoverage(ally, b, d, years, ties));
  }
  return clamp01(best);
}

/** All three disciplines at once. */
export function coverageOf(a: string, b: string, years: number, ties: Ties): Record<Discipline, number> {
  const out = {} as Record<Discipline, number>;
  for (const d of DISCIPLINES) out[d] = coverage(a, b, d, years, ties);
  return out;
}

/** One number for a map: the mean of the three. */
export function overallCoverage(a: string, b: string, years: number, ties: Ties): number {
  const c = coverageOf(a, b, years, ties);
  return (c.SIGINT + c.GEOINT + c.HUMINT) / 3;
}

/* -- what it is worth ---------------------------------------------------------- */

/** GDD 19's STRATEGIC WARNING INDEX: will `defender` see `attacker`'s blow
 *  coming, 0..1? An invasion is seen from orbit (armour massing) or heard
 *  (the radio traffic of a corps moving), and either is enough — so it is the
 *  chance that NEITHER misses it, inverted. */
export function warningOf(defender: string, attacker: string, years: number, ties: Ties): number {
  const geo = coverage(defender, attacker, 'GEOINT', years, ties);
  const sig = coverage(defender, attacker, 'SIGINT', years, ties);
  return 1 - (1 - geo) * (1 - sig);
}

/** GDD 28.2's backchannel: deep enough inside the enemy's government to put a
 *  message in front of its leadership. Own agents only — an ally will not lend
 *  you its networks to negotiate with. */
export function humintDepth(a: string, b: string, years: number, ties: Ties): number {
  return 100 * ownCoverage(a, b, 'HUMINT', years, ties);
}
export const hasBackchannel = (a: string, b: string, years: number, ties: Ties) =>
  humintDepth(a, b, years, ties) > INTEL.backchannelDepth;

/* -- self-check ------------------------------------------------------------------ */

/** (Services alone: networks that are in place already, in a campaign that goes on, would answer for themselves.) */
export function intelligenceSelfCheck(): boolean { const kept = agentNet.level; agentNet.level = () => null; try { return checkServices(); } finally { agentNet.level = kept; } }
function checkServices(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`intelligence self-check failed: ${what}`);
  };
  const t = OPEN_TIES;
  const cov = (a: string, b: string, d: Discipline) => coverage(a, b, d, 0, t);

  ok(cov('USA', 'USA', 'HUMINT') === 1, 'a state sees itself');
  for (const [a, b] of [['USA', 'CHN'], ['EST', 'RUS'], ['PRK', 'KOR']]) {
    for (const d of DISCIPLINES) {
      const v = cov(a, b, d);
      ok(v >= 0 && v <= 1, `${a} on ${b} ${d} is a share (${v})`);
    }
  }

  // Money buys a view of an OPEN society...
  ok(cov('USA', 'MEX', 'SIGINT') > cov('MEX', 'USA', 'SIGINT'), 'the bigger service hears more');
  // ...and does not buy one of a closed society. The case the permeability
  // factor exists for: the largest service on earth against the hardest target.
  ok(cov('USA', 'PRK', 'HUMINT') < cov('USA', 'MEX', 'HUMINT') / 2, 'money does not walk an agent into Pyongyang');
  // Distance thins a network; a neighbour is easier to penetrate.
  ok(cov('RUS', 'UKR', 'HUMINT') > cov('RUS', 'AUS', 'HUMINT'), 'agents are easier to run next door');
  // Cutting ties closes the station.
  const cut: Ties = { closed: () => true, treatyAllies: () => [] };
  ok(coverage('RUS', 'UKR', 'HUMINT', 0, cut) < cov('RUS', 'UKR', 'HUMINT'), 'no embassy, fewer agents');
  // Satellites are a fact about a state, not its budget.
  ok(cov('ISR', 'IRN', 'GEOINT') > cov('SAU', 'IRN', 'GEOINT'), 'a state with its own satellites sees more from orbit');
  // Allies share: a small NATO member sees Russia through its partners.
  ok(cov('EST', 'RUS', 'GEOINT') > ownCoverage('EST', 'RUS', 'GEOINT', 0, t), 'an ally shares what it sees');

  // SWI: a superpower does not surprise a peer; it can surprise a minnow.
  ok(warningOf('CHN', 'USA', 0, t) > warningOf('CUB', 'USA', 0, t), 'a peer sees an attack coming, a minnow may not');
  const w = warningOf('UKR', 'RUS', 0, t);
  ok(w >= 0 && w <= 1, `the warning index is a share (${w})`);
  return true;
}
