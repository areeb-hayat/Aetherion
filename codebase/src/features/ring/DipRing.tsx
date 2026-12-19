/** The nation ring: click a foreign province, five icons around it coloured by the likely answer; keys 1 to 5. */
import { useEffect, useRef, useState } from 'react';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { dipOrders, dipClick, useArmed } from '@/store/dipRing';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { ActionGlyph } from '@/ui/icons/actions';
import { z } from '@/config/tokens';

const TONE = { good: 'bg-green-300', fair: 'bg-amber-300', bad: 'bg-red-300' } as const;

export function DipRing() {
  const pid = useUIStore((s) => s.selectedProvinceId);
  const unit = useUnitMarkerStore((s) => s.selectedUnit);
  const me = useSessionStore((s) => s.playerNation);
  const armed = useArmed((s) => s.armed);
  const [say, setSay] = useState('');
  const el = useRef<HTMLDivElement>(null);
  const p = pid !== null ? useWorldStore.getState().provinces.get(pid) : undefined;
  const nation = p && !p.isSea && p.nationId && me && effectiveForeignPolicyNation(p.nationId) !== effectiveForeignPolicyNation(me) ? p.nationId : null;
  useEffect(() => { setSay(''); useArmed.setState({ armed: null }); }, [pid]);
  useEffect(() => onMapFrame(() => {
    const node = el.current; const c = pid !== null ? useWorldStore.getState().provinces.get(pid)?.centroid : undefined;
    if (!node) return; const q = { x: 0, y: 0 };
    if (!c || !mapControl.project(c[0], c[1], q)) { node.style.visibility = 'hidden'; return; }
    node.style.visibility = ''; node.style.left = `${q.x}px`; node.style.top = `${q.y}px`;
  }), [pid]);
  if (!nation || unit) return null;
  const orders = dipOrders(nation);
  const R = 52;
  return (
    <div ref={el} data-testid="dip-ring" className="pointer-events-none absolute" style={{ zIndex: z.hud - 1 }}>
      {orders.map((o, i) => {
        const a = (-90 + (360 / orders.length) * i) * (Math.PI / 180);
        return (
          <button key={o.id} data-dip={o.id} title={`${o.label}${o.why ? ': ' + o.why : ''}`} onClick={() => setSay(dipClick(nation, o))}
            className={`pointer-events-auto absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center border-th border-th-ink text-th-ink shadow-th-card ${armed === o.id ? 'bg-th-action' : TONE[o.tone]}`}
            style={{ left: Math.cos(a) * R, top: Math.sin(a) * R }}>
            <ActionGlyph name={o.icon} size={18} /><span className="text-th-micro leading-none">{armed === o.id ? 'Sure?' : o.label}</span>
          </button>
        );
      })}
      {say && <div className="pointer-events-none absolute left-1/2 top-[4.5rem] text-th-ink -translate-x-1/2 whitespace-nowrap border-th border-th-ink bg-th-panel px-1.5 text-th-label font-semibold">{say}</div>}
    </div>
  );
}
