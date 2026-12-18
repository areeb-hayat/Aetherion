/** Calm Brutal kit — Modal and Toast (panel style). */
import type { ReactNode } from 'react';
import { Panel, Chip, type Tone } from './basics';

/** A panel on a 60% scrim. Click the scrim (or ✕) to close. */
export function Modal({
  title, onClose, children, footer, width = '32rem',
}: { title: ReactNode; onClose?: () => void; children: ReactNode; footer?: ReactNode; width?: string }) {
  return (
    <div
      data-hud
      onClick={onClose}
      className="pointer-events-auto absolute inset-0 z-50 grid place-items-center bg-th-page/60"
    >
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{ width }} className="max-h-[88vh] max-w-[94vw]">
        <Panel
          title={title}
          footer={footer}
          headerRight={onClose && <button onClick={onClose} aria-label="Close" className="text-th-muted transition-colors duration-th hover:text-th-ink">✕</button>}
          bodyClassName="max-h-[70vh] overflow-y-auto p-3"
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
      <div className="flex items-start gap-2 p-2.5 text-th-row">
        <Chip tone={tone}>{tag}</Chip>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{title}</div>
          {detail && <div className="mt-0.5 text-th-label text-th-muted">{detail}</div>}
        </div>
        {onClose && <button onClick={onClose} aria-label="Dismiss" className="text-th-muted hover:text-th-ink">✕</button>}
      </div>
    </Panel>
  );
}
