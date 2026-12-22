/** The Trade panel (docs/SPEC_MARKET.md section 15): Market, Deals, Arms (A4), Offers. Opened by clicking a resource in the top bar.
 *  The tabs live in features/trade; all of it reads and orders through store/stockpiles. */
import { tradeReport } from '@/store/stockpiles';
import { offers } from '@/store/dealDesk';
import { useSessionStore } from '@/store/sessionStore';
import type { StockId } from '@/config/stockpiles';
import { z } from '@/config/tokens';
import { Panel, Tabs } from '@/ui/kit';
import { Icon } from '@/ui/icons';
import { useTrade, useTradeTick } from '@/features/trade/common';
import { Market } from '@/features/trade/Market';
import { Deals } from '@/features/trade/Deals';
import { Arms } from '@/features/trade/Arms';
import { Offers } from '@/features/trade/Offers';
import { reportLine } from '@/store/tradeLine';

export const openTrade = (want: StockId) => useTrade.setState((s) => ({ want: s.want === want && s.tab === 'market' ? null : want, tab: 'market' }));

export function TradePanel() {
  const { want, tab } = useTrade();
  const me = useSessionStore((s) => s.playerNation);
  useTradeTick();
  if (!want || !me) return null;
  const waiting = offers().length;
  const last = reportLine(tradeReport());
  return (
    <div data-testid="trade-panel" className="pointer-events-none absolute bottom-3 left-1/2 top-[6.25rem] flex w-[29rem] -translate-x-1/2 flex-col" style={{ zIndex: z.hud }}>
      <Panel
        title="Trade"
        className="flex max-h-full min-h-0 flex-col"
        bodyClassName="hud-scroll min-h-0 overflow-x-hidden"
        headerRight={
          <button onClick={() => useTrade.setState({ want: null })} aria-label="Close" className="-my-1 -mr-1.5 grid h-9 w-9 place-items-center hover:bg-th-panel">
            <Icon name="close" size={16} />
          </button>
        }
        footer={last ? <span data-testid="trade-report">This turn: {last}</span> : undefined}
      >
        <Tabs
          value={tab}
          onChange={(id) => useTrade.setState({ tab: id })}
          tabs={[{ id: 'market', label: 'Market' }, { id: 'deals', label: 'Deals' }, { id: 'arms', label: 'Arms' }, { id: 'offers', label: waiting ? `Offers (${waiting})` : 'Offers' }]}
        />
        {tab === 'market' && <Market me={me} res={want} />}
        {tab === 'deals' && <Deals me={me} res={want} />}
        {tab === 'arms' && <Arms me={me} />}
        {tab === 'offers' && <Offers />}
      </Panel>
    </div>
  );
}
