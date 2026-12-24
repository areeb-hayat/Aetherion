/** An amount of each resource as icon + number; red where we do not hold enough. */
import { STOCK_IDS, STOCKS, type Bag, type StockId } from '@/config/stockpiles';
import { type IconName } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { amountOf } from '@/lib/amount';

export const STOCK_ICON: Record<StockId, IconName> = { OIL: 'oil', POWER: 'power', FOOD: 'food', METAL: 'metal', RARE: 'rare', URANIUM: 'uranium', AMMO: 'ammo', STEEL: 'metal', ALLOY: 'metal', CHIPS: 'rare', BLAST: 'ammo' };

export function BagChips({ bag, have }: { bag: Bag; have?: Bag }) {
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1">
      {STOCK_IDS.filter((id) => bag[id]).map((id) => (
        <span key={id} title={STOCKS[id].label} className={`inline-flex items-center gap-1 ${have && (have[id] ?? 0) < bag[id]! ? 'text-th-war' : ''}`}>
          <Painted name={id} size={16} />{amountOf(id, bag[id]!)}
        </span>
      ))}
    </span>
  );
}

export { bagWords } from './bagWords';
