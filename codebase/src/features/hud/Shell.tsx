/** What the map is waiting for, what an order will do, and the list of the orders given. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePages } from '@/store/pages';
import { OddsBar } from '@/ui/kit/pictures';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import { useWorldStore } from '@/store/worldStore';
import { confirmNow, follow } from '@/store/askOrder';
import { NameField } from '@/features/units/NameField';
import { hintsNow } from '@/store/hints';
import { noteOrder, remember, useOrders } from '@/store/undo';
import { useUIStore, type Confirm } from '@/store/uiStore';
import { Shot, shotOfBuilding, shotOfUnit } from '@/features/living/Shot';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { Dealt } from './rows';
import { pathShot } from './PathCard';
import { AttackRow } from './AttackRow';
import { useAttack } from '@/store/attackOpen';
import { colorsOf } from './sides';

/** Space: go to the first thing that wears a ring. */
export const doAdvice = (): void => { const a = hintsNow().first; if (a) follow(a); };

const flagOf = (id: string) => useWorldStore.getState().nations.get(id)?.flag ?? null;

/* ---- the bar at the bottom: what the map is waiting for, what the order will do ---------------------------------------------------------------------- */

/** The map waits for a place, or an order waits for the word: what will happen, when, at what odds. */
/** The reasons of an order fill two columns: the first stands over both, the short ones come before the long ones, so nothing falls off the paper. */
const packed = (all: string[]) => [...all.slice(0, 1), ...all.slice(1).sort((a, b) => a.length - b.length)];

function ConfirmName({ name }: { name: NonNullable<Confirm['name']> }) { const [, again] = useState(0); return <NameField value={name.of()} shuffle={() => { name.shuffle(); again((n) => n + 1); }} set={(v) => { name.set(v); again((n) => n + 1); }} />; }
const refuse = () => { const c = useUIStore.getState().confirm; useUIStore.getState().setConfirm(null); c?.no?.go(); };
export function OrderBar() {
  const attack = useAttack((s) => s.now), confirm = useUIStore((s) => s.confirm), pick = useUIStore((s) => s.pick), page = usePages((s) => !!s.now), over = useUIStore((s) => s.topic !== null) || page;
  useEffect(() => { document.body.classList.toggle('picking', !!pick); return () => document.body.classList.remove('picking'); }, [pick]);
  useEffect(() => {
    if (!confirm && !pick) return;
    // before the game's own keys (end turn, menu)
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,select,textarea')) return;
      if (e.code === 'Escape') { e.stopImmediatePropagation(); if (confirm) refuse(); else useUIStore.getState().setPick(null); }
      else if (confirm && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.stopImmediatePropagation(); e.preventDefault(); if (!confirm.why) confirmNow(); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [confirm, pick]);
  const picked = useUnitMarkerStore((s) => s.selectedUnit ?? s.group[0]), who = confirm && picked ? useUnitStore.getState().units.find((u) => u.id === picked) : undefined;
  if (confirm?.attack && attack) return <AttackRow f={attack} refuse={refuse} />;
  const bar = confirm && (
    <Dealt><div role="status" data-testid="confirm-bar" className="paper order">
      {confirm.unit ? <Shot src={pathShot(confirm.unit)} className="order-shot" /> : confirm.code ? <Shot src={shotOfBuilding(confirm.code)} className="order-shot" /> : who && <Shot src={shotOfUnit(who)} className="order-shot" />}
      <div className="order-says"><h2>{confirm.title}</h2>{confirm.why && <p data-testid="confirm-why" className="!text-th-war font-semibold">{confirm.why}</p>}{confirm.odds && <OddsBar share={confirm.odds.share} colors={colorsOf(confirm.odds.us, confirm.odds.them)} says={confirm.odds.says} left={<Flag iso2={flagOf(confirm.odds.us)} className="h-4" />} right={<Flag iso2={flagOf(confirm.odds.them)} className="h-4" />} />}{confirm.name && <ConfirmName name={confirm.name} />}{confirm.detail && <ul>{packed(confirm.detail.split(/ · |(?<=[.!?]) (?=[A-Z])/)).map((x, i) => <li key={i}>{x.replace(/^./, (c) => c.toUpperCase()).replace(/\.$/, '')}</li>)}</ul>}</div>
      <div className="order-do">
        <button data-noorder data-plain data-testid="confirm-go" className="gold" title={confirm.why ?? 'Enter'} disabled={!!confirm.why} onClick={confirmNow}>{confirm.why ? 'Not possible' : confirm.yes ?? 'Confirm'}</button>
        {confirm.also && <button data-noorder data-plain data-testid="confirm-also" className="plain" onClick={confirm.also.go}>{confirm.also.label}</button>}
        <button data-noorder data-plain className="plain" title="Esc" onClick={refuse}>{confirm.no?.label ?? 'Cancel'}</button>
      </div>
    </div></Dealt>
  );
  // asked from a full page: it lies in front of the page, not on the table behind it
  if (bar) return over ? createPortal(<div data-hud className="ask-over" onClick={(e) => { if (e.target === e.currentTarget) refuse(); }}>{bar}</div>, document.body) : bar;
  if (pick) return (
    <Dealt><div role="status" data-testid="pick-bar" className="paper order order-pick">
      {pick.placing ? <Shot src={pathShot(pick.placing)} className="order-shot" /> : <Painted name="aim" size={32} />}<div className="order-says"><h2>{pick.label}</h2><p>The places that can be picked are lit on the map.</p></div>
      <div className="order-do"><button data-noorder data-plain className="plain" title="Esc" onClick={() => useUIStore.getState().setPick(null)}>Cancel</button></div>
    </div></Dealt>
  );
  return null;
}

/* ---- noting orders ------------------------------------------------------------------------------------------------------------------------------ */

/** The words on what was clicked, and the card it stands on: "Build farm (Punjab)". */
export function labelOf(el: Element): string {
  const b = el.closest('button,select,input,[role="button"]');
  const text = (b?.getAttribute('data-order') ?? b?.getAttribute('aria-label') ?? (b as HTMLElement | null)?.innerText.trim().split('\n')[0] ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Order';
  const card = (el.closest('[data-card-title]') ?? el.closest('[data-testid="laid"]')?.querySelector('[data-card-title]') ?? document.querySelector('[data-testid="dock"] [data-card-title]'))?.getAttribute('data-card-title');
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
