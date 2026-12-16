/** In-game menu (Esc / F10 / ☰): pauses time; resume, save, load, settings, quit. */
import { Modal, Button } from '@/ui/kit';
import { useUIStore } from '@/store/uiStore';
import { useSessionStore } from '@/store/sessionStore';
import { useCommandStore } from '@/features/theatre/commandStore';

export function GameMenu({ onResume }: { onResume: () => void }) {
  const set = useUIStore((s) => s.setFrontOverlay);
  const quit = useSessionStore((s) => s.quitToMenu);
  return (
    <Modal title="Game menu" onClose={onResume} width="18rem">
      <div className="flex flex-col gap-2">
        <Button kind="primary" onClick={onResume}>Resume</Button>
        <Button onClick={() => set({ saveLoad: 'save' })}>Save game</Button>
        <Button onClick={() => set({ saveLoad: 'load' })}>Load game</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); useCommandStore.getState().show(); }}>Command: generals and units</Button>
        <Button onClick={() => set({ statsOpen: true })}>Statistics</Button>
        <Button onClick={() => set({ flagMakerOpen: true })}>Flag and insignia maker</Button>
        <Button onClick={() => set({ settingsOpen: true })}>Settings</Button>
        <Button onClick={() => set({ tutorialOpen: true, gameMenuOpen: false })}>How to play</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); quit(); }}>Quit to main menu</Button>
      </div>
    </Modal>
  );
}
