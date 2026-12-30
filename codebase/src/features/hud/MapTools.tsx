/** On the small map's glass: closer, further, back to our country, and what the map shows (its colours and what is drawn on it). */
import { useEffect, useRef, useState } from 'react';
import { VIEWS, type ViewGroup } from '@/config/overlays';
import { LAYERS, useLayers } from '@/features/map/layers';
import { capitalProvinceOf } from '@/sim/territory';
import { playerActor } from '@/store/diplomacyStore';
import { mapControl } from '@/map/mapControl';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Icon, type IconName } from '@/ui/icons';

const GROUPS: ViewGroup[] = ['Countries', 'People', 'Money', 'Land', 'War', 'Goods'];

export function MapTools() {
  const active = useUIStore((s) => s.activeOverlay), on = useLayers(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', away, true); return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  const tool = (icon: IconName, label: string, go: () => void, pressed?: boolean) => (
    <button data-noorder aria-label={label} title={label} aria-expanded={pressed} onClick={go} data-plain ><Icon name={icon} size={18} /></button>
  );
  const home = () => { const me = playerActor(), at = me ? capitalProvinceOf(me) : null, c = at === null ? null : useWorldStore.getState().provinces.get(at)?.centroid; if (c) mapControl.focus(c[0], c[1]); };
  return (
    <div ref={box} className="map-tools">
        {tool('plus', 'Closer', mapControl.zoomIn)}{tool('minus', 'Further', mapControl.zoomOut)}{tool('flag', 'Back to our country', home)}{tool('map', 'What the map shows', () => setOpen(!open), open)}

      {open && (
        <div data-testid="map-choices" className="hud-scroll paper absolute bottom-full left-0 z-30 mb-2 max-h-[70vh] w-[760px] p-4">
          <h3 className="mb-2 font-title text-th-title">Colours</h3>
          <div className="columns-4 gap-4">
            {GROUPS.map((g) => (
              <div key={g} className="mb-3 break-inside-avoid"><p className="px-2 text-th-micro text-th-muted">{g}</p>
                {VIEWS.filter((o) => o.group === g).map((o) => <button key={o.id} data-noorder data-plain data-view={o.id} title={o.hint} aria-pressed={o.id === active} onClick={() => useUIStore.getState().setOverlay(o.id)} className={`flex min-h-8 w-full items-center px-2 text-left text-th-row hover:bg-th-header ${o.id === active ? 'bg-th-ink font-semibold text-th-panel' : 'bg-transparent'}`}>{o.label}</button>)}
              </div>
            ))}
            <fieldset className="break-inside-avoid">
              <legend className="px-2 text-th-micro text-th-muted">Drawn on it</legend>
              {LAYERS.map(([id, label]) => <label key={id} className="flex min-h-8 cursor-pointer items-center gap-2 px-2 text-th-row hover:bg-th-header"><input type="checkbox" checked={on[id]} onChange={() => useLayers.setState({ [id]: !on[id] })} className="h-4 w-4 accent-[var(--th-action)]" />{label}</label>)}
            </fieldset>
          </div>
        </div>
      )}
    </div>
  );
}
