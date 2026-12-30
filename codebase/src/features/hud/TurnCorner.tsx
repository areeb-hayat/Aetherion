/** Top right: the end of the turn, and under it one small strip: the orders of this turn, the search, the light, the menu. What they open hangs beneath them. */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { gameDate } from '@/lib/format';
import { seasonWord, type SeasonWord } from '@/sim/seasons';
import { latitudeOf } from '@/sim/movement';
import { capitalProvinceOf } from '@/sim/territory';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { motion as M } from '@/config/tokens';
import { useSettingsStore } from '@/store/settingsStore';
import { playerActor } from '@/store/diplomacyStore';
import { useHints } from '@/store/hints';
import { endSays } from '@/store/hudFacts';
import { useSimStore } from '@/store/simStore';
import { endTurn, turnAt, useTurns } from '@/store/turns';
import { undoLast, useOrders } from '@/store/undo';
import { Icon } from '@/ui/icons';
import { Search } from './Search';
import { useNow } from './useNow';

/** The orders of this turn: how many, the list, and the last one taken back. */
function Orders() {
  const list = useOrders((s) => s.list), running = useTurns((s) => s.running), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), last = list.at(-1);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(false); } };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true); return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); };
  }, [open]);
  return (
    <div ref={box} className="flex">
      <button data-noorder data-plain data-testid="undo" aria-label="Undo" title={last ? `Take back: ${last.label}` : 'No order to take back'} disabled={!last || running} onClick={() => undoLast()} className="w-9"><Icon name="undo" size={18} /></button>
      <button data-noorder data-plain data-testid="orders" aria-label="Orders this turn" title="Orders this turn" onClick={() => setOpen(!open)} className="min-w-8 px-2 text-th-row font-semibold"><motion.span key={list.length} initial={{ scale: 1.7 }} animate={{ scale: 1 }} transition={M.spring.snappy} className="inline-block">{list.length}</motion.span></button>
      <AnimatePresence>{open && (
        <motion.div data-testid="orders-list" className="hang paper hud-scroll" initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: M.duration.fast }}>
          <h3 className="mb-2 text-th-title font-semibold">Orders this turn</h3>
          {list.map((o, i) => <p key={o.id} className="flex min-h-8 items-center gap-2 border-t border-th-hair py-1 text-th-row"><span className="w-4 text-th-muted">{i + 1}</span>{o.label}</p>)}
          {!list.length && <p className="text-th-row text-th-muted">None yet.</p>}
          <p className="border-t border-th-hair pt-2 text-th-micro text-th-muted">The last one can be taken back until the turn ends.</p>
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
}

/** What the season is called and its sign: ours, by where the capital lies. */
const SEASON_SIGN: Record<SeasonWord, PaintedName> = { Winter: 'winter', Spring: 'spring', Summer: 'summer', Autumn: 'autumn', 'Rainy season': 'rains', 'Dry season': 'dry' };
export function TurnCorner({ onMenu }: { onMenu: () => void }) {
  useNow();
  const running = useTurns((s) => s.running), hours = useSimStore((s) => s.gameHours), me = playerActor(), lit = useHints().end, light = useSettingsStore((s) => s.light);
  if (!me) return null;
  const season = seasonWord(latitudeOf(capitalProvinceOf(me) ?? 0), hours), part = running ? (hours % 168) / 168 : 0;
  return (
    <div data-hud data-hud-name="turn corner" className="turn pointer-events-auto z-20 text-th-ink">
      <button data-noorder data-plain data-testid="end-turn" data-running={running} onClick={() => endTurn()} title={running ? 'Skip to the end of the week (Enter)' : 'End turn (Enter): one turn is one week'} className={`turn-go ${lit ? 'hud-lit' : ''}`}>
        {running && <i aria-hidden className="turn-week" style={{ transform: `scaleX(${part})` }} />}
        <span className="flex items-center justify-between"><b>{running ? 'Skip' : 'End turn'}</b><span data-testid="season" data-season={season} className="ml-auto mr-3 flex items-center gap-1 text-th-label font-semibold"><Painted name={SEASON_SIGN[season]} size={20} />{season}</span><Icon name={running ? 'fast' : 'play'} size={24} fill="currentColor" /></span>
        <span className="mt-1 flex justify-between gap-2 text-th-micro font-semibold"><span className="truncate">{running ? 'The week goes by' : endSays(me)}</span><span className="shrink-0">Turn {turnAt(hours)}, {gameDate(hours)}</span></span>
      </button>
      <div className="paper turn-row">
        <Orders />
        <Search />
        <button data-noorder data-plain data-testid="light" aria-label={light === 'day' ? 'Night' : 'Day'} title={light === 'day' ? 'Turn the lights down' : 'Turn the lights up'} onClick={() => useSettingsStore.getState().set({ light: light === 'day' ? 'night' : 'day' })} className="w-9 shrink-0"><Icon name={light === 'day' ? 'moon' : 'sun'} size={18} /></button>
        <button data-noorder data-plain aria-label="Menu" title="Save, load, settings, quit (Esc)" onClick={onMenu} className="w-9 shrink-0"><Icon name="menu" size={18} /></button>
      </div>
    </div>
  );
}
