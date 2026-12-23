/** Calm Brutal kit — the building blocks (docs/DESIGN.md §3). Tokens only:
 *  every colour/shape/duration is a th-* Tailwind class backed by the theme variables. */
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

export type Tone = 'good' | 'war' | 'info' | 'neutral';

const chipTone: Record<Tone, string> = {
  good: 'bg-th-chip-good-bg text-th-chip-good-text',
  war: 'bg-th-chip-war-bg text-th-chip-war-text',
  info: 'bg-th-chip-info-bg text-th-chip-info-text',
  neutral: 'bg-th-chip-neutral-bg text-th-chip-neutral-text',
};
const toneFill: Record<Tone, string> = { good: 'bg-th-good', war: 'bg-th-war', info: 'bg-th-info', neutral: 'bg-th-muted' };

/** Container: heavy outline + offset shadow. Optional header strip and footer bar. */
export function Panel({
  title, headerRight, footer, children, className = '', card = false, bodyClassName = '',
}: {
  title?: ReactNode; headerRight?: ReactNode; footer?: ReactNode; children?: ReactNode;
  className?: string; bodyClassName?: string; card?: boolean;
}) {
  return (
    <section
      data-hud
      className={`pointer-events-auto rounded-th border-th border-th-ink bg-th-panel text-th-ink ${card ? 'shadow-th-card' : 'shadow-th-panel'} ${className}`}
    >
      {title !== undefined && (
        <header className="flex items-center justify-between rounded-t-th border-b border-th-hair bg-th-header px-2.5 py-1.5">
          <h2 className="font-sans text-th-title font-semibold">{title}</h2>
          {headerRight}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
      {footer && <footer className="rounded-b-th border-t border-th-hair bg-th-header px-2.5 py-1.5 text-th-label text-th-muted">{footer}</footer>}
    </section>
  );
}

/** A flat row: name left, optional chip, number right (mono). Hairline divider, no outline. */
export function Row({
  name, chip, value, onClick, active, children,
}: { name: ReactNode; chip?: ReactNode; value?: ReactNode; onClick?: () => void; active?: boolean; children?: ReactNode }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`flex w-full flex-wrap items-center gap-x-2 gap-y-1 border-b border-th-hair px-2.5 py-[5px] text-left text-th-row transition-colors duration-th last:border-b-0 ${
        onClick ? 'cursor-pointer hover:bg-th-header' : ''
      } ${active ? 'bg-th-header' : ''}`}
    >
      <span className="min-w-[7rem] flex-1 truncate">{name}</span>
      {chip}
      {value !== undefined && <span className="shrink-0 text-right font-mono tabular-nums">{value}</span>}
      {children}
    </Tag>
  );
}

export function Chip({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-th-chip px-1.5 py-px text-th-label font-medium ${chipTone[tone]}`}>{children}</span>
  );
}

type BtnKind = 'primary' | 'secondary' | 'danger';
const btnKind: Record<BtnKind, string> = {
  primary: 'border-th border-th-ink bg-th-action text-th-onAction shadow-th-btn',
  secondary: 'border-th border-th-ink bg-th-panel text-th-ink',
  danger: 'border-th border-th-ink bg-th-war text-th-page shadow-th-btn',
};
/** primary = ochre (the one main action per panel), secondary = outline only, danger = brick. */
export function Button({
  kind = 'secondary', className = '', ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind }) {
  return (
    <button
      className={`rounded-th px-2.5 py-1 text-th-row font-semibold transition-transform duration-th ease-out select-none hover:-translate-y-px active:translate-y-px disabled:cursor-default disabled:opacity-40 disabled:hover:translate-y-0 ${btnKind[kind]} ${className}`}
      {...rest}
    />
  );
}

/** Supply, morale, stability, exhaustion… 0..1; flat fill in a 2px outline. */
export function Meter({ value, tone = 'good', label }: { value: number; tone?: Tone; label?: ReactNode }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="flex items-center gap-2 text-th-label">
      {label && <span className="w-20 shrink-0 text-th-muted">{label}</span>}
      <div className="h-[var(--th-meter-h)] flex-1 rounded-th-chip border-th border-th-ink bg-th-panel" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={v}>
        <div className={`h-full ${toneFill[tone]}`} style={{ width: `${v * 100}%` }} />
      </div>
      <span className="w-9 text-right font-mono tabular-nums">{Math.round(v * 100)}</span>
    </div>
  );
}

/** Flat tabs: the active one is underlined with a 2px ink rule. */
export function Tabs<T extends string>({
  tabs, value, onChange,
}: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" className="flex border-b border-th-hair">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          className={`-mb-px border-b-th px-2.5 py-1 text-th-row transition-colors duration-th ${
            t.id === value ? 'border-th-ink font-semibold text-th-ink' : 'border-transparent text-th-muted hover:text-th-ink'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Panel-style hover tip. Wrap any element. */
const tipAt = {
  bottom: 'left-1/2 top-full mt-1 -translate-x-1/2',
  top: 'bottom-full left-1/2 mb-1 -translate-x-1/2',
  right: 'left-full top-1/2 ml-1.5 -translate-y-1/2',
  left: 'right-full top-1/2 mr-1.5 -translate-y-1/2',
};
export function Tooltip({ tip, children, side = 'bottom' }: { tip: ReactNode; children: ReactNode; side?: keyof typeof tipAt }) {
  const [on, setOn] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)} onClick={() => setOn(false)} onFocus={(e) => setOn(e.target.matches(':focus-visible'))} onBlur={() => setOn(false)}>
      {children}
      {on && (
        <span role="tooltip" className={`pointer-events-none absolute z-50 w-max max-w-[16rem] ${tipAt[side]} rounded-th border-th border-th-ink bg-th-panel px-2 py-1 text-th-label text-th-ink shadow-th-card`}>
          {tip}
        </span>
      )}
    </span>
  );
}

/** Square-thumb slider over a native range input. */
export function Slider({
  value, onChange, min = 0, max = 1, step = 0.05, label, show,
}: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label?: ReactNode; show?: (v: number) => ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-th-row">
      {label && <span className="w-24 shrink-0 text-th-muted">{label}</span>}
      <input type="range" className="th-slider flex-1" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="w-10 text-right font-mono tabular-nums">{show ? show(value) : Math.round(value * 100)}</span>
    </label>
  );
}

/** Boxed toggle with a flat ochre fill when on. */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex items-center gap-2 text-th-row">
      <span className={`inline-flex h-4 w-8 items-center rounded-th-chip border-th border-th-ink px-px transition-colors duration-th ${on ? 'bg-th-action justify-end' : 'bg-th-panel justify-start'}`}>
        <span className="h-2.5 w-2.5 bg-th-ink" />
      </span>
      {label}
    </button>
  );
}

/** Sortable table: header row on the header tint, rows flat with hairlines. */
export interface Col<R> { key: string; head: ReactNode; cell: (r: R) => ReactNode; num?: boolean; sort?: (a: R, b: R) => number }
export function Table<R>({ cols, rows, rowKey, onRow }: { cols: Col<R>[]; rows: R[]; rowKey: (r: R) => string; onRow?: (r: R) => void }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const col = cols.find((c) => c.key === sort?.key);
  const data = col?.sort && sort ? [...rows].sort((a, b) => col.sort!(a, b) * sort.dir) : rows;
  return (
    <table className="w-full border-collapse text-th-row">
      <thead>
        <tr className="bg-th-header text-th-label text-th-muted">
          {cols.map((c) => (
            <th key={c.key} className={`px-2.5 py-1 font-medium ${c.num ? 'text-right' : 'text-left'}`}>
              {c.sort ? (
                <button onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: (-sort.dir) as 1 | -1 } : { key: c.key, dir: 1 })}>
                  {c.head}{sort?.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
                </button>
              ) : c.head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((r) => (
          <tr key={rowKey(r)} tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r); } : undefined} onClick={onRow ? () => onRow(r) : undefined} className={`border-t border-th-hair ${onRow ? 'cursor-pointer hover:bg-th-header' : ''}`}>
            {cols.map((c) => (
              <td key={c.key} className={`px-2.5 py-[5px] ${c.num ? 'text-right font-mono tabular-nums' : ''}`}>{c.cell(r)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
