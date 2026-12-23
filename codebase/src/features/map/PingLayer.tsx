/** Map pings (SPEC 3.8): each fresh notice that has a place shows as an icon on that province for a few seconds. A click centres on it. */
import { useNotificationStore } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { MapSheet, Pinned } from '@/map/Pinned';
import { locate } from '@/store/nav';
import { Painted } from '@/ui/icons/Painted';
import { NOTICE_FACE } from '@/features/hud/Notices';
import { kindOf } from '@/store/noticeRules';
import { z } from '@/config/tokens';

export function PingLayer() {
  const toasts = useNotificationStore((s) => s.toasts).filter((t) => t.pid !== undefined).slice(-4);
  const provinces = useWorldStore((s) => s.provinces);
  return (
    <MapSheet style={{ zIndex: z.mapTheatres + 1 }}>
      {toasts.filter((t) => provinces.get(t.pid!)?.centroid).map((t) => (
        <Pinned key={t.id} at={provinces.get(t.pid!)!.centroid}><button data-testid="ping" title={t.headline} onClick={() => locate(t.pid!)}
          className={`on-bar pointer-events-auto absolute grid h-8 w-8 -translate-x-1/2 -translate-y-10 place-items-center rounded-full bg-th-panel shadow-th-card ring-2 ${t.severity === 'CRITICAL' || t.severity === 'HIGH' ? 'ring-th-war' : 'ring-th-action'}`}>
          <Painted name={NOTICE_FACE[kindOf(t)].icon} size={20} />
        </button></Pinned>
      ))}
    </MapSheet>
  );
}
