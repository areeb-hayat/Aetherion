/**
 * Main menu — the front door. Renders over the orbiting globe (the scene stays
 * mounted; only the mode changes). The overlay is pointer-transparent except
 * the menu panel, so the globe can still be grabbed and spun behind it.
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
import { Panel, Button, Chip } from '@/ui/kit';

export function MainMenu() {
  const session = useSessionStore();
  const worldLoaded = useWorldStore((s) => s.loaded);
  const setFront = useUIStore((s) => s.setFrontOverlay);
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
      className="pointer-events-none absolute inset-0 z-40"
    >
      <div className="pointer-events-auto absolute left-14 top-1/2 w-[22rem] max-w-[80vw] -translate-y-1/2">
        <Panel
          title={<span className="inline-flex items-center gap-2 font-display text-th-screen tracking-[0.28em]"><Logo size={28} />AETHERION</span>}
          footer="A real-time geopolitical grand strategy · v0.1.0"
          bodyClassName="flex flex-col gap-2 p-3"
        >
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
          <Button onClick={() => setFront({ settingsOpen: true })}>Settings</Button>
          {resumable && nation && (
            <div className="mt-1 flex items-center gap-2 border-t border-th-hair pt-2 text-th-row">
              <Flag iso2={nation.flag} className="h-4" />
              <span className="flex-1 truncate">{nation.name}</span>
              <Chip tone="neutral">{stat?.tier ?? 'Campaign'}</Chip>
            </div>
          )}
        </Panel>
      </div>
    </motion.div>
  );
}
