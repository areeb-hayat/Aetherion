import type { ReactNode } from 'react';
import { Icon } from '@/ui/icons';

/** The frame of every card on the right: what it is, a way out, and what it holds. */
export function CardFrame({ title, icon, onClose, back, children }: { title: string; icon?: ReactNode; onClose: () => void; back?: () => void; children: ReactNode }) {
  return (
    <section data-card-title={title} aria-label={title} className="text-th-ink">
      <header className="sticky top-0 z-10 flex min-h-11 items-center gap-2 border-b border-th-hair bg-th-header px-2.5">
        {back && <button aria-label="Back" title="Back to the list" onClick={back} className="-ml-1 grid h-9 w-8 place-items-center hover:bg-th-panel">‹</button>}
        {icon}
        <h2 className="min-w-0 flex-1 truncate text-th-title font-bold">{title}</h2>
        <button data-noorder aria-label="Close" title="Close (Esc)" onClick={onClose} className="-mr-1.5 grid h-10 w-10 place-items-center hover:bg-th-panel"><Icon name="close" size={16} /></button>
      </header>
      <div className="p-2.5">{children}</div>
    </section>
  );
}

/** One thing that can be done now: what it costs, how long, at what odds; greyed with the reason when it cannot. */
export interface Verb { label: string; sub?: string; why?: string | null; /** What it is, on hover. */ tip?: string; run: () => void; main?: boolean }
export function Verbs({ list }: { list: readonly Verb[] }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {list.map((v) => (
        <button key={v.label} title={v.tip} disabled={!!v.why} onClick={v.run} className={`flex min-h-11 flex-col justify-center border-th border-th-ink px-2 py-1 text-left leading-tight disabled:cursor-default ${v.why ? 'bg-th-header text-th-muted' : v.main ? 'bg-th-action text-th-onAction shadow-th-btn' : 'bg-th-panel shadow-th-btn hover:bg-th-header'}`}>
          <b className="text-th-row">{v.label}</b>{(v.why || v.sub) && <span className="text-th-micro">{v.why || v.sub}</span>}
        </button>
      ))}
    </div>
  );
}
/** A number with where it comes from on hover. */
export function Stat({ label, value, why, bad }: { label: string; value: ReactNode; why?: string; bad?: boolean }) {
  return <div title={why} className="flex items-baseline justify-between gap-2 border-b border-dashed border-th-hair py-1 text-th-row"><span className="text-th-muted">{label}</span><b className={`text-right ${bad ? 'text-th-war' : ''}`}>{value}</b></div>;
}
