/** The film of the map: how the borders moved, year by year, and what was in the news (store/film). Any week can be looked at by hand. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { gameDate } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { filmNow } from '@/store/film';
import { Button, Modal } from '@/ui/kit';
import { SendPicture } from './SendPicture';
import { nameOf } from './Winning';
import { worldPainter, type WorldPainter } from './worldCanvas';

const W = 920, H = 440, RES = 1.5, GLOW = 900;
/** How long it runs, ms: longer for a longer story, never tiring. */
const lengthOf = (turns: number, changes: number) => Math.min(40000, Math.max(9000, turns * 60 + Math.min(changes, 400) * 25));
export function Film() {
  const film = useMemo(filmNow, []), me = playerActor(), canvas = useRef<HTMLCanvasElement>(null), glow = useRef<HTMLCanvasElement>(null), art = useRef<WorldPainter | null>(null), done = useRef(0), lit = useRef(new Map<number, { since: number; p: [number, number] }>());
  const [at, setAt] = useState(film.from), [ready, setReady] = useState(false), [playing, setPlaying] = useState(false), span = film.to - film.from, long = lengthOf(span / 168, film.changes.length);
  useEffect(() => { const g = canvas.current!.getContext('2d')!; g.setTransform(RES, 0, 0, RES, 0, 0); const a = (art.current = worldPainter(g, W, H, me)); a.sea(); return a.all((pid) => film.first.get(pid) ?? '', () => { setReady(true); setPlaying(true); }); }, [film, me]);
  // the week that is shown: only what changed hands since the last picture is painted again
  useEffect(() => {
    const a = art.current; if (!ready || !a) return; const now = performance.now();
    while (done.current < film.changes.length && film.changes[done.current].at <= at) { const c = film.changes[done.current++]; a.land(c.pid, c.to); const p = a.near(c.pid), k = p ? Math.round(p[0] / 14) * 1000 + Math.round(p[1] / 14) : 0; if (p && now - (lit.current.get(k)?.since ?? -1e9) > GLOW) lit.current.set(k, { since: now, p }); }
    while (done.current > 0 && film.changes[done.current - 1].at > at) { const c = film.changes[--done.current]; a.land(c.pid, c.from); }
  }, [at, ready, film]);
  useEffect(() => { if (!playing) return; let raf = 0, last = performance.now(); const step = (t: number) => { const by = ((t - last) / long) * span; last = t; setAt((v) => Math.min(film.to, v + by)); raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf); }, [playing, film, long, span]);
  useEffect(() => { if (at >= film.to) setPlaying(false); }, [at, film]);
  // what has just changed hands glows for a moment, so that a small country is seen too
  useEffect(() => { if (!ready) return; let raf = 0; const g = glow.current!.getContext('2d')!; const step = (t: number) => { g.setTransform(RES, 0, 0, RES, 0, 0); g.clearRect(0, 0, W, H); for (const [k, { since, p }] of lit.current) { const u = Math.max(0, (t - since) / GLOW); if (u >= 1) { lit.current.delete(k); continue; } g.beginPath(); g.arc(p[0], p[1], 3 + u * 9, 0, Math.PI * 2); g.strokeStyle = `rgba(29,25,21,${(1 - u) * 0.7})`; g.lineWidth = 1.4; g.stroke(); } raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf); }, [ready]);
  const moved = done.current, news = film.says.filter((s) => s.at <= at && at - s.at < span * 0.06).slice(-3);
  const start = () => { if (at >= film.to) setAt(film.from); setPlaying(!playing); };
  return (
    <div data-testid="film">
      <div className="relative border border-th-line"><canvas ref={canvas} width={W * RES} height={H * RES} role="img" aria-label={`The world in ${gameDate(at)}`} className="block w-full" /><span aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'var(--th-paper)' }} /><canvas ref={glow} width={W * RES} height={H * RES} aria-hidden className="pointer-events-none absolute inset-0 w-full" />
        <p className="absolute left-3 top-3 border border-th-line bg-th-panel px-3 py-1 text-th-screen font-title tabular-nums shadow-th-btn">{gameDate(at)}</p>
        <div className="absolute bottom-3 left-3 max-w-[60%] space-y-1">{news.map((s) => <p key={`${s.at}${s.text}`} className="w-fit border border-th-line bg-th-panel px-2 text-th-label">{s.text}</p>)}</div></div>
      <div className="mt-3 flex items-center gap-3"><Button data-noorder kind="primary" disabled={!ready} onClick={start}>{playing ? 'Stop' : at >= film.to ? 'Again' : 'Play'}</Button>
        <input type="range" aria-label="The week shown" min={film.from} max={film.to} step="any" value={at} onChange={(e) => { setPlaying(false); setAt(Number(e.target.value)); }} className="min-w-0 flex-1" style={{ accentColor: 'var(--th-action)' }} />
        <span className="w-64 shrink-0 text-right text-th-label text-th-muted">{film.changes.length ? `${moved} of ${film.changes.length} ${film.changes.length === 1 ? 'province has' : 'provinces have'} changed hands` : 'No border has moved yet'}</span></div>
      <p className="mt-1 flex items-center gap-2 text-th-label text-th-muted"><span aria-hidden className="inline-block h-3 w-3 border border-th-line" style={{ background: '#dc9f2f' }} />{nameOf(me ?? '')}</p>
    </div>
  );
}

export const useFilmUi = create<{ open: boolean }>()(() => ({ open: false }));
/** At any time, from the chronicle. */
export function FilmScreen() {
  const open = useFilmUi((s) => s.open); if (!open) return null; const shut = () => useFilmUi.setState({ open: false });
  return <Modal title="Looking back" width="62rem" onClose={shut} footer={<div className="flex w-full items-center justify-between gap-3"><SendPicture /><Button data-noorder onClick={shut}>Close</Button></div>}><Film /></Modal>;
}
