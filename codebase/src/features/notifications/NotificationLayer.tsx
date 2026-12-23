/** The notices, at the foot of the right side (TDD Ch.09; S10, S13). One card for each kind of thing that happened to our country in a turn; a card of several reports
 *  lists them, and each line opens its own. Click and the speaker's full card opens on the stage, with the facts and what can be done about them as its buttons. Questions
 *  stand on top until they are answered; the rest leaves after the turns of its kind (config/notices), or on Dismiss. */
import { forwardRef, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNotificationStore, type Notice } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { watchWarnings } from './alerts';
import { noticeChoices } from './noticeChoices';
import { motion as M, tc } from '@/config/tokens';
import { CARD_LINES, NOTICES } from '@/config/notices';
import { useSettingsStore } from '@/store/settingsStore';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { departmentOf } from '@/features/theatre/DepartmentRegistry';
import { eventMessage, speakerOfEvent } from '@/features/theatre/gameMessages';
import { toneOfEvent } from '@/features/theatre/MessageThemeResolver';
import { usePaperStore } from '@/features/theatre/paperStore';
import { toastLine } from '@/store/pings';
import type { GameEvent, Severity } from '@/types';

const severityColor: Record<Severity, string> = {
  CRITICAL: tc.war,
  HIGH: tc.war,
  MEDIUM: tc.actionText,
  LOW: tc.muted,
  INFO: tc.actionText,
};

const FULL = 3; // cards shown whole

export function NotificationLayer() {
  const toasts = useNotificationStore((s) => s.toasts);
  const [all, setAll] = useState(false);
  const world = useWorldStore((s) => s.loaded); // the names on the cards
  useEffect(() => (world ? watchWarnings() : undefined), [world]);

  // what needs an answer first, then by kind, newest first
  const order = [...toasts].reverse().sort((a, b) => NOTICES[a.kind].order - NOTICES[b.kind].order);
  const shown = all ? order : order.slice(0, FULL);
  const rest = order.length - FULL;
  /** Only Dismiss removes it; folding it or opening another leaves it waiting its turns. */
  const done = (id: string) => { useNotificationStore.getState().dismiss(id); };

  return (
    <div data-toasts data-testid="notices" className={`flex max-h-[38%] shrink-0 flex-col border-t-th border-th-ink bg-th-header text-th-ink ${toasts.length ? '' : 'hidden'}`}>
      <div className="flex min-h-9 shrink-0 items-center justify-between px-2.5"><b className="text-th-row">Notices ({order.length})</b>
        {rest > 0 && <button data-testid="notice-all" onClick={() => setAll(!all)} className="min-h-9 text-th-label font-semibold underline">{all ? 'Show fewer' : `Show all ${order.length}`}</button>}
      </div>
      <div className="hud-scroll flex min-h-0 flex-col gap-1.5 overflow-y-auto px-2 pb-2">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((t) => (
            <Card key={t.id} event={t} onDone={() => done(t.id)} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

const Card = forwardRef<HTMLDivElement, { event: Notice; onDone: () => void }>(function Card({ event, onDone }, ref) {
  const theme = useSettingsStore((s) => s.theme);
  const [all, setAll] = useState(false), [said, setSaid] = useState('');
  // units ready to recruit: the one button is on the card itself (A3)
  const act = event.kind === 'made' ? noticeChoices(event.items[0])[0] : undefined;
  useEffect(() => setSaid(''), [event.items[0]]); // the next squadron, the next base
  const many = event.items.length > 1, lines = all ? event.items : event.items.slice(0, CARD_LINES), rest = event.items.length - lines.length;
  const open = (e: GameEvent) => usePaperStore.getState().open(eventMessage(e));
  const speaker = speakerOfEvent(event);
  const tone = toneOfEvent(event);

  return (
    <motion.div
      ref={ref}
      layout
      data-hud
      data-testid="notice"
      data-kind={event.kind}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: M.duration.base, ease: M.ease.out }}
      className="pointer-events-auto relative flex w-full shrink-0 overflow-hidden rounded-th border-th border-th-ink bg-th-panel shadow-th-card"
    >
      <div
        className="relative w-16 shrink-0 self-stretch border-r-th border-th-ink"
        style={{ background: departmentOf(speaker.department).sheetA[theme === 'night' ? 1 : 0] }}
      >
        <CharacterRenderer person={speaker} expression={tone.expression} bust className="absolute bottom-0 left-0 h-[72px] w-full" />
      </div>
      <div className="min-w-0 flex-1" style={{ borderTop: `3px solid ${severityColor[event.severity]}` }}>
        <button onClick={() => (many ? setAll(!all) : open(event.items[0]))} title={many ? 'Show them all' : 'Open'} className={`block w-full py-1.5 pl-2.5 pr-2.5 text-left hover:bg-th-header ${many ? '' : 'min-h-[64px]'}`}>
          <span className="flex items-center justify-between gap-2 text-th-label text-th-muted">
            <span className="truncate">{speaker.name}</span>
            <span className="shrink-0 font-mono">{event.gameDate}</span>
          </span>
          <span className={`mt-0.5 block text-th-row leading-snug text-th-ink ${many ? 'font-bold' : ''}`}>{toastLine(event.headline, 12)}</span>
          {act && <span className="block text-th-label text-th-muted">{said || act.hint}</span>}
          {event.left <= 1 && <span className="block text-th-micro font-bold text-th-war">Gone after this turn</span>}
        </button>
        {many && (
          <ul className={all ? 'hud-scroll max-h-56 overflow-y-auto' : ''}>
            {lines.map((e) => (
              <li key={e.id}>
                <button data-testid="notice-line" onClick={() => open(e)} title="Open" className="flex min-h-8 w-full items-center border-t border-th-hair px-2.5 py-0.5 text-left text-th-label leading-tight text-th-ink hover:bg-th-header" style={{ boxShadow: `inset 3px 0 0 ${severityColor[e.severity]}` }}>{toastLine(e.headline, 14)}</button>
              </li>
            ))}
            {rest > 0 && <li><button onClick={() => setAll(true)} className="min-h-8 w-full border-t border-th-hair px-2.5 text-left text-th-label font-bold text-th-muted hover:bg-th-header">And {rest} more</button></li>}
          </ul>
        )}
        <div className="flex justify-end gap-1.5 px-1.5 py-1.5">
          {act && <button data-testid="notice-act" title={act.hint} onClick={() => setSaid(act.run() ?? '')} className="min-h-8 border-th border-th-ink bg-th-action px-2 text-th-label font-bold hover:bg-th-header">{act.label}</button>}
          <button data-testid="notice-dismiss" onClick={onDone} className="min-h-8 border-th border-th-ink bg-th-header px-2 text-th-label font-bold hover:bg-th-action">Dismiss</button>
        </div>
      </div>
    </motion.div>
  );
});
