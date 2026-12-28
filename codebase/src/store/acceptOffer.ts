/** Saying yes to an offer. Weapons built to order need one of our factories first (features/market/OrderAsk asks which); everything else is signed at once. */
import { answerOffer, tellOffer, toBuild } from '@/store/dealDesk';
import type { DealOffer } from '@/store/dealState';
import { askFactory } from '@/store/marketOpen';

/** Null: we are asked for a factory, and the answer comes with it. */
export function acceptOffer(o: DealOffer): { ok: boolean; reason?: string } | null {
  const i = toBuild(o.deal); if (!i) return answerOffer(o.id, true);
  askFactory({ buyer: o.partner, design: i.design, count: i.count, price: i.price, sign: (site) => answerOffer(o.id, true, site), leave: () => tellOffer(o) });
  return null;
}
