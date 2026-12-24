/** The home screen (owner, 2026-12-24): the menu on the left, the logo on the right, and nothing moves. The picture is the one the opening film comes to rest on; only after that film the menu and the name come in, once (index.css, .home). The map behind it is covered and rests (GlobeScene). */
import { useState } from 'react';
import { LINE, NAME, VERSION } from '@/config/meta';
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
import { Icon } from '@/ui/icons';
import { Modal } from '@/ui/kit';


export function MainMenu() {
  const session = useSessionStore(), loaded = useWorldStore((s) => s.loaded), nation = useWorldStore((s) => (session.playerNation ? s.nations.get(session.playerNation) : undefined)), front = useUIStore((s) => s.setFrontOverlay), [how, setHow] = useState(false);
  const saves = useSaves((s) => s.list), closed = useSaves((s) => s.closed), last = newest(saves)[0], goes = hasCampaign(session), h = session.sim.gameHours;
  const item = (label: string, onClick: () => void, side = '', off = false) => <button key={label} disabled={off} onClick={onClick} data-plain className="home-item"><span>{label}</span>{side && <span className="home-side">{side}</span>}</button>;
  return (
    <div className="home absolute inset-0 z-40">
      <div data-testid="title" className="home-menu">
        <div className="flex flex-1 flex-col justify-center">
          {closed && goes && <p role="status" className="mb-4 px-4 text-th-row">The game did not close properly last time. The last save is ready.</p>}
          {!goes && last && isStale(last) && <p role="status" className="mb-4 px-4 text-th-row">{staleReason(last)}</p>}
          <nav className="flex flex-col">
            {goes && nation && (
              <button data-testid="continue" disabled={!loaded} onClick={() => { useSaves.setState({ closed: false }); session.continueCampaign(); }} data-plain className="home-go">
                <Flag iso2={nation.flag} className="h-9 shrink-0" />
                <span className="min-w-0 flex-1"><b className="block home-big">Continue</b><span className="block truncate text-th-row">{nation.name}, turn {turnAt(h)}, {gameDate(h)}</span></span>
                <Icon name="play" size={24} fill="currentColor" />
              </button>
            )}
            {goes ? item('New game', () => session.goSetup(), loaded ? '' : 'Reading the world', !loaded) : (
              <button data-testid="new-game" disabled={!loaded} onClick={() => session.goSetup()} data-plain className="home-go">
                <b className="flex-1 home-big">{loaded ? 'New game' : 'Reading the world'}</b><Icon name="play" size={24} fill="currentColor" />
              </button>
            )}
            {item('Load', () => front({ saveLoad: 'load' }), saves.length ? String(saves.length) : '', !saves.length)}
            {item('Settings', () => front({ settingsOpen: true }))}
            {item('How to play', () => setHow(true))}
            {item('Flag maker', () => front({ flagMakerOpen: true }))}
            {shell() && item('Quit', () => shell()!('leave'))}
          </nav>
        </div>
        <p className="px-4 text-th-row">One real country. The whole world.<br />Version {VERSION}</p>
      </div>
      <div data-testid="logo" className="home-name">
        <h1>{NAME}</h1>
        <p>{LINE.join(' ')}</p>
      </div>
      {how && <Modal esc title="How to play" onClose={() => setHow(false)} width="32rem"><StepList /></Modal>}
    </div>
  );
}
