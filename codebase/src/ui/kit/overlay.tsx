/** A sheet over everything, and a short message. */
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '@/ui/icons';
import { Panel, Chip, type Tone } from './basics';

/** A panel on a 60% scrim. Click the scrim (or ✕) to close. */
export function Modal({
  title, onClose, children, footer, width = '32rem', esc,
}: { /** Esc closes it. (The screens of App and those that take keys of their own see to it themselves.) */ esc?: boolean; title: ReactNode; onClose?: () => void; children: ReactNode; footer?: ReactNode; width?: string }) {
  const away = useRef(onClose); away.current = onClose;
  useEffect(() => {
    if (!esc) return;
    const key = (e: KeyboardEvent) => { if (e.code !== 'Escape' || !away.current) return; e.preventDefault(); e.stopImmediatePropagation(); away.current(); };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [esc]);
  return (
    <div
      data-hud
      onClick={onClose}
      className="pointer-events-auto absolute inset-0 z-50 grid place-items-center bg-black/60"
    >
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{ width }} className="max-h-[88vh] max-w-[94vw]">
        <Panel
          title={title}
          footer={footer}
          headerRight={onClose && <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-th bg-transparent text-th-muted hover:bg-th-header hover:text-th-ink"><Icon name="close" size={16} /></button>}
          bodyClassName="max-h-[70vh] overflow-y-auto p-4"
        >
          {children}
        </Panel>
      </div>
    </div>
  );
}

/** Panel-style toast with a severity chip. */
export function Toast({ tone = 'neutral', tag, title, detail, onClose }: { tone?: Tone; tag: string; title: ReactNode; detail?: ReactNode; onClose?: () => void }) {
  return (
    <Panel card className="w-72">
      <div className="flex items-start gap-2 p-3 text-th-row">
        <Chip tone={tone}>{tag}</Chip>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{title}</div>
          {detail && <div className="mt-1 text-th-label text-th-muted">{detail}</div>}
        </div>
        {onClose && <button onClick={onClose} aria-label="Dismiss" className="grid h-8 w-8 place-items-center rounded-th bg-transparent text-th-muted hover:bg-th-header"><Icon name="close" size={16} /></button>}
      </div>
    </Panel>
  );
}
