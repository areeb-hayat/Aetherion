/**
 * Bottom-left EVENT LOG — the rolling campaign history (toasts are transient;
 * this is where they land). Toggled from the system buttons or the L key.
 * Severity is carried by a coloured left rule per entry, matching the toast
 * language, so the log reads like a wire dispatch archive.
 */
import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Panel } from '@/ui/Panel';
import { useUIStore } from '@/store/uiStore';
import { useNotificationStore } from '@/store/notificationStore';
import { NoticeActions } from '@/features/notifications/NoticeActions';
import { eventMessage } from '@/features/theatre/gameMessages';
import { usePaperStore } from '@/features/theatre/paperStore';
import { locate } from '@/store/nav';
import { tc } from '@/config/tokens';
import type { Severity } from '@/types';

const severityColor: Record<Severity, string> = {
  CRITICAL: tc.war,
  HIGH: tc.war,
  MEDIUM: tc.actionText,
  LOW: tc.muted,
  INFO: tc.actionText,
};

export function EventLogPanel() {
  const open = useUIStore((s) => s.eventLogOpen);
  const toggle = useUIStore((s) => s.toggleEventLog);
  const log = useNotificationStore((s) => s.log);
  const [opened, setOpened] = useState<string | null>(null);

  return (
    <AnimatePresence>
      {open && (
        <Panel
          key="event-log"
          title="Event Log"
          from="left"
          className="w-[20rem] max-w-[92vw]"
          headerRight={
            <button
              onClick={toggle}
              title="Close the log (L)"
              className="font-mono text-xs text-th-muted transition-colors hover:text-th-ink"
            >
              ✕
            </button>
          }
        >
          <div className="hud-scroll -my-1 max-h-[34vh]">
            {log.length === 0 ? (
              <p className="py-1 font-serif text-[11px] italic text-th-muted">
                Nothing on the wire yet — history is being written.
              </p>
            ) : (
              log.map((e) => (
                <div key={e.id}>
                <button
                  onClick={() => setOpened(opened === e.id ? null : e.id)}
                  aria-expanded={opened === e.id}
                  className="block w-full border-l-2 text-left hover:bg-th-header py-1.5 pl-2 [&+&]:border-t [&+&]:border-t-steel/15"
                  style={{ borderLeftColor: severityColor[e.severity] }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase tracking-wider text-th-muted">{e.category}</span>
                    <span className="flex items-center gap-1">{e.pid !== undefined && <span role="button" title="Show on the map" className="border-th border-th-ink bg-th-header px-1.5 font-sans text-[10px] font-bold text-th-ink" onClick={(ev) => { ev.stopPropagation(); locate(e.pid!); }}>Locate</span>}<span className="font-mono text-[9px] tabular-nums text-th-muted">{e.gameDate}</span></span>
                  </div>
                  <div className="mt-0.5 font-sans text-[12px] leading-snug text-th-ink">{e.headline}</div>
                  {e.detail && <div className="mt-0.5 font-serif text-[10.5px] italic leading-snug text-th-muted">{e.detail}</div>}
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
        </Panel>
      )}
    </AnimatePresence>
  );
}
