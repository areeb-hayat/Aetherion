/** Right click: a 2 to 4 icon mini-menu at the cursor with what the picked unit could do on that ground. Esc or any other click closes it. */
import { useEffect, useState } from 'react';
import { ActionGlyph } from '@/ui/icons/actions';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { altOrders, type AltOrder } from '@/store/altOrders';
import { z } from '@/config/tokens';

export function AltMenu() {
  const [m, setM] = useState<{ x: number; y: number; items: AltOrder[] } | null>(null);
  useEffect(() => {
    const ctx = (e: MouseEvent) => {
      const sel = useUnitMarkerStore.getState().selectedUnit;
      const pid = useUIStore.getState().hoveredProvinceId;
      if (!sel || pid === null || (e.target as HTMLElement).closest('[data-hud]')) return;
      e.preventDefault();
      const items = altOrders(sel, pid);
      setM(items.length ? { x: e.clientX, y: e.clientY, items } : null);
    };
    const close = () => setM(null);
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') setM((o) => { if (o) e.stopImmediatePropagation(); return null; }); };
    window.addEventListener('contextmenu', ctx);
    window.addEventListener('pointerdown', (e) => { if (e.button === 0 && !(e.target as HTMLElement).closest('[data-altmenu]')) close(); }, true);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('contextmenu', ctx); window.removeEventListener('keydown', key, true); };
  }, []);
  if (!m) return null;
  return (
    <div data-altmenu data-hud data-testid="alt-menu" className="fixed flex gap-1 text-th-ink border-th border-th-ink bg-th-panel p-1 shadow-th-card" style={{ left: m.x, top: m.y, zIndex: z.tooltip }}>
      {m.items.map((o) => (
        <button key={o.id} disabled={!o.ok} title={`${o.label}${o.why ? ': ' + o.why : ''}`} className="grid h-11 w-11 place-items-center border-th border-th-ink bg-th-header text-th-ink disabled:opacity-40" onClick={() => { setM(null); o.run(); }}>
          <ActionGlyph name={o.icon} size={18} /><span className="text-th-micro leading-none">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
