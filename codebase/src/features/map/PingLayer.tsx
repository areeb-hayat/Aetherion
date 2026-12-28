/** Map pings (SPEC 3.8): each fresh notice that has a place shows as an icon on that province for a few seconds. A click centres on it; on a battle it tells how it went. */
import { useNotificationStore } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { MapSheet, Pinned } from '@/map/Pinned';
import { showBattle } from '@/store/askOrder';
import { locate } from '@/store/nav';
import { Painted } from '@/ui/icons/Painted';
import { NOTICE_FACE } from '@/features/hud/rows';
import { kindOf } from '@/store/noticeRules';
import { signOfNotice } from '@/config/signs';
import { z } from '@/config/tokens';

export function PingLayer() {
  // the account of the turn is the whole country's, and what a place has to tell first is its battle
  const all = useNotificationStore((s) => s.toasts).filter((t) => t.pid !== undefined && kindOf(t) !== 'account'), fights = new Set(all.filter((t) => kindOf(t) === 'battle').map((t) => t.pid));
  const toasts = all.filter((t, i) => (kindOf(t) === 'battle' || !fights.has(t.pid)) && all.findIndex((x) => x.pid === t.pid && kindOf(x) === kindOf(t)) === i).slice(-4);
  const provinces = useWorldStore((s) => s.provinces);
  return (
    <MapSheet style={{ zIndex: z.mapTheatres + 1 }}>
      {toasts.filter((t) => provinces.get(t.pid!)?.centroid).map((t) => (
        <Pinned key={t.id} at={provinces.get(t.pid!)!.centroid}><button data-testid="ping" title={t.headline} onClick={() => (kindOf(t) === 'battle' ? showBattle(t.pid!) : locate(t.pid!))}
          className={`pointer-events-auto absolute grid h-8 w-8 -translate-x-1/2 -translate-y-10 place-items-center bg-th-panel text-th-ink shadow-th-card ring-2 ${t.severity === 'CRITICAL' || t.severity === 'HIGH' ? 'ring-th-war' : 'ring-th-action'}`}>
          <Painted name={signOfNotice(t, NOTICE_FACE[kindOf(t)].icon)} size={20} />
        </button></Pinned>
      ))}
    </MapSheet>
  );
}
