/** Over the map while provinces are being chosen on it (store/pickLand): what is asked, what the choice amounts to, whole pieces of land at one press, and the way out. */
import { useEffect } from 'react';
import { z } from '@/config/tokens';
import { endPick, toggleGroup, usePickLand } from '@/store/pickLand';
import { frameLand } from '@/map/frameLand';
import { Button } from '@/ui/kit';
import { PeaceDesk } from '@/features/war/PeaceDesk';

export function PickBar() {
  const { now, chosen } = usePickLand();
  useEffect(() => { if (!now) return; const key = (e: KeyboardEvent) => { if (e.code !== 'Escape' && e.code !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') endPick(false); else if (!now.panel && chosen.size && !now.why?.([...chosen])) endPick(true); }; window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true); }, [now, chosen]);
  useEffect(() => { if (now && !now.panel) frameLand(now.had.length ? now.had : [...now.can], 'below'); }, [now]);
  if (!now) return null; if (now.panel === 'peace') return <PeaceDesk />;
  const pids = [...chosen].sort((a, b) => a - b), why = pids.length ? now.why?.(pids) ?? null : 'Nothing chosen yet';
  return (
    <div data-hud data-testid="pick-land" className="paper pointer-events-auto fixed left-1/2 top-4 flex w-[760px] -translate-x-1/2 flex-col gap-3 p-4" style={{ zIndex: z.hud }}>
      <div className="flex items-start gap-4"><div className="min-w-0 grow basis-96"><h2 className="font-title text-th-title">{now.title}</h2><p className="text-th-row text-th-muted">{now.says}</p></div><Button className="w-auto shrink-0" data-noorder onClick={() => endPick(false)}>Back</Button><Button className="w-auto shrink-0" data-noorder data-testid="pick-done" kind="primary" disabled={!!why} onClick={() => endPick(true)}>Take these</Button></div>
      <dl className="flex flex-wrap gap-6">{now.facts(pids).map((f) => <div key={f.label}><dt className="text-th-label text-th-muted">{f.label}</dt><dd className={`text-th-title font-semibold ${f.bad ? 'text-th-war' : ''}`}>{f.value}</dd></div>)}</dl>
      {!!now.groups?.length && <div className="flex flex-wrap gap-2">{now.groups.map((g) => <button key={g.label} data-noorder data-plain aria-pressed={g.pids.every((p) => chosen.has(p))} onClick={() => toggleGroup(g.pids)} className={`min-h-8 border-th px-3 text-th-row ${g.pids.every((p) => chosen.has(p)) ? 'border-th-ink bg-th-header font-semibold' : 'border-th-hair bg-transparent hover:bg-th-header'}`}>{g.label}</button>)}</div>}
      <p role="status" className={`text-th-row ${why && pids.length ? 'text-th-war' : 'text-th-muted'}`}>{why ?? 'Ready'}</p>
    </div>
  );
}
