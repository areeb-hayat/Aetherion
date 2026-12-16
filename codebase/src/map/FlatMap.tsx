/** React mount point for the 3D globe renderer. */
import { useEffect, useRef, useState } from 'react';
import { loadFlatMap } from '@/map/data/mapLoader';
import { GlobeScene } from '@/map/core/GlobeScene';
import { useWorldStore } from '@/store/worldStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { z } from '@/config/tokens';
import { Logo } from '@/ui/Logo';

type Status = 'loading' | 'ready' | 'error';

export function FlatMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const setWorld = useWorldStore((s) => s.setWorld);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let scene: GlobeScene | null = null;

    loadFlatMap()
      .then((data) => {
        if (cancelled || !containerRef.current || !canvasRef.current) return;
        setWorld(data.world, data.cities);
        // A resumed campaign's borders, replayed onto the freshly loaded world
        // BEFORE the renderer builds its first palette — otherwise a conquest
        // made last session shows up only when something else happens to
        // repaint. `world.json` is never rewritten; this record is the map's
        // whole memory of the campaign (diplomacyStore.annexations).
        useDiplomacyStore.getState().applyAnnexations();
        // ...and WHO IS IN CHARGE, for the same reason. The government
        // archetype decides the tax capacity the ledger is built from, the
        // governance grievance in every province and the democratic divide in
        // every capital's opinion — so a campaign resumed without re-feeding it
        // prices a junta's economy as the republic it overthrew.
        useRegimeStore.getState().syncOverrides();
        scene = new GlobeScene(containerRef.current, canvasRef.current, data);
        setStatus('ready');
      })
      .catch((e) => {
        if (cancelled) return;
        console.error(e);
        setError(String(e?.message ?? e));
        setStatus('error');
      });

    return () => {
      cancelled = true;
      scene?.dispose();
    };
  }, [setWorld]);

  return (
    <div ref={containerRef} className="absolute inset-0">
      <canvas ref={canvasRef} className="block h-full w-full" style={{ touchAction: 'none' }} />
      {status !== 'ready' && (
        <div className="absolute inset-0 grid place-items-center bg-th-page" style={{ zIndex: z.toast }}>
          {status === 'loading' ? (
            <div className="flex flex-col items-center gap-4">
              <Logo size={88} />
              <div className="font-display text-th-screen font-bold tracking-[0.28em] text-th-ink">AETHERION</div>
              <div className="h-[10px] w-56 overflow-hidden rounded-[var(--th-radius)] border-2 border-th-ink bg-th-panel">
                <div className="h-full bg-th-action" style={{ animation: 'th-load 2.4s ease-in-out infinite' }} />
              </div>
              <div className="text-th-row text-th-muted">Loading the world</div>
              <style>{'@keyframes th-load{0%{width:8%}60%{width:82%}100%{width:96%}}'}</style>
            </div>
          ) : (
            <div className="max-w-md border-2 border-th-ink bg-th-panel p-4 text-th-row text-th-ink shadow-th-panel">
              <div className="mb-1 font-bold text-th-war">Failed to load map data</div>
              <div className="font-mono text-th-muted">{error}</div>
              <div className="mt-2 text-th-muted">
                Run <span className="font-mono text-th-ink">pnpm etl</span> to generate the map, then reload.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
