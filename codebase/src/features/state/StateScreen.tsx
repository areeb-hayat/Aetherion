/** "Your state": the screens for what the sim already does (tabs in this folder). */
import { useEffect } from 'react';
import { create } from 'zustand';
import { Modal, Tabs } from '@/ui/kit';
import { useSessionStore } from '@/store/sessionStore';
import { DecisionsTab } from './DecisionsTab';
import { ResearchTab } from './ResearchTab';
import { StandingTab } from './StandingTab';
import { SecurityTab } from './SecurityTab';
import { AbroadTab } from './AbroadTab';

const TABS = {
  decisions: ['Decisions', DecisionsTab],
  research: ['Research', ResearchTab],
  standing: ['Standing', StandingTab],
  security: ['Security', SecurityTab],
  abroad: ['Abroad', AbroadTab],
} as const;
type Tab = keyof typeof TABS;

export const useStateUi = create<{ open: boolean; tab: Tab; show: (tab?: Tab) => void; hide: () => void }>()((set) => ({
  open: false,
  tab: 'decisions',
  show: (tab = 'decisions') => set({ open: true, tab }),
  hide: () => set({ open: false }),
}));

export function StateScreen() {
  const { open, hide, tab } = useStateUi();
  const nation = useSessionStore((s) => s.playerNation);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') hide();
      if (e.code !== 'Tab') e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open, hide]);

  if (!open || !nation) return null;
  const Body = TABS[tab][1];
  return (
    <Modal title="Your state" onClose={hide} width="44rem">
      <Tabs value={tab} onChange={(t) => useStateUi.setState({ tab: t })} tabs={(Object.keys(TABS) as Tab[]).map((id) => ({ id, label: TABS[id][0] }))} />
      <div className="hud-scroll mt-2 max-h-[60vh] pr-1">
        <Body nation={nation} />
      </div>
    </Modal>
  );
}
