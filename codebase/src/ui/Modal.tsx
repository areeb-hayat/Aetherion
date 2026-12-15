/** Shared front-of-house modal frame (title, close, scrim). Bare on purpose. */
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

export function Modal({ title, onClose, children, width = '32rem' }: { title: string; onClose?: () => void; children: ReactNode; width?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="pointer-events-auto absolute inset-0 z-50 grid place-items-center bg-ink/70 backdrop-blur-sm"
      onClick={onClose}
      data-hud
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width }}
        className="max-h-[88vh] max-w-[94vw] overflow-y-auto rounded-md bg-gradient-to-b from-gold/40 via-steel/45 to-steel/20 p-px shadow-[0_18px_60px_rgba(0,0,0,0.6)]"
      >
        <div className="rounded-[7px] bg-gradient-to-b from-navy/95 to-ink/95">
          <header className="flex items-center justify-between px-4 pb-2.5 pt-3">
            <h2 className="font-display text-[12px] font-semibold uppercase tracking-[0.26em] text-gold-light">{title}</h2>
            {onClose && (
              <button onClick={onClose} className="font-mono text-xs text-slate hover:text-gold-light" aria-label="Close">
                ✕
              </button>
            )}
          </header>
          <div className="h-px bg-gradient-to-r from-gold/50 via-steel/40 to-transparent" />
          <div className="p-4">{children}</div>
        </div>
      </div>
    </motion.div>
  );
}

export const btnCls =
  'rounded-sm border border-steel/60 bg-navy/80 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-slate transition-colors hover:border-gold/60 hover:text-gold-light disabled:cursor-default disabled:opacity-40 disabled:hover:border-steel/60 disabled:hover:text-slate';
export const btnPrimaryCls =
  'rounded-sm border border-gold/60 bg-gold/15 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-gold-light transition-colors hover:bg-gold/25 disabled:cursor-default disabled:opacity-40';
