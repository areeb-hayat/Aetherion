import { useEffect } from 'react';
import { useReign } from '@/store/reign';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';

const TITLE = { coup: 'Overthrown', election: 'Voted out', conquest: 'Conquered', world: 'The world is ours' } as const;

/** The closing screen. Time stands still behind it; the only way on is the menu. */
export function ReignEnd() {
  const end = useReign((s) => s.end);
  const speed = useSimStore((s) => s.speed);
  useEffect(() => { if (end && speed !== 0) useSimStore.getState().setSpeed(0); }, [end, speed]);
  if (!end) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/80">
      <div role="dialog" aria-label="The reign is over" className="max-h-[80vh] w-[28rem] overflow-y-auto border border-white/40 bg-neutral-900 p-5 text-sm text-neutral-100">
        <h2 className="text-lg font-bold">{TITLE[end.cause]} · {end.date}</h2>
        <p className="mt-1">{end.why}</p>
        {end.view.summary.map((s) => <p key={s} className="mt-1">{s}</p>)}
        <ul className="mt-3">
          {end.view.components.map((c) => <li key={c.id} className="flex justify-between"><span>{c.label}</span><span>{c.score}</span></li>)}
        </ul>
        <button type="button" className="mt-4 border border-white/60 px-3 py-1" onClick={() => useSessionStore.getState().quitToMenu()}>Main menu</button>
      </div>
    </div>
  );
}
