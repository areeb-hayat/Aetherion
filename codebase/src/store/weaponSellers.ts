/** Who would sell us a weapon, teach us how it is made, or let us build it (docs/SPEC_WORKFLOWS.md 2): the price each would sign at today, or why not and how near they are to a yes.
 *  Every answer is the deal desk's own (store/dealDesk): nothing is promised here that it would not sign. */
import { DESIGNS } from '@/config/armsDictionary';
import { ITEM_TIER, TECH, TIER, type Tier } from '@/config/dealsDictionary';
import { modelByCode } from '@/config/models';
import { TECHS } from '@/config/research';
import { isSovereign } from '@/sim/sovereignty';
import { techTier, type Deal, type DealItem } from '@/sim/deals';
import { armsSellers, designTier, lotOf, turnsToFill } from '@/store/armsOrders';
import { caseOf, closeTo, me, nm } from '@/store/dealCase';
import { dealWords, namePrice, quoteDeal } from '@/store/dealDesk';
import { fillOf } from '@/store/dealItems';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { knows } from '@/store/research';
import { useWorldStore } from '@/store/worldStore';

export interface Seller {
  id: string;
  /** What we would sign, ready to send; null: they will not. */ deal: Deal | null;
  /** What we would ask them for, to open the talks with. */ ask: Deal;
  /** Dollars for one (a weapon) or for all of it (knowledge). */ price: number;
  /** Turns to the first. */ turns: number;
  /** The deal in words: what we get. */ words: string;
  why: string | null;
  /** How far they are from the closeness it takes: null when that is not what stops them. */
  short: { have: number; need: number; of: 'regard' | 'trust' } | null;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The desk's reason without the name the row already carries: "it must be friendly with us first" is "Must be friendly with us first". */
const reason = (id: string, says: string): string => cap(says.split(': it ').pop()!.replace(new RegExp(`^${nm(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} `), ''));
function shortOf(id: string, need: Tier, arms: boolean): Seller['short'] {
  const c = closeTo(id), x = arms ? c.arms : c.close;
  if (c.hostile || x.tier >= need) return null;
  return x.regard < TIER.regard[need] ? { have: Math.floor(x.regard), need: TIER.regard[need], of: 'regard' } : { have: Math.floor(x.trust), need: TIER.trust[need], of: 'trust' };
}
/** Those who will, cheapest first; then those who will not, the nearest to a yes first. */
const nearest = (s: Seller): number => (s.short ? s.short.have / s.short.need : -9);
const order = (l: Seller[]): Seller[] => l.sort((a, b) => Number(!a.deal) - Number(!b.deal) || (a.deal ? a.price - b.price || a.turns - b.turns : nearest(b) - nearest(a)) || (a.id < b.id ? -1 : 1));

function row(id: string, item: DealItem, need: Tier, arms: boolean, turns: number, price: number, no: string | null): Seller {
  const ask: Deal = { partner: id, turns: 1, give: [], get: [item] }, deal = no ? null : namePrice(ask);
  const got = deal?.get[0], paid = deal?.give.find((g) => g.kind === 'money');
  return { id, deal, ask, turns, price: got?.kind === 'made' ? got.price : paid?.kind === 'money' ? paid.amount : price, words: deal ? dealWords(deal).get : '', why: deal ? null : reason(id, no ?? quoteDeal(ask).says), short: deal ? null : shortOf(id, need, arms) };
}

const free = (): string[] => { const us = me(); return [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && isSovereign(n)); };
const D = () => useDiplomacyStore.getState();

/** Everybody who can hand over this weapon, new from a factory, or, where no factory makes it, whole units. */
export function sellersOf(design: string, lots = 1): Seller[] {
  if (DESIGNS[design]) {
    const count = lotOf(design) * lots, need = designTier(design);
    return order(armsSellers(design).map((x) => row(x.seller, { kind: 'made', design, count, price: x.price }, need, true, lots === 1 ? x.turns : turnsToFill(x.seller, design, count), x.price, x.why)));
  }
  const x = modelByCode.get(design);
  if (!x) return [];
  // whole units are asked of the countries that think best of us: nobody else would part with one
  return order(free().sort((a, b) => D().opinionOf(b, me()) - D().opinionOf(a, me())).slice(0, 24).flatMap((id) => {
    const c = caseOf(id);
    if (typeof c === 'string') return [];
    const f = fillOf(design, lots, c);
    return [row(id, { kind: 'units', code: design, count: lots }, designTier(design), true, f.first, f.each, null)];
  }).filter((r) => r.deal || r.short));
}
/** Everybody who knows how, and would teach us for a price. */
export function teachersOf(tech: string): Seller[] {
  const t = TECHS.find((x) => x.id === tech);
  if (!t) return [];
  return order(free().filter((n) => knows(n, tech)).map((id) => row(id, { kind: 'tech', tech }, techTier(t), false, 0, 0, null)));
}
/** Who would give us the right to build a design of theirs in our own factory: whoever will first, then the nearest to a yes. Only those who make it and like us somewhat are asked. */
export function licencesFor(design: string): Seller[] {
  const x = modelByCode.get(design); if (!x) return [];
  const makers = armsSellers(design).map((s) => s.seller).sort((a, b) => D().opinionOf(b, me()) - D().opinionOf(a, me()) || (a < b ? -1 : 1)).slice(0, 10);
  return order(makers.map((id) => row(id, { kind: 'design', code: design }, Math.max(ITEM_TIER.design, designTier(design)) as Tier, true, TECH.designTurns, 0, null)));
}
/** Who would pay us to teach them something we know, the best price first. */
export function pupilsOf(tech: string): { id: string; deal: Deal; price: number }[] {
  const out: { id: string; deal: Deal; price: number }[] = [];
  for (const id of free()) { if (knows(id, tech)) continue; const deal = namePrice({ partner: id, turns: 1, give: [{ kind: 'tech', tech }], get: [] }), paid = deal?.get.find((g) => g.kind === 'money'); if (deal && paid?.kind === 'money') out.push({ id, deal, price: paid.amount }); }
  return out.sort((a, b) => b.price - a.price || (a.id < b.id ? -1 : 1));
}
/** What a country of ours is short of here, as the player reads it: "They like us 22 of the 50 it takes". */
export const shortWords = (s: Seller): string | null => (s.short ? (s.short.of === 'regard' ? `They like us ${s.short.have} of the ${s.short.need} it takes` : `They trust us ${s.short.have} of the ${s.short.need} it takes`) : null);
/** What one lot is, for the button: 18 aircraft, one ship, 20 missiles. */
export const oneLot = (design: string): number => (DESIGNS[design] ? lotOf(design) : 1);
