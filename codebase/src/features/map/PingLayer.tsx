/** Map pings (SPEC 3.8): each fresh notice that has a place shows as an icon on that province for a few seconds. A click centres on it. */
import { useEffect, useRef } from 'react';
import { useNotificationStore } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { locate } from '@/store/nav';
import { Icon } from '@/ui/icons';
import { z } from '@/config/tokens';

export function PingLayer() {
  const toasts = useNotificationStore((s) => s.toasts).filter((t) => t.pid !== undefined).slice(-4);
  const nodes = useRef(new Map<string, { pid: number; el: HTMLElement }>());
  useEffect(() => onMapFrame(() => {
    const p = { x: 0, y: 0 };
    for (const { pid, el } of nodes.current.values()) {
      const c = useWorldStore.getState().provinces.get(pid)?.centroid;
      if (!c || !mapControl.project(c[0], c[1], p)) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = ''; el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
    }
  }), []);
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres + 1 }}>
      {toasts.map((t) => (
        <button key={t.id} data-testid="ping" title={t.headline} onClick={() => locate(t.pid!)} ref={(el) => { if (el) nodes.current.set(t.id, { pid: t.pid!, el }); else nodes.current.delete(t.id); }}
          className={`pointer-events-auto absolute grid h-7 w-7 -translate-x-1/2 -translate-y-9 place-items-center border-th border-th-ink ${t.severity === 'CRITICAL' || t.severity === 'HIGH' ? 'bg-red-300' : 'bg-th-action'} text-th-ink shadow-th-card`}>
          <Icon name={t.category === 'MILITARY' ? 'war' : 'info'} size={16} />
        </button>
      ))}
    </div>
  );
}
