/** The frame round the map (S13, docs/SPEC_HUD.md): the strip along the top, the advisor under it, the four lenses on the left, one card at a time on the right with the
 *  notices below it, and the bar at the bottom that says what an order will do. Nothing else is permanent. */
import { helpLevel } from '@/config/difficulty';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LENSES, LENS_ORDER } from '@/config/hud';
import { TURN_DAYS } from '@/config/stockpiles';
import { gameDate, money, signedMoney } from '@/lib/format';
import { Flag } from '@/ui/Flag';
import { Button, Tooltip } from '@/ui/kit';
import { Icon } from '@/ui/icons';
import { advice } from '@/store/advisor';
import { confirmNow, follow, openTopic, openTrade } from '@/store/askOrder';
import { useBuildingStore } from '@/store/buildings';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDilemmas } from '@/store/dilemmas';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useGoals } from '@/store/goals';
import { keyNumbers, stockLabel, turnWill, vitalStocks } from '@/store/hudFacts';
import { usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useResearchStore } from '@/store/research';
import { find, type Hit } from '@/store/search';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useStanding } from '@/store/standing';
import { useStockpiles } from '@/store/stockpiles';
import { nextTurnMoney } from '@/store/turnAccount';
import { endTurn, useTurns } from '@/store/turns';
import { noteOrder, remember, undoLast, useOrders } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { launcherById } from '@/store/silos';
import { unitName } from '@/sim/units';
import { create } from 'zustand';

/** Everything on the strip and the advisor's bar follows what it reads, so an order given now changes it now. */
function useNow(): void {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useDiplomacyStore((s) => s.rev); usePoliticsStore((s) => s.rev); useBuildingStore((s) => s.sites); useResearchStore((s) => s.current);
  useDialogueStore((s) => s.pending); useDilemmas((s) => s.list); useGoals(); useStanding((s) => s.fronts); useUnitStore((s) => s.rev); useStockpiles((s) => s.rev); useRegimeStore((s) => s.rev); useEconomyStore((s) => s.ledger);
}

/* ---- the strip along the top ------------------------------------------------------------------------------------------------------------------ */

function Figure({ label, value, bad, tip, onClick, id }: { label: ReactNode; value: ReactNode; bad?: boolean; tip: ReactNode; onClick: () => void; id: string }) {
  return (
    <Tooltip tip={tip}>
      <button data-testid={`strip-${id}`} onClick={onClick} className="flex h-11 flex-col items-start justify-center border-th border-transparent px-2 text-left leading-tight hover:border-th-ink">
        <span className="text-th-micro text-th-muted">{label}</span>
        <span className={`whitespace-nowrap text-th-row font-bold tabular-nums ${bad ? 'text-th-war' : ''}`}>{value}</span>
      </button>
    </Tooltip>
  );
}

export function TopStrip({ onMenu }: { onMenu: () => void }) {
  useNow();
  const { running } = useTurns(), hours = useSimStore((s) => s.gameHours), treasury = useSimStore((s) => s.treasury), me = useSessionStore((s) => s.playerNation);
  const nation = useWorldStore((s) => (me ? s.nations.get(me) : undefined));
  if (!me || !nation) return null;
  const next = nextTurnMoney(), us = playerActor() ?? me;
  return (
    <header data-hud data-hud-name="top strip" className="pointer-events-auto flex h-14 items-center gap-1 border-b-th border-th-ink bg-th-panel px-2 text-th-ink">
      <Tooltip tip="Our country: click for how it stands">
        <button onClick={() => openTopic('nation.summary')} className="flex h-11 min-w-0 items-center gap-2 border-th border-transparent px-2 text-th-title font-bold hover:border-th-ink">
          <Flag iso2={nation.flag} className="h-4 shrink-0" /><span className="max-w-32 truncate">{nation.name}</span>
        </button>
      </Tooltip>
      <Figure id="date" label={gameDate(hours)} value={`Turn ${Math.floor(hours / (TURN_DAYS * 24)) + 1}`} tip="Today. One turn is one week. Click for what has happened." onClick={() => openTopic('history')} />
      <Figure id="money" label={next.bonds > 0 ? `Money, borrowing ${money(next.bonds)} a turn` : `Money, ${signedMoney(next.total)} a turn`} value={money(treasury)} bad={treasury <= 0 || (next.total < 0 && treasury < -next.total * 8)} onClick={() => openTopic('nation.budget')}
        tip={<span className="block w-60"><b className="block">What next turn should bring</b>{next.lines.map((l) => <span key={l.label} className="flex justify-between gap-2"><span>{l.label}</span><span className="tabular-nums">{signedMoney(l.amount)}</span></span>)}<span className="mt-1 block text-th-muted">Click to change taxes and spending.</span></span>} />
      {vitalStocks(us).map((s) => (
        <Figure key={s.id} id={`stock-${s.id}`} label={stockLabel(s.id)} value={s.text} bad={s.bad} tip={`${stockLabel(s.id)}: ${s.text.toLowerCase()}. ${s.bad ? 'Click to buy more.' : 'Click to buy or sell.'}`} onClick={() => openTrade(s.id)} />
      ))}
      <Tooltip tip="Every stock we hold"><button onClick={() => openTopic('stocks')} className="h-9 px-1 text-th-micro underline">All stocks</button></Tooltip>
      <span className="flex-1" />
      <button data-noorder data-testid="end-turn" onClick={() => endTurn()} disabled={running} title="End turn (Enter): one turn is one week"
        className="flex h-11 shrink-0 flex-col items-center justify-center border-th border-th-ink bg-th-action px-3 leading-tight text-th-onAction shadow-th-btn disabled:opacity-70">
        <span className="flex items-center gap-1.5 text-th-title font-bold">{running ? 'The week passes…' : 'End turn'}{!running && <Icon name="play" size={12} />}</span>
        <span className="whitespace-nowrap text-th-micro">{running ? gameDate(hours) : turnWill(us)}</span>
      </button>
      <button data-noorder aria-label="Menu" title="Save, load, settings, quit (Esc)" onClick={onMenu} className="grid h-11 w-10 shrink-0 place-items-center border-th border-th-ink bg-th-panel hover:bg-th-header"><Icon name="menu" /></button>
    </header>
  );
}

/* ---- the advisor ------------------------------------------------------------------------------------------------------------------------------ */

/** `at`: how many suggestions were passed over; `hushed`: those told "not now", until the turn is over. */
export const useAdvisor = create<{ at: number; hushed: string[]; why: boolean }>(() => ({ at: 0, hushed: [], why: false }));
useTurns.subscribe((s, p) => { if (s.running && !p.running) useAdvisor.setState({ at: 0, hushed: [], why: false }); });
export const advisorSays = () => { const { at, hushed } = useAdvisor.getState(), list = advice().filter((a) => !hushed.includes(a.id)); return { now: list[at % Math.max(1, list.length)], more: list.length > 1 }; };
export const doAdvice = (): void => { const { now } = advisorSays(); if (now) follow(now); };

export function AdvisorBar() {
  useNow();
  const why = useAdvisor((s) => s.why); useAdvisor((s) => s.at); useAdvisor((s) => s.hushed);
  const { now, more } = advisorSays(), small = 'h-8 shrink-0 px-2 text-th-label underline';
  return (
    <div data-hud data-hud-name="advisor" data-testid="advisor" className="pointer-events-auto flex h-10 items-center gap-2 border-b-th border-th-ink bg-th-action px-3 text-th-onAction">
      {now ? (<>
        <b className="shrink-0 text-th-row">Next:</b>
        <span className="min-w-0 flex-1 truncate text-th-row" data-testid="advisor-text">{why ? now.why : <><b>{now.text}.</b>{helpLevel() !== 'thin' && <span> {now.why}</span>}</>}</span>
        <Button data-testid="advisor-do" className="h-8 shrink-0 bg-th-panel text-th-ink" onClick={() => follow(now)} title="Open the card that does it (Space)">Do it</Button>
        <button data-testid="advisor-why" className={small} onClick={() => useAdvisor.setState({ why: !why })}>{why ? 'What?' : 'Why?'}</button>
        {more && <button data-testid="advisor-another" className={small} onClick={() => useAdvisor.setState((s) => ({ at: s.at + 1, why: false }))}>Another</button>}
        <button className={small} title="Say no more of this until next turn" onClick={() => useAdvisor.setState((s) => ({ hushed: [...s.hushed, now.id], why: false }))}>Not now</button>
      </>) : <span className="text-th-row">Nothing presses. End the turn when you are ready.</span>}
    </div>
  );
}

/* ---- the lenses, the search, and the orders of this turn ------------------------------------------------------------------------------------------ */

function Search() {
  const [q, setQ] = useState(''), [at, setAt] = useState(0), box = useRef<HTMLInputElement>(null);
  const hits = find(q);
  const take = (h?: Hit) => { if (!h) return; setQ(''); box.current?.blur(); h.go(); };
  return (
    <div className="relative">
      <input ref={box} id="hud-search" type="search" autoComplete="off" value={q} placeholder="Search" title="Type a country, a place, a unit, a building or an action like blockade. Press / to come here."
        aria-label="Search" onChange={(e) => { setQ(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') { setQ(''); box.current?.blur(); } else if (e.key === 'Enter') take(hits[at]);
          else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + Math.max(1, hits.length)) % Math.max(1, hits.length)); }
        }}
        className="h-10 w-full border-th border-th-ink bg-th-panel px-2 text-th-row text-th-ink" />
      {q.trim() && (
        <div data-hud data-testid="search-results" className="absolute left-0 top-full z-10 mt-1 w-72 border-th border-th-ink bg-th-panel shadow-th-card">
          {hits.map((h, i) => (
            <button key={h.key} onClick={() => take(h)} className={`flex min-h-10 w-full flex-col justify-center border-b border-th-hair px-2 text-left last:border-b-0 hover:bg-th-header ${i === at ? 'bg-th-header' : ''}`}>
              <span className="text-th-row font-semibold">{h.label}</span><span className="text-th-micro text-th-muted">{h.what}</span>
            </button>
          ))}
          {!hits.length && <p className="p-2 text-th-row text-th-muted">Nothing is called that.</p>}
        </div>
      )}
    </div>
  );
}

function Orders() {
  const list = useOrders((s) => s.list), running = useTurns((s) => s.running), [open, setOpen] = useState(false), [said, setSaid] = useState('');
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 2500); return () => clearTimeout(t); }, [said]);
  const last = list.at(-1);
  return (
    <div className="relative mt-auto flex flex-col gap-1.5">
      {open && (
        <div data-hud data-testid="orders-list" className="hud-scroll absolute bottom-0 left-full z-10 ml-2 max-h-72 w-72 overflow-y-auto border-th border-th-ink bg-th-panel p-2 shadow-th-card">
          <b className="text-th-row">Orders this turn</b>
          {list.map((o, i) => <p key={o.id} className="border-b border-th-hair py-1 text-th-row last:border-b-0">{i + 1}. {o.label}</p>)}
          {!list.length && <p className="text-th-row text-th-muted">None yet.</p>}
          <p className="pt-1 text-th-micro text-th-muted">The last one can be taken back until the turn ends.</p>
        </div>
      )}
      <button data-noorder data-testid="undo" disabled={!last || running} title={last ? `Take back: ${last.label}` : 'No order to take back'} onClick={() => { const was = undoLast(); if (was) setSaid('Taken back'); }}
        className="flex min-h-10 items-center gap-1.5 border-th border-th-ink bg-th-panel px-2 text-left text-th-label font-semibold hover:bg-th-header disabled:opacity-60"><Icon name="undo" size={14} />{said || 'Undo last order'}</button>
      <button data-noorder data-testid="orders" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-10 border-th border-th-ink bg-th-panel px-2 text-left text-th-label font-semibold hover:bg-th-header">Orders this turn ({list.length})</button>
    </div>
  );
}

export function LensColumn() {
  const lens = useUIStore((s) => s.lens);
  return (
    <nav data-hud data-hud-name="lenses" className="pointer-events-auto flex w-[8.5rem] flex-col gap-1.5 border-r-th border-th-ink bg-th-panel p-1.5 text-th-ink">
      <Search />
      {LENS_ORDER.map((id, i) => (
        <button key={id} data-noorder data-lens={id} aria-pressed={lens === id} title={`${LENSES[id].label}: ${LENSES[id].says} (${i + 1})`} onClick={() => useUIStore.getState().setLens(id)}
          className={`flex min-h-14 flex-col items-start justify-center border-th border-th-ink px-2 text-left leading-tight ${lens === id ? 'bg-th-ink text-th-panel' : 'bg-th-panel hover:bg-th-header'}`}>
          <span className="flex items-center gap-1.5 text-th-row font-bold"><Icon name={LENSES[id].icon} size={15} />{LENSES[id].label}</span>
          <span className="text-th-micro">{LENSES[id].says}</span>
        </button>
      ))}
      <Orders />
    </nav>
  );
}

/** Four numbers of the lens, over the top of the map. */
export function KeyStrip() {
  useNow();
  const lens = useUIStore((s) => s.lens), me = playerActor();
  if (!me) return null;
  return (
    <div data-hud data-testid="key-strip" className="pointer-events-auto flex max-w-full border-th border-th-ink bg-th-panel text-th-ink">
      {keyNumbers(lens, me).map((n) => (
        <Tooltip key={n.label} tip={n.why}>
          <button onClick={() => openTopic(n.topic)} className="flex min-h-9 flex-col items-start justify-center border-r border-th-hair px-2 text-left leading-tight hover:bg-th-header">
            <span className="text-th-micro text-th-muted">{n.label}</span><span className={`text-th-label font-bold ${n.bad ? 'text-th-war' : ''}`}>{n.value}</span>
          </button>
        </Tooltip>
      ))}
    </div>
  );
}

/* ---- the bar at the bottom: what the map is waiting for, what the order will do ---------------------------------------------------------------------- */

export function OrderBar() {
  const confirm = useUIStore((s) => s.confirm), pick = useUIStore((s) => s.pick);
  const unit = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group.length);
  useEffect(() => { document.body.classList.toggle('picking', !!pick); }, [pick]);
  useEffect(() => {
    if (!confirm && !pick) return;
    // before the game's own keys (end turn, menu)
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,select,textarea')) return;
      if (e.code === 'Escape') { e.stopImmediatePropagation(); if (confirm) useUIStore.getState().setConfirm(null); else useUIStore.getState().setPick(null); }
      else if (confirm && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.stopImmediatePropagation(); e.preventDefault(); confirmNow(); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [confirm, pick]);
  const u = unit ? launcherById(unit) : undefined, frame = 'pointer-events-auto flex max-w-full items-center gap-3 border-th border-th-ink px-3 py-2 shadow-th-card';
  if (confirm) return (
    <div data-hud role="status" data-testid="confirm-bar" className={`${frame} bg-th-panel text-th-ink`}>
      <span className="min-w-0"><b className="block text-th-title">{confirm.title}</b>{confirm.detail && <span className="block text-th-label">{confirm.detail}</span>}</span>
      <Button data-noorder data-testid="confirm-go" kind="primary" className="h-10 shrink-0" title="Enter" onClick={confirmNow}>Confirm</Button>
      <Button data-noorder className="h-10 shrink-0" title="Esc" onClick={() => useUIStore.getState().setConfirm(null)}>Cancel</Button>
    </div>
  );
  if (pick) return (
    <div data-hud role="status" data-testid="pick-bar" className={`${frame} bg-th-ink text-th-panel`}>
      <span className="text-th-row font-semibold">{pick.label}</span>
      <Button data-noorder className="h-9 shrink-0 text-th-ink" title="Esc" onClick={() => useUIStore.getState().setPick(null)}>Cancel</Button>
    </div>
  );
  if ((u && u.nation === playerActor()) || group > 1) return (
    <div data-testid="order-guide" className="border-th border-th-ink bg-th-ink px-3 py-1.5 text-th-row font-semibold text-th-panel">
      {unit?.startsWith('silo:') ? 'Click a gold place to fire at it.' : <>Click a gold place to send {group > 1 ? `these ${group} units` : u ? unitName(u) : 'it'} there.</>} Esc puts {group > 1 ? 'them' : 'it'} down.
    </div>
  );
  return null;
}

/* ---- noting orders ------------------------------------------------------------------------------------------------------------------------------ */

/** The words on what was clicked, and the card it stands on: "Build farm (Punjab)". */
export function labelOf(el: Element): string {
  const b = el.closest('button,select,input,[role="button"]');
  const text = (b?.getAttribute('data-order') ?? b?.getAttribute('aria-label') ?? (b as HTMLElement | null)?.innerText.trim().split('\n')[0] ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Order';
  const card = document.querySelector('[data-testid="dock"] [data-card-title]')?.getAttribute('data-card-title');
  return card && !text.includes(card) ? `${text} (${card})` : text;
}


/** Every click that changed something of ours is an order of this turn: listed, and the last can be taken back (store/undo). */
export function OrderNotes() {
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const el = e.target as Element;
      if (!el.closest?.('[data-hud],[role="dialog"],[data-stage]') || el.closest('[data-noorder]')) return;
      const before = remember(), label = labelOf(el);
      setTimeout(() => noteOrder(label, before), 0);
      // the keyboard goes back to the map once the mouse has pressed something, so Enter ends the turn and does not press it again
      if (e.detail > 0 && el.closest('button')) setTimeout(() => (document.activeElement as HTMLElement | null)?.blur?.(), 0);
    };
    window.addEventListener('click', click, true);
    return () => window.removeEventListener('click', click, true);
  }, []);
  return null;
}
