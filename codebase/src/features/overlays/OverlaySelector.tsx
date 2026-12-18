/** Map mode: one button, and a pop-up of named views in three groups (docs/UI_SIMPLIFY.md "Layout"). */
import { useEffect, useRef, useState } from 'react';
import { overlayList } from '@/config/overlays';
import { useUIStore } from '@/store/uiStore';
import { Icon } from '@/ui/icons';

const GROUPS: [string, string[]][] = [
  ['Politics', ['sovereignty', 'diplomatic', 'coalition']],
  ['Economy', ['gdp', 'population', 'industrial', 'resource', 'terrain']],
  ['Military', ['military', 'intelligence', 'fallout']],
];

export function OverlaySelector() {
  const active = useUIStore((s) => s.activeOverlay);
  const setOverlay = useUIStore((s) => s.setOverlay);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  const live = overlayList.filter((o) => o.live);
  const grouped = GROUPS.flatMap(([, ids]) => ids);
  // a view that goes live without a group still shows
  const rest = live.filter((o) => !grouped.includes(o.id)).map((o) => o.id as string);

  return (
    <div ref={box} data-hud data-hud-name="map mode" className="pointer-events-auto relative z-[55] text-th-ink">
      {open && (
        <div className="absolute bottom-full right-0 z-10 mb-1.5 w-56 rounded-th border-th border-th-ink bg-th-panel py-1 shadow-th-panel">
          {[...GROUPS, ['More', rest] as [string, string[]]].filter(([, ids]) => ids.length).map(([name, ids]) => (
            <div key={name}>
              <div className="px-2.5 pt-1 text-th-micro font-semibold uppercase text-th-muted">{name}</div>
              {live.filter((o) => ids.includes(o.id)).map((o) => (
                <button key={o.id} title={o.hint} onClick={() => { setOverlay(o.id); setOpen(false); }}
                  className={`flex min-h-9 w-full items-center px-2.5 text-left text-th-row ${o.id === active ? 'bg-th-action text-th-onAction' : 'hover:bg-th-header'}`}>
                  {o.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      <button aria-expanded={open} title="Choose what the map colours show" onClick={() => setOpen((v) => !v)}
        className="flex h-12 items-center gap-2 rounded-th border-th border-th-ink bg-th-panel px-3 text-th-row font-semibold shadow-th-card hover:bg-th-header">
        <Icon name="map" />
        <span>{overlayList.find((o) => o.id === active)?.label}</span>
      </button>
    </div>
  );
}
