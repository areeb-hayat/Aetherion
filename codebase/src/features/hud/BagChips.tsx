/** An amount of each resource as icon + number; red where we do not hold enough. */
import { STOCK_IDS, STOCKS, type Bag, type StockId } from '@/config/stockpiles';
import { type IconName } from '@/ui/icons';
import { ResourceIcon } from './ResourceIcon';
import { compact } from '@/lib/format';

export const STOCK_ICON: Record<StockId, IconName> = { OIL: 'oil', POWER: 'power', FOOD: 'food', METAL: 'metal', RARE: 'rare', URANIUM: 'uranium', AMMO: 'ammo', STEEL: 'metal', ALLOY: 'metal', CHIPS: 'rare', BLAST: 'ammo' };

export function BagChips({ bag, have }: { bag: Bag; have?: Bag }) {
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1">
      {STOCK_IDS.filter((id) => bag[id]).map((id) => (
        <span key={id} title={STOCKS[id].label} className={`inline-flex items-center gap-0.5 ${have && (have[id] ?? 0) < bag[id]! ? 'text-th-war' : ''}`}>
          <ResourceIcon id={id} size={14} />{compact(bag[id]!)}
        </span>
      ))}
    </span>
  );
}

/** The same in words, for button titles. */
export const bagWords = (bag: Bag): string => STOCK_IDS.filter((id) => bag[id]).map((id) => `${compact(bag[id]!)} ${STOCKS[id].label.toLowerCase()}`).join(', ');
