/** The command ring: icon buttons around the picked unit (SPEC_INTERACTION 3.1). Hover = a two-word label; keys 1 to 6 press them.
 *  Placed on the unit's ground every map frame, never through React. */
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { ActionGlyph } from '@/ui/icons/actions';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { ringOrders, type FanItem } from '@/store/ring';
import { z } from '@/config/tokens';

/** The fan a ring button opened (attack targets, carriers), shown beside the ring. */
export const useRingFan = create<{ fan: { of: string; items: FanItem[] } | null }>(() => ({ fan: null }));
const TONE = { good: 'bg-green-200', fair: 'bg-amber-200', bad: 'bg-red-200' } as const;

export function CommandRing() {
  const sel = useUnitMarkerStore((s) => s.selectedUnit);
  useUnitStore((s) => s.rev);
  const pick = useUIStore((s) => s.pick);
  const fan = useRingFan((s) => s.fan);
  const unit = useUnitStore.getState().units.find((u) => u.id === sel);
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => useRingFan.setState({ fan: null }), [sel]);
  useEffect(() => onMapFrame(() => {
    const u = useUnitStore.getState().units.find((x) => x.id === useUnitMarkerStore.getState().selectedUnit);
    const c = u && useWorldStore.getState().provinces.get(u.location)?.centroid;
    const p = { x: 0, y: 0 };
    const node = el.current;
    if (!node) return;
    if (!c || !mapControl.project(c[0], c[1], p)) { node.style.visibility = 'hidden'; return; }
    node.style.visibility = ''; node.style.left = `${p.x}px`; node.style.top = `${p.y}px`;
  }), [sel]);
  if (!unit || pick) return null;
  const orders = ringOrders(unit);
  if (!orders.length) return null;
  const R = 46;
  return (
    <div ref={el} data-testid="command-ring" className="pointer-events-none absolute" style={{ zIndex: z.hud - 1 }}>
      <button title="Deselect (Esc)" aria-label="Deselect" onClick={() => useUnitMarkerStore.getState().selectUnit(null)}
        className="pointer-events-auto absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-th border-th border-th-ink bg-th-header text-th-ink"><ActionGlyph name="close" size={14} /></button>
      {orders.map((o, i) => {
        const a = (-90 + (360 / orders.length) * i) * (Math.PI / 180);
        return (
          <button key={o.id} data-ring={o.id} title={`${o.label} (${i + 1})${o.why ? ': ' + o.why : ''}`} disabled={!o.enabled}
            onClick={() => (o.fan ? useRingFan.setState({ fan: fan?.of === o.id ? null : { of: o.id, items: o.fan() } }) : (useRingFan.setState({ fan: null }), o.run?.()))}
            className="pointer-events-auto absolute grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-th border-th border-th-ink bg-th-panel text-th-ink shadow-th-card disabled:opacity-40"
            style={{ left: Math.cos(a) * R, top: Math.sin(a) * R }}>
            <ActionGlyph name={o.icon} size={20} />
            <span className="absolute -bottom-1 -right-1 bg-th-ink px-0.5 font-mono text-th-micro leading-none text-th-panel">{i + 1}</span>
          </button>
        );
      })}
      {fan && (
        <div className="pointer-events-auto absolute left-16 top-[-20px] flex text-th-ink w-52 flex-col gap-0.5 border-th border-th-ink bg-th-panel p-1 shadow-th-card" data-testid="ring-fan">
          {fan.items.map((f) => <button key={f.id} className={`truncate px-1.5 py-1 text-left text-th-row ${f.tone ? TONE[f.tone] : 'bg-th-header'}`} onClick={() => { useRingFan.setState({ fan: null }); f.run(); }}>{f.label}</button>)}
        </div>
      )}
    </div>
  );
}
