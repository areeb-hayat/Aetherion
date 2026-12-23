/** The Trade panel (docs/SPEC_MARKET.md section 15): Market, Deals, Arms (A4), Offers. A card of the Diplomacy lens; a stock in the top strip opens it on that stock.
 *  The tabs live in features/trade; all of it reads and orders through store/stockpiles. */
import { tradeReport } from '@/store/stockpiles';
import { offers } from '@/store/dealDesk';
import { useSessionStore } from '@/store/sessionStore';
import { Tabs } from '@/ui/kit';
import { useTrade, useTradeTick } from '@/features/trade/common';
import { Market } from '@/features/trade/Market';
import { Deals } from '@/features/trade/Deals';
import { Arms } from '@/features/trade/Arms';
import { Offers } from '@/features/trade/Offers';
import { reportLine } from '@/store/tradeLine';

export function TradePanel() {
  const { want, tab } = useTrade();
  const me = useSessionStore((s) => s.playerNation);
  useTradeTick();
  if (!want || !me) return null;
  const waiting = offers().length;
  const last = reportLine(tradeReport());
  return (
    <div data-testid="trade-panel" className="-m-2.5">
        <Tabs
          value={tab}
          onChange={(id) => useTrade.setState({ tab: id })}
          tabs={[{ id: 'market', label: 'Market' }, { id: 'deals', label: 'Deals' }, { id: 'arms', label: 'Arms' }, { id: 'offers', label: waiting ? `Offers (${waiting})` : 'Offers' }]}
        />
        {tab === 'market' && <Market me={me} res={want} />}
        {tab === 'deals' && <Deals me={me} res={want} />}
        {tab === 'arms' && <Arms me={me} />}
        {tab === 'offers' && <Offers />}
        {last && <p data-testid="trade-report" className="border-t border-th-hair bg-th-header px-2.5 py-1.5 text-th-label text-th-muted">This turn: {last}</p>}
    </div>
  );
}
