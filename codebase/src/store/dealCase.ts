/** Everything a deal with one country is weighed against, looked up once (S7c). Reads only: the scales are sim/deals. */
import { NEED, LOAN, ASK, type Tier } from '@/config/dealsDictionary';
import { DRILL_FRIENDS } from '@/config/combatDictionary';
import { trainedWith } from '@/store/training';
import { MARKET_RULES } from '@/config/stockMarket';
import { TURN_DAYS } from '@/config/stockpiles';
import { YEAR_HOURS } from '@/config/economy';
import { bindsToFight } from '@/config/diplomacy';
import { askOf, closeness, rateFor, type Ask, type Closeness, type Leader } from '@/sim/deals';
import { premiumFor } from '@/sim/stockMarket';
import { governmentFor } from '@/sim/economy';
import { familyOf, cachedLegitimacy } from '@/sim/regime';
import { inDefencePact, isRival, pactPartnersOf, pairKey, sharesAnyBloc } from '@/sim/diplomacy';
import { fearOf } from '@/sim/fearChannel';
import { reachBetween, sideOf } from '@/sim/war';
import { nationLedger } from '@/sim/nationLedger';
import { isSovereign } from '@/sim/sovereignty';
import { unit } from '@/sim/people';
import { aiMoney } from '@/store/aiTreasury';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { trustOf } from '@/store/reputation';
import { holderOf } from '@/store/peopleStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { uraniumFriend } from '@/sim/stockChannel';
import { tradeFacts, type TradeFacts } from '@/store/stockTrade';
import { NUCLEAR } from '@/config/nuclear';
import { dealsNow } from '@/store/dealState';
import { TRADE_CATEGORIES, suppliersOf } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';

export const TURN_H = TURN_DAYS * 24;
export const TURNS_A_YEAR = YEAR_HOURS / TURN_H;
export const nm = (id: string): string => useWorldStore.getState().nations.get(id)?.name ?? id;
const D = () => useDiplomacyStore.getState();
export const hours = (): number => useSimStore.getState().gameHours;
export const me = (): string => playerActor() ?? '';
export const sworn = (a: string, b: string): boolean => inDefencePact(a, b) || bindsToFight(D().treaties[pairKey(a, b)] ?? []);
export const warsOf = (n: string) => Object.values(D().wars).filter((w) => sideOf(w, n));
export const atWar = (n: string): boolean => warsOf(n).length > 0;
/** Who `n` is fighting. */
export const foesOf = (n: string): string[] => warsOf(n).flatMap((w) => (sideOf(w, n) === 'attacker' ? [w.defender, ...w.defenderAllies] : [w.attacker, ...w.attackerAllies]));

export interface Case {
  me: string; them: string; facts: TradeFacts; close: Closeness; /** The same for arms: armies that have trained together trust each other with more (S9). How well they have, 0 to 1. */ arms: Closeness; trained: number; hostile: string | null;
  leader: Leader; /** A year of their state income, and what is in their treasury. */ income: number; reserves: number; /** What a dollar is worth to them. */ cash: number;
  theirWar: boolean; ourWar: boolean; regard: number; /** Dollars for one point of their goodwill. */ point: number;
  /** The rate they borrow at, and the rate we do. */ market: number; ours: number;
  ask: (need: Tier, turns: number, binds: boolean) => Ask;
}
export const marketRate = (n: string): number => (n === me() ? useEconomyStore.getState().ledger?.interestRate : undefined) ?? nationLedger(n)?.interestRate ?? LOAN.safe;

/** The most `a` leans on `b` for any one kind of goods: the share of all it uses (S8). */
export const leanOf = (a: string, b: string): number => { const v = tradeView(); return Math.max(0, ...TRADE_CATEGORIES.map((c) => suppliersOf(a, c, v).find((s) => s.id === b)?.share ?? 0)); };

/** How close we are to a country (the country card reads this too). */
export function closeTo(them: string): { close: Closeness; arms: Closeness; trained: number; hostile: string | null } {
  const us = me(), hostile = tradeFacts(them)?.link.blocked ?? null;
  const s = { regard: D().opinionOf(them, us), trust: trustOf(them, us), fear: fearOf(them, us), bloc: sharesAnyBloc(us, them), sworn: sworn(us, them), hostile }, trained = trainedWith(us, them);
  const close = closeness(s);
  // it opens the door to a friend a little sooner; it makes no friend of a stranger
  return { hostile, trained, close, arms: trained > 0 && close.tier >= 1 ? closeness({ ...s, regard: s.regard + DRILL_FRIENDS.regard * trained, trust: s.trust + DRILL_FRIENDS.trust * trained }) : close };
}

uraniumFriend.is = (them) => closeTo(them).close.tier >= NUCLEAR.uraniumTier;

export function caseOf(them: string): Case | string {
  const us = me();
  if (!us || them === us || !useWorldStore.getState().nations.has(them) || !isSovereign(them)) return 'Pick another country';
  const facts = tradeFacts(them);
  if (!facts) return 'Trade is not possible';
  const { close, hostile, arms, trained } = closeTo(them), regard = D().opinionOf(them, us), head = holderOf(them, 'head'), s = head.stats;
  const income = facts.weekly * TURNS_A_YEAR, reserves = aiMoney(them), years = income > 0 ? reserves / income : 0;
  const kin = familyOf(governmentFor(them)), ourKind = familyOf(governmentFor(us));
  const foes = foesOf(us), theirFoes = foesOf(them), st = dealsNow();
  const owedToUs = st.lent.filter((l) => l.borrower === them).reduce((n, l) => n + l.owed, 0);
  const owedByUs = useEconomyStore.getState().finance.loans.filter((l) => l.lender === them).reduce((n, l) => n + l.outstanding, 0);
  const objects = pactPartnersOf(them).find((p) => p !== us && (foes.includes(p) || D().opinionOf(p, us) < MARKET_RULES.premium[MARKET_RULES.premium.length - 1].from)) ?? null;
  const mood = 2 * unit('mood', them, us, head.id, Math.floor(hours() / TURN_H / ASK.moodTurns)) - 1;
  const premium = premiumFor(regard, facts.link.bloc) ?? MARKET_RULES.premium[MARKET_RULES.premium.length - 1].add;
  return {
    me: us, them, facts, close, arms, trained, hostile, income, reserves, regard,
    leader: { corruption: s.corruption, ambition: s.ambition, loyalty: s.loyalty },
    cash: years < NEED.cash.poor ? NEED.cash.poorWorth : years > NEED.cash.rich ? NEED.cash.richWorth : 1,
    theirWar: theirFoes.length > 0, ourWar: foes.length > 0, point: NEED.point * income,
    market: marketRate(them), ours: marketRate(us),
    ask: (need, turns, binds) => askOf({
      premium, close, need, leader: s, turns, far: facts.link.distance === 0 ? 0 : reachBetween(us, them), binds,
      creed: kin === ourKind ? 'kin' : (kin === 'ELECTORAL' && ourKind === 'CLOSED') || (kin === 'CLOSED' && ourKind === 'ELECTORAL') ? 'foe' : 'neither',
      rival: isRival(them, us), sanctioned: facts.link.sanctioned, sameEnemy: foes.some((f) => theirFoes.includes(f)), theirWar: theirFoes.length > 0,
      leanOnUs: Math.min(1, Math.max(facts.fromUs, leanOf(them, us)) + owedToUs / Math.max(1, income)), leanOnThem: Math.min(1, leanOf(us, them) + owedByUs / Math.max(1, useEconomyStore.getState().ledger?.revenue.total ?? Infinity)),
      friendObjects: objects ? nm(objects) : null, mood,
    }),
  };
}

/** What they ask a year to lend to us. */
export const theirRate = (c: Case, pledge: boolean, ask: number): number =>
  rateFor({ market: c.ours, own: c.market, regard: c.regard, war: c.ourWar, standing: cachedLegitimacy(c.me), pledge, ask });
/** The most they would pay a year to borrow from us: what the market asks of them, a little more with an empty treasury. */
export const theirMost = (c: Case, ask: number): number => (c.market + (c.cash > 1 ? LOAN.shaky.add : 0)) / (1 + Math.max(0, ask));
