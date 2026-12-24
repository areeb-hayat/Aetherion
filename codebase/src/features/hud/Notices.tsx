/** What happened, as paper cards at the bottom right: the person who brings it, cut from paper, the words, and what can be done at once. Questions first; three cards stand,
 *  the rest is a click away. While a card about something else is open beside them they fold into a column of small squares, one for each kind. They leave after the turns of
 *  their kind (config/notices), or on Dismiss. */
import { forwardRef, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M, tc } from '@/config/tokens';
import { CARD_LINES, NOTICES, type NoticeKind } from '@/config/notices';
import { watchWarnings } from '@/features/notifications/alerts';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { departmentOf } from '@/features/theatre/DepartmentRegistry';
import { eventMessage, speakerOfEvent } from '@/features/theatre/gameMessages';
import { toneOfEvent } from '@/features/theatre/MessageThemeResolver';
import { usePaperStore } from '@/features/theatre/paperStore';
import { openTopic } from '@/store/askOrder';
import { useNotificationStore, type Notice } from '@/store/notificationStore';
import { toastLine } from '@/store/pings';
import { useSettingsStore } from '@/store/settingsStore';
import { useWorldStore } from '@/store/worldStore';
import { Button } from '@/ui/kit';
import type { GameEvent } from '@/types';
import { useOpenCard } from './Dock';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

/** The picture and the name of each kind. */
export const NOTICE_FACE: Record<NoticeKind, { icon: PaintedName; label: string }> = {
  answer: { icon: 'waiting', label: 'Waiting for our answer' }, offers: { icon: 'trade', label: 'Offers' }, battle: { icon: 'attack', label: 'Battles' }, war: { icon: 'war', label: 'The war' }, made: { icon: 'recruit', label: 'Units ready' },
  home: { icon: 'country', label: 'At home' }, supplies: { icon: 'stocks', label: 'Our stocks' }, money: { icon: 'money', label: 'Our money' }, abroad: { icon: 'world', label: 'The world' }, secret: { icon: 'spy', label: 'Secret service' },
  race: { icon: 'goal', label: 'Rivals and races' },
  works: { icon: 'build', label: 'Works finished' }, forces: { icon: 'forces', label: 'Our units' }, trade: { icon: 'trade', label: 'Trade' }, said: { icon: 'talk', label: 'What was said' }, account: { icon: 'chronicle', label: 'The week' },
};
/** Squares in the folded column, and cards standing whole. */
export const MOST = 6, FULL = 3;
const read = (e: GameEvent) => (e.topic ? openTopic(e.topic) : usePaperStore.getState().open(eventMessage(e)));
const grave = (e: GameEvent) => (/^Victory|^We took|\bwon\b/.test(e.headline) ? tc.good : e.severity === 'CRITICAL' || e.severity === 'HIGH' ? tc.war : e.severity === 'MEDIUM' ? tc.action : tc.muted);

function List({ kind, list, onClose }: { kind: NoticeKind; list: readonly Notice[]; onClose: () => void }) {
  const [said, setSaid] = useState('');
  return (
    <motion.section data-testid="notice-list" aria-label={NOTICE_FACE[kind].label} initial={{ x: 16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: M.duration.fast, ease: M.ease.out }}
      className="absolute right-full top-0 mr-4 w-80 overflow-hidden border-th border-th-line bg-th-panel text-left text-th-ink shadow-th-card">
      <header className="flex min-h-12 items-center gap-2 border-b-th border-th-line bg-th-header px-4"><h2 className="min-w-0 flex-1 truncate font-title text-th-title">{NOTICE_FACE[kind].label}</h2>
        <button data-noorder aria-label="Close" onClick={onClose} className="-mr-2 grid h-8 w-8 place-items-center bg-transparent hover:bg-th-header"><Icon name="close" size={16} /></button></header>
      <div className="hud-scroll max-h-80 overflow-y-auto p-2">
        {list.flatMap((n) => {
          const act = n.kind === 'made' ? noticeChoices(n.items[0])[0] : undefined;
          return n.items.map((e, i) => (
            <div key={e.id} data-testid="notice" data-kind={n.kind} className="flex items-center gap-2">
              <button data-noorder data-testid="notice-line" title="Open" onClick={() => { onClose(); read(e); }} className="min-h-8 min-w-0 flex-1 bg-transparent px-2 py-2 text-left leading-tight hover:bg-th-header">
                <span className={`block text-th-row ${e.severity === 'CRITICAL' || e.severity === 'HIGH' ? /^Victory|^We took|\bwon\b/.test(e.headline) ? 'font-semibold text-th-good' : 'font-semibold text-th-war' : ''}`}>{toastLine(e.headline, 14)}</span>
                <span className="block text-th-micro text-th-muted">{act && i === 0 ? said || act.hint : e.gameDate}{n.left <= 1 ? ', gone after this turn' : ''}</span>
              </button>
              {act && i === 0 && <button data-testid="notice-act" title={act.hint} onClick={() => setSaid(act.run() ?? '')} className="min-h-8 shrink-0 bg-th-action px-3 text-th-row font-semibold text-th-onAction">{act.label}</button>}
            </div>
          ));
        })}
      </div>
      <button data-noorder data-testid="notice-dismiss" onClick={() => { onClose(); for (const n of list) useNotificationStore.getState().dismiss(n.id); }} className="min-h-10 w-full border-t border-th-hair bg-transparent text-th-row font-semibold hover:bg-th-header">{list.length > 1 || list[0].items.length > 1 ? 'Dismiss all' : 'Dismiss'}</button>
    </motion.section>
  );
}

/** One notice: who brings it, when, what, and the one thing that can be done from here. */
const Card = forwardRef<HTMLElement, { n: Notice }>(function Card({ n }, ref) {
  const night = useSettingsStore((s) => s.light === 'night'), [all, setAll] = useState(false), [said, setSaid] = useState('');
  const act = n.kind === 'made' ? noticeChoices(n.items[0])[0] : undefined, many = n.items.length > 1, lines = all ? n.items : n.items.slice(0, CARD_LINES), rest = n.items.length - lines.length;
  useEffect(() => setSaid(''), [n.items[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const speaker = speakerOfEvent(n), tone = toneOfEvent(n);
  return (
    <motion.article ref={ref} layout data-testid="notice" data-kind={n.kind} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: M.duration.base, ease: M.ease.out }}
      className="flex w-full shrink-0 border-th border-th-line bg-th-panel text-th-ink shadow-th-card">
      <div className="relative w-[72px] shrink-0 overflow-hidden border-r-th border-th-line" style={{ background: departmentOf(speaker.department).sheetA[night ? 1 : 0] }}>
        <CharacterRenderer person={speaker} expression={tone.expression} bust className="absolute bottom-0 left-0 h-20 w-full" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col" style={{ borderTop: `4px solid ${grave(n)}` }}>
        <button data-noorder data-plain title={many ? 'Show them all' : 'Open'} onClick={() => (many ? setAll(!all) : read(n.items[0]))} className="block w-full flex-1 px-3 pb-1 pt-2 text-left hover:bg-th-header">
          <span className="flex items-baseline justify-between gap-2 text-th-micro text-th-muted"><span className="truncate">{speaker.name}</span><span className="shrink-0">{n.left <= 1 ? 'Last turn' : n.gameDate}</span></span>
          <span className="mt-1 line-clamp-3 block text-th-row font-semibold leading-snug">{toastLine(n.headline, 14)}</span>
          {act && <span className="block text-th-micro text-th-muted">{said || act.hint}</span>}
        </button>
        {many && (
          <ul className={all ? 'hud-scroll max-h-56 overflow-y-auto' : ''}>
            {lines.map((e) => <li key={e.id}><button data-noorder data-plain data-testid="notice-line" title="Open" onClick={() => read(e)} className="flex min-h-8 w-full items-center border-t border-th-hair px-3 py-1 text-left text-th-micro leading-tight hover:bg-th-header" style={{ boxShadow: `inset 4px 0 0 ${grave(e)}` }}>{toastLine(e.headline, 14)}</button></li>)}
            {rest > 0 && <li><button data-noorder data-plain onClick={() => setAll(true)} className="min-h-8 w-full border-t border-th-hair px-3 text-left text-th-micro font-semibold text-th-muted hover:bg-th-header">And {rest} more</button></li>}
          </ul>
        )}
        <div className="flex gap-2 px-3 pb-3 pt-1">
          {act && <Button data-testid="notice-act" kind="primary" title={act.hint} onClick={() => setSaid(act.run() ?? '')}>{act.label}</Button>}
          {!act && !many && <Button data-noorder data-testid="notice-open" kind={n.kind === 'answer' ? 'primary' : 'secondary'} onClick={() => read(n.items[0])}>{n.kind === 'answer' ? 'Answer' : 'Open'}</Button>}
          <Button data-noorder data-testid="notice-dismiss" onClick={() => useNotificationStore.getState().dismiss(n.id)}>Dismiss</Button>
        </div>
      </div>
    </motion.article>
  );
});

export function Notices() {
  const toasts = useNotificationStore((s) => s.toasts), world = useWorldStore((s) => s.loaded), folded = useOpenCard(), [all, setAll] = useState(false);
  useEffect(() => (world ? watchWarnings() : undefined), [world]);
  // the week has its own paper (WeekCard); its full account is kept in the chronicle. What needs an answer first, then by kind, newest first
  const order = [...toasts].reverse().filter((n) => n.kind !== 'account').sort((a, b) => NOTICES[a.kind].order - NOTICES[b.kind].order), shown = all ? order : order.slice(0, FULL);
  if (folded) return <Folded list={order} />;
  if (!order.length) return null;
  return (
    <section data-hud data-hud-name="notices" data-testid="notices" aria-label="Notices" className="pointer-events-auto flex max-h-full w-[340px] flex-col gap-3 self-end">
      {order.length > FULL && <Button data-noorder data-testid="notice-all" className="shrink-0 self-end" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `All ${order.length} notices`}</Button>}
      <div className={`flex min-h-0 flex-col gap-3 pb-1 pr-1 ${all ? 'hud-scroll overflow-y-auto' : ''}`}>
        <AnimatePresence initial={false} mode="popLayout">{shown.map((n) => <Card key={n.id} n={n} />)}</AnimatePresence>
      </div>
    </section>
  );
}

function Folded({ list: order }: { list: readonly Notice[] }) {
  const [open, setOpen] = useState<NoticeKind | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(null); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(null); } };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); };
  }, [open]);
  const by = new Map<NoticeKind, Notice[]>();
  for (const n of order) by.set(n.kind, [...(by.get(n.kind) ?? []), n]);
  const all = [...by].sort((a, b) => NOTICES[a[0]].order - NOTICES[b[0]].order), kinds = all.slice(0, MOST), rest = all.slice(MOST).reduce((n, [, l]) => n + l.reduce((m, x) => m + x.items.length, 0), 0);
  return (
    <div ref={box} data-hud data-hud-name="notices" data-testid="notices" className="pointer-events-auto flex flex-col items-center gap-2 text-th-ink">
      <AnimatePresence initial={false}>
        {kinds.map(([kind, list]) => {
          const n = list.reduce((m, x) => m + x.items.length, 0), face = NOTICE_FACE[kind], first = toastLine(list[0].items[0].headline, 12);
          return (
            <motion.div key={kind} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: M.duration.base, ease: M.ease.out }} className="relative">
              <button data-noorder data-notice={kind} aria-label={`${face.label}: ${n}`} aria-expanded={open === kind} title={`${face.label}: ${first}${n > 1 ? ` and ${n - 1} more` : ''}`} onClick={() => setOpen(open === kind ? null : kind)}
                className={`grid h-11 w-11 place-items-center border-th border-th-line bg-th-panel shadow-th-btn transition duration-th hover:bg-th-header ${kind === 'answer' ? 'bg-th-action' : ''}`}><Painted name={face.icon} size={24} /></button>
              <span className="pointer-events-none absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center bg-th-ink px-1 text-th-micro font-semibold text-th-panel">{n > 99 ? '99' : n}</span>
              {open === kind && <List kind={kind} list={list} onClose={() => setOpen(null)} />}
            </motion.div>
          );
        })}
      </AnimatePresence>
      {rest > 0 && <span className="bg-th-panel px-2 py-1 text-th-micro">{rest} more</span>}
    </div>
  );
}
