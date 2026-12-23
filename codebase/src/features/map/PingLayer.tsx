/** Map pings (SPEC 3.8): each fresh notice that has a place shows as an icon on that province for a few seconds. A click centres on it. */
import { useNotificationStore } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { MapSheet, Pinned } from '@/map/Pinned';
import { locate } from '@/store/nav';
import { Icon } from '@/ui/icons';
import { z } from '@/config/tokens';

export function PingLayer() {
  const toasts = useNotificationStore((s) => s.toasts).filter((t) => t.pid !== undefined).slice(-4);
  const provinces = useWorldStore((s) => s.provinces);
  return (
    <MapSheet style={{ zIndex: z.mapTheatres + 1 }}>
      {toasts.filter((t) => provinces.get(t.pid!)?.centroid).map((t) => (
        <Pinned key={t.id} at={provinces.get(t.pid!)!.centroid}><button data-testid="ping" title={t.headline} onClick={() => locate(t.pid!)}
          className={`pointer-events-auto absolute grid h-7 w-7 -translate-x-1/2 -translate-y-9 place-items-center border-th border-th-ink ${t.severity === 'CRITICAL' || t.severity === 'HIGH' ? 'bg-red-300' : 'bg-th-action'} text-th-ink shadow-th-card`}>
          <Icon name={t.category === 'MILITARY' ? 'war' : 'info'} size={16} />
        </button></Pinned>
      ))}
    </MapSheet>
  );
}
