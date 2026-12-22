/** The second row of the top bar: what we hold of each resource, how full the store is and what a turn adds or takes. Hover for the sum; a click opens trade. */
import { BAR_STOCKS, STOCKS } from '@/config/stockpiles';
import { stockView, useStockpiles, type StockRow } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { Tooltip } from '@/ui/kit';
import { compact } from '@/lib/format';
import { openTrade } from '@/features/state/TradePanel';
import { ResourceIcon } from './ResourceIcon';

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : '±'}${compact(Math.abs(v))}`;
/** Rounded first, so a tiny loss does not read "-0" in red. */
const netOf = (r: StockRow) => Math.round(r.made - r.used - r.sold);
const tone = (v: number) => (v < 0 ? 'text-th-war' : v > 0 ? 'text-th-good' : 'text-th-muted');

/** The hover card: the store and its limit, then the turn as a sum. */
function Sum({ r }: { r: StockRow }) {
  const net = netOf(r);
  const lines: [string, number][] = [
    ['Our own output', r.mined],
    ['Bought', r.bought],
    ['From trade deals', r.dealt],
    ['Used', -r.used],
    ['Sold', -r.sold],
  ];
  return (
    <span className="block w-52">
      <b className="flex items-center gap-1"><ResourceIcon id={r.id} size={16} />{STOCKS[r.id].label}</b>
      <span className="block text-th-muted">{STOCKS[r.id].use}</span>
      <span className="mt-1 flex justify-between border-t-th border-th-ink pt-1"><span>Stored</span><span className="font-mono tabular-nums">{compact(r.stock)} of {compact(r.cap)}</span></span>
      {lines.filter(([, v]) => Math.round(v) !== 0).map(([label, v]) => (
        <span key={label} className="flex justify-between"><span className="text-th-muted">{label}</span><span className="font-mono tabular-nums">{signed(Math.round(v))}</span></span>
      ))}
      <span className="flex justify-between border-t-th border-th-ink font-semibold"><span>Each turn</span><span className={`font-mono tabular-nums ${tone(net)}`}>{signed(net)}</span></span>
      {r.turnsLeft !== null && <span className="block text-th-war">Runs out in {r.turnsLeft} turns.</span>}
      {net > 0 && r.stock >= r.cap - 0.5 && <span className="block text-th-muted">The store is full: what comes in on top is lost.</span>}
      <span className="block text-th-muted">Click to trade.</span>
    </span>
  );
}

export function ResourceRow() {
  const me = useSessionStore((s) => s.playerNation);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  useStockpiles((s) => s.rev);
  if (!me) return null;
  return (
    <div className="flex items-center justify-center gap-2 border-t-th border-th-ink px-2 py-0.5" data-testid="resource-row">
      {stockView(me).filter((r) => BAR_STOCKS.includes(r.id)).map((r) => {
        const net = netOf(r);
        const full = r.cap > 0 ? Math.max(0, Math.min(1, r.stock / r.cap)) : 0;
        return (
          <Tooltip key={r.id} tip={<Sum r={r} />}>
            <button onClick={() => openTrade(r.id)} aria-label={`${STOCKS[r.id].label}: ${compact(r.stock)} of ${compact(r.cap)}, ${signed(net)} a turn`} className={`flex min-h-8 items-center gap-1 px-1 hover:bg-th-header ${r.short ? 'text-th-war' : ''}`}>
              <ResourceIcon id={r.id} size={22} />
              <span className="flex flex-col items-start leading-none">
                <span className="text-th-micro uppercase tracking-wide text-th-muted">{STOCKS[r.id].label}</span>
                <span className="flex items-baseline gap-1">
                  <span className="font-mono text-th-row font-semibold tabular-nums">{compact(r.stock)}</span>
                  <span className={`font-mono text-th-micro tabular-nums ${tone(net)}`}>{signed(net)}</span>
                </span>
                <span className="mt-0.5 block h-[3px] w-full bg-th-header" aria-hidden><span className={`block h-full ${r.short || r.turnsLeft !== null ? 'bg-th-war' : 'bg-th-ink'}`} style={{ width: `${full * 100}%` }} /></span>
              </span>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
