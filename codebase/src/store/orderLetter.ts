/** WHAT AN ORDER FROM ANOTHER COUNTRY SAYS (docs/SPEC_CLEAR_PLAY.md 8b): what they want, what they pay and when, what it takes us, what is left over, and which factory would do it. */
import { DESIGNS, PLANTS, pieces, unitOf } from '@/config/armsDictionary';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { amountOf } from '@/lib/amount';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import type { DealItem } from '@/sim/deals';
import { orderSites, payTerms, worthOf } from '@/store/armsOrders';
import { nm } from '@/store/dealCase';
import type { ArmsOrder } from '@/store/dealState';
import { costOf, jobTurns, lineOf, plantView } from '@/store/plants';
import { playerActor } from '@/store/diplomacyStore';
import { doing, factoryName } from '@/store/factoryWords';

type Made = Extract<DealItem, { kind: 'made' }>;
/** "1 squadron of multirole fighters", "40 cruise missiles". */
export function wantWord(i: Pick<Made, 'design' | 'count'>): string {
  const u = unitOf(i.design), n = u ? i.count / u.size : 0;
  return u && u.size > 1 && Number.isInteger(n) ? `${n === 1 ? `a ${u.word}` : `${n} ${u.word}s`} of ${pieces(i.count, i.design)}` : pieces(i.count, i.design);
}
export interface OrderFacts { total: number; signed: number; pay: number; turns: number; cost: number; goods: string; over: number; says: string; /** The factory reckoned with. */ site?: string }
/** The books of an order, for the best factory of ours or the one that is picked. */
export function orderFacts(buyer: string, i: Made, at?: string): OrderFacts {
  const me = playerActor() ?? '', site = at ?? orderSites(i.design, i.count).find((x) => !x.why)?.id, l = site ? lineOf(site) : undefined, setup = l && l.design !== i.design ? PLANTS[DESIGNS[i.design].kind].tool.cost : 0;
  const total = i.price * i.count, t = payTerms(me, i.design, i.count, i.price, site), cost = (worthOf(i.design) - DESIGNS[i.design].cost + costOf(me, i.design)) * i.count + setup;
  const goods = (Object.entries(DESIGNS[i.design].needs) as [StockId, number][]).map(([r, n]) => `${amountOf(r, n * i.count)} of ${STOCKS[r].label.toLowerCase()}`).join(', ');
  const over = total - cost, now = site ? doing(site) : null, turns = site ? jobTurns(site, i.design, i.count) : t.turns;
  const says = [
    `${nm(buyer)} wants ${wantWord(i)}`,
    `They pay ${money(total)}: ${money(t.signed)} at signing, ${money(t.pay)} a turn.`,
    `It costs us about ${money(cost)} with its goods. ${over >= 0 ? `${money(over)} is left over.` : `We lose ${money(-over)}.`}`,
    site && now ? `${factoryName(site)} could do it in ${turnsText(turns)}. ${now.what ? `Its own work would wait: ${now.what}.` : 'It has no work now.'}` : 'No factory of ours is free for it now.',
  ].join('\n');
  return { total, signed: t.signed, pay: t.pay, turns, cost, goods, over, says, site };
}
/** What this factory does now, and what the order would do to that. */
/** How an order we build stands: what holds it up, and how late it will be if nothing changes. '' when all is well. */
export function holdsUp(o: ArmsOrder, h: number): string {
  const l = o.site ? lineOf(o.site) : null, v = o.site ? plantView(o.site) : null; if (!l?.job || !v) return '';
  const need = jobTurns(o.site!, o.design, Math.max(1, (l.order?.n ?? 0) - (l.order?.done ?? 0))), late = need - Math.ceil((o.due - h) / 168);
  const stop = v.rest === 'paused' || v.rest === 'hurt' || v.rest === 'siege' || v.rest === 'held' ? v.says.replace(/\.$/, '') : '';
  return [stop && `${stop}. Each turn it waits it ends a turn later.`, late > 0 ? `As things stand we shall be ${turnsText(late)} late.` : ''].filter(Boolean).join(' ');
}
export function siteSays(id: string, design: string, count: number): { now: string; then: string } {
  const d = doing(id), own = d.what ? `${d.word}: ${d.what}` : 'Idle', n = jobTurns(id, design, count), setup = lineOf(id).design === design ? 0 : PLANTS[DESIGNS[design].kind].tool.turns;
  return { now: own, then: `${d.what ? `It would pause for ${turnsText(n)}, then go on where it stopped` : `It would be busy for ${turnsText(n)}`}${setup ? `, ${setup} of them to set it up` : ''}.` };
}
