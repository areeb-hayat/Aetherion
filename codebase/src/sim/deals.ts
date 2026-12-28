/**
 * How a country weighs a deal (S7c, spec 21): pure arithmetic over numbers somebody else looked up (store/dealDesk). No store, no
 * clock, no chance: the same deal in the same world always gets the same answer. The numbers are config/dealsDictionary.
 */
import type { StockId } from '@/config/stockpiles';
import type { TreatyType } from '@/config/diplomacy';
import { ASK, GEN_TIER, LOAN, TIER, TOP_TECH, type Tier } from '@/config/dealsDictionary';

export type Pledged = 'stock' | 'stakes';
export type DealItem =
  /** `each`: every turn, for `turns` turns (left out: as long as the deal). */
  | { kind: 'money'; amount: number; each?: true; turns?: number }
  | { kind: 'goods'; res: StockId; units: number; each?: true; turns?: number }
  | { kind: 'loan'; amount: number; rate: number; turns: number; pledge?: Pledged }
  | { kind: 'forgive'; loan: string }
  | { kind: 'units'; code: string; count: number }
  /** One thing on the arms market, theirs or ours (store/usedMarket). */
  | { kind: 'lot'; id: string }
  /** Weapons built to order (A4): so many of a design, at a price for each, a third paid at signing and the rest by the turn. */
  | { kind: 'made'; design: string; count: number; price: number }
  | { kind: 'tech'; tech: string }
  | { kind: 'design'; code: string }
  | { kind: 'joint'; tech: string }
  | { kind: 'treaty'; treaty: TreatyType }
  /** A lease on their land: where, the rent in dollars a year, and for how many turns. `renew`: more time for one we have. */
  | { kind: 'base'; base: 'AIR' | 'NAVAL' | 'GARRISON'; size: 1 | 2 | 3; province?: number; zone?: number; rent?: number; turns?: number; renew?: true }
  /** Power over the border: gigawatts, dollars a turn for all of it, and turns (docs/SPEC_CLEAR_PLAY.md 4). */
  | { kind: 'power'; gw: number; pay: number; turns: number }
  | { kind: 'vote'; resolution: string; vote: 'YES' | 'NO' }
  | { kind: 'stand'; against: string }
  /** The giver drops its duty on the other's goods and promises none for a while (S8). */
  | { kind: 'duty' }
  /** The giver ends its sanctions, its ban on arms and technology sales, or opens the border it closed (S8). */
  | { kind: 'lift'; what: 'sanctions' | 'controls' | 'border' }
  /** An agent of the other's whom the giver caught and holds (docs/SPEC_CLEAR_PLAY.md 9d). */
  | { kind: 'agent' };
export type ItemKind = DealItem['kind'];
/** `give`: what we hand over. `get`: what they do. `turns`: how long the parts marked `each` run (1: once). */
export interface Deal { partner: string; give: DealItem[]; get: DealItem[]; turns: number }

/** The turns one line of a deal runs. */
export const runOf = (i: DealItem, d: Pick<Deal, 'turns'>): number => ((i.kind === 'money' || i.kind === 'goods') && i.each ? Math.max(1, i.turns ?? d.turns) : 1);

/* ---- how close ---------------------------------------------------------------------------------------------------------- */

export interface Standing { regard: number; trust: number; fear: number; bloc: boolean; sworn: boolean; /** At war, cut off, or embargoed: the reason. */ hostile: string | null }
export interface Closeness { tier: Tier; /** Regard with ties and fear counted in. */ regard: number; trust: number }
export function closeness(s: Standing): Closeness {
  const fear = Math.min(TIER.fear.most, Math.max(0, s.fear - TIER.fear.from) * TIER.fear.per);
  const regard = s.regard + (s.bloc ? TIER.bloc : 0) + (s.sworn ? TIER.sworn : 0) + fear;
  let tier: Tier = 0;
  if (!s.hostile) for (const t of [1, 2, 3, 4] as const) if (regard >= TIER.regard[t] && s.trust >= TIER.trust[t]) tier = t;
  return { tier, regard, trust: s.trust };
}
/** Why this tier is not reached, in words, or null. */
export function tierGap(need: Tier, c: Closeness, hostile: string | null = null): string | null {
  if (hostile) return hostile;
  if (c.tier >= need) return null;
  const by = c.regard < TIER.regard[need] ? `their regard for us is ${Math.floor(c.regard)} of the ${TIER.regard[need]} it takes` : `they trust us ${Math.floor(c.trust)} of the ${TIER.trust[need]} it takes`;
  return `${TIER.wants[need]}: ${by}`;
}
export const genTier = (gen: number): Tier => GEN_TIER.find(([g]) => gen <= g)![1];
export const techTier = (t: { cost: number; year: number }): Tier => (t.cost >= TOP_TECH.cost || t.year >= TOP_TECH.year ? 4 : 3);

/* ---- what they ask on top ------------------------------------------------------------------------------------------------ */

/** The person at the head, 0 to 1 each. */
export interface Leader { corruption: number; ambition: number; loyalty: number }
export interface Asking {
  /** The old premium for this regard (config/stockMarket premium), and the tier the deal needs. */
  premium: number; close: Closeness; need: Tier;
  leader: Leader; turns: number; /** Reach between the two, and whether the deal binds them to stand by us. */ far: number; binds: boolean;
  creed: 'kin' | 'foe' | 'neither';
  rival: boolean; sanctioned: boolean; sameEnemy: boolean; theirWar: boolean; /** They lean on us, we on them: 0 to 1 each. */ leanOnUs: number; leanOnThem: number; friendObjects: string | null;
  /** -1 to 1. */ mood: number;
}
export interface Part { id: 'closeness' | 'leader' | 'position' | 'mood'; add: number; says: string }
export interface Ask { total: number; parts: Part[] }
const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;
export function askOf(a: Asking): Ask {
  const margin = Math.min(a.close.regard - TIER.regard[a.need], a.close.trust - TIER.trust[a.need]);
  const thin = ASK.thin * Math.max(0, 1 - margin / ASK.over);
  const near = thin > 0 ? Math.max(a.premium, thin) : a.premium;
  const L = a.leader, why: string[] = [];
  let lead = 0;
  if (L.corruption > 0.5) { lead += ASK.greed * (L.corruption - 0.5); if (L.corruption > 0.6) why.push('their leader is greedy'); }
  else if (a.close.tier >= 3 && L.corruption < 0.35) { lead -= ASK.kind; why.push('their leader is generous to friends'); }
  if (L.ambition < 0.4 && (a.turns > ASK.longTurns || (a.binds && a.far > ASK.far))) { lead += ASK.caution; why.push(a.turns > ASK.longTurns ? 'their leader is wary of a long commitment' : 'their leader is wary of a distant ally'); }
  if (L.loyalty > ASK.creed.believer && a.creed !== 'neither') { lead += ASK.creed[a.creed]; why.push(a.creed === 'kin' ? 'they believe in the kind of rule we have' : 'they dislike the kind of rule we have'); }
  let fit = 0;
  const fitWhy: string[] = [];
  const put = (on: boolean | number, add: number, says: string) => { if (on) { fit += add; fitWhy.push(says); } };
  put(a.rival, ASK.rival, 'we are a rival of theirs');
  put(a.sanctioned, ASK.sanctioned, 'there are sanctions between us');
  put(a.sameEnemy, ASK.sameEnemy, 'we fight the same enemy');
  put(a.theirWar, ASK.theirWar, 'they are at war and need what they have');
  put(!!a.friendObjects, ASK.friendObjects, `${a.friendObjects} would not like it`);
  put(a.leanOnUs > 0.1, -ASK.leverage * Math.min(1, a.leanOnUs), 'they depend on us');
  put(a.leanOnThem > 0.1, ASK.leverage * Math.min(1, a.leanOnThem), 'we depend on them');
  const mood = a.mood * ASK.mood;
  const parts: Part[] = [
    { id: 'closeness', add: near, says: near > 0.005 ? `${TIER.names[a.close.tier]}: they ask ${pct(near)} more` : near < -0.005 ? `${TIER.names[a.close.tier]}: they ask ${pct(near)} less` : `${TIER.names[a.close.tier]}: they ask an even trade` },
    { id: 'leader', add: lead, says: why.length ? cap(why.join(', and ')) : 'Their leader is easy to deal with' },
    { id: 'position', add: fit, says: fitWhy.length ? cap(fitWhy.join(', and ')) : 'Nothing about our position troubles them' },
    { id: 'mood', add: mood, says: mood > 0.01 ? 'They are in a hard mood this season' : mood < -0.01 ? 'They are in a good mood this season' : 'Their mood is even' },
  ];
  return { total: Math.max(ASK.least, Math.min(ASK.most, near + lead + fit + mood)), parts };
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/* ---- the scales ------------------------------------------------------------------------------------------------------------ */

/** One thing in the deal as they see it: dollars better off (above 0) or worse off (below). */
export interface Line { worth: number }
export interface Weighed { gains: number; losses: number; /** Gains for every 100 of what they give. */ score: number; threshold: number; ok: boolean; /** Dollars, in their eyes, still missing. */ gap: number }
export function weigh(lines: readonly Line[], ask: number): Weighed {
  let gains = 0, losses = 0;
  for (const l of lines) if (l.worth >= 0) gains += l.worth; else losses -= l.worth;
  const want = losses * (1 + Math.max(ASK.least, ask)), gap = Math.max(0, want - gains);
  // a dollar in a million is rounding, not a refusal
  const ok = Number.isFinite(want) && gap <= Math.max(1, want * 1e-6);
  return { gains, losses, score: losses > 0 ? Math.round((gains / losses) * 100) : 100, threshold: losses > 0 ? Math.round((1 + ask) * 100) : 100, ok, gap: ok ? 0 : gap };
}

/* ---- loans ------------------------------------------------------------------------------------------------------------------- */

/** Years the average dollar of a loan is out for, paid back in equal parts. */
export const loanLife = (turns: number, turnsAYear: number): number => (turns + 1) / 2 / turnsAYear;
/** What a lender asks a year: the borrower's market rate, more for war and a shaky state, less for a friend and a pledge; never less than the lender's own. */
export function rateFor(x: { market: number; own: number; regard: number; war: boolean; standing: number; pledge: boolean; ask: number }): number {
  let r = x.market + (x.war ? LOAN.war : 0) + (x.standing < LOAN.shaky.below ? LOAN.shaky.add : 0) - Math.max(0, Math.min(1, x.regard / 100)) * LOAN.friend;
  if (x.pledge && r > LOAN.safe) r = LOAN.safe + (r - LOAN.safe) * (1 - LOAN.pledge);
  return Math.max(LOAN.least, x.own, r) * (1 + Math.max(0, x.ask));
}
/** The chance in a year that a borrower paying this market rate stops paying: what makes lending to it worth no more than lending safely. */
export const stopChance = (market: number): number => Math.max(0, Math.min(0.5, (market - LOAN.safe) / LOAN.lost));
/** What a turn's payment is: an equal part of the loan and the interest on what is still owed. */
export const loanPayment = (principal: number, owed: number, rate: number, turns: number, turnsAYear: number): { part: number; interest: number } =>
  ({ part: Math.min(owed, principal / turns), interest: (owed * rate) / turnsAYear });
