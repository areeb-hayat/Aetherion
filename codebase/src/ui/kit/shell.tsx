/** The pieces every drawer and card is made of (docs/UI_SIMPLIFY.md rules 3, 5, 9):
 *  Drawer, Section (collapsible, remembered), IconButton, Tile. */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Icon, type IconName } from '@/ui/icons';
import { Chip, Panel, Tooltip } from './basics';

/* Which sections are open. A preference, not part of a campaign: the key has no
 * "aetherion" prefix, which is what saves and new games sweep up. */
export const useSections = create<{ open: Record<string, boolean> }>()(persist(() => ({ open: {} as Record<string, boolean> }), { name: 'hud.sections' }));

export function Section({ id, title, icon, picture, summary, defaultOpen = false, children }: {
  id: string; title: ReactNode; icon?: IconName; /** A painted icon, where the head stands for a thing. */ picture?: PaintedName; summary?: ReactNode; defaultOpen?: boolean; children: ReactNode;
}) {
  const open = useSections((s) => s.open[id] ?? defaultOpen);
  return (
    <div data-section={id} className="border-b border-th-hair last:border-b-0">
      <button
        aria-expanded={open}
        onClick={() => useSections.setState((s) => ({ open: { ...s.open, [id]: !open } }))}
        className="flex min-h-8 w-full items-center gap-2 bg-transparent py-1 text-left text-th-row font-semibold hover:bg-th-header"
      >
        <Icon name={open ? 'down' : 'right'} size={14} />
        {picture ? <Painted name={picture} size={20} /> : icon && <Icon name={icon} size={16} />}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {summary !== undefined && <span className="shrink-0 text-th-label font-medium text-th-muted">{summary}</span>}
      </button>
      {open && <div className="pb-3">{children}</div>}
    </div>
  );
}

/** A panel with a title, a close button and its own scroll area. Never scrolls sideways. */
export function Drawer({ title, icon, onClose, headerRight, children, className = '' }: {
  title: ReactNode; icon?: IconName; onClose: () => void; headerRight?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <Panel
      className={`flex max-h-full min-h-0 w-[20rem] flex-col ${className}`}
      bodyClassName="hud-scroll min-h-0 overflow-x-hidden"
      title={<span className="flex items-center gap-2">{icon && <Icon name={icon} size={16} />}{title}</span>}
      headerRight={
        <span className="flex items-center gap-1">
          {headerRight}
          <button onClick={onClose} aria-label="Close" className="-mr-2 grid h-8 w-8 place-items-center bg-transparent hover:bg-th-header">
            <Icon name="close" size={16} />
          </button>
        </span>
      }
    >
      {children}
    </Panel>
  );
}

/** At least 36px, icon plus a name: shown under it (`label`) or in the tooltip only. */
export function IconButton({ icon, label, tip, side, active, badge, showLabel, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName; label: string; tip?: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right'; active?: boolean; badge?: number; showLabel?: boolean;
}) {
  return (
    <Tooltip tip={tip ?? label} side={side}>
      <button
        aria-label={label}
        aria-pressed={active}
        className={`relative flex min-h-10 min-w-10 flex-col items-center justify-center gap-1 border-th border-th-line px-1 text-th-micro font-semibold ${
          active ? 'bg-th-action text-th-onAction' : 'bg-th-panel text-th-ink hover:bg-th-header'
        } ${className}`}
        {...rest}
      >
        <Icon name={icon} />
        {showLabel && <span>{label}</span>}
        {!!badge && <span className="absolute -right-2 -top-2"><Chip tone="war">{badge}</Chip></span>}
      </button>
    </Tooltip>
  );
}

/** One thing you can pick from a grid: picture, name, cost and time; locked ones say why. */
export function Tile({ art, name, meta, locked, selected, onClick, onLocked }: {
  art?: ReactNode; name: string; meta?: ReactNode; locked?: string; selected?: boolean; onClick?: () => void; /** What a click does while it is locked: show what is missing. */ onLocked?: () => void;
}) {
  const [hover, setHover] = useState(false);
  return (
    <span className="relative flex" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        onClick={locked ? onLocked : onClick}
        aria-disabled={!!locked && !onLocked}
        aria-pressed={selected}
        className={`flex w-full min-w-0 flex-col items-center gap-1 p-2 text-center ${selected ? 'bg-th-action text-th-onAction' : 'bg-th-header text-th-ink hover:brightness-95'} ${locked ? (onLocked ? 'opacity-60' : 'cursor-default opacity-45') : ''}`}
      >
        {art && <span className="grid h-12 w-full place-items-center overflow-hidden">{art}</span>}
        <span className="line-clamp-2 w-full text-th-label font-semibold leading-tight">{name}</span>
        <span className="flex w-full items-center justify-center gap-1 text-th-micro text-th-muted">{locked && <Icon name="lock" size={10} />}{meta}</span>
      </button>
      {hover && locked && (
        <span role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-50 mb-1 w-44 border-th border-th-line bg-th-panel px-3 py-2 text-th-label shadow-th-card">{locked}</span>
      )}
    </span>
  );
}
