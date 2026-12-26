/** On the map, what the card beside it is about. The places themselves are coloured (store/asked); here are the figures written on them, one for each place that makes it
 *  and one for the best ground to open next, and lines for what comes from abroad. Also the ochre frame on a place that advice points at. */
import { useEffect, useMemo, useState } from 'react';
import { z } from '@/config/tokens';
import { amountNumber } from '@/lib/amount';
import { compact, money } from '@/lib/format';
import { MapSheet, Pinned } from '@/map/Pinned';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { nameBox } from '@/features/map/CityLabels';
import { useLayers } from '@/features/map/layers';
import { useLabelStore } from '@/store/labelStore';
import { capitalProvinceOf } from '@/sim/territory';
import { askBuild, showPlace } from '@/store/askOrder';
import { askedOf, showAsked } from '@/store/asked';
import { VALUES } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { useHints } from '@/store/hints';
import { useSimStore } from '@/store/simStore';
import { chancesFor, placesOf, sourcesOf, suppliesOf, type Chance } from '@/store/sources';
import { useBuildingStore } from '@/store/buildings';
import { useUIStore, type Subject } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

interface Ring { pid: number; at: readonly number[]; text: string; kind: 'source' | 'chance' | 'place'; chance?: Chance }
interface Line { from: string; a: readonly number[]; b: readonly number[]; text: string; bad: boolean }
const RINGS = 40;
const at = (pid: number | null | undefined) => (pid === null || pid === undefined ? undefined : useWorldStore.getState().provinces.get(pid)?.centroid);

function ringsOf(s: Subject): { rings: Ring[]; lines: Line[] } {
  const me = playerActor() ?? '', rings: Ring[] = [], lines: Line[] = [];
  if (s.kind === 'stock') {
    const list = sourcesOf(s.id).slice(0, RINGS), home = at(capitalProvinceOf(me));
    for (const c of chancesFor(s.id)) { const c0 = at(c.pid); if (c0) rings.push({ pid: c.pid, at: c0, text: `+${amountNumber(s.id, c.gain)}`, kind: 'chance', chance: c }); }
    for (const x of list) { const c = at(x.pid); if (c && !rings.some((r) => r.pid === x.pid)) rings.push({ pid: x.pid, at: c, text: `+${amountNumber(s.id, x.amount)}`, kind: 'source' }); }
    for (const x of suppliesOf(s.id).slice(0, 8)) { const a = at(capitalProvinceOf(x.from)); if (a && home) lines.push({ from: x.from, a, b: home, text: `${useWorldStore.getState().nations.get(x.from)?.name ?? ''} +${amountNumber(s.id, x.amount)}`, bad: !!x.trouble }); }
  } else {
    const list = placesOf(s.id);
    for (const x of list) { const c = at(x.pid); if (c) rings.push({ pid: x.pid, at: c, text: s.id === 'money' ? money(x.amount) : s.id === 'unrest' || s.id === 'support' ? String(Math.round(x.amount)) : s.id === 'prestige' ? '' : compact(x.amount), kind: 'place' }); }
  }
  return { rings, lines };
}

/** Which places show their figure, and how far above or below their middle: the first come first, none on another and none on a city's name. Zooming in brings out the rest. */
const STEPS = [0, 26, -26, 50, -50];
function useTags(rings: readonly Ring[]): Map<number, number> {
  const [on, setOn] = useState<Map<number, number>>(new Map());
  useEffect(() => {
    let last = '', timer = 0;
    const look = () => {
      timer = 0;
      const p = { x: 0, y: 0 }, used: [number, number, number, number][] = [], out = new Map<number, number>();
      if (useLayers.getState().names) for (const l of useLabelStore.getState().labels) if (l.alpha >= 0.4 && mapControl.project(l.at[0], l.at[1], p)) used.push(nameBox(l, p));
      for (const r of rings) {
        if (!mapControl.project(r.at[0], r.at[1], p)) continue;
        const w = 20 + r.text.length * 5;
        for (const dy of STEPS) {
          const box: [number, number, number, number] = [p.x - w, p.y + dy - 14, p.x + w, p.y + dy + 14];
          if (used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) continue;
          used.push(box); out.set(r.pid, dy); break;
        }
      }
      const key = [...out].join(';'); if (key !== last) { last = key; setOn(out); }
    };
    look();
    const off = onMapFrame(() => { timer ||= window.setTimeout(look, 250); });
    return () => { off(); window.clearTimeout(timer); };
  }, [rings]);
  return on;
}

function Lines({ lines }: { lines: readonly Line[] }) {
  const [paths, setPaths] = useState<{ key: string; d: string; bad: boolean; x: number; y: number; text: string }[]>([]);
  useEffect(() => {
    const draw = () => {
      const p = { x: 0, y: 0 }, q = { x: 0, y: 0 }, out: typeof paths = [];
      for (const l of lines) {
        const a = mapControl.project(l.a[0], l.a[1], p), b = mapControl.project(l.b[0], l.b[1], q); if (!b) continue;
        if (!a) { const d = Math.sign(l.a[0] - l.b[0]) || 1; p.x = q.x + d * window.innerWidth; p.y = q.y - 60; }
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 - Math.min(160, Math.hypot(p.x - q.x, p.y - q.y) * 0.18);
        out.push({ key: l.from, d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`, bad: l.bad, x: p.x, y: p.y, text: l.text });
      }
      setPaths(out);
    };
    draw(); return onMapFrame(draw);
  }, [lines]);
  const seen: [number, number][] = [];
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" data-testid="supply-lines">
      {paths.map((p) => <g key={p.key} fill="none"><path d={p.d} stroke="var(--th-panel)" strokeWidth={6} /><path d={p.d} stroke={p.bad ? 'var(--th-war)' : 'var(--th-info)'} strokeWidth={3} strokeDasharray={p.bad ? '6 5' : undefined} /></g>)}
      {paths.map((p) => {
        const x = Math.max(110, Math.min(window.innerWidth - 110, p.x)), y = Math.max(120, Math.min(window.innerHeight - 40, p.y));
        if (seen.some(([a, b]) => Math.abs(a - x) < 130 && Math.abs(b - y) < 26)) return null; seen.push([x, y]);
        const w = 16 + p.text.length * 6.6;
        return <g key={`t${p.key}`}><rect x={x - w / 2} y={y - 12} width={w} height={24} fill="var(--th-panel)" stroke="var(--th-ink)" strokeWidth={2} /><text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--th-ink)">{p.text}</text></g>;
      })}
    </svg>
  );
}

function Shown({ subject }: { subject: Subject }) {
  const day = useSimStore((s) => Math.floor(s.gameHours / 24)), sites = useBuildingStore((s) => s.sites);
  const { rings, lines } = useMemo(() => ringsOf(subject), [subject, day, sites]); // eslint-disable-line react-hooks/exhaustive-deps
  const tags = useTags(rings);
  useEffect(() => { showAsked(askedOf(subject)); }, [subject, day, sites]);
  useEffect(() => () => showAsked(null), []);
  // bring the places under the eye when most of them are off the screen
  useEffect(() => {
    const p = { x: 0, y: 0 }, own = rings.some((r) => r.kind !== 'chance') ? rings.filter((r) => r.kind !== 'chance') : rings;
    const there = own.filter((r) => mapControl.project(r.at[0], r.at[1], p) && p.x > 320 && p.x < window.innerWidth - 380 && p.y > 110 && p.y < window.innerHeight - 40).length;
    if (own.length && there * 2 < own.length) mapControl.focus(own.reduce((n, r) => n + r.at[0], 0) / own.length, own.reduce((n, r) => n + r.at[1], 0) / own.length, 'keep');
  }, [subject]); // eslint-disable-line react-hooks/exhaustive-deps
  const lit = useHints().chance;
  const icon = (subject.kind === 'stock' ? subject.id : subject.id === 'support' ? 'protest' : VALUES[subject.id].icon) as PaintedName;
  return (
    <>
      {lines.length > 0 && <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapLabels + 2 }}><Lines lines={lines} /></div>}
      <MapSheet className="" style={{ zIndex: z.mapLabels + 3 }} data-testid="subject-map">
        {rings.filter((r) => tags.has(r.pid)).map((r) => (
          <Pinned key={`${r.kind}${r.pid}`} at={r.at} style={{ width: 0, height: 0 }}>
            <button style={{ marginTop: tags.get(r.pid) }} data-noorder data-plain data-ring={r.kind} aria-label={`${useWorldStore.getState().provinces.get(r.pid)?.name}: ${r.text}`} title={`${useWorldStore.getState().provinces.get(r.pid)?.name}${r.chance ? `: open it for ${r.text} a turn` : ''}`} onClick={() => (r.chance ? askBuild(r.chance) : showPlace(r.pid))}
              className={`${r.chance && lit?.pid === r.pid ? 'hud-lit ' : ''}pointer-events-auto absolute flex h-6 -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap border-th px-1 text-th-micro font-semibold ${r.kind === 'chance' ? 'border-dashed border-th-line bg-th-header text-th-ink hover:bg-th-action hover:text-th-onAction' : 'border-th-line bg-th-panel text-th-ink hover:bg-th-header'}`}>
              {r.kind === 'chance' ? <Icon name="plus" size={12} /> : <Painted name={icon} size={16} />}{r.text.replace(/^\+/, '')}
            </button>
          </Pinned>
        ))}
      </MapSheet>
    </>
  );
}

/** The ochre frame round a place that advice points at. */
function Pointed() {
  const { places, chance } = useHints(), c = chance && at(chance.pid), list = [...places].flatMap(([pid, why]) => { const c = at(pid); return c ? [{ pid, why, c }] : []; });
  return (
    <MapSheet style={{ zIndex: z.mapLabels + 2 }}>
      {chance && c && <Pinned at={c} style={{ width: 0, height: 0 }}><button data-noorder data-testid="first-place" title={`Build: ${chance.name}`} aria-label={`Build: ${chance.name}`} onClick={() => askBuild(chance)} className="hud-lit pointer-events-auto absolute grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center border-[3px] border-th-line bg-th-action"><Painted name="build" size={32} /></button></Pinned>}
      {list.map((x) => <Pinned key={x.pid} at={x.c} style={{ width: 0, height: 0 }}><button data-noorder title={x.why} aria-label={x.why} onClick={() => showPlace(x.pid)} className="pointer-events-auto absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 border-[3px] border-dashed border-th-action bg-transparent" /></Pinned>)}
    </MapSheet>
  );
}

export function SubjectMap() {
  const subject = useUIStore((s) => s.subject);
  return subject ? <Shown key={`${subject.kind}${subject.id}`} subject={subject} /> : <Pointed />;
}
