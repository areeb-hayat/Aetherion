import type { ReactNode } from 'react';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

/** The frame of every card: what it is, a way out, and what it holds. The head stays while the rest scrolls. */
export function CardFrame({ title, icon, onClose, back, children }: { title: string; icon?: ReactNode; onClose: () => void; back?: () => void; children: ReactNode }) {
  return (
    <section data-card-title={title} aria-label={title} className="text-th-ink">
      <header className="sticky top-0 z-10 flex min-h-12 items-center gap-2 border-b border-th-hair bg-th-panel px-4 py-2">
        {back && <button aria-label="Back" title="Back" onClick={back} className="-ml-2 grid h-8 w-8 rotate-180 place-items-center rounded-th bg-transparent hover:bg-th-header"><Icon name="right" size={16} /></button>}
        {icon}
        <h2 className="min-w-0 flex-1 truncate font-title text-th-title">{title}</h2>
        <button data-noorder aria-label="Close" title="Close (Esc)" onClick={onClose} className="-mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-th bg-transparent hover:bg-th-header"><Icon name="close" size={16} /></button>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

/** One thing that can be done now: what it costs, how long, at what odds; greyed with the reason when it cannot. */
export interface Verb { label: string; icon?: PaintedName; sub?: string; why?: string | null; /** What it is, on hover. */ tip?: string; run: () => void; main?: boolean }
export function Verbs({ list }: { list: readonly Verb[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {list.map((v) => (
        <button key={v.label} title={v.tip} disabled={!!v.why} onClick={v.run} className={`flex min-h-10 items-center gap-2 rounded-th px-3 py-2 text-left leading-tight transition duration-th disabled:cursor-default ${v.why ? 'bg-th-header text-th-muted' : v.main ? 'bg-th-action text-th-onAction hover:brightness-105' : 'bg-th-header hover:brightness-95'}`}>
          {v.icon && <Painted name={v.icon} size={24} className={v.why ? 'opacity-50 grayscale' : ''} />}
          <span className="min-w-0"><b className="block text-th-row">{v.label}</b>{(v.why || v.sub) && <span className="block text-th-row">{v.why || v.sub}</span>}</span>
        </button>
      ))}
    </div>
  );
}
/** A number with where it comes from on hover. */
export function Stat({ label, value, why, bad }: { label: ReactNode; value: ReactNode; why?: string; bad?: boolean }) {
  return <div title={why} className="flex min-h-8 items-center justify-between gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0"><span className="text-th-muted">{label}</span><b className={`text-right ${bad ? 'text-th-war' : ''}`}>{value}</b></div>;
}
