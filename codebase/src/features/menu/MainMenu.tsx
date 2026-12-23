/** The title (docs/SPEC_SHIP.md 11): the globe turns, and on the left stand Continue, New game, Load and Settings. */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { GLOBE } from '@/config/gameConfig';
import { VERSION } from '@/config/meta';
import { StepList } from '@/features/menu/Welcome';
import { gameDate } from '@/lib/format';
import { isStale, newest, staleReason } from '@/lib/saveSlots';
import { shell } from '@/lib/saveFiles';
import { useSaves } from '@/lib/saveGame';
import { useSessionStore, hasCampaign } from '@/store/sessionStore';
import { turnAt } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { Logo } from '@/ui/Logo';
import { Icon } from '@/ui/icons';
import { Modal } from '@/ui/kit';

/** Light on the globe from the upper left and air round its edge. The globe's place and size on the screen follow from where the camera stands (config GLOBE.title). */
const X = `${(0.5 + GLOBE.title.shift) * 100}%`, R = 50 * Math.tan(Math.asin(1 / GLOBE.title.dist)) / Math.tan((GLOBE.fov * Math.PI) / 360);
const SKY = `radial-gradient(circle at ${X} 50%, transparent ${R - 0.2}vh, rgb(126 190 222 / 0.55) ${R}vh, rgb(70 130 170 / 0.22) ${R + 2}vh, transparent ${R + 12}vh), radial-gradient(circle at calc(${X} - ${R * 0.4}vh) ${50 - R * 0.45}vh, rgb(255 255 255 / 0.1), transparent ${R * 0.7}vh, rgb(4 10 16 / 0.6) ${R * 1.7}vh)`;

export function MainMenu() {
  const session = useSessionStore(), loaded = useWorldStore((s) => s.loaded), nation = useWorldStore((s) => (session.playerNation ? s.nations.get(session.playerNation) : undefined)), front = useUIStore((s) => s.setFrontOverlay), [how, setHow] = useState(false);
  const saves = useSaves((s) => s.list), closed = useSaves((s) => s.closed), last = newest(saves)[0], goes = hasCampaign(session), h = session.sim.gameHours;
  const line = 'flex h-12 w-full items-center justify-between gap-3 rounded-th px-4 text-left text-th-title transition duration-th active:scale-[0.99] disabled:cursor-default disabled:opacity-50';
  const item = (label: string, onClick: () => void, side = '', off = false) => <button key={label} disabled={off} onClick={onClick} className={`${line} bg-th-panel hover:bg-th-header`}><span>{label}</span>{side && <span className="text-th-row text-th-muted">{side}</span>}</button>;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="on-bar pointer-events-none absolute inset-0 z-40 text-th-ink">
      <div aria-hidden className="absolute inset-0" style={{ background: SKY }} />
      <div data-testid="title" className="pointer-events-auto absolute inset-y-0 left-0 flex w-[28rem] max-w-full flex-col justify-between border-r border-th-hair bg-th-panel px-8 py-8">
        <div>
          <Logo size={64} />
          <h1 className="mt-6 text-th-display font-semibold leading-none">AETHERION</h1>
          <p className="mt-3 text-th-title text-th-muted">One real country. The whole world.</p>
        </div>
        <nav className="flex flex-col gap-2">
          {closed && goes && <p role="status" className="mb-2 text-th-row">The game did not close properly last time. The last save is ready.</p>}
          {!goes && last && isStale(last) && <p role="status" className="mb-2 text-th-row">{staleReason(last)}</p>}
          {goes && nation && (
            <button data-testid="continue" disabled={!loaded} onClick={() => session.continueCampaign()} className="mb-2 flex h-16 w-full items-center gap-4 rounded-card bg-th-action px-4 text-left leading-tight text-th-onAction shadow-th-card transition duration-th hover:brightness-105 active:scale-[0.99] disabled:opacity-60">
              <Flag iso2={nation.flag} className="h-8 shrink-0 rounded-th-chip" />
              <span className="min-w-0 flex-1"><b className="block text-th-title">Continue</b><span className="block truncate text-th-row">{nation.name}, turn {turnAt(h)}, {gameDate(h)}</span></span>
              <Icon name="play" size={24} fill="currentColor" />
            </button>
          )}
          {goes ? item('New game', () => session.goSetup(), loaded ? '' : 'Reading the world', !loaded) : (
            <button data-testid="new-game" disabled={!loaded} onClick={() => session.goSetup()} className="mb-2 flex h-16 w-full items-center justify-between rounded-card bg-th-action px-4 text-left text-th-onAction shadow-th-card transition duration-th hover:brightness-105 active:scale-[0.99] disabled:opacity-60">
              <b className="text-th-title">{loaded ? 'New game' : 'Reading the world'}</b><Icon name="play" size={24} fill="currentColor" />
            </button>
          )}
          {item('Load', () => front({ saveLoad: 'load' }), saves.length ? String(saves.length) : '', !saves.length)}
          {item('Settings', () => front({ settingsOpen: true }))}
          {item('How to play', () => setHow(true))}
          {item('Flag maker', () => front({ flagMakerOpen: true }))}
          {shell() && item('Quit', () => shell()!('leave'))}
        </nav>
        <p className="text-th-label text-th-muted">Version {VERSION}</p>
      </div>
      {how && <Modal esc title="How to play" onClose={() => setHow(false)} width="32rem"><StepList /></Modal>}
    </motion.div>
  );
}
