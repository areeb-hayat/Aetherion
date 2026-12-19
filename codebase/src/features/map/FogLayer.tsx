/** Fog of war, supply and the relation legend, drawn on the map as DOM pieces pinned to provinces (positions set per frame, not through React).
 *  Ghost = faded counter with "last seen day N"; grey pad = unscouted enemy ground; supply dots on our stacks; legend filter lights one relation. */
import { useEffect, useRef } from 'react';
import { useFog, unscouted, supplyAt, relationOf, setRel, setMode, toggleReveal, type Rel } from '@/store/fog';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { UnitIcon } from '@/ui/kit/UnitIcon';
import { z } from '@/config/tokens';

type Item = { pid: number; node: HTMLElement };
const RELS: [Rel, string, string][] = [['own', 'Own', '#2f7d4f'], ['allied', 'Allied', '#2b6cb0'], ['neutral', 'Neutral', '#888'], ['enemy', 'Enemy', '#b91c1c']];

export function FogLayer() {
  const { reveal, mode, rel, ghosts } = useFog();
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  useUnitStore((s) => s.rev);
  const me = playerActor() ?? '';
  const items = useRef(new Map<string, Item>());
  useEffect(() => onMapFrame(() => {
    const prov = useWorldStore.getState().provinces; const p = { x: 0, y: 0 };
    for (const { pid, node } of items.current.values()) {
      const c = prov.get(pid)?.centroid;
      if (!c || !mapControl.project(c[0], c[1], p)) { node.style.visibility = 'hidden'; continue; }
      node.style.visibility = ''; node.style.left = `${p.x}px`; node.style.top = `${p.y}px`;
    }
  }), []);
  const reg = (key: string, pid: number) => (node: HTMLElement | null) => { if (node) items.current.set(key, { pid, node }); else items.current.delete(key); };
  const prov = useWorldStore.getState().provinces;
  const dim = reveal || !me ? [] : unscouted(me).slice(0, 300);
  const filtered = rel ? [...prov.values()].filter((p) => !p.isSea && p.nationId && relationOf(p.nationId, me) === rel).slice(0, 400) : [];
  void day;
  return (
    <>
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres - 1 }} aria-hidden>
        {dim.map((pid) => <span key={`d${pid}`} ref={reg(`d${pid}`, pid)} className="absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 border border-th-ink" style={{ background: 'repeating-linear-gradient(45deg, rgba(60,60,60,.45) 0 3px, rgba(60,60,60,.2) 3px 6px)' }} />)}
        {!reveal && Object.values(ghosts).map((g) => (
          <span key={g.id} ref={reg(`g${g.id}`, g.pid)} title={`Last seen in turn ${Math.floor(g.day / 7) + 1}`} className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-0.5 border-th border-dashed border-th-ink bg-th-panel px-0.5 font-mono text-th-micro opacity-60" data-testid="ghost">
            <UnitIcon glyph={g.icon} size={12} />d{g.day}
          </span>
        ))}
        {mode === 'supply' && supplyAt(me).map((s) => <span key={`s${s.pid}`} ref={reg(`s${s.pid}`, s.pid)} title={`Supply ${Math.round(s.supply * 100)}%`} className="absolute h-3 w-3 -translate-x-1/2 translate-y-5 border border-th-ink" style={{ background: s.supply > 0.66 ? '#2f7d4f' : s.supply > 0.2 ? '#e8b800' : '#b91c1c' }} />)}
        {filtered.map((p) => <span key={`f${p.id}`} ref={reg(`f${p.id}`, p.id)} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 border border-th-ink" style={{ background: RELS.find((r) => r[0] === rel)![2] }} />)}
      </div>
      <div data-hud data-testid="legend" className="pointer-events-auto absolute bottom-3 right-3 mb-14 flex text-th-ink items-center gap-1 border-th border-th-ink bg-th-panel p-1 text-th-label shadow-th-card" style={{ zIndex: z.hud }}>
        {RELS.map(([id, label, col]) => <button key={id} aria-pressed={rel === id} onClick={() => setRel(id)} className={`flex items-center gap-1 px-1.5 ${rel === id ? 'bg-th-action text-th-onAction' : ''}`}><span className="h-2.5 w-2.5 border border-th-ink" style={{ background: col }} />{label}</button>)}
        <button title="Supply view" aria-pressed={mode === 'supply'} onClick={() => setMode(mode === 'supply' ? 'normal' : 'supply')} className={`px-1.5 ${mode === 'supply' ? 'bg-th-action text-th-onAction' : ''}`}>Supply</button>
        <button title="Fog: reveal all (F)" aria-pressed={reveal} onClick={toggleReveal} className={`px-1.5 ${reveal ? 'bg-th-action text-th-onAction' : ''}`}>Fog</button>
      </div>
    </>
  );
}
