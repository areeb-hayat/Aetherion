/** The order a click would give, on top of the note beside the cursor: pick a unit, point at the map, read "March · 3 d" or "Assault · likely" and click. */
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { zoneAtScreen } from '@/store/askNuke';
import { useUIStore } from '@/store/uiStore';
import { previewOrder } from '@/store/clickStrike';
import { orderCost } from '@/store/stockpiles';
import { BagChips } from '@/features/hud/BagChips';

export function OrderHint({ pid }: { pid: number }) {
  const hint = useUIStore((s) => s.pick?.hint), at = useUIStore((s) => s.pointer);
  const picked = useUnitMarkerStore((s) => s.selectedUnit != null || s.group.length > 0), unit = useUnitMarkerStore((s) => s.selectedUnit);
  const says = hint ? hint(pid, zoneAtScreen(pid, at.x, at.y)?.id ?? null) : picked ? previewOrder(pid) : null;
  if (!says) return null;
  return (
    <div data-testid="order-hint" className="flex items-center gap-2 border border-b-0 border-th-hair bg-th-action px-3 py-1 text-th-label font-semibold text-th-onAction shadow-th-card">
      <span className="whitespace-nowrap">{says}</span>
      {unit && <BagChips bag={orderCost(unit, pid)} />}
    </div>
  );
}
