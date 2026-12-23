/** What the map is waiting for, in one line, with a way out. Escape cancels too. */
import { useEffect } from 'react';
import { useUIStore } from '@/store/uiStore';
import { z } from '@/config/tokens';

export function PickBanner() {
  const pick = useUIStore((s) => s.pick);
  const clear = () => useUIStore.getState().setPick(null);
  useEffect(() => {
    document.body.classList.toggle('picking', !!pick);
    if (!pick) return;
    // before the game's own Escape (deselect, menu)
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); clear(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [pick]);
  if (!pick) return null;
  return (
    <div data-hud role="status" className="pointer-events-auto absolute left-1/2 top-36 flex -translate-x-1/2 items-center gap-2 rounded-th border-th border-th-ink bg-th-action px-3 py-1 font-sans text-th-row font-semibold text-th-onAction shadow-th-card" style={{ zIndex: z.hud }}>
      {pick.label}
      <button className="rounded-th border-th border-th-ink bg-th-panel px-2 text-th-label text-th-ink" onClick={clear}>Cancel</button>
    </div>
  );
}
