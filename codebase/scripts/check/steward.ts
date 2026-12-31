/** A player who minds the shop, for the checks that play a country for years: nothing is bought by itself any more (docs/SPEC_CLEAR_PLAY.md 5), so somebody has to renew what ends
 *  and sign for what is missing. Once a turn, as a person would: only what is really running down, from the cheapest who will sell. */
import { netOf } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { buyATurn, deals, renewDeal, sellersOf, stockView } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';

let turn = -1;
/** A new game: the last visit belongs to the game before. */
export const newShop = (): void => { turn = -1; };
export function mindTheShop(): void {
  const me = playerActor(), t = Math.floor(useSimStore.getState().gameHours / 168); if (!me || t === turn) return; turn = t;
  for (const d of deals()) if (d.turnsLeft <= 3 && d.get.bag) renewDeal(d.id);
  if (useSimStore.getState().treasury <= 0) return;
  for (const r of stockView(me)) {
    let lack = -netOf(r); if (r.used <= 0 || lack <= 0.01 * r.used || r.stock / lack > 12) continue;
    for (const s of sellersOf(r.id)) { if (lack < 1) break; if (!s.ok || s.turn < 1) continue; const n = Math.min(s.turn, lack); if (buyATurn(r.id, s.seller, n, 26).ok) lack -= n; }
  }
}
