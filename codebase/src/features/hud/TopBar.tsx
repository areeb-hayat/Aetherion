/** The two dark bars along the top (docs/SPEC_SHIP.md 5): the state of the country, and under it every stock. A figure, the change a turn, and a click that shows
 *  on the map where it comes from. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { STOCKS } from '@/config/stockpiles';
import { gameDate, signedMoney } from '@/lib/format';
import { Flag } from '@/ui/Flag';
import { Tooltip } from '@/ui/kit';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { openTopic } from '@/store/askOrder';
import { barStocks, barValues, VALUES, type BarStock, type BarValue } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { useFirstSteps } from '@/store/firstSteps';
import { useHints } from '@/store/hints';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { nextTurnMoney } from '@/store/turnAccount';
import { turnAt, useTurns } from '@/store/turns';
import { undoLast, useOrders } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Search } from './Search';
import { useNow } from './useNow';

const TONE = { 1: 'text-th-good', 0: 'text-th-muted', [-1]: 'text-th-war' } as const;

/** A figure that has just changed drops in, once, in 0.4 s. */
function Roll({ text, className = '' }: { text: string; className?: string }) {
  const was = useRef(text), [turn, setTurn] = useState(0);
  useEffect(() => { if (was.current !== text) { was.current = text; setTurn((n) => n + 1); } }, [text]);
  return <span key={turn} className={`${turn ? 'roll-in' : ''} inline-block whitespace-nowrap ${className}`}>{text}</span>;
}

function MoneyTip() {
  const next = nextTurnMoney();
  return (
    <span className="block w-64">
      <b className="mb-1 block text-th-row">Next turn should bring</b>
      {next.lines.map((l) => <span key={l.label} className="flex min-h-5 items-center justify-between gap-2"><span>{l.label}</span><b className={l.amount < 0 ? 'text-th-war' : 'text-th-good'}>{signedMoney(l.amount)}</b></span>)}
      {next.bonds > 0 && <span className="mt-1 block text-th-muted">Without borrowing it would be {signedMoney(next.total - next.bonds)}.</span>}
    </span>
  );
}

function Value({ v, on }: { v: BarValue; on: boolean }) {
  return (
    <Tooltip tip={v.id === 'money' ? <MoneyTip /> : <span className="block w-56"><b className="block text-th-row">{VALUES[v.id].label}</b>{VALUES[v.id].why}</span>}>
      <button data-noorder data-testid={`strip-${v.id}`} aria-label={VALUES[v.id].label} aria-pressed={on} onClick={() => useUIStore.getState().openSubject({ kind: 'value', id: v.id })}
        className={`flex h-10 items-center gap-2 rounded-th px-3 text-left leading-tight max-xl:px-2 ${on ? 'bg-th-header ring-1 ring-th-action' : 'bg-transparent hover:bg-th-header'}`}>
        <Painted name={v.icon} size={32} className="max-xl:h-6 max-xl:w-6" />
        <span><Roll text={v.text} className={`!block text-th-title font-semibold max-xl:text-th-row ${v.bad ? 'text-th-war' : ''}`} /><Roll text={v.change} className={`!block text-th-micro ${TONE[v.tone]}`} /></span>
      </button>
    </Tooltip>
  );
}

function Stock({ s, on, hint, lit }: { s: BarStock; on: boolean; hint?: string; /** The first step: it breathes. */ lit?: boolean }) {
  return (
    <Tooltip tip={<span className="block w-56">{s.says}{hint && <b className="mt-1 block">{hint}</b>}</span>}>
      <button data-noorder data-testid={`strip-stock-${s.id}`} aria-label={STOCKS[s.id].label} aria-pressed={on} onClick={() => useUIStore.getState().openSubject({ kind: 'stock', id: s.id })}
        className={`flex h-8 items-center gap-1 rounded-th px-2 max-xl:px-1 ${on ? 'bg-th-header ring-1 ring-th-action' : hint ? `bg-transparent ring-2 ring-th-action ${lit ? 'hud-lit' : ''}` : 'bg-transparent hover:bg-th-header'}`}>
        <span className="relative grid h-6 w-6 place-items-center">
          <Painted name={s.id as PaintedName} size={24} />
          {s.bad && <svg viewBox="0 0 32 32" className="absolute -inset-1 h-8 w-8 -rotate-90"><circle cx="16" cy="16" r="14.500" fill="none" stroke="var(--th-war)" strokeWidth="2" strokeDasharray={`${91 * s.left} 91`} opacity={s.left ? 1 : 0} /></svg>}
        </span>
        <Roll text={s.text} className={`text-th-row font-semibold ${s.bad ? 'text-th-war' : ''}`} />
        <Roll text={s.change} className={`text-th-micro max-xl:hidden ${TONE[s.tone]}`} />
      </button>
    </Tooltip>
  );
}

function Tool({ label, title, onClick, children, ...rest }: { label: string; title: string; onClick: () => void; children: ReactNode; disabled?: boolean } & Record<`data-${string}`, string | boolean | undefined>) {
  return <button data-noorder aria-label={label} title={title} onClick={onClick} className="grid h-10 min-w-10 place-items-center rounded-th bg-transparent px-2 hover:bg-th-header disabled:opacity-40" {...rest}>{children}</button>;
}

/** The orders of this turn: how many, the list, and the last one taken back. */
function Orders() {
  const list = useOrders((s) => s.list), running = useTurns((s) => s.running), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), last = list.at(-1);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', away, true); return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  return (
    <div ref={box} className="relative flex">
      <Tool data-testid="undo" label="Undo" title={last ? `Take back: ${last.label}` : 'No order to take back'} disabled={!last || running} onClick={() => undoLast()}><Icon name="undo" size={20} /></Tool>
      <Tool data-testid="orders" label="Orders this turn" title="Orders this turn" onClick={() => setOpen(!open)}><span className="text-th-row font-semibold">{list.length}<span className="max-xl:hidden"> {list.length === 1 ? 'order' : 'orders'}</span></span></Tool>
      {open && (
        <div data-testid="orders-list" className="on-paper hud-scroll absolute right-0 top-full z-10 mt-2 max-h-80 w-80 overflow-y-auto rounded-card bg-th-panel p-4 text-th-ink shadow-th-card">
          <h3 className="mb-2 font-title text-th-title">Orders this turn</h3>
          {list.map((o, i) => <p key={o.id} className="flex min-h-8 items-center gap-2 border-t border-th-hair py-1 text-th-row"><span className="w-4 text-th-muted">{i + 1}</span>{o.label}</p>)}
          {!list.length && <p className="text-th-row text-th-muted">None yet.</p>}
          <p className="border-t border-th-hair pt-2 text-th-micro text-th-muted">The last one can be taken back until the turn ends.</p>
        </div>
      )}
    </div>
  );
}

export function TopBar({ onMenu }: { onMenu: () => void }) {
  useNow();
  const first = useFirstSteps((s) => s.at), hours = useSimStore((s) => s.gameHours), me = useSessionStore((s) => s.playerNation), nation = useWorldStore((s) => (me ? s.nations.get(me) : undefined)), subject = useUIStore((s) => s.subject), hints = useHints();
  if (!me || !nation) return null;
  const us = playerActor() ?? me;
  return (
    <header data-hud data-hud-name="top bar" className="on-bar pointer-events-auto relative z-20 text-th-ink">
      <div className="flex h-14 items-center gap-1 border-b border-th-hair bg-th-panel px-3">
        <button data-noorder title="Our country" onClick={() => openTopic('nation.summary')} className="flex h-10 min-w-0 items-center gap-3 rounded-th bg-transparent px-1 pr-3 text-left leading-tight hover:bg-th-header">
          <Flag iso2={nation.flag} className="h-6 shrink-0 rounded-th-chip" />
          <span className="min-w-0"><b className="block max-w-40 truncate text-th-title">{nation.name}</b><span className="block whitespace-nowrap text-th-micro text-th-muted">{gameDate(hours)}, turn {turnAt(hours)}</span></span>
        </button>
        {barValues().map((v) => <Value key={v.id} v={v} on={subject?.kind === 'value' && subject.id === v.id} />)}
        <span className="flex-1" />
        <Search />
        <Orders />
        <Tool label="Menu" title="Save, load, settings, quit (Esc)" onClick={onMenu}><Icon name="menu" size={20} /></Tool>
      </div>
      <div data-hud-name="stock bar" className="flex h-10 w-fit max-w-full items-center rounded-br-card border-b border-r border-th-hair bg-th-panel px-3">
        {barStocks(us).map((g, i) => (
          <span key={g[0].id} className={`flex items-center gap-1 ${i ? 'ml-2 border-l border-th-line pl-2' : ''}`}>
            {g.map((s) => <Stock key={s.id} s={s} on={subject?.kind === 'stock' && subject.id === s.id} hint={hints.stocks.get(s.id)} lit={first === 0} />)}
          </span>
        ))}
      </div>
    </header>
  );
}
