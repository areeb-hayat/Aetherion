/** The Arms tab of the Trade panel: the way into the arms market (features/market), and what is on order. */
import { Orders } from '@/features/market/Orders';
import { Procurement } from '@/features/drawers/army';
import { openMarket } from '@/store/marketOpen';
import { useUsed } from '@/store/usedState';
import { Button } from '@/ui/kit';

export function Arms({ me }: { me: string }) {
  const n = useUsed((s) => s.lots.filter((l) => l.seller !== me).length);
  return (
    <div data-testid="arms-tab" className="flex flex-col gap-2 p-2">
      <p className="text-th-row">{n} things are for sale in the world this turn. Buy, sell, or have it built new.</p>
      <div className="flex gap-2"><Button kind="primary" className="flex-1" onClick={() => openMarket('sale')}>Open the arms market</Button><Button className="flex-1" onClick={() => openMarket('ours')}>Sell something</Button></div>
      <p className="text-th-label font-semibold">On order</p><div className="mk-narrow"><Orders /></div>
      <Procurement />
    </div>
  );
}
