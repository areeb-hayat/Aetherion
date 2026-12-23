/** In-game menu (Esc / F10 / ☰): resume, save, load, settings, quit. */
import { Modal, Button } from '@/ui/kit';
import { useUIStore } from '@/store/uiStore';
import { useSessionStore } from '@/store/sessionStore';
import { saveBeforeLeaving, writeOrders } from '@/lib/saveGame';
import { shell } from '@/lib/saveFiles';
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
        <Button onClick={() => { onResume(); set({ welcomeOpen: true }); }}>How to play</Button>
        <Button onClick={() => { set({ gameMenuOpen: false }); void writeOrders().then(quit); }}>Quit to main menu</Button>
        {shell() && <Button onClick={() => void saveBeforeLeaving().finally(() => shell()!('leave'))}>Quit the game</Button>}
        <p className="mt-1 text-th-label text-th-muted">
          Keys: {keyFace(KEYS.endTurn)} ends the turn, 1 to 4 change the lens, {keyFace(KEYS.advisor)} follows the advisor, {keyFace(KEYS.nextNeed)} goes to what needs us, {keyFace(KEYS.search)} searches, hold {keyFace(KEYS.names)} for every place name, Esc goes back.
        </p>
      </div>
    </Modal>
  );
}
