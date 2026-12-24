/** The two bars of figures along the top (docs/DESIGN.md): the state of the country, and under it every stock, what the ground gives apart from what our works make.
 *  A figure, the change a turn, and a click that shows on the map where it comes from. The buttons are all at the left (Controls). */
import { useEffect, useRef, useState } from 'react';
import { STOCKS } from '@/config/stockpiles';
import { gameDate, signedMoney } from '@/lib/format';
import { Flag } from '@/ui/Flag';
import { Tooltip } from '@/ui/kit';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { openTopic } from '@/store/askOrder';
import { barStocks, barValues, STOCK_GROUPS, VALUES, type BarStock, type BarValue } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { useFirstSteps } from '@/store/firstSteps';
import { useHints } from '@/store/hints';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { turnAt } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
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
        className={`flex h-10 items-center gap-2 px-3 text-left leading-tight max-xl:px-2 ${on ? 'bg-th-header ring-2 ring-th-action' : 'bg-transparent hover:bg-th-header'}`}>
        <Painted name={v.icon} size={32} className="max-xl:h-6 max-xl:w-6" />
        <span><Roll text={v.text} className={`!block text-th-title font-semibold max-xl:text-th-row ${v.bad ? 'text-th-war' : ''}`} /><span className={`block whitespace-nowrap text-th-micro ${TONE[v.tone]}`}><Roll text={v.change} />{v.id === 'money' && <span className="text-th-muted max-xl:hidden"> next turn</span>}</span></span>
      </button>
    </Tooltip>
  );
}

function Stock({ s, on, hint, lit }: { s: BarStock; on: boolean; hint?: string; /** The first step: it breathes. */ lit?: boolean }) {
  return (
    <Tooltip tip={<span className="block w-56">{s.says}{hint && <b className="mt-1 block">{hint}</b>}</span>}>
      <button data-noorder data-testid={`strip-stock-${s.id}`} aria-label={STOCKS[s.id].label} aria-pressed={on} onClick={() => useUIStore.getState().openSubject({ kind: 'stock', id: s.id })}
        className={`flex h-8 items-center gap-1 px-2 max-xl:px-1 ${on ? 'bg-th-header ring-2 ring-th-action' : hint ? `bg-transparent ring-2 ring-th-action ${lit ? 'hud-lit' : ''}` : 'bg-transparent hover:bg-th-header'}`}>
        <span className="relative grid h-6 w-6 place-items-center">
          <Painted name={s.id as PaintedName} size={24} />
          {s.bad && <span className="absolute -bottom-1 left-0 h-1 w-6 bg-th-hair"><span className="block h-1 bg-th-war" style={{ width: `${Math.round(100 * s.left)}%` }} /></span>}
        </span>
        <Roll text={s.text} className={`text-th-row font-semibold ${s.bad ? 'text-th-war' : ''}`} />
        <Roll text={s.change} className={`text-th-micro max-xl:hidden ${TONE[s.tone]}`} />
      </button>
    </Tooltip>
  );
}

export function TopBar() {
  useNow();
  const first = useFirstSteps((s) => s.at), hours = useSimStore((s) => s.gameHours), me = useSessionStore((s) => s.playerNation), nation = useWorldStore((s) => (me ? s.nations.get(me) : undefined)), subject = useUIStore((s) => s.subject), hints = useHints();
  if (!me || !nation) return null;
  const us = playerActor() ?? me;
  return (
    <header data-hud data-hud-name="top bar" className="pointer-events-auto relative z-20 text-th-ink">
      <div className="flex h-14 items-center gap-1 border-b-th border-th-line bg-th-panel px-4">
        <button data-noorder title="Our country" onClick={() => openTopic('nation.summary')} className="flex h-10 min-w-0 items-center gap-3 bg-transparent px-1 pr-3 text-left leading-tight hover:bg-th-header">
          <Flag iso2={nation.flag} className="h-6 shrink-0" />
          <span className="min-w-0"><b className="block max-w-40 truncate text-th-title">{nation.name}</b><span className="block whitespace-nowrap text-th-micro text-th-muted">{gameDate(hours)}, turn {turnAt(hours)}</span></span>
        </button>
        {barValues().map((v) => <Value key={v.id} v={v} on={subject?.kind === 'value' && subject.id === v.id} />)}
      </div>
      <div data-hud-name="stock bar" className="flex h-10 w-fit max-w-full items-center gap-3 border-b-th border-r-th border-th-line bg-th-header px-4">
        {barStocks(us).map((g, i) => (
          <span key={STOCK_GROUPS[i].id} role="group" aria-label={STOCK_GROUPS[i].label} className={`flex items-center gap-1 ${i ? 'border-l-th border-th-line pl-3' : ''}`}>
            <span title={STOCK_GROUPS[i].says} className="mr-1 text-th-micro font-semibold text-th-muted max-xl:hidden">{STOCK_GROUPS[i].label}, a turn</span>
            {g.map((s) => <Stock key={s.id} s={s} on={subject?.kind === 'stock' && subject.id === s.id} hint={hints.stocks.get(s.id)} lit={first === 0} />)}
          </span>
        ))}
      </div>
    </header>
  );
}
