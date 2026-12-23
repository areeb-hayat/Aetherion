/** On the edge of the small map: closer, further, back to our country, and what the map shows (its colours and what is drawn on it). */
import { useEffect, useRef, useState } from 'react';
import { overlayList } from '@/config/overlays';
import { LAYERS, useLayers } from '@/features/map/layers';
import { capitalProvinceOf } from '@/sim/territory';
import { playerActor } from '@/store/diplomacyStore';
import { mapControl } from '@/map/mapControl';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Icon, type IconName } from '@/ui/icons';

const GROUPS: [string, string[]][] = [['Politics', ['sovereignty', 'diplomatic', 'coalition']], ['Economy', ['gdp', 'population', 'industrial', 'resource', 'terrain']], ['War', ['sides', 'military', 'intelligence', 'fallout']]];

export function MapTools() {
  const active = useUIStore((s) => s.activeOverlay), on = useLayers(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), live = overlayList.filter((o) => o.live);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', away, true); return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  const tool = (icon: IconName, label: string, go: () => void, pressed?: boolean) => (
    <button data-noorder aria-label={label} title={label} aria-expanded={pressed} onClick={go} className={`grid h-10 w-10 place-items-center bg-th-panel hover:bg-th-header ${pressed ? 'text-th-action' : ''}`}><Icon name={icon} size={20} /></button>
  );
  const home = () => { const me = playerActor(), at = me ? capitalProvinceOf(me) : null, c = at === null ? null : useWorldStore.getState().provinces.get(at)?.centroid; if (c) mapControl.focus(c[0], c[1]); };
  return (
    <div ref={box} data-hud data-hud-name="map tools" className="on-bar pointer-events-auto relative flex flex-col text-th-ink">
      <div className="flex flex-col overflow-hidden rounded-card shadow-th-card">
        {tool('plus', 'Closer', mapControl.zoomIn)}{tool('minus', 'Further', mapControl.zoomOut)}{tool('flag', 'Back to our country', home)}{tool('map', 'What the map shows', () => setOpen(!open), open)}
      </div>
      {open && (
        <div data-testid="map-choices" className="on-paper hud-scroll absolute bottom-0 right-full z-10 mr-3 grid max-h-[70vh] w-[400px] grid-cols-2 gap-4 overflow-y-auto rounded-card bg-th-panel p-4 text-th-ink shadow-th-card">
          <div>
            <h3 className="mb-2 font-title text-th-title">Colours</h3>
            {GROUPS.map(([name, ids]) => (
              <div key={name} className="mb-2"><p className="px-2 text-th-micro text-th-muted">{name}</p>
                {live.filter((o) => ids.includes(o.id)).map((o) => <button key={o.id} data-noorder title={o.hint} aria-pressed={o.id === active} onClick={() => useUIStore.getState().setOverlay(o.id)} className={`flex min-h-8 w-full items-center rounded-th px-2 text-left text-th-row ${o.id === active ? 'bg-th-ink font-semibold text-th-panel' : 'bg-transparent hover:bg-th-header'}`}>{o.label}</button>)}
              </div>
            ))}
          </div>
          <fieldset>
            <legend className="mb-2 font-title text-th-title">Shown</legend>
            {LAYERS.map(([id, label]) => <label key={id} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-th px-2 text-th-row hover:bg-th-header"><input type="checkbox" checked={on[id]} onChange={() => useLayers.setState({ [id]: !on[id] })} className="h-4 w-4 accent-[var(--th-action)]" />{label}</label>)}
          </fieldset>
        </div>
      )}
    </div>
  );
}
