/** In-game menu (Esc / F10 / ☰): pauses time; resume, save, load, settings, quit. */
import { useFirstHour } from './FirstHour';
import { Modal, Button } from '@/ui/kit';
import { useUIStore } from '@/store/uiStore';
import { useSessionStore } from '@/store/sessionStore';
import { useScreenStore } from '@/features/theatre/screenStore';
import { useChronicleUi } from '@/features/chronicle/ChronicleScreen';
import { useStateUi } from '@/features/state/StateScreen';

export function GameMenu({ onResume }: { onResume: () => void }) {
  const set = useUIStore((s) => s.setFrontOverlay);
  const quit = useSessionStore((s) => s.quitToMenu);
  return (
    <Modal title="Game menu" onClose={onResume} width="18rem">
      <div className="flex flex-col gap-2">
        <Button kind="primary" onClick={onResume}>Resume</Button>
        <Button onClick={() => set({ saveLoad: 'save' })}>Save game</Button>
        <Button onClick={() => set({ saveLoad: 'load' })}>Load game</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); useScreenStore.getState().show('command'); }}>Command: generals and units</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); useScreenStore.getState().show('people'); }}>Governments and people</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); useStateUi.getState().show(); }}>Your state: decisions, research, security, abroad</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); useChronicleUi.getState().show(); }}>Chronicle: history and wars</Button>
        <Button onClick={() => set({ statsOpen: true })}>Statistics</Button>
        <Button onClick={() => set({ flagMakerOpen: true })}>Flag and insignia maker</Button>
        <Button onClick={() => set({ settingsOpen: true })}>Settings</Button>
        <Button onClick={() => { useFirstHour.setState({ done: [], off: false }); set({ tutorialOpen: true, gameMenuOpen: false }); }}>How to play</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); quit(); }}>Quit to main menu</Button>
      </div>
    </Modal>
  );
}
