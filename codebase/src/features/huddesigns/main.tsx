/**
 * The page of the interface designs, to look at and approve: `?hud` (nothing of the campaign is loaded). Four designs, the same situations in each.
 * For tools: ?hud&d=a|b|c|d&s=main|far|base|pick|ask|zone|week|minister|map|signs&night&msg=2&bare
 */
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { grainUrl } from '@/lib/paperGrain';
import { A } from './A';
import { Table } from './B';
import { Papers } from './C';
import { Clear } from './D';
import { HudProvider, useHudState } from './kit';
import type { Dir, Sit } from './content';
import './hud.css';

const DIRS: [Dir, string][] = [['a', 'Cut paper'], ['b', 'Map table'], ['c', 'State papers'], ['d', 'Clear view']];
const SITS: [Sit, string][] = [['main', 'Main'], ['far', 'Zoomed out'], ['signs', 'Forces'], ['base', 'Air base'], ['ask', 'Strike'], ['zone', 'Build'], ['week', 'Week'], ['minister', 'Minister'], ['map', 'Small map']];
const VIEW: Record<Dir, () => JSX.Element> = { a: A, b: Table, c: Papers, d: Clear };

const GRAIN = grainUrl(0.1);
function Page() {
  const q = new URLSearchParams(location.search), bare = q.has('bare'), [dir, setDir] = useState((q.get('d') ?? 'a') as Dir), [sit, setSit] = useState((q.get('s') ?? 'main') as Sit), [night, setNight] = useState(q.has('night')), [size, setSize] = useState([innerWidth, innerHeight]);
  useEffect(() => { const f = () => setSize([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const top = bare ? 0 : 44, w = size[0], h = size[1] - top, u = Math.max(0.8, Math.min(1.6, Math.min(w / 1920, h / 1080))), W = w / u, H = h / u, View = VIEW[dir];
  const hud = useHudState(dir, sit, night, W, H, setSit, setNight);
  useEffect(() => { const m = q.get('msg'); if (m) { hud.read(Number(m)); } if (q.has('near')) hud.setNear(q.get('near') !== '0'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="hd" style={{ '--grain': GRAIN } as React.CSSProperties}>
      {!bare && <div className="hd-bar"><span>{DIRS.map(([d, n], i) => <button type="button" data-plain key={d} className={d === dir ? 'on' : ''} onClick={() => setDir(d)}>{i + 1}. {n}</button>)}</span><span>{SITS.map(([s, n]) => <button type="button" data-plain key={s} className={s === sit || (s === 'ask' && sit === 'pick') ? 'on' : ''} onClick={() => setSit(s)}>{n}</button>)}</span><span><button type="button" data-plain className={night ? '' : 'on'} onClick={() => setNight(false)}>Day</button><button type="button" data-plain className={night ? 'on' : ''} onClick={() => setNight(true)}>Night</button></span></div>}
      <div className="hd-stage" style={{ top, width: w, height: h }}>
        <HudProvider value={hud}><div className={`hd-hud d-${dir} ${night ? 'night' : ''} s-${sit}`} style={{ zoom: u, width: W, height: H }}><div key={`${dir}${sit}`} className="hd-swap"><View /></div></div></HudProvider>
      </div>
    </div>
  );
}
export function open(root: HTMLElement) { document.title = 'Daisy Doctrine: interface designs'; createRoot(root).render(<Page />); }
