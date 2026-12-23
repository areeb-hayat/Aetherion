/** What stands round the map beside the two bars (docs/SPEC_SHIP.md 5): four round views bottom left, the small map and End turn bottom right, and the bar at the
 *  bottom that says what an order will do. The map has the rest. */
import { useEffect } from 'react';
import { LENSES, LENS_ORDER } from '@/config/hud';
import { gameDate } from '@/lib/format';
import { Button, Tooltip } from '@/ui/kit';
import { OddsBar } from '@/ui/kit/pictures';
import { Flag } from '@/ui/Flag';
import { useWorldStore } from '@/store/worldStore';
import { colorsOf } from './sides';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { confirmNow, follow } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { hintsNow, useHints } from '@/store/hints';
import { endSays } from '@/store/hudFacts';
import { useSimStore } from '@/store/simStore';
import { endTurn, useTurns } from '@/store/turns';
import { noteOrder, remember, useOrders } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { launcherById } from '@/store/silos';
import { unitName } from '@/sim/units';
import { Minimap } from '@/features/map/Minimap';
import { MapTools } from './MapTools';
import { useNow } from './useNow';

/** Space: go to the first thing that wears a ring. */
export const doAdvice = (): void => { const a = hintsNow().first; if (a) follow(a); };

/** Four round views: each colours the map its own way and opens its panel; pressed again it puts the panel away. */
export function Views() {
  const lens = useUIStore((s) => s.lens), open = useUIStore((s) => s.topic !== null), hints = useHints();
  return (
    <nav data-hud data-hud-name="views" className="on-bar pointer-events-auto flex flex-col gap-3 text-th-ink">
      {LENS_ORDER.map((id, i) => {
        const v = LENSES[id], hint = hints.views.get(id), on = lens === id;
        return (
          <Tooltip key={id} side="right" tip={<span className="block w-48"><b className="block text-th-row">{v.label}</b>{hint ?? v.says}</span>}>
            <button data-noorder data-lens={id} aria-label={`${v.label} (${i + 1})`} aria-pressed={on} onClick={() => useUIStore.getState().openView(id)}
              className={`grid h-14 w-14 place-items-center rounded-full shadow-th-card transition duration-th active:scale-95 ${on ? `bg-th-ink ring-2 ${open || hint ? 'ring-th-action' : 'ring-th-hair'}` : `bg-th-panel hover:bg-th-header ${hint ? 'ring-2 ring-th-action' : 'ring-1 ring-th-hair'}`}`}>
              <Painted name={v.icon} size={32} />
            </button>
          </Tooltip>
        );
      })}
    </nav>
  );
}

export function Corner() {
  useNow();
  const running = useTurns((s) => s.running), hours = useSimStore((s) => s.gameHours), me = playerActor(), lit = useHints().end;
  if (!me) return null;
  return (
    <div className="flex items-end gap-3">
      <MapTools />
      <div className="flex w-72 flex-col gap-3">
      <Minimap />
      <button data-hud data-noorder data-testid="end-turn" data-running={running} onClick={() => endTurn()} title={running ? 'Skip to the end of the week (Enter)' : 'End turn (Enter): one turn is one week'}
        className={`pointer-events-auto flex h-16 items-center justify-between rounded-card bg-th-action px-4 text-left leading-tight text-th-onAction shadow-th-card transition duration-th hover:brightness-105 active:scale-[0.98] ${lit ? 'hud-lit' : ''}`}>
        <span className="min-w-0"><b className="block text-th-title">{running ? 'Skip' : 'End turn'}</b><span className="block truncate text-th-row">{running ? gameDate(hours) : endSays(me)}</span></span>
        <Icon name={running ? 'fast' : 'play'} size={24} fill="currentColor" />
      </button>
      </div>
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
  const u = unit ? launcherById(unit) : undefined, bar = 'on-bar pointer-events-auto flex max-w-full items-center gap-4 rounded-card bg-th-panel px-4 py-2 text-th-ink shadow-th-card';
  if (confirm) return (
    <div data-hud role="status" data-testid="confirm-bar" className={bar}>
      <span className="min-w-0"><b className="block text-th-title">{confirm.title}</b>{confirm.odds && <span className="my-2 block"><OddsBar share={confirm.odds.share} colors={colorsOf(confirm.odds.us, confirm.odds.them)} says={confirm.odds.says} left={<Flag iso2={flagOf(confirm.odds.us)} className="h-4 rounded-th-chip" />} right={<Flag iso2={flagOf(confirm.odds.them)} className="h-4 rounded-th-chip" />} /></span>}{confirm.detail && <span className="block text-th-row text-th-muted">{confirm.detail}</span>}</span>
      <Button data-noorder data-testid="confirm-go" kind="primary" className="min-h-10 shrink-0" title="Enter" onClick={confirmNow}>Confirm</Button>
      <Button data-noorder className="min-h-10 shrink-0" title="Esc" onClick={() => useUIStore.getState().setConfirm(null)}>Cancel</Button>
    </div>
  );
  if (pick) return (
    <div data-hud role="status" data-testid="pick-bar" className={bar}>
      <span className="text-th-row font-semibold">{pick.label}</span>
      <Button data-noorder className="min-h-10 shrink-0" title="Esc" onClick={() => useUIStore.getState().setPick(null)}>Cancel</Button>
    </div>
  );
  if ((u && u.nation === playerActor()) || group > 1) return (
    <div data-testid="order-guide" className={bar}>
      <span className="text-th-row">{unit?.startsWith('silo:') ? 'Click a lit place to fire at it.' : <>Click a lit place to send {group > 1 ? `these ${group} units` : u ? unitName(u) : 'it'} there.</>}</span>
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
    window.addEventListener('click', click, true);
    return () => window.removeEventListener('click', click, true);
  }, []);
  return null;
}
