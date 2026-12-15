/** Victory / defeat. "Keep playing" dismisses a victory. */
import { Modal, Button, Stamp } from '@/ui/kit';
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
    <Modal
      title={win ? 'Victory' : 'The state has fallen'}
      width="26rem"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {win && <Button kind="primary" onClick={() => set({ outcomeDismissed: true })}>Keep playing</Button>}
          <Button onClick={() => set({ saveLoad: 'load' })}>Load game</Button>
          <Button onClick={goSetup}>New campaign</Button>
          <Button onClick={quit}>Main menu</Button>
        </div>
      }
    >
      <p className="text-th-row leading-relaxed text-th-muted">
        {win
          ? `${nation} stands on ${gameDate(hours)}, ten years on, still sovereign. The world is not what it was; you are part of why.`
          : `By ${gameDate(hours)} ${nation} no longer holds any ground. The campaign is over, though the world goes on without you.`}
      </p>
      <div className="mt-3"><Stamp kind={win ? 'signed' : 'refused'} text={win ? 'HELD' : 'FALLEN'} /></div>
    </Modal>
  );
}
