/** On the map, what the card beside it is about (docs/SPEC_SHIP.md 5): our sources in green rings as large as what they give, lines for what comes from abroad,
 *  dashed brass rings where more could come from. Also the brass ring on a place that advice points at. */
import { useEffect, useMemo, useState } from 'react';
import { z } from '@/config/tokens';
import { compact, money } from '@/lib/format';
import { MapSheet, Pinned } from '@/map/Pinned';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { capitalProvinceOf } from '@/sim/territory';
import { askBuild, showPlace } from '@/store/askOrder';
import { VALUES } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { useHints } from '@/store/hints';
import { useSimStore } from '@/store/simStore';
import { chancesFor, placesOf, sourcesOf, suppliesOf, type Chance } from '@/store/sources';
import { useBuildingStore } from '@/store/buildings';
import { useUIStore, type Subject } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

interface Ring { pid: number; at: readonly number[]; size: 24 | 32 | 40 | 48 | 56; text: string; kind: 'source' | 'chance' | 'place'; chance?: Chance }
interface Line { from: string; a: readonly number[]; b: readonly number[]; text: string; bad: boolean }
const RINGS = 40;
const at = (pid: number | null | undefined) => (pid === null || pid === undefined ? undefined : useWorldStore.getState().provinces.get(pid)?.centroid);
const sized = (share: number): Ring['size'] => (share > 0.75 ? 56 : share > 0.45 ? 48 : share > 0.2 ? 40 : share > 0.07 ? 32 : 24);

function ringsOf(s: Subject): { rings: Ring[]; lines: Line[] } {
  const me = playerActor() ?? '', rings: Ring[] = [], lines: Line[] = [];
  if (s.kind === 'stock') {
    const list = sourcesOf(s.id).slice(0, RINGS), top = list[0]?.amount ?? 1, home = at(capitalProvinceOf(me));
    for (const c of chancesFor(s.id)) { const c0 = at(c.pid); if (c0) rings.push({ pid: c.pid, at: c0, size: 48, text: `+${compact(c.gain)} if opened`, kind: 'chance', chance: c }); }
    for (const x of list) { const c = at(x.pid); if (c && !rings.some((r) => r.pid === x.pid)) rings.push({ pid: x.pid, at: c, size: sized(Math.sqrt(x.amount / top) * 0.9), text: `+${compact(x.amount)}`, kind: 'source' }); }
    for (const x of suppliesOf(s.id).slice(0, 8)) { const a = at(capitalProvinceOf(x.from)); if (a && home) lines.push({ from: x.from, a, b: home, text: `${useWorldStore.getState().nations.get(x.from)?.name ?? ''} +${compact(x.amount)}`, bad: !!x.trouble }); }
  } else {
    const list = placesOf(s.id), top = list[0]?.amount ?? 1;
    for (const x of list) { const c = at(x.pid); if (c) rings.push({ pid: x.pid, at: c, size: sized(Math.sqrt(x.amount / top) * 0.9), text: s.id === 'money' ? money(x.amount) : s.id === 'unrest' || s.id === 'support' ? String(Math.round(x.amount)) : s.id === 'prestige' ? '' : compact(x.amount), kind: 'place' }); }
  }
  return { rings, lines };
}

/** Which rings stand and which of them show their figure: the first come first, none on another. Zooming in brings out the rest. */
function useTags(rings: readonly Ring[]): { tags: Set<number>; under: Set<number> } {
  const [on, setOn] = useState<{ tags: Set<number>; under: Set<number> }>({ tags: new Set(), under: new Set() });
  useEffect(() => {
    let last = '', timer = 0;
    const look = () => {
      timer = 0;
      const p = { x: 0, y: 0 }, spots = rings.map((r) => (mapControl.project(r.at[0], r.at[1], p) ? { r, x: p.x, y: p.y } : null)), used: [number, number, number, number][] = [], out = new Set<number>(), under = new Set<number>(), stood: { x: number; y: number; s: number }[] = [];
      for (const [i, s] of spots.entries()) if (s) { if (stood.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < (q.s + s.r.size) / 2 + 2)) { under.add(s.r.pid); spots[i] = null; } else stood.push({ x: s.x, y: s.y, s: s.r.size }); }
      for (const s of spots) if (s) used.push([s.x - s.r.size / 2, s.y - s.r.size / 2, s.x + s.r.size / 2, s.y + s.r.size / 2]);
      for (const s of spots) {
        if (!s || !s.r.text) continue;
        const l = s.x + s.r.size / 2 + 4, w = 12 + s.r.text.length * 7, box: [number, number, number, number] = [l, s.y - 13, l + w, s.y + 13];
        if (used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) continue;
        used.push(box); out.add(s.r.pid);
      }
      const key = `${[...out].join()}|${[...under].join()}`; if (key !== last) { last = key; setOn({ tags: out, under }); }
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
      {paths.map((p) => <g key={p.key} fill="none" strokeLinecap="round"><path d={p.d} stroke="#141d24" strokeWidth={5} opacity={0.6} /><path d={p.d} stroke={p.bad ? '#ff8d7a' : '#8fc1ee'} strokeWidth={2.5} strokeDasharray={p.bad ? '6 6' : undefined} /></g>)}
      {paths.map((p) => {
        const x = Math.max(110, Math.min(window.innerWidth - 110, p.x)), y = Math.max(120, Math.min(window.innerHeight - 40, p.y));
        if (seen.some(([a, b]) => Math.abs(a - x) < 130 && Math.abs(b - y) < 26)) return null; seen.push([x, y]);
        const w = 16 + p.text.length * 6.6;
        return <g key={`t${p.key}`}><rect x={x - w / 2} y={y - 12} width={w} height={24} rx={8} fill="#141d24" /><text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill="#8fc1ee">{p.text}</text></g>;
      })}
    </svg>
  );
}

function Shown({ subject }: { subject: Subject }) {
  const day = useSimStore((s) => Math.floor(s.gameHours / 24)), sites = useBuildingStore((s) => s.sites);
  const { rings, lines } = useMemo(() => ringsOf(subject), [subject, day, sites]); // eslint-disable-line react-hooks/exhaustive-deps
  const { tags, under } = useTags(rings);
  useEffect(() => { mapControl.dim(true); return () => mapControl.dim(false); }, []);
  // bring our country under the eye if none of the rings is on the screen
  useEffect(() => {
    const p = { x: 0, y: 0 }, there = rings.filter((r) => mapControl.project(r.at[0], r.at[1], p) && p.x > 420 && p.x < window.innerWidth - 60 && p.y > 110 && p.y < window.innerHeight - 40).length;
    if (rings.length && !there) mapControl.focus(rings[0].at[0], rings[0].at[1]);
  }, [subject]); // eslint-disable-line react-hooks/exhaustive-deps
  const lit = useHints().chance;
  const icon = (subject.kind === 'stock' ? subject.id : VALUES[subject.id].icon) as PaintedName;
  return (
    <>
      {lines.length > 0 && <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapLabels + 2 }}><Lines lines={lines} /></div>}
      <MapSheet className="on-bar" style={{ zIndex: z.mapLabels + 3 }} data-testid="subject-map">
        {rings.filter((r) => !under.has(r.pid)).map((r) => (
          <Pinned key={`${r.kind}${r.pid}`} at={r.at} style={{ width: 0, height: 0 }}>
            <button data-noorder data-ring={r.kind} aria-label={`${useWorldStore.getState().provinces.get(r.pid)?.name}: ${r.text}`} title={useWorldStore.getState().provinces.get(r.pid)?.name} onClick={() => (r.chance ? askBuild(r.chance) : showPlace(r.pid))}
              className={`${r.chance && lit?.pid === r.pid ? 'hud-lit ' : ''}pointer-events-auto absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-th-panel transition duration-th hover:brightness-125 ${r.kind === 'chance' ? 'border-[3px] border-dashed border-th-action' : r.kind === 'source' ? 'border-[3px] border-th-good' : 'border-[3px] border-th-info'}`} style={{ width: r.size, height: r.size }}>
              {r.size > 24 && <Painted name={icon} size={r.size > 40 ? 32 : r.size > 32 ? 24 : 16} />}
            </button>
            {tags.has(r.pid) && <span className={`pointer-events-none absolute -translate-y-1/2 whitespace-nowrap rounded-th bg-th-panel px-2 py-1 text-th-micro font-semibold ${r.kind === 'chance' ? 'text-th-action' : r.kind === 'source' ? 'text-th-good' : 'text-th-info'}`} style={{ left: r.size / 2 + 4 }}>{r.text}</span>}
          </Pinned>
        ))}
      </MapSheet>
    </>
  );
}

/** The brass ring round a place that advice points at. */
function Pointed() {
  const { places, chance } = useHints(), c = chance && at(chance.pid), list = [...places].flatMap(([pid, why]) => { const c = at(pid); return c ? [{ pid, why, c }] : []; });
  return (
    <MapSheet style={{ zIndex: z.mapLabels + 2 }}>
      {chance && c && <Pinned at={c} style={{ width: 0, height: 0 }}><button data-noorder data-testid="first-place" title={`Build: ${chance.name}`} aria-label={`Build: ${chance.name}`} onClick={() => askBuild(chance)} className="hud-lit pointer-events-auto absolute grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-th-action bg-th-panel"><Painted name="build" size={32} /></button></Pinned>}
      {list.map((x) => <Pinned key={x.pid} at={x.c} style={{ width: 0, height: 0 }}><button data-noorder title={x.why} aria-label={x.why} onClick={() => showPlace(x.pid)} className="pointer-events-auto absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-dashed border-th-action bg-transparent" /></Pinned>)}
    </MapSheet>
  );
}

export function SubjectMap() {
  const subject = useUIStore((s) => s.subject);
  return subject ? <Shown key={`${subject.kind}${subject.id}`} subject={subject} /> : <Pointed />;
}
