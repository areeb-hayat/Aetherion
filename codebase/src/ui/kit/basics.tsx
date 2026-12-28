/** The building blocks (docs/DESIGN.md): paper cards with an ink outline and a hard shadow, buttons, rows, bars. Every colour, size and
 *  corner is a th-* class from config/tokens, so all of it follows day and night. */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

export type Tone = 'good' | 'war' | 'info' | 'neutral';

const chipTone: Record<Tone, string> = {
  good: 'bg-th-chip-good-bg text-th-chip-good-text',
  war: 'bg-th-chip-war-bg text-th-chip-war-text',
  info: 'bg-th-chip-info-bg text-th-chip-info-text',
  neutral: 'bg-th-chip-neutral-bg text-th-chip-neutral-text',
};
const toneFill: Record<Tone, string> = { good: 'bg-th-good', war: 'bg-th-war', info: 'bg-th-info', neutral: 'bg-th-muted' };

/** A paper card: an ink outline, a hard shadow, a heavy title. */
export function Panel({
  title, headerRight, footer, children, className = '', card = false, bodyClassName = '',
}: {
  title?: ReactNode; headerRight?: ReactNode; footer?: ReactNode; children?: ReactNode;
  className?: string; bodyClassName?: string; card?: boolean;
}) {
  return (
    <section
      data-hud
      className={`pointer-events-auto border-th border-th-line bg-th-panel text-th-ink ${card ? 'shadow-th-card' : 'shadow-th-panel'} ${className}`}
    >
      {title !== undefined && (
        <header className="flex min-h-12 items-center justify-between gap-2 border-b-th border-th-line bg-th-header px-4 py-2">
          <h2 className="min-w-0 font-title text-th-title">{title}</h2>
          {headerRight}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
      {footer && <footer className="border-t border-th-hair px-4 py-2 text-th-label text-th-muted">{footer}</footer>}
    </section>
  );
}

/** A row of 32: name left, optional chip, figure right. */
export function Row({
  icon, name, chip, value, onClick, active, children,
}: { icon?: PaintedName; name: ReactNode; chip?: ReactNode; value?: ReactNode; onClick?: () => void; active?: boolean; children?: ReactNode }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`flex w-full flex-wrap items-center gap-x-2 gap-y-1 min-h-8 border-b border-th-hair py-1 text-left text-th-row transition-colors duration-th last:border-b-0 ${
        onClick ? 'cursor-pointer hover:bg-th-header' : ''
      } ${active ? 'bg-th-header' : ''}`}
    >
      {icon && <Painted name={icon} size={20} />}
      <span className="min-w-[7rem] flex-1 truncate">{name}</span>
      {chip}
      {value !== undefined && <span className="shrink-0 text-right font-semibold">{value}</span>}
      {children}
    </Tag>
  );
}

export function Chip({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex min-h-5 items-center whitespace-nowrap border border-current px-2 text-th-label font-semibold ${chipTone[tone]}`}>{children}</span>
  );
}

type BtnKind = 'primary' | 'secondary' | 'danger';
const btnKind: Record<BtnKind, string> = {
  primary: 'btn-primary bg-th-action text-th-onAction hover:brightness-105',
  secondary: 'bg-th-header text-th-ink hover:bg-th-panel',
  danger: 'bg-th-chip-war-bg text-th-chip-war-text hover:brightness-95',
};
/** primary = ochre (one on a card), secondary = paper, danger = red tint. Size and frame: `.btn` in index.css. */
export function Button({
  kind = 'secondary', icon, className = '', children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind; /** Its picture, before the words. */ icon?: PaintedName }) {
  return (
    <button
      className={`btn select-none text-th-row transition duration-th ease-expo-out disabled:cursor-default ${btnKind[kind]} ${className}`}
      {...rest}
    >
      {icon && <Painted name={icon} size={20} />}{children}
    </button>
  );
}

/** Supply, morale, stability, tiredness: 0 to 1, a plain bar. */
export function Meter({ value, tone = 'good', label, bare }: { value: number; tone?: Tone; label?: ReactNode; /** The words beside it carry the figure already. */ bare?: boolean }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="flex items-center gap-2 text-th-label">
      {label && <span className="w-20 shrink-0 text-th-muted">{label}</span>}
      <div className="h-[var(--th-meter-h)] flex-1 overflow-hidden border border-th-line bg-th-panel" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={v}>
        <div className={`h-full ${toneFill[tone]}`} style={{ width: `${v * 100}%` }} />
      </div>
      {!bare && <span className="w-8 text-right font-semibold">{Math.round(v * 100)}</span>}
    </div>
  );
}

/** Tabs: words on the paper, a line under the open one. */
export function Tabs<T extends string>({
  tabs, value, onChange,
}: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" className="sheet-tabs">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab" data-noorder
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          data-plain
        >
          {t.id === value && <i aria-hidden />}{t.label}
        </button>
      ))}
    </div>
  );
}

/** Panel-style hover tip. Wrap any element. */
const tipAt = {
  bottom: 'left-1/2 top-full mt-1 -translate-x-1/2',
  top: 'bottom-full left-1/2 mb-1 -translate-x-1/2',
  right: 'left-full top-1/2 ml-2 -translate-y-1/2',
  left: 'right-full top-1/2 mr-2 -translate-y-1/2',
};
/** A hint near the edge of the screen moves in until all of it can be read. */
const keepInside = (e: HTMLElement | null) => { if (!e) return; const r = e.getBoundingClientRect(), by = r.left < 8 ? 8 - r.left : Math.min(0, window.innerWidth - 8 - r.right); if (by) e.style.marginLeft = `${by}px`; };
export function Tooltip({ tip, children, side = 'bottom', className = '' }: { tip: ReactNode; children: ReactNode; side?: keyof typeof tipAt; className?: string }) {
  const [on, setOn] = useState(false);
  return (
    <span className={`relative inline-flex ${className}`} onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)} onClick={() => setOn(false)} onFocus={(e) => setOn(e.target.matches(':focus-visible'))} onBlur={() => setOn(false)}>
      {children}
      {on && (
        <span role="tooltip" ref={keepInside} className={`pointer-events-none absolute z-50 w-max max-w-[19rem] ${tipAt[side]} whitespace-normal border-th border-th-line bg-th-panel px-3 py-2 text-left text-th-label text-th-ink shadow-th-card`}>
          {tip}
        </span>
      )}
    </span>
  );
}

/** A slider over the native range input. */
export function Slider({
  value, onChange, min = 0, max = 1, step = 0.05, label, show, disabled,
}: { disabled?: boolean; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label?: ReactNode; show?: (v: number) => ReactNode }) {
  return (
    <label className={`flex items-center gap-2 text-th-row ${disabled ? 'opacity-50' : ''}`}>
      {label && <span className="w-24 shrink-0 text-th-muted">{label}</span>}
      <input type="range"
        disabled={disabled} className="th-slider flex-1" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="min-w-12 shrink-0 whitespace-nowrap text-right font-semibold">{show ? show(value) : Math.round(value * 100)}</span>
    </label>
  );
}

/** A switch: ochre when on. */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} data-plain className="flex min-h-8 items-center gap-2 text-left text-th-row">
      <span className={`inline-flex h-5 w-9 shrink-0 items-center border-th border-th-line transition-colors duration-th ${on ? 'justify-end bg-th-action' : 'justify-start bg-th-header'}`}>
        <span className={`h-full w-3 bg-th-line`} />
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
        <tr className="text-th-label text-th-muted">
          {cols.map((c) => (
            <th key={c.key} className={`px-2 py-1 font-medium ${c.num ? 'text-right' : 'text-left'}`}>
              {c.sort ? (
                <button data-plain onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: (-sort.dir) as 1 | -1 } : { key: c.key, dir: 1 })}>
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
              <td key={c.key} className={`h-8 px-2 py-1 ${c.num ? 'text-right font-semibold' : ''}`}>{c.cell(r)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
