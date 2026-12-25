/** What stands round the map beside the two bars of figures (docs/DESIGN.md): the controls bottom left, and the bar at the bottom that says what an order will do.
 *  The map has the rest. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LENSES, LENS_ORDER } from '@/config/hud';
import { gameDate } from '@/lib/format';
import { size } from '@/config/tokens';
import { useSettingsStore } from '@/store/settingsStore';
import { Button } from '@/ui/kit';
import { OddsBar } from '@/ui/kit/pictures';
import { Flag } from '@/ui/Flag';
import { useWorldStore } from '@/store/worldStore';
import { colorsOf } from './sides';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { allSpent, strikersPicked } from '@/store/clickStrike';
import { confirmNow, follow } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { hintsNow, useHints } from '@/store/hints';
import { endSays } from '@/store/hudFacts';
import { useSimStore } from '@/store/simStore';
import { endTurn, useTurns } from '@/store/turns';
import { noteOrder, remember, undoLast, useOrders } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { launcherById } from '@/store/silos';
import { unitName } from '@/sim/units';
import { Minimap } from '@/features/map/Minimap';
import { CELL, MapTools } from './MapTools';
import { Search } from './Search';
import { useNow } from './useNow';

/** Space: go to the first thing that wears a ring. */
export const doAdvice = (): void => { const a = hintsNow().first; if (a) follow(a); };

function Tool({ label, title, onClick, children, ...rest }: { label: string; title: string; onClick: () => void; children: ReactNode; disabled?: boolean } & Record<`data-${string}`, string | boolean | undefined>) {
  return <button data-noorder data-plain aria-label={label} title={title} onClick={onClick} className={`${CELL} h-9 bg-th-panel hover:bg-th-header disabled:text-th-muted`} {...rest}>{children}</button>;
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
    <div ref={box} className="relative col-span-2 grid grid-cols-2 gap-line">
      <Tool data-testid="undo" label="Undo" title={last ? `Take back: ${last.label}` : 'No order to take back'} disabled={!last || running} onClick={() => undoLast()}><Icon name="undo" size={20} /></Tool>
      <Tool data-testid="orders" label="Orders this turn" title="Orders this turn" onClick={() => setOpen(!open)}><span className="text-th-row font-semibold">{list.length}{list.length === 1 ? ' order' : ' orders'}</span></Tool>
      {open && (
        <div data-testid="orders-list" className="hud-scroll absolute bottom-0 left-full z-10 ml-4 max-h-80 w-80 overflow-y-auto border-th border-th-line bg-th-panel p-4 text-th-ink shadow-th-card">
          <h3 className="mb-2 font-title text-th-title">Orders this turn</h3>
          {list.map((o, i) => <p key={o.id} className="flex min-h-8 items-center gap-2 border-t border-th-hair py-1 text-th-row"><span className="w-4 text-th-muted">{i + 1}</span>{o.label}</p>)}
          {!list.length && <p className="text-th-row text-th-muted">None yet.</p>}
          <p className="border-t border-th-hair pt-2 text-th-micro text-th-muted">The last one can be taken back until the turn ends.</p>
        </div>
      )}
    </div>
  );
}


/** The four views: each colours the map its own way and opens its panel; pressed again it puts the panel away. */
export function Views() {
  const lens = useUIStore((s) => s.lens), hints = useHints();
  return (
    <nav data-hud-name="views" className="grid grid-cols-4 gap-line">
      {LENS_ORDER.map((id, i) => {
        const v = LENSES[id], hint = hints.views.get(id), on = lens === id;
        return (
          <button key={id} data-noorder data-plain data-lens={id} aria-label={`${v.label} (${i + 1})`} title={hint ?? v.says} aria-pressed={on} onClick={() => useUIStore.getState().openView(id)}
            className={`relative flex h-16 flex-col items-center justify-center gap-1 text-th-micro font-semibold ${on ? 'bg-th-ink text-th-panel' : 'bg-th-panel hover:bg-th-header'}`}>
            <Painted name={v.icon} size={24} />{v.label}
            {hint && <span aria-hidden className="absolute right-1 top-1 h-2.5 w-2.5 border-th border-th-line bg-th-action" />}
          </button>
        );
      })}
    </nav>
  );
}

/** Everything we press, in one frame at the bottom left: search, the four views, the orders of this turn, the small map with its tools, End turn. What a click opens stands at the right. */
export function Controls({ onMenu }: { onMenu: () => void }) {
  useNow();
  const running = useTurns((s) => s.running), hours = useSimStore((s) => s.gameHours), me = playerActor(), lit = useHints().end, light = useSettingsStore((s) => s.light);
  if (!me) return null;
  return (
    <div data-hud data-hud-name="controls" className="cells pointer-events-auto text-th-ink" style={{ width: size.controls }}>
      <Search />
      <Views />
      <div className="grid grid-cols-4 gap-line">
        <Orders />
        <Tool data-testid="light" label={light === 'day' ? 'Night' : 'Day'} title={light === 'day' ? 'Turn the paper dark' : 'Turn the paper light'} onClick={() => useSettingsStore.getState().set({ light: light === 'day' ? 'night' : 'day' })}><Icon name={light === 'day' ? 'moon' : 'sun'} size={18} /></Tool>
        <Tool label="Menu" title="Save, load, settings, quit (Esc)" onClick={onMenu}><Icon name="menu" size={18} /></Tool>
      </div>
      <Minimap />
      <MapTools />
      <button data-noorder data-plain data-testid="end-turn" data-running={running} onClick={() => endTurn()} title={running ? 'Skip to the end of the week (Enter)' : 'End turn (Enter): one turn is one week'}
        className={`flex h-14 items-center justify-between bg-th-action px-4 text-left leading-tight text-th-onAction hover:brightness-105 ${lit ? 'hud-lit' : ''}`}>
        <span className="min-w-0"><b className="block text-th-title">{running ? 'Skip' : 'End turn'}</b><span className="block truncate text-th-micro font-semibold">{running ? gameDate(hours) : endSays(me)}</span></span>
        <Icon name={running ? 'fast' : 'play'} size={24} fill="currentColor" />
      </button>
    </div>
  );
}

const flagOf = (id: string) => useWorldStore.getState().nations.get(id)?.flag ?? null;

/* ---- the bar at the bottom: what the map is waiting for, what the order will do ---------------------------------------------------------------------- */

export function OrderBar() {
  const confirm = useUIStore((s) => s.confirm), pick = useUIStore((s) => s.pick), unit = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group.length);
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
  const u = unit ? launcherById(unit) : undefined, bar = 'pointer-events-auto flex max-w-full items-center gap-4 border-th border-th-line bg-th-panel px-4 py-2 text-th-ink shadow-th-card';
  if (confirm) return (
    <div data-hud role="status" data-testid="confirm-bar" className={bar}>
      <span className="min-w-0"><b className="block text-th-title">{confirm.title}</b>{confirm.odds && <span className="my-2 block"><OddsBar share={confirm.odds.share} colors={colorsOf(confirm.odds.us, confirm.odds.them)} says={confirm.odds.says} left={<Flag iso2={flagOf(confirm.odds.us)} className="h-4" />} right={<Flag iso2={flagOf(confirm.odds.them)} className="h-4" />} /></span>}{confirm.detail && <span className="block text-th-row text-th-muted">{confirm.detail}</span>}</span>
      {confirm.also && <Button data-noorder data-testid="confirm-also" className="shrink-0" onClick={confirm.also.go}>{confirm.also.label}</Button>}
      <Button data-noorder data-testid="confirm-go" kind="primary" className="shrink-0" title="Enter" onClick={confirmNow}>Confirm</Button>
      <Button data-noorder className="shrink-0" title="Esc" onClick={() => useUIStore.getState().setConfirm(null)}>Cancel</Button>
    </div>
  );
  if (pick) return (
    <div data-hud role="status" data-testid="pick-bar" className={bar}>
      <span className="text-th-row font-semibold">{pick.label}</span>
      <Button data-noorder className="shrink-0" title="Esc" onClick={() => useUIStore.getState().setPick(null)}>Cancel</Button>
    </div>
  );
  if ((u && u.nation === playerActor()) || group > 1) return (
    <div data-testid="order-guide" className={bar}>
      <span className="text-th-row">{strikersPicked().length ? <>Click a lit place to strike it. Zoom in to choose the zone.</> : allSpent(group > 1 ? useUnitMarkerStore.getState().group : unit ? [unit] : []) ? <>{group > 1 ? 'They have' : 'It has'} struck this turn.</> : <>Click a lit place to send {group > 1 ? `these ${group} units` : u ? unitName(u) : 'it'} there.</>}</span>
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
      const before = remember(), label = labelOf(el), given = useOrders.getState().next;
      setTimeout(() => { if (useOrders.getState().next === given) noteOrder(label, before); }, 0); // one that names itself (`order`) is listed already
      // the keyboard goes back to the map once the mouse has pressed something, so Enter ends the turn and does not press it again
      if (e.detail > 0 && el.closest('button')) setTimeout(() => (document.activeElement as HTMLElement | null)?.blur?.(), 0);
    };
    // a slider moves while it is dragged, long before the click: what stood before the hand came down is what Undo gives back
    let held: ReturnType<typeof remember> | null = null;
    const slider = (e: Event) => { const el = e.target as HTMLInputElement; return el?.tagName === 'INPUT' && el.type === 'range' && el.closest('[data-hud],[role="dialog"],[data-stage]') && !el.closest('[data-noorder]') ? el : null; };
    const down = (e: Event) => { if (slider(e)) held = remember(); };
    const done = (e: Event) => { const el = slider(e), before = held; if (!el || !before) return; held = null; setTimeout(() => noteOrder(labelOf(el), before), 0); };
    window.addEventListener('click', click, true);
    window.addEventListener('pointerdown', down, true); window.addEventListener('keydown', down, true); window.addEventListener('change', done, true);
    return () => { window.removeEventListener('click', click, true); window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', down, true); window.removeEventListener('change', done, true); };
  }, []);
  return null;
}
