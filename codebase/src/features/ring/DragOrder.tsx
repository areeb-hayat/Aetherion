/** Drag from one of our counters to a target (SPEC 3.2): an arrow follows the cursor, the hint beside it says the result, release = the order. */
import { useEffect, useRef, useState } from 'react';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { mapClick } from '@/store/clickStrike';
import { z } from '@/config/tokens';

export function DragOrder() {
  const [d, setD] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest('button[data-unitcounter]') as HTMLElement | null;
      if (!t || e.button !== 0) return;
      const r = t.getBoundingClientRect(); from.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const move = (e: PointerEvent) => { const f = from.current; if (f && Math.hypot(e.clientX - f.x, e.clientY - f.y) > 24) setD({ x0: f.x, y0: f.y, x1: e.clientX, y1: e.clientY }); };
    const up = () => {
      const was = from.current; from.current = null;
      setD((cur) => {
        const pid = useUIStore.getState().hoveredProvinceId;
        if (was && cur && pid !== null && useUnitMarkerStore.getState().selectedUnit) mapClick(pid);
        return null;
      });
    };
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, []);
  if (!d) return null;
  return (
    <svg className="pointer-events-none fixed inset-0 h-full w-full" style={{ zIndex: z.tooltip - 1 }} aria-hidden>
      <defs><marker id="dragHead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--th-ink)" /></marker></defs>
      <line x1={d.x0} y1={d.y0} x2={d.x1} y2={d.y1} stroke="var(--th-ink)" strokeWidth={3} markerEnd="url(#dragHead)" />
    </svg>
  );
}
