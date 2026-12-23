/** The order a click would give, beside the cursor: pick a unit, point at the map, read "March · 3 d" or "Assault · likely" and click. */
import { useEffect, useRef } from 'react';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { previewOrder } from '@/store/clickStrike';
import { z } from '@/config/tokens';
import { orderCost } from '@/store/stockpiles';
import { BagChips } from '@/features/hud/BagChips';

export function OrderHint() {
  const el = useRef<HTMLDivElement>(null);
  const hover = useUIStore((s) => s.hoveredProvinceId);
  const picked = useUnitMarkerStore((s) => s.selectedUnit != null || s.group.length > 0);
  const unit = useUnitMarkerStore((s) => s.selectedUnit);
  useEffect(() => {
    const move = (e: PointerEvent) => { if (el.current) el.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`; };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  const says = picked && hover !== null ? previewOrder(hover) : null;
  if (!says) return null;
  return (
    <div ref={el} className="pointer-events-none fixed left-0 top-0 rounded-th border border-th-hair bg-th-action px-2 py-1 text-th-label font-semibold text-th-onAction shadow-th-card" style={{ zIndex: z.tooltip }}>
      {says}
      {unit && hover !== null && <span className="ml-1 "><BagChips bag={orderCost(unit, hover)} /></span>}
    </div>
  );
}
