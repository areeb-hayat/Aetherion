/** The order a click would give, beside the cursor: pick a unit, point at the map, read "March · 3 d" or "Assault · likely" and click. */
import { useEffect, useRef } from 'react';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { previewOrder } from '@/store/clickStrike';
import { z } from '@/config/tokens';
import { orderCost } from '@/store/stockpiles';
import { BagChips } from '@/features/hud/BagChips';
import { useUnitStore } from '@/store/unitStore';
import { unitName } from '@/sim/units';

export function OrderHint() {
  const el = useRef<HTMLDivElement>(null);
  const hover = useUIStore((s) => s.hoveredProvinceId);
  const pick = useUIStore((s) => s.pick);
  const picked = useUnitMarkerStore((s) => s.selectedUnit != null || s.group.length > 0);
  const unit = useUnitMarkerStore((s) => s.selectedUnit);
  useEffect(() => {
    const move = (e: PointerEvent) => { if (el.current) el.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`; };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  const says = picked && hover !== null ? previewOrder(hover) : null;
  const who = useUnitStore((s) => (unit ? s.units.find((u) => u.id === unit) : undefined));
  const group = useUnitMarkerStore((s) => s.group.length);
  // always say what the next click does, so nobody has to guess
  const guide = picked && !pick ? (
    <div data-testid="order-guide" className="pointer-events-none fixed left-1/2 top-[124px] -translate-x-1/2 border-th border-th-ink bg-th-panel px-3 py-1 text-th-label font-bold text-th-ink shadow-th-card" style={{ zIndex: z.tooltip }}>
      {unit?.startsWith('silo:') ? 'Click an enemy province in reach to fire · Esc to cancel' : <>Click a zone or a province to send {group > 1 ? `these ${group} units` : who ? unitName(who) : 'it'} there · Esc to cancel</>}
    </div>
  ) : null;
  if (!says) return guide;
  return (<>
    {guide}
    <div ref={el} className="pointer-events-none fixed left-0 top-0 border-th border-th-ink bg-th-action px-2 py-0.5 text-th-label font-bold text-th-onAction shadow-th-card" style={{ zIndex: z.tooltip }}>
      {says}
      {unit && hover !== null && <span className="ml-1 font-mono"><BagChips bag={orderCost(unit, hover)} /></span>}
    </div>
  </>);
}
