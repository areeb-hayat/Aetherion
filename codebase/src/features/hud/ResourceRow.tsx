/** The second row of the top bar: what we hold of each resource and which way it is going. A click opens trade for it. */
import { STOCKS } from '@/config/stockpiles';
import { stockView } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { Icon } from '@/ui/icons';
import { Tooltip } from '@/ui/kit';
import { compact } from '@/lib/format';
import { openTrade } from '@/features/state/TradePanel';
import { STOCK_ICON } from './BagChips';

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${compact(Math.abs(v))}`;

export function ResourceRow() {
  const me = useSessionStore((s) => s.playerNation);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  if (!me) return null;
  return (
    <div className="flex items-center justify-center gap-1 border-t-th border-th-ink px-2 py-0.5" data-testid="resource-row">
      {stockView(me).map((r) => {
        const net = Math.round(r.made - r.used - r.sold); // rounded first, so a tiny loss does not read "-0" in red
        return (
        <Tooltip key={r.id} tip={`${STOCKS[r.id].label}: ${STOCKS[r.id].use}. Own output ${compact(r.mined)}${r.bought > 0 ? `, bought ${compact(r.bought)}` : ''}, used ${compact(r.used)} a turn.${r.turnsLeft !== null ? ` Runs out in ${r.turnsLeft} turns.` : ''} Click to trade.`}>
          <button onClick={() => openTrade(r.id)} className={`flex min-h-7 items-center gap-1 px-1 hover:bg-th-header ${r.short ? 'text-th-war' : ''}`}>
            <Icon name={STOCK_ICON[r.id]} size={15} />
            <span className="text-th-micro uppercase tracking-wide text-th-muted">{STOCKS[r.id].label}</span>
            <span className="font-mono text-th-row font-semibold tabular-nums">{compact(r.stock)}</span>
            <span className={`font-mono text-th-micro tabular-nums ${net < 0 ? 'text-th-war' : net > 0 ? 'text-th-good' : 'text-th-muted'}`}>{signed(net)}</span>
          </button>
        </Tooltip>
        );
      })}
    </div>
  );
}
