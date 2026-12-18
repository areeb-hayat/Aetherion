/** "Show": one button by the map mode, a switch for each kind of thing drawn. */
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/ui/icons';
import { LAYERS, useLayers } from './layers';

export function ViewToggles() {
  const on = useLayers();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  const hidden = LAYERS.filter(([id]) => !on[id]).length;
  return (
    <div ref={box} data-hud data-hud-name="show" className="pointer-events-auto relative z-[55] text-th-ink">
      {open && (
        <fieldset className="absolute bottom-full right-0 z-10 mb-1.5 w-56 rounded-th border-th border-th-ink bg-th-panel py-1 shadow-th-panel">
          <legend className="sr-only">Show on the map</legend>
          {LAYERS.map(([id, label, icon]) => (
            <label key={id} className="flex min-h-9 cursor-pointer items-center gap-2 px-2.5 text-th-row hover:bg-th-header">
              <input type="checkbox" checked={on[id]} onChange={() => useLayers.setState({ [id]: !on[id] })} className="h-4 w-4 accent-[var(--th-action)]" />
              <Icon name={icon} size={16} />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      <button aria-expanded={open} title="Choose what is drawn on the map" onClick={() => setOpen((v) => !v)}
        className="flex h-12 items-center gap-2 rounded-th border-th border-th-ink bg-th-panel px-3 text-th-row font-semibold shadow-th-card hover:bg-th-header">
        <Icon name="map" />
        <span>Show{hidden ? ` (${hidden} off)` : ''}</span>
      </button>
    </div>
  );
}
