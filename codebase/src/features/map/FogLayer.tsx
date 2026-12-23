/** Fog of war, supply and the relation legend, drawn on the map as DOM pieces pinned to provinces (positions set per frame, not through React).
 *  Ghost = faded counter with "last seen day N"; grey pad = unscouted enemy ground; supply dots on our stacks; legend filter lights one relation. */
import { useEffect, useRef } from 'react';
import { SIDE_COLOR } from '@/config/overlays';
import { useFog, unscouted, supplyAt, relationOf, setRel, setMode, toggleReveal, type Rel } from '@/store/fog';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { UnitIcon } from '@/ui/kit/UnitIcon';
import { z } from '@/config/tokens';

type Item = { pid: number; node: HTMLElement };
const RELS: [Rel, string, string][] = [['own', 'Ours', SIDE_COLOR.own], ['allied', 'Allied', SIDE_COLOR.allied], ['neutral', 'Neutral', SIDE_COLOR.neutral], ['enemy', 'Enemy', SIDE_COLOR.enemy]];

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
            <UnitIcon glyph={g.icon} size={12} />?
          </span>
        ))}
        {mode === 'supply' && supplyAt(me).map((s) => <span key={`s${s.pid}`} ref={reg(`s${s.pid}`, s.pid)} title={`Supply ${Math.round(s.supply * 100)}%`} className="absolute h-3 w-3 -translate-x-1/2 translate-y-5 border border-th-ink" style={{ background: s.supply > 0.66 ? '#2f7d4f' : s.supply > 0.2 ? '#e8b800' : '#b91c1c' }} />)}
        {filtered.map((p) => <span key={`f${p.id}`} ref={reg(`f${p.id}`, p.id)} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 border border-th-ink" style={{ background: RELS.find((r) => r[0] === rel)![2] }} />)}
      </div>
    </>
  );
}

/** Marks for the military lens: whose ground is whose, how well our troops are supplied, and the fog. */
export function MapMarks() {
  const { reveal, mode, rel } = useFog(), lens = useUIStore((s) => s.lens);
  if (lens !== 'military') return null;
  const on = (v: boolean) => `flex min-h-9 items-center gap-1.5 px-2 text-th-label font-semibold ${v ? 'bg-th-action text-th-onAction' : 'hover:bg-th-header'}`;
  return (
    <div data-hud data-testid="legend" className="pointer-events-auto flex flex-wrap items-center border-th border-th-ink bg-th-panel text-th-ink shadow-th-card">
      {RELS.map(([id, label, col]) => <button key={id} aria-pressed={rel === id} title={`Mark ${label.toLowerCase()} ground`} onClick={() => setRel(id)} className={on(rel === id)}><span className="h-3 w-3 border border-th-ink" style={{ background: col }} />{label}</button>)}
      <button title="How well our units are supplied" aria-pressed={mode === 'supply'} onClick={() => setMode(mode === 'supply' ? 'normal' : 'supply')} className={on(mode === 'supply')}>Supply</button>
      <button title="Lift the fog of war, or put it back" aria-pressed={reveal} onClick={toggleReveal} className={on(reveal)}>Fog</button>
    </div>
  );
}
