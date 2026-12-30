/** Where something happened that we have not looked at yet (docs/SPEC_DOMINATION.md 14E): a sign stands on the place until it is seen. Signs of one kind that lie close together on the screen are one, with their
 *  number. A click goes there. A place counts as seen when it is picked, or when the map is close to it for a moment. */
import { useEffect, useState } from 'react';
import { signOfNotice } from '@/config/signs';
import { z } from '@/config/tokens';
import { NOTICE_FACE } from '@/features/hud/rows';
import { mapControl } from '@/map/mapControl';
import { MapSheet, Pinned } from '@/map/Pinned';
import { locate } from '@/store/nav';
import { useNotificationStore, type Mark } from '@/store/notificationStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Painted } from '@/ui/icons/Painted';

const NEAR = 46, CLOSE = 0.09, MOST = 14, GRAVE = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };
/** The gravest first; each takes in those of its kind beside it. */
export function gather(marks: readonly Mark[], at: (pid: number) => { x: number; y: number } | null): Mark[][] {
  const out: { x: number; y: number; l: Mark[] }[] = [];
  for (const m of [...marks].sort((a, b) => GRAVE[b.severity] - GRAVE[a.severity])) { const p = at(m.pid); if (!p) continue; const had = out.find((o) => o.l[0].kind === m.kind && Math.hypot(o.x - p.x, o.y - p.y) < NEAR); if (had) had.l.push(m); else out.push({ ...p, l: [m] }); }
  return out.slice(0, MOST).map((o) => o.l);
}
const spot = (pid: number) => { const c = useWorldStore.getState().provinces.get(pid)?.centroid, o = { x: 0, y: 0 }; return c && mapControl.project(c[0], c[1], o) ? o : null; };
export function PingLayer() {
  const marks = useNotificationStore((s) => s.marks), picked = useUIStore((s) => s.selectedProvinceId), provinces = useWorldStore((s) => s.provinces), [, look] = useState(0), any = marks.length > 0;
  useEffect(() => { if (picked !== null) useNotificationStore.getState().see([picked]); }, [picked, marks]);
  useEffect(() => {
    if (!any) return; let last = new Set<number>();
    const t = window.setInterval(() => {
      const w = window.innerWidth, h = window.innerHeight, near = mapControl.altitude() < CLOSE, now = new Set(near ? useNotificationStore.getState().marks.map((m) => m.pid).filter((p) => { const o = spot(p); return o && o.x > w * 0.2 && o.x < w * 0.8 && o.y > h * 0.25 && o.y < h * 0.75; }) : []);
      const seen = [...now].filter((p) => last.has(p)); last = now; if (seen.length) useNotificationStore.getState().see(seen); look((n) => n + 1);
    }, 1500);
    return () => window.clearInterval(t);
  }, [any]);
  return (
    <MapSheet style={{ zIndex: z.mapTheatres + 1 }}>
      {gather(marks, spot).map((l) => { const m = l[0], bad = GRAVE[m.severity] >= 3; return (
        <Pinned key={m.id} at={provinces.get(m.pid)!.centroid}><button data-testid="ping" data-noorder title={l.slice(0, 5).map((x) => x.headline).join('\n')} onClick={() => locate(m.pid)}
          className={`pointer-events-auto absolute grid h-8 w-8 -translate-x-1/2 -translate-y-10 place-items-center bg-th-panel text-th-ink shadow-th-card ring-2 ${bad ? 'ring-th-war' : 'ring-th-action'}`}>
          <Painted name={signOfNotice(m, NOTICE_FACE[m.kind].icon)} size={20} />{l.length > 1 && <b className="absolute -right-2 -top-2 bg-th-ink px-1 text-th-micro text-th-panel">{l.length}</b>}
        </button></Pinned>); })}
    </MapSheet>
  );
}
