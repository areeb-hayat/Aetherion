/** Victory / defeat. Shown once per campaign state; "keep playing" dismisses it. */
import { Modal, btnCls, btnPrimaryCls } from '@/ui/Modal';
import type { Outcome } from '@/lib/outcome';
import { gameDate } from '@/lib/format';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';

export function OutcomeScreen({ outcome }: { outcome: Exclude<Outcome, 'none'> }) {
  const hours = useSimStore((s) => s.gameHours);
  const nationId = useSessionStore((s) => s.playerNation);
  const quit = useSessionStore((s) => s.quitToMenu);
  const goSetup = useSessionStore((s) => s.goSetup);
  const nation = useWorldStore((s) => (nationId ? s.nations.get(nationId)?.name : undefined)) ?? nationId;
  const set = useUIStore((s) => s.setFrontOverlay);
  const win = outcome === 'victory';
  return (
    <Modal title={win ? 'Victory' : 'The state has fallen'} width="26rem">
      <p className="font-serif text-sm leading-relaxed text-slate">
        {win
          ? `${nation} stands on ${gameDate(hours)}, ten years on, still sovereign. The world is not what it was; you are part of why.`
          : `By ${gameDate(hours)} ${nation} no longer holds any ground. The campaign is over, though the world goes on without you.`}
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {win && <button className={btnPrimaryCls} onClick={() => set({ outcomeDismissed: true })}>Keep playing</button>}
        <button className={btnCls} onClick={() => set({ saveLoad: 'load' })}>Load game</button>
        <button className={btnCls} onClick={goSetup}>New campaign</button>
        <button className={btnCls} onClick={quit}>Main menu</button>
      </div>
    </Modal>
  );
}
