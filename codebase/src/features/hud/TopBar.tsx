/** Top left, on one strip of paper: the state of the country, and under it every stock, always all of them. A figure, the change a turn, and a click that shows on the
 *  map where it comes from. End turn stands at the top right (TurnCorner). */
import type { FaithFact } from '@/store/barFacts';
import { useEffect, useRef, useState } from 'react';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { signedMoney } from '@/lib/format';
import { Flag } from '@/ui/Flag';
import { Tooltip } from '@/ui/kit';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { openTopic } from '@/store/askOrder';
import { useGrid } from '@/store/grid';
import { atomFact, faithFact, type AtomFact, computingFact, gridFact, type GridFact, barStocks, barValues, VALUES, type BarStock, type BarValue, type ValueId } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { useFirstSteps } from '@/store/firstSteps';
import { useHints } from '@/store/hints';
import { useSessionStore } from '@/store/sessionStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { useTurns } from '@/store/turns';
import { FORCES, forceCounts, type ForceCount } from '@/store/forceBook';
import { usePlants } from '@/store/plants';
import { useUnitStore } from '@/store/unitStore';
import { openGood } from '@/store/askOrder';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useNow } from './useNow';
import './desk.css';

const TONE = { 1: 'text-th-good', 0: 'text-th-muted', [-1]: 'text-th-war' } as const;

/** A figure that has just changed rolls in like a counter, once: from below when it grew, from above when it fell. */
function Roll({ text, className = '' }: { text: string; className?: string }) {
  const was = useRef(text), [turn, setTurn] = useState({ n: 0, up: true });
  useEffect(() => { if (was.current !== text) { const up = parseFloat(text.replace(/[^\d.−-]/g, '').replace('−', '-')) >= parseFloat(was.current.replace(/[^\d.−-]/g, '').replace('−', '-')); was.current = text; setTurn((t) => ({ n: t.n + 1, up })); } }, [text]);
  return <span className={`inline-block overflow-hidden whitespace-nowrap align-bottom ${className}`}><span key={turn.n} className={`inline-block ${turn.n ? (turn.up ? 'roll-up' : 'roll-in') : ''}`}>{text}</span></span>;
}

function MoneyTip() {
  const next = nextTurnMoney();
  return (
    <span className="block w-64">
      <b className="mb-1 block text-th-row">Next turn should bring</b>
      {next.lines.map((l) => <span key={l.label} className="flex min-h-5 items-center justify-between gap-2"><span>{l.label}</span><b className={l.amount < 0 ? 'text-th-war' : 'text-th-good'}>{signedMoney(l.amount)}</b></span>)}
      {next.stops > 0 && <span className="mt-1 block text-th-war">{next.stops === 1 ? 'One thing' : `${next.stops} things`} will pause: there is not enough for all.</span>}
      {next.bonds > 0 && <span className="mt-1 block text-th-muted">Without the bonds we ordered sold it would be {signedMoney(next.total - next.bonds)}.</span>}
    </span>
  );
}

function Value({ v, on, apart }: { v: BarValue; on: boolean; apart?: boolean }) {
  return (
    <Tooltip className={apart ? 'made' : ''} tip={v.id === 'money' ? <MoneyTip /> : <span className="block w-56 whitespace-normal"><b className="block text-th-row">{VALUES[v.id].label}</b>{VALUES[v.id].why}</span>}>
      <button data-noorder data-plain data-testid={`strip-${v.id}`} aria-label={VALUES[v.id].label} aria-pressed={on} onClick={() => useUIStore.getState().openSubject({ kind: 'value', id: v.id })}>
        <Painted name={v.icon} size={24} /><span className="tape-fact"><i>{VALUES[v.id].label}</i><Roll text={v.text} className={`tape-big ${v.bad ? 'text-th-war' : ''}`} /><Roll text={v.change} className={`text-th-label ${TONE[v.tone]}`} /></span>
      </button>
    </Tooltip>
  );
}

function Stock({ s, on, hint, lit, apart }: { s: BarStock; on: boolean; hint?: string; /** The first step: it breathes. */ lit?: boolean; /** The first of its group. */ apart?: boolean }) {
  return (
    <Tooltip className={apart ? 'made' : ''} tip={<span className="block w-60 whitespace-normal"><b className="mb-1 block text-th-row">{STOCKS[s.id].label}, a turn</b>{s.lines.map((l) => <span key={l.label} className="flex min-h-5 items-center justify-between gap-2"><span>{l.label}</span><b className={TONE[l.tone]}>{l.text}</b></span>)}<span className="mb-1 flex min-h-5 items-center justify-between gap-2 border-t border-th-hair"><span>Together</span><b className={TONE[s.tone]}>{s.change}</b></span>{s.says}{hint && <b className="mt-1 block">{hint}</b>}</span>}>
      <button data-noorder data-plain data-testid={`strip-stock-${s.id}`} aria-label={STOCKS[s.id].label} aria-pressed={on} onClick={() => openGood(s.id)} className={`${s.bad ? 'low' : ''} ${hint ? 'ringed' : ''} ${hint && lit ? 'hud-lit' : ''}`}>
        <Painted name={s.id as PaintedName} size={24} />
        <span className="tape-stock"><i>{STOCKS[s.id].label}</i><Roll text={s.text} className={`text-th-row font-semibold ${s.bad ? 'text-th-war' : ''}`} /><span className="flex items-center gap-1"><Roll text={s.change} className={`text-th-micro ${TONE[s.tone]}`} />{s.abroad && <span data-testid="from-abroad" aria-label="Some of it comes from abroad" className="abroad" />}</span></span>
      </button>
    </Tooltip>
  );
}

/** Computing is no stock either: what our projects take of what the data centres make. */
function Computing({ g }: { g: GridFact }) {
  return (
    <Tooltip tip={<span className="block w-56 whitespace-normal"><b className="block text-th-row">Computing</b>{g.says}</span>}>
      <button data-noorder data-plain data-testid="strip-computing" aria-label="Computing" onClick={() => openTopic('build.research')} className={g.bad ? 'low' : ''}>
        <Painted name="b_NXT06" size={24} />
        <span className="tape-stock"><i>Computing</i><Roll text={g.text} className={`text-th-row font-semibold ${g.bad ? 'text-th-war' : ''}`} /><Roll text={g.change} className={`text-th-micro ${TONE[g.tone]}`} /></span>
      </button>
    </Tooltip>
  );
}

/** Power is no stock: what we use of what we can make this turn. */
function Grid({ g, on, lit }: { g: GridFact; on: boolean; lit?: boolean }) {
  return (
    <Tooltip tip={<span className="block w-56 whitespace-normal"><b className="block text-th-row">Power</b>{g.says}</span>}>
      <button data-noorder data-plain data-testid="strip-power" aria-label="Power" aria-pressed={on} onClick={() => useUIStore.getState().openSubject({ kind: 'grid', id: 'grid' })} className={`${g.bad ? 'low' : ''} ${lit ? 'ringed' : ''}`}>
        <Painted name="volt" size={24} />
        <span className="tape-stock"><i>Power</i><Roll text={g.text} className={`text-th-row font-semibold ${g.bad ? 'text-th-war' : ''}`} /><Roll text={g.change} className={`text-th-micro ${TONE[g.tone]}`} /></span>
      </button>
    </Tooltip>
  );
}

/** What stands together. The state: what we have, how it is at home, how we stand abroad. The goods: fuel and power, what the land gives, what our works make. War: who fights, and what they fight with. */
const STATE: readonly (readonly ValueId[])[] = [['money', 'people'], ['support', 'unrest'], ['prestige', 'influence']];
const GOODS: readonly (readonly StockId[])[] = [['OIL', 'POWER', 'URANIUM'], ['FOOD', 'METAL', 'RARE'], ['STEEL', 'ALLOY', 'CHIPS']];
const SHELLS: readonly StockId[] = ['AMMO', 'BLAST'];

export function TopBar() {
  useNow();
  const first = useFirstSteps((s) => s.at), me = useSessionStore((s) => s.playerNation), nation = useWorldStore((s) => (me ? s.nations.get(me) : undefined)), subject = useUIStore((s) => s.subject), hints = useHints();
  const running = useTurns((s) => s.running), shown = useRef<{ values: BarValue[]; stocks: BarStock[][]; forces: ForceCount[]; grid: GridFact; think: GridFact | null; atom: AtomFact | null; faith: FaithFact | null } | null>(null);
  useGrid((s) => s.cut); useUnitStore((s) => s.rev); usePlants((s) => s.lines);
  if (!me || !nation) return null;
  // while the week goes by the figures stand still, and roll to their new places when it is over
  if (!running || !shown.current) shown.current = { values: barValues(), stocks: barStocks(playerActor() ?? me), forces: forceCounts(), grid: gridFact(), think: computingFact(), atom: atomFact(), faith: faithFact() };
  const { values, stocks, forces, grid, think, atom, faith } = shown.current, goods = new Map(stocks.flat().map((s) => [s.id, s]));
  const value = (id: ValueId, apart: boolean) => { const v = values.find((x) => x.id === id); return v && <Value key={id} v={v} apart={apart} on={subject?.kind === 'value' && subject.id === id} />; };
  const stock = (id: StockId, apart: boolean) => <Stock key={id} s={goods.get(id)!} apart={apart} on={subject?.kind === 'stock' && subject.id === id} hint={hints.stocks.get(id)} lit={first === 0} />;
  const force = (f: ForceCount) => (
    <Tooltip key={f.id} tip={<span className="block w-56 whitespace-normal"><b className="block text-th-row">{FORCES[f.id].label}</b>{f.says}</span>}>
      <button data-noorder data-plain data-testid={`strip-force-${f.id}`} aria-label={FORCES[f.id].label} aria-pressed={subject?.kind === 'force' && subject.id === f.id} onClick={() => useUIStore.getState().openSubject({ kind: 'force', id: f.id })} className={f.id === 'MISSILES' && !f.n ? 'low' : ''}>
        <Painted name={FORCES[f.id].icon} size={24} /><span className="tape-fact"><i>{FORCES[f.id].label}</i><Roll text={String(f.n)} className="text-th-row font-semibold" />{f.coming > 0 && <Roll text={`+${f.coming}`} className="text-th-micro text-th-good" />}</span>
      </button>
    </Tooltip>
  );
  return (
    <header data-hud data-hud-name="top bar" className="tape paper pointer-events-auto z-20">
      <div className="tape-row">
        <span className="tape-us"><button data-noorder data-plain title="Our country" onClick={() => openTopic('nation.summary')} className="!justify-start !px-4"><Flag iso2={nation.flag} className="h-5 shrink-0" /><b className="max-w-40 truncate text-th-title">{nation.name}</b></button></span>
        {STATE.flatMap((g, i) => [...g.map((id, k) => value(id, i > 0 && !k)), ...(i === 1 && faith ? [
          <Tooltip key="faith" tip={<span className="block w-56 whitespace-normal"><b className="block text-th-row">Peoples and faiths</b>{faith.says}</span>}>
            <button data-noorder data-plain data-testid="strip-faith" aria-label="Peoples and faiths" onClick={() => openTopic('nation.peoples')} className={faith.bad ? 'low' : ''}>
              <Painted name="faith" size={24} /><span className="tape-fact"><i>Faith</i><b className="tape-big">{faith.text}</b>{faith.loud > 0 && <span className="text-th-label text-th-war">{faith.loud} want out</span>}</span>
            </button>
          </Tooltip>] : [])])}
      </div>
      <div data-hud-name="stock bar" className="tape-row">
        {GOODS.flatMap((g, i) => [...g.map((id, k) => stock(id, i > 0 && !k)), ...(i === 0 ? [<Grid key="grid" g={grid} on={subject?.kind === 'grid'} />] : i === 2 && think ? [<Computing key="think" g={think} />] : [])])}
      </div>
      <div data-hud-name="forces bar" className="tape-row tape-forces">
        {value('soldiers', false)}
        {forces.filter((f) => f.id !== 'MISSILES').map(force)}
        {SHELLS.map((id, k) => stock(id, !k))}
        {forces.filter((f) => f.id === 'MISSILES').map(force)}
        {atom && (
          <Tooltip tip={<span className="block w-56 whitespace-normal"><b className="block text-th-row">Nuclear weapons</b>{atom.says}</span>}>
            <button data-noorder data-plain data-testid="strip-nuclear" aria-label="Nuclear weapons" onClick={() => openTopic('army.nuclear')}>
              <Painted name="b_MIL19" size={24} /><span className="tape-fact"><i>Nuclear</i><Roll text={String(atom.n)} className="text-th-row font-semibold" />{atom.n > 0 && <span className="text-th-micro text-th-muted">{atom.loaded} loaded</span>}</span>
            </button>
          </Tooltip>)}
        <span className="made"><button data-noorder data-plain data-testid="strip-find" title="Tick what you want to see on the map: oil, farms, factories, bases" aria-pressed={subject?.kind === 'find'} onClick={() => useUIStore.getState().openSubject({ kind: 'find', id: 'find' })}><Painted name="map" size={24} /><b className="text-th-row">Find on the map</b></button></span>
      </div>
    </header>
  );
}
