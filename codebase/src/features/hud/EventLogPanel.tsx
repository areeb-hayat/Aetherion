/**
 * Bottom-left EVENT LOG — the rolling campaign history (toasts are transient;
 * this is where they land). Toggled from the system buttons or the L key.
 * Severity is carried by a coloured left rule per entry, matching the toast
 * language, so the log reads like a wire dispatch archive.
 */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { useState } from 'react';
import { useNotificationStore } from '@/store/notificationStore';
import { NoticeActions } from '@/features/notifications/NoticeActions';
import { eventMessage } from '@/features/theatre/gameMessages';
import { usePaperStore } from '@/features/theatre/paperStore';
import { locate } from '@/store/nav';
import { signOfNotice } from '@/config/signs';
import { tc } from '@/config/tokens';
import type { Severity } from '@/types';

const severityColor: Record<Severity, string> = {
  CRITICAL: tc.war,
  HIGH: tc.war,
  MEDIUM: tc.actionText,
  LOW: tc.muted,
  INFO: tc.actionText,
};

const CATEGORY_ICON: Record<string, PaintedName> = { MILITARY: 'war', DIPLOMATIC: 'ally', ECONOMIC: 'money', DOMESTIC: 'people', INTELLIGENCE: 'spy', GLOBAL: 'world' };
export function EventLogPanel() {
  const log = useNotificationStore((s) => s.log);
  const [opened, setOpened] = useState<string | null>(null);

  return (
          <div className="">
            {log.length === 0 ? (
              <p className="py-1 text-th-micro text-th-muted">
                Nothing has happened yet.
              </p>
            ) : (
              log.map((e) => (
                <div key={e.id}>
                <button
                  onClick={() => setOpened(opened === e.id ? null : e.id)}
                  aria-expanded={opened === e.id}
                  className="block w-full border-l-2 text-left hover:bg-th-header py-2 pl-2 [&+&]:border-t [&+&]:border-t-steel/15"
                  style={{ borderLeftColor: severityColor[e.severity] }}
                >
                  <div className="flex items-start gap-2">
                    <Painted name={signOfNotice(e, CATEGORY_ICON[e.category] ?? 'notice')} size={24} title={e.category[0] + e.category.slice(1).toLowerCase()} />
                    <span className="min-w-0 flex-1 text-th-label font-semibold leading-snug text-th-ink">{e.headline}</span>
                    <span className="flex shrink-0 items-center gap-1">{e.pid !== undefined && <span role="button" title="Show on the map" className="border border-th-hair bg-th-header px-2 text-th-row font-semibold text-th-ink" onClick={(ev) => { ev.stopPropagation(); locate(e.pid!); }}>Show</span>}<span className="text-th-micro tabular-nums text-th-muted">{e.gameDate}</span></span>
                  </div>
                  {e.detail && <div className="pl-8 text-th-micro leading-snug text-th-muted">{e.detail}</div>}
                </button>
                {opened === e.id && (
                  <div className="px-2 pb-1">
                    <NoticeActions event={e} />
                    <button onClick={() => usePaperStore.getState().open(eventMessage(e))} className="mt-1 text-th-label font-semibold underline underline-offset-2">Hear them</button>
                  </div>
                )}
                </div>
              ))
            )}
          </div>
  );
}
