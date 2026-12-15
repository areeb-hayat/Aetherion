/**
 * Home page — a custom, full-screen front door (Calm Brutal, docs/DESIGN.md).
 * Branding on the left, the game's tabs on the right: Play, How to play, Settings.
 * The planet is not shown here (the scene does not render behind this page).
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSessionStore, hasCampaign } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { listSlots } from '@/lib/saveSlots';
import { getNationStat } from '@/features/menu/nationStats';
import { Flag } from '@/ui/Flag';
import { Logo } from '@/ui/Logo';
import { Panel, Button, Chip, Tabs } from '@/ui/kit';
import { SettingsBody } from '@/features/menu/SettingsModal';
import { steps } from '@/features/menu/Tutorial';

type Tab = 'play' | 'how' | 'settings';

/** Hex lattice drawn in the ink colour at low opacity: the page's one decoration. */
function HexField() {
  const cells: JSX.Element[] = [];
  const R = 46, h = Math.sqrt(3) * R;
  for (let col = -1; col < 26; col++) {
    for (let row = -1; row < 14; row++) {
      const x = col * R * 1.5, y = row * h + (col % 2 ? h / 2 : 0);
      const solid = (col * 7 + row * 13) % 11 === 0;
      const pts = [0, 1, 2, 3, 4, 5].map((k) => `${(x + R * Math.cos((k * Math.PI) / 3)).toFixed(1)},${(y + R * Math.sin((k * Math.PI) / 3)).toFixed(1)}`).join(' ');
      cells.push(<polygon key={`${col}:${row}`} points={pts} fill={solid ? 'var(--th-action)' : 'none'} fillOpacity={solid ? 0.5 : 0} stroke="var(--th-ink)" strokeWidth="1.5" />);
    }
  }
  return (
    <svg className="absolute inset-0 h-full w-full opacity-[0.12]" viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {cells}
    </svg>
  );
}

export function MainMenu() {
  const session = useSessionStore();
  const worldLoaded = useWorldStore((s) => s.loaded);
  const setFront = useUIStore((s) => s.setFrontOverlay);
  const [tab, setTab] = useState<Tab>('play');
  const [saveCount] = useState(() => listSlots(localStorage).length);
  const resumable = hasCampaign(session);
  const stat = getNationStat(resumable ? session.playerNation : null);
  const nation = useWorldStore((s) => (session.playerNation ? s.nations.get(session.playerNation) : undefined));
  const lastPlayed = session.lastPlayedISO
    ? new Date(session.lastPlayedISO).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : undefined;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="pointer-events-auto absolute inset-0 z-40 overflow-hidden bg-th-page"
    >
      <HexField />

      <div className="relative grid h-full grid-cols-1 items-center gap-8 px-[6vw] md:grid-cols-[1fr_28rem]">
        {/* branding */}
        <div className="hidden flex-col items-start gap-5 md:flex">
          <Logo size={176} />
          <div>
            <h1 className="font-display text-[clamp(2.5rem,6vw,5rem)] font-bold leading-none tracking-[0.2em] text-th-ink">AETHERION</h1>
            <div className="mt-3 inline-block border-2 border-th-ink bg-th-action px-3 py-1 text-th-row font-bold uppercase tracking-[0.3em] text-th-onAction shadow-th-btn">
              Rule the board
            </div>
          </div>
          <p className="max-w-md text-th-row text-th-muted">
            A real-time geopolitical grand strategy. Pick a nation, hold its economy together, work the diplomatic table, and decide when to go to war.
          </p>
        </div>

        {/* tabs */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 md:hidden">
            <Logo size={44} />
            <span className="font-display text-th-screen font-bold tracking-[0.2em] text-th-ink">AETHERION</span>
          </div>
          <Panel
            title={<Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'play', label: 'Play' }, { id: 'how', label: 'How to play' }, { id: 'settings', label: 'Settings' }]} />}
            footer="v0.1.0"
            bodyClassName="max-h-[68vh] overflow-y-auto p-3"
          >
            {tab === 'play' && (
              <div className="flex flex-col gap-2">
                {resumable && (
                  <Button kind="primary" onClick={() => session.continueCampaign()} className="flex items-center justify-between">
                    <span>Continue</span>
                    {lastPlayed && <span className="font-mono text-th-label font-normal">{lastPlayed}</span>}
                  </Button>
                )}
                <Button kind={resumable ? 'secondary' : 'primary'} disabled={!worldLoaded} onClick={() => session.goSetup()} className="flex items-center justify-between">
                  <span>New game</span>
                  {!worldLoaded && <span className="text-th-label font-normal">loading world…</span>}
                </Button>
                <Button onClick={() => setFront({ saveLoad: 'load' })} className="flex items-center justify-between">
                  <span>Load game</span>
                  <span className="font-mono text-th-label font-normal">{saveCount} save{saveCount === 1 ? '' : 's'}</span>
                </Button>
                {resumable && nation && (
                  <div className="mt-1 flex items-center gap-2 border-t border-th-hair pt-2 text-th-row">
                    <Flag iso2={nation.flag} className="h-4" />
                    <span className="flex-1 truncate">{nation.name}</span>
                    <Chip tone="neutral">{stat?.tier ?? 'Campaign'}</Chip>
                  </div>
                )}
              </div>
            )}
            {tab === 'how' && (
              <ol className="flex flex-col gap-3">
                {steps().map((s, i) => (
                  <li key={s.t} className="grid grid-cols-[1.75rem_1fr] gap-2">
                    <span className="grid h-7 w-7 place-items-center border-2 border-th-ink bg-th-header font-mono text-th-row font-bold">{i + 1}</span>
                    <div>
                      <div className="text-th-row font-bold text-th-ink">{s.t}</div>
                      <div className="text-th-row text-th-muted">{s.b}</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {tab === 'settings' && <SettingsBody />}
          </Panel>
        </div>
      </div>
    </motion.div>
  );
}
