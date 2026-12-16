/** "Your state": the screens for what the sim already does (tabs in this folder). */
import { useEffect } from 'react';
import { create } from 'zustand';
import { Modal } from '@/ui/kit';
import { useSessionStore } from '@/store/sessionStore';
import { DecisionsTab } from './DecisionsTab';

export const useStateUi = create<{ open: boolean; show: () => void; hide: () => void }>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));

export function StateScreen() {
  const { open, hide } = useStateUi();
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
  return (
    <Modal title="Decisions" onClose={hide} width="44rem">
      <div className="hud-scroll max-h-[66vh] pr-1">
        <DecisionsTab nation={nation} />
      </div>
    </Modal>
  );
}
