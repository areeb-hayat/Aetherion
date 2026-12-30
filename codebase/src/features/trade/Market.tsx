/** The Market tab: every good at the left with what a turn does to ours and what it costs today; the picked one at the right: its price over the year, who has too much of it, who needs it, and what we have standing (docs/SPEC_DOMINATION.md 12.6). */
import { amountNumber, amountOf, priceOfOne } from '@/lib/amount';
import { STOCKS } from '@/config/stockpiles';
import { isFull, netOf } from '@/store/barFacts';
import { openGood } from '@/store/askOrder';
import type { StockId } from '@/config/stockpiles';
import { amountGoods } from '@/lib/amount';
import { marketView, needing, posts, sellersOf, stockView } from '@/store/stockpiles';
import { openTable } from '@/store/meeting';
import { Bar } from '@/ui/Bar';
import { Country } from '@/ui/Country';
import { Button } from '@/ui/kit';
import { Painted } from '@/ui/icons/Painted';
import { nameOf, useTrade, useTradeTick } from './common';
import { Running } from './Good';
import { PriceLine } from './PriceLine';

export function Market({ me }: { me: string }) {
  useTradeTick(); const look = useTrade((s) => s.look), list = stockView(me).filter((r) => r.cap > 0), at = list.find((r) => r.id === look)?.id ?? list[0]?.id;
  const market = marketView(me), waiting = new Set(posts().filter((p) => p.bids?.length).map((p) => p.res));
  return (
    <div className="grid gap-6 p-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"><div className="flex min-w-0 flex-col">
      <p className="px-2 pb-2 text-th-row text-th-muted">We buy only what we sign for. Pick a good to see its market.</p>
      <div className="flex items-center gap-2 border-b border-th-ink px-2 pb-1 text-th-micro font-semibold text-th-muted"><span className="flex-1">Good</span><span className="w-28 text-right">Price now</span><span className="w-28 text-right">In store</span><span className="w-20 text-right">A turn</span></div>
      {list.map((r) => {
        const m = market.find((x) => x.id === r.id)!, net = netOf(r), still = Math.abs(net) < 0.005 * Math.max(r.used, 1), pct = Math.round(Math.abs(m.change) * 100);
        return (
          <button key={r.id} type="button" data-good={r.id} data-noorder aria-pressed={at === r.id} title={m.says} onClick={() => useTrade.setState({ look: r.id })} className={`flex min-h-11 w-full items-center gap-2 border-b border-th-hair px-2 text-left text-th-row last:border-b-0 hover:bg-th-header ${at === r.id ? 'bg-th-header' : 'bg-transparent'}`}>
            <Painted name={r.id} size={24} />
            <span className="min-w-0 flex-1 leading-tight"><b className="block">{STOCKS[r.id].label}</b>{waiting.has(r.id) ? <span className="text-th-label font-semibold text-th-good">Buyers have answered</span> : r.short ? <span className="text-th-label text-th-war">Short: {Math.round(r.fill * 100)}% of the need is met</span> : r.bought > 0 && r.mined < r.used ? <span className="text-th-label text-th-muted">{Math.round((100 * Math.min(r.bought, r.used)) / Math.max(1e-9, r.used))}% of it from abroad</span> : null}</span>
            <span className="w-28 text-right leading-tight tabular-nums">{m.price === null ? 'None on sale' : priceOfOne(r.id, m.price)}{pct > 0 && <span className="block text-th-label text-th-muted">{m.change > 0 ? 'up' : 'down'} {pct}%</span>}</span>
            <span className="w-28 whitespace-nowrap text-right tabular-nums">{amountOf(r.id, r.stock)}</span>
            <b className={`w-20 text-right tabular-nums ${still ? 'text-th-muted' : net < 0 ? 'text-th-war' : 'text-th-good'}`}>{still ? '0' : net > 0 && isFull(r) ? 'full' : `${net < 0 ? '−' : '+'}${amountNumber(r.id, Math.abs(net))}`}</b>
          </button>
        );
      })}
    </div>{at && <Good key={at} id={at} answered={waiting.has(at)} says={market.find((x) => x.id === at)!.says} />}</div>
  );
}

function Good({ id, says, answered }: { id: StockId; says: string; answered: boolean }) {
  const have = sellersOf(id).sort((a, b) => Number(b.ok) - Number(a.ok) || b.turn - a.turn || b.once - a.once).slice(0, 6), need = needing(id), top = Math.max(1, ...have.map((s) => s.turn || s.once)), most = Math.max(1, ...need.map((n) => n.units)), good = STOCKS[id].label.toLowerCase();
  return (
    <section data-testid="good-market" className="flex min-w-0 flex-col gap-4">
      <header className="flex items-center gap-2"><Painted name={id} size={32} /><h2 className="flex-1 text-th-title font-semibold">{STOCKS[id].label}</h2>
        <Button kind="primary" onClick={() => openGood(id, 'buy')}>Buy</Button><Button kind={answered ? 'primary' : 'secondary'} onClick={() => openGood(id, 'sell')}>{answered ? 'Buyers have answered' : 'Sell'}</Button></header>
      <PriceLine id={id} />
      <p className="text-th-row">{says}</p>
      <Running id={id} way="buy" /><Running id={id} way="sell" />
      <div className="grid gap-6 sm:grid-cols-2">
        <div data-testid="have"><h3 className="border-b border-th-ink pb-1 text-th-row font-semibold">Has too much</h3>
          {have.map((s) => <Side key={s.seller} n={s.seller} text={s.turn >= 1 ? `${amountNumber(id, s.turn)} a turn` : `${amountNumber(id, s.once)} once`} share={(s.turn || s.once) / top} why={s.ok ? undefined : s.reason} go={() => openGood(id, 'buy')} />)}
          {!have.length && <p className="py-2 text-th-row text-th-muted">Nobody has {good} to spare.</p>}</div>
        <div data-testid="need"><h3 className="border-b border-th-ink pb-1 text-th-row font-semibold">Needs it</h3>
          {need.map((s) => <Side key={s.nation} n={s.nation} text={`${amountNumber(id, s.units)} a turn`} share={s.units / most} go={() => openTable(s.nation, { partner: s.nation, turns: 26, give: [{ kind: 'goods', res: id, units: Math.max(1, Math.floor(s.units / 10)), each: true }], get: [] })} title={`Offer them ${amountGoods(id, Math.max(1, Math.floor(s.units / 10)))} a turn`} />)}
          {!need.length && <p className="py-2 text-th-row text-th-muted">Nobody is short of {good}.</p>}</div>
      </div>
    </section>
  );
}
const Side = ({ n, text, share, why, go, title }: { n: string; text: string; share: number; why?: string; go: () => void; title?: string }) => (
  <button type="button" data-noorder data-side={n} title={why ?? title ?? 'Buy it'} onClick={go} className={`flex min-h-11 w-full items-center gap-2 border-b border-th-hair bg-transparent px-1 text-left text-th-row last:border-b-0 hover:bg-th-header ${why ? 'opacity-60' : ''}`}>
    <span className="min-w-0 flex-1 leading-tight"><Country id={n}>{nameOf(n)}</Country>{why && <span className="block text-th-label text-th-muted">{why}</span>}</span>
    <span className="w-28 shrink-0 text-right tabular-nums">{text}<Bar value={share} color="var(--th-action)" height={5} /></span>
  </button>
);
