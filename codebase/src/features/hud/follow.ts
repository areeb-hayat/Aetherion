/** Opens what a line of the week or of the turn's report speaks of. */
import { useUIStore } from '@/store/uiStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePaperStore } from '@/features/theatre/paperStore';
import { openTopic } from '@/store/askOrder';
import { closeWeek, type WeekLine } from '@/store/weekCard';
import { showPlace } from '@/store/askOrder';
import { eventMessage } from '@/features/theatre/gameMessages';

export function follow(l: Pick<WeekLine, 'open'>): void {
  const o = l.open; closeWeek(); if (!o) return;
  if ('topic' in o) openTopic(o.topic); else if ('stock' in o) useUIStore.getState().openSubject({ kind: 'stock', id: o.stock }); else if ('pid' in o) showPlace(o.pid);
  else if ('support' in o) useUIStore.getState().openSubject({ kind: 'value', id: 'support' });
  else { const e = useNotificationStore.getState().log.find((x) => x.id === o.event); if (e) usePaperStore.getState().open(eventMessage(e)); }
}
