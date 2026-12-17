/** In-game menu (Esc / F10 / ☰): pauses time; resume, save, load, settings, quit. */
import { useFirstHour } from './FirstHour';
import { Modal, Button } from '@/ui/kit';
import { useUIStore } from '@/store/uiStore';
import { useSessionStore } from '@/store/sessionStore';
import { KEYS, keyFace } from '@/config/keybindings';

export function GameMenu({ onResume }: { onResume: () => void }) {
  const set = useUIStore((s) => s.setFrontOverlay);
  const quit = useSessionStore((s) => s.quitToMenu);
  return (
    <Modal title="Game menu" onClose={onResume} width="18rem">
      <div className="flex flex-col gap-2">
        <Button kind="primary" onClick={onResume}>Resume</Button>
        <Button onClick={() => set({ saveLoad: 'save' })}>Save game</Button>
        <Button onClick={() => set({ saveLoad: 'load' })}>Load game</Button>
        <Button onClick={() => set({ flagMakerOpen: true })}>Flag and insignia maker</Button>
        <Button onClick={() => set({ settingsOpen: true })}>Settings</Button>
        <Button onClick={() => { useFirstHour.setState({ done: [], off: false }); set({ tutorialOpen: true, gameMenuOpen: false }); }}>How to play</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); quit(); }}>Quit to main menu</Button>
        <p className="mt-1 text-th-label text-th-muted">
          Keys: {keyFace(KEYS.pause)} pause · {keyFace(KEYS.speed1)} {keyFace(KEYS.speed2)} {keyFace(KEYS.speed3)} speed · {keyFace(KEYS.togglePanels)} hide UI · {keyFace(KEYS.toggleBriefing)} briefing · {keyFace(KEYS.togglePost)} offers · {keyFace(KEYS.toggleEventLog)} log · {keyFace(KEYS.saveGame)} quick save · Esc menu
        </p>
      </div>
    </Modal>
  );
}
