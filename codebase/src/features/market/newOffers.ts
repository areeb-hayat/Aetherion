/** Who would build a design for us, at the price each would sign at, or why it would not: asked of the deal desk once a turn. */
import { useMemo } from 'react';
import { TURN_H, nm } from '@/store/dealCase';
import { armsSellers, lotOf } from '@/store/armsOrders';
import { namePrice, quoteDeal } from '@/store/dealDesk';
import { useDeals } from '@/store/dealState';
import { useSimStore } from '@/store/simStore';

const near = (why: string | null) => { const m = /(-?\d+) of the (\d+)/.exec(why ?? ''); return m ? Number(m[1]) / Number(m[2]) : -9; }; // 49 of the 50 it takes comes before 6 of 50
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export function useNewOffers(design: string, lots: number) {
  const turn = useSimStore((x) => Math.floor(x.gameHours / TURN_H)), arms = useDeals((s) => s.arms), count = lotOf(design) * lots;
  const rows = useMemo(() => {
    void turn; void arms;
    return armsSellers(design).map((x) => {
      const ask = { partner: x.seller, turns: 1, give: [], get: [{ kind: 'made' as const, design, count, price: x.price }] }, deal = x.why ? null : namePrice(ask), r = deal?.get[0];
      // the desk's own reason, without the name the row already carries
      const why = deal ? null : cap((x.why ?? quoteDeal(ask).says).split(': it ').pop()!.replace(new RegExp(`^${nm(x.seller)} `), ''));
      return { ...x, why, deal, price: r?.kind === 'made' ? r.price : x.price };
    }).sort((a, b) => Number(!a.deal) - Number(!b.deal) || (a.deal ? a.price - b.price : near(b.why) - near(a.why)));
  }, [design, count, turn, arms]);
  return { rows, count };
}
