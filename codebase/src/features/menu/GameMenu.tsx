/** In-game menu (Esc / F10 / ☰): pauses time; resume, save, load, settings, quit. */
import { Modal, btnCls, btnPrimaryCls } from '@/ui/Modal';
import { useUIStore } from '@/store/uiStore';
import { useSessionStore } from '@/store/sessionStore';

export function GameMenu({ onResume }: { onResume: () => void }) {
  const set = useUIStore((s) => s.setFrontOverlay);
  const quit = useSessionStore((s) => s.quitToMenu);
  const item = 'block w-full text-center ' + btnCls;
  return (
    <Modal title="Game Menu" onClose={onResume} width="18rem">
      <div className="flex flex-col gap-2">
        <button className={'block w-full text-center ' + btnPrimaryCls} onClick={onResume}>Resume</button>
        <button className={item} onClick={() => set({ saveLoad: 'save' })}>Save game</button>
        <button className={item} onClick={() => set({ saveLoad: 'load' })}>Load game</button>
        <button className={item} onClick={() => set({ settingsOpen: true })}>Settings</button>
        <button className={item} onClick={() => set({ tutorialOpen: true, gameMenuOpen: false })}>How to play</button>
        <button className={item} onClick={() => { set({ gameMenuOpen: false }); quit(); }}>Quit to main menu</button>
      </div>
    </Modal>
  );
}
