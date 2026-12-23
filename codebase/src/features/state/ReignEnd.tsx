import { useEffect } from 'react';
import { useReign } from '@/store/reign';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { Button, Modal } from '@/ui/kit';

const TITLE = { coup: 'Overthrown', election: 'Voted out', struggle: 'Pushed out', conquest: 'Conquered', world: 'The world is ours' } as const;

/** The closing screen. Time stands still behind it; the only way on is the menu. */
export function ReignEnd() {
  const end = useReign((s) => s.end), speed = useSimStore((s) => s.speed);
  useEffect(() => { if (end && speed !== 0) useSimStore.getState().setSpeed(0); }, [end, speed]);
  if (!end) return null;
  return (
    <Modal title={`${TITLE[end.cause]}, ${end.date}`} width="30rem" footer={<Button kind="primary" className="min-h-10" onClick={() => useSessionStore.getState().quitToMenu()}>Main menu</Button>}>
      <div className="space-y-2 text-th-row text-th-ink">
        <p>{end.why}</p>
        {end.view.summary.map((s) => <p key={s}>{s}</p>)}
        <ul>{end.view.components.map((c) => <li key={c.id} className="flex justify-between border-b border-th-hair py-1"><span>{c.label}</span><b>{c.score}</b></li>)}</ul>
      </div>
    </Modal>
  );
}
