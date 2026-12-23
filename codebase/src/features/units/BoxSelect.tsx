/** Hold Shift and drag a box on the map: every one of our brigades whose marker falls inside is picked, to be sent together
 *  (the group card, store/assault). The markers' screen positions come from the renderer (unitMarkerStore). */
import { useEffect, useState } from 'react';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { brigadesIn, type Box } from '@/store/boxSelect';
import { tell } from './orderMove';

export function BoxSelect() {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    let b: Box | null = null;
    const down = (e: PointerEvent) => {
      if (!e.shiftKey || e.button !== 0 || !(e.target instanceof HTMLCanvasElement)) return;
      e.preventDefault(); e.stopPropagation();
      b = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }; setBox(b);
    };
    const move = (e: PointerEvent) => { if (b) { b = { ...b, x1: e.clientX, y1: e.clientY }; setBox(b); } };
    const up = (e: PointerEvent) => {
      if (!b) return;
      e.stopPropagation();
      const done = b; b = null; setBox(null);
      // the browser still sends a click at the release point; it must not pick the province under the corner and drop the group
      const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', eat, true), 300);
      if (Math.abs(done.x1 - done.x0) < 8 && Math.abs(done.y1 - done.y0) < 8) return;
      const ids = brigadesIn(done);
      if (ids.length) useUnitMarkerStore.getState().setGroup(ids);
      else tell('No brigade in that box', 'Hold Shift and drag over our brigades on the map.');
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); };
  }, []);
  if (!box) return null;
  return <div className="pointer-events-none fixed z-40 border-2 border-dashed border-th-ink bg-yellow-300/20" style={{ left: Math.min(box.x0, box.x1), top: Math.min(box.y0, box.y1), width: Math.abs(box.x1 - box.x0), height: Math.abs(box.y1 - box.y0) }} data-testid="box-select" />;
}
