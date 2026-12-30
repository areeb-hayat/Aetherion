/** The price of a good over the last year, turn by turn: one line, its highest and lowest named, and the figure of any turn under the pointer. */
import { useState } from 'react';
import { priceOfOne } from '@/lib/amount';
import type { StockId } from '@/config/stockpiles';
import { priceCurve } from '@/store/stockpiles';

const W = 520, H = 120, P = 8;
export function PriceLine({ id }: { id: StockId }) {
  const all = priceCurve(id), [over, setOver] = useState<number | null>(null);
  if (all.length < 2) return <p className="text-th-row text-th-muted">The price is written down each turn. The line begins with the next one.</p>;
  const lo = Math.min(...all), hi = Math.max(...all), span = Math.max(hi - lo, hi * 0.04), mid = (hi + lo) / 2, x = (i: number) => P + (i / (all.length - 1)) * (W - 2 * P), y = (v: number) => H / 2 - ((v - mid) / span) * (H - 4 * P), at = over ?? all.length - 1, ago = all.length - 1 - at;
  return (
    <figure data-testid="price-line">
      <figcaption className="mb-1 flex items-baseline justify-between gap-2 text-th-label text-th-muted"><span>Price, {ago === 0 ? 'now' : `${ago} turn${ago === 1 ? '' : 's'} ago`}: <b className="text-th-row text-th-ink">{priceOfOne(id, all[at])}</b></span><span>{all.length < 52 ? `${all.length} turns` : 'A year'}: from {priceOfOne(id, lo)} to {priceOfOne(id, hi)}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full border-th border-th-line bg-th-panel" role="img" aria-label="The price over the last turns" onPointerLeave={() => setOver(null)} onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setOver(Math.max(0, Math.min(all.length - 1, Math.round((((e.clientX - b.left) / b.width) * W - P) / (W - 2 * P) * (all.length - 1))))); }}>
        <line x1={P} x2={W - P} y1={y(all[0])} y2={y(all[0])} stroke="var(--th-hair)" strokeWidth={1} strokeDasharray="4 4" />
        <path d={all.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} fill="none" stroke="var(--th-ink)" strokeWidth={2} strokeLinejoin="round" />
        {over !== null && <line x1={x(at)} x2={x(at)} y1={P} y2={H - P} stroke="var(--th-line)" strokeWidth={1} />}
        <circle cx={x(at)} cy={y(all[at])} r={5} fill="var(--th-action)" stroke="var(--th-ink)" strokeWidth={2} />
      </svg>
    </figure>
  );
}
