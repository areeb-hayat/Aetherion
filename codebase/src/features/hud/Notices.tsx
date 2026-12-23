/** What happened, as a short column of round pictures at the right (docs/SPEC_SHIP.md 5): one for each kind, the red number says how many, questions first and at most six.
 *  A click opens the list beside it; a line opens the paper with the facts and what can be done. They leave after the turns of their kind (config/notices), or on Dismiss. */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { NOTICES, type NoticeKind } from '@/config/notices';
import { watchWarnings } from '@/features/notifications/alerts';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { eventMessage } from '@/features/theatre/gameMessages';
import { usePaperStore } from '@/features/theatre/paperStore';
import { openTopic } from '@/store/askOrder';
import { useNotificationStore, type Notice } from '@/store/notificationStore';
import { toastLine } from '@/store/pings';
import { useWorldStore } from '@/store/worldStore';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

/** The picture and the name of each kind. */
export const NOTICE_FACE: Record<NoticeKind, { icon: PaintedName; label: string }> = {
  answer: { icon: 'waiting', label: 'Waiting for our answer' }, offers: { icon: 'trade', label: 'Offers' }, battle: { icon: 'attack', label: 'Battles' }, war: { icon: 'war', label: 'The war' }, made: { icon: 'recruit', label: 'Units ready' },
  home: { icon: 'country', label: 'At home' }, supplies: { icon: 'stocks', label: 'Our stocks' }, money: { icon: 'money', label: 'Our money' }, abroad: { icon: 'world', label: 'The world' }, secret: { icon: 'spy', label: 'Secret service' },
  race: { icon: 'goal', label: 'Rivals and races' },
  works: { icon: 'build', label: 'Works finished' }, forces: { icon: 'forces', label: 'Our units' }, trade: { icon: 'trade', label: 'Trade' }, said: { icon: 'talk', label: 'What was said' }, account: { icon: 'chronicle', label: 'The week' },
};
/** Pictures in the column. */
export const MOST = 6;

function List({ kind, list, onClose }: { kind: NoticeKind; list: readonly Notice[]; onClose: () => void }) {
  const [said, setSaid] = useState('');
  return (
    <motion.section data-testid="notice-list" aria-label={NOTICE_FACE[kind].label} initial={{ x: 16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: M.duration.fast, ease: M.ease.out }}
      className="on-paper absolute right-full top-0 mr-3 w-80 overflow-hidden rounded-card bg-th-panel text-left text-th-ink shadow-th-card">
      <header className="flex min-h-12 items-center gap-2 border-b border-th-hair px-4"><h2 className="min-w-0 flex-1 truncate font-title text-th-title">{NOTICE_FACE[kind].label}</h2>
        <button data-noorder aria-label="Close" onClick={onClose} className="-mr-2 grid h-8 w-8 place-items-center rounded-th bg-transparent hover:bg-th-header"><Icon name="close" size={16} /></button></header>
      <div className="hud-scroll max-h-80 overflow-y-auto p-2">
        {list.flatMap((n) => {
          const act = n.kind === 'made' ? noticeChoices(n.items[0])[0] : undefined;
          return n.items.map((e, i) => (
            <div key={e.id} data-testid="notice" data-kind={n.kind} className="flex items-center gap-2">
              <button data-noorder data-testid="notice-line" title="Open" onClick={() => { onClose(); if (e.topic) openTopic(e.topic); else usePaperStore.getState().open(eventMessage(e)); }} className="min-h-8 min-w-0 flex-1 rounded-th bg-transparent px-2 py-2 text-left leading-tight hover:bg-th-header">
                <span className={`block text-th-row ${e.severity === 'CRITICAL' || e.severity === 'HIGH' ? /^Victory|^We took|\bwon\b/.test(e.headline) ? 'font-semibold text-th-good' : 'font-semibold text-th-war' : ''}`}>{toastLine(e.headline, 14)}</span>
                <span className="block text-th-micro text-th-muted">{act && i === 0 ? said || act.hint : e.gameDate}{n.left <= 1 ? ', gone after this turn' : ''}</span>
              </button>
              {act && i === 0 && <button data-testid="notice-act" title={act.hint} onClick={() => setSaid(act.run() ?? '')} className="min-h-8 shrink-0 rounded-th bg-th-action px-3 text-th-row font-semibold text-th-onAction">{act.label}</button>}
            </div>
          ));
        })}
      </div>
      <button data-noorder data-testid="notice-dismiss" onClick={() => { onClose(); for (const n of list) useNotificationStore.getState().dismiss(n.id); }} className="min-h-10 w-full border-t border-th-hair bg-transparent text-th-row font-semibold hover:bg-th-header">{list.length > 1 || list[0].items.length > 1 ? 'Dismiss all' : 'Dismiss'}</button>
    </motion.section>
  );
}

export function Notices() {
  const toasts = useNotificationStore((s) => s.toasts), world = useWorldStore((s) => s.loaded), [open, setOpen] = useState<NoticeKind | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => (world ? watchWarnings() : undefined), [world]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(null); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(null); } };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); };
  }, [open]);
  const by = new Map<NoticeKind, Notice[]>();
  // the week has its own paper (WeekCard); its full account is kept in the chronicle
  for (const n of [...toasts].reverse()) if (n.kind !== 'account') by.set(n.kind, [...(by.get(n.kind) ?? []), n]);
  const all = [...by].sort((a, b) => NOTICES[a[0]].order - NOTICES[b[0]].order), kinds = all.slice(0, MOST), rest = all.slice(MOST).reduce((n, [, l]) => n + l.reduce((m, x) => m + x.items.length, 0), 0);
  return (
    <div ref={box} data-hud data-hud-name="notices" data-testid="notices" className="on-bar pointer-events-auto flex flex-col items-center gap-2 text-th-ink">
      <AnimatePresence initial={false}>
        {kinds.map(([kind, list]) => {
          const n = list.reduce((m, x) => m + x.items.length, 0), face = NOTICE_FACE[kind], first = toastLine(list[0].items[0].headline, 12);
          return (
            <motion.div key={kind} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: M.duration.base, ease: M.ease.out }} className="relative">
              <button data-noorder data-notice={kind} aria-label={`${face.label}: ${n}`} aria-expanded={open === kind} title={`${face.label}: ${first}${n > 1 ? ` and ${n - 1} more` : ''}`} onClick={() => setOpen(open === kind ? null : kind)}
                className={`grid h-12 w-12 place-items-center rounded-full bg-th-panel shadow-th-card transition duration-th hover:bg-th-header ${kind === 'answer' ? 'ring-2 ring-th-action' : 'ring-1 ring-th-hair'}`}><Painted name={face.icon} size={32} /></button>
              <span className="pointer-events-none absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#b5402f] px-1 text-th-micro font-semibold text-white">{n > 99 ? '99' : n}</span>
              {open === kind && <List kind={kind} list={list} onClose={() => setOpen(null)} />}
            </motion.div>
          );
        })}
      </AnimatePresence>
      {rest > 0 && <span className="rounded-th bg-th-panel px-2 py-1 text-th-micro">{rest} more</span>}
    </div>
  );
}
