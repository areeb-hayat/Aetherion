/** Recruit bar (R) and Connect strip (C): icons only, price on hover; the ghost line for a link shows its cost and days. */
import { turnWord } from '@/store/turns';
import { useEffect, useRef } from 'react';
import { useBars, recruitIcons, recruitClick, connectTiers, startConnect, endConnect, connectQuote } from '@/store/bars';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore } from '@/store/unitStore';
import { UnitIcon } from '@/ui/kit/UnitIcon';
import { Icon } from '@/ui/icons';
import { LINKS } from '@/config/roads';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { money } from '@/lib/format';
import { recruitPrice } from '@/store/stockpiles';
import { playerActor } from '@/store/diplomacyStore';
import { bagWords } from '@/features/hud/BagChips';
import { z } from '@/config/tokens';

const frame = 'text-th-ink pointer-events-auto absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 border-th border-th-ink bg-th-panel p-1 shadow-th-card';

export function Bars() {
  const { recruit, connect } = useBars();
  const pid = useUIStore((s) => s.selectedProvinceId);
  useUnitStore((s) => s.rev);
  const line = useRef<SVGLineElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  useEffect(() => onMapFrame(() => {
    const c = useBars.getState().connect;
    const l = line.current, t = tag.current;
    if (!l || !t) return;
    const prov = useWorldStore.getState().provinces;
    const A = c?.a != null ? prov.get(c.a)?.centroid : undefined, B = c?.b != null ? prov.get(c.b)?.centroid : undefined;
    const pa = { x: 0, y: 0 }, pb = { x: 0, y: 0 };
    if (!A || !B || !mapControl.project(A[0], A[1], pa) || !mapControl.project(B[0], B[1], pb)) { l.style.visibility = 'hidden'; t.style.visibility = 'hidden'; return; }
    l.style.visibility = ''; t.style.visibility = '';
    l.setAttribute('x1', String(pa.x)); l.setAttribute('y1', String(pa.y)); l.setAttribute('x2', String(pb.x)); l.setAttribute('y2', String(pb.y));
    t.style.left = `${(pa.x + pb.x) / 2}px`; t.style.top = `${(pa.y + pb.y) / 2}px`;
  }), []);
  useEffect(() => {
    if (!recruit && !connect) return;
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); if (connect) endConnect(); else useBars.setState({ recruit: false }); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [recruit, connect]);
  const q = connect?.a != null && connect.b != null ? connectQuote(connect.a, connect.b, connect.tier) : null;
  return (
    <>
      {recruit && (
        <div data-hud data-testid="recruit-bar" className={frame} style={{ zIndex: z.hud }}>
          {pid === null ? <span className="px-2 py-3 text-th-row">Pick one of our bases</span> : recruitIcons(pid).map((o) => (
            <button key={o.type} disabled={!o.ok} title={`${o.label} · ${money(o.cost)} · ${turnWord(o.months * 30)} ${bagWords(recruitPrice(playerActor() ?? '', o.type).bag)}${o.ok ? ' · Shift: x5' : ' · ' + o.reason}`} onClick={() => recruitClick(pid, o)} className="grid h-12 w-12 place-items-center border-th border-th-ink bg-th-header disabled:opacity-40"><UnitIcon glyph={o.glyph} size={26} /></button>
          ))}
          {pid !== null && recruitIcons(pid).length === 0 && <span className="px-2 py-3 text-th-row">No base here</span>}
          <button aria-label="Close" className="px-2" onClick={() => useBars.setState({ recruit: false })}>✕</button>
        </div>
      )}
      {connect && (
        <div data-hud data-testid="connect-bar" className={frame} style={{ zIndex: z.hud }}>
          {connectTiers.map((t) => <button key={t} title={LINKS[t].label} onClick={() => startConnect(t)} className={`grid h-12 w-14 place-items-center border-th border-th-ink ${connect.tier === t ? 'bg-th-action text-th-onAction' : 'bg-th-header'}`}><Icon name="road" size={18} /><span className="text-th-micro">{LINKS[t].label}</span></button>)}
          <button aria-label="Close" className="px-2" onClick={endConnect}>✕</button>
        </div>
      )}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapTheatres }} aria-hidden>
        <line ref={line} stroke={q && !q.ok ? '#b91c1c' : 'var(--th-ink)'} strokeWidth={4} strokeDasharray="8 6" opacity={0.8} style={{ visibility: 'hidden' }} />
      </svg>
      <div ref={tag} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 border-th border-th-ink bg-th-action text-th-onAction px-1.5 text-th-label font-bold text-th-onAction" style={{ zIndex: z.mapTheatres, visibility: 'hidden' }}>
        {q ? (q.ok ? `${money(q.cost ?? 0)} · ${turnWord(q.days ?? 0)}` : q.reason) : ''}
      </div>
    </>
  );
}
