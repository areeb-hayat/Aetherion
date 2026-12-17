/**
 * Bottom overlay toolbar — all 15 map views (TDD Ch.06/24), set in the same
 * flat outlined chrome as the rest of the HUD. The active view is the yellow key; placeholder views carry a small dot until their systems
 * come online.
 */
import { overlayList } from '@/config/overlays';
import { useUIStore } from '@/store/uiStore';

export function OverlaySelector() {
  const active = useUIStore((s) => s.activeOverlay);
  const setOverlay = useUIStore((s) => s.setOverlay);
  const def = overlayList.find((o) => o.id === active);

  return (
    <div data-hud className="pointer-events-auto relative flex flex-col items-center gap-1">
      {def && (
        <div className="flex items-baseline gap-2 rounded-th border-th border-th-ink bg-th-panel px-2.5 py-0.5">
          <span className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-th-ink">{def.label}</span>
          <span className="font-sans text-[10px] text-th-muted">{def.hint}{def.live ? '' : ' — placeholder'}</span>
        </div>
      )}
      <div className="flex items-center gap-0.5 rounded-th border-th border-th-ink bg-th-panel px-1.5 py-1 shadow-th-card">
        {overlayList.filter((o) => o.live).map((o) => {
          const isActive = o.id === active;
          return (
            <button
              key={o.id}
              onClick={() => setOverlay(o.id)}
              title={`${o.label}${o.live ? '' : ' — placeholder data'} (${o.hint})`}
              className={`relative rounded-th-chip px-2 py-1 font-mono text-[11px] font-bold tracking-wider ${isActive ? 'bg-th-action text-th-onAction' : 'text-th-ink hover:bg-th-header'}`}
            >
              {o.short}
              {!o.live && <span className="absolute right-0.5 top-0.5 h-1 w-1 rounded-full bg-th-muted" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
