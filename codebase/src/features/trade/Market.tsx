/** The Market tab: every good with what a turn does to ours and what it costs today. A click opens its page, where it is bought and sold. */
import { amountNumber, amountOf, priceOfOne } from '@/lib/amount';
import { STOCKS } from '@/config/stockpiles';
import { isFull, netOf } from '@/store/barFacts';
import { openGood } from '@/store/askOrder';
import { marketView, posts, stockView } from '@/store/stockpiles';
import { Painted } from '@/ui/icons/Painted';

export function Market({ me }: { me: string }) {
  const market = marketView(me), waiting = new Set(posts().filter((p) => p.bids?.length).map((p) => p.res));
  return (
    <div className="flex flex-col p-2">
      <p className="px-2 pb-2 text-th-row text-th-muted">We buy only what we sign for. Pick a good to buy or sell it.</p>
      <div className="flex items-center gap-2 border-b border-th-ink px-2 pb-1 text-th-micro font-semibold text-th-muted"><span className="flex-1">Good</span><span className="w-28 text-right">Price now</span><span className="w-28 text-right">In store</span><span className="w-20 text-right">A turn</span></div>
      {stockView(me).filter((r) => r.cap > 0).map((r) => {
        const m = market.find((x) => x.id === r.id)!, net = netOf(r), still = Math.abs(net) < 0.005 * Math.max(r.used, 1), pct = Math.round(Math.abs(m.change) * 100);
        return (
          <button key={r.id} type="button" data-good={r.id} title={m.says} onClick={() => openGood(r.id, waiting.has(r.id) ? 'sell' : 'buy')} className="flex min-h-11 w-full items-center gap-2 border-b border-th-hair bg-transparent px-2 text-left text-th-row last:border-b-0 hover:bg-th-header">
            <Painted name={r.id} size={24} />
            <span className="min-w-0 flex-1 leading-tight"><b className="block">{STOCKS[r.id].label}</b>{waiting.has(r.id) ? <span className="text-th-label font-semibold text-th-good">Buyers have answered</span> : r.short ? <span className="text-th-label text-th-war">Short: {Math.round(r.fill * 100)}% of the need is met</span> : r.bought > 0 && r.mined < r.used ? <span className="text-th-label text-th-muted">{Math.round((100 * Math.min(r.bought, r.used)) / Math.max(1e-9, r.used))}% of it from abroad</span> : null}</span>
            <span className="w-28 text-right leading-tight tabular-nums">{m.price === null ? 'None on sale' : priceOfOne(r.id, m.price)}{pct > 0 && <span className="block text-th-label text-th-muted">{m.change > 0 ? 'up' : 'down'} {pct}%</span>}</span>
            <span className="w-28 whitespace-nowrap text-right tabular-nums">{amountOf(r.id, r.stock)}</span>
            <b className={`w-20 text-right tabular-nums ${still ? 'text-th-muted' : net < 0 ? 'text-th-war' : 'text-th-good'}`}>{still ? '0' : net > 0 && isFull(r) ? 'full' : `${net < 0 ? '−' : '+'}${amountNumber(r.id, Math.abs(net))}`}</b>
          </button>
        );
      })}
    </div>
  );
}
