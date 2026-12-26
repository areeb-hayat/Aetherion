/** Over the forces: near, only their health; farther out, a marker with the black and white silhouette of what they are, their flag and their strength. */
import { MapSheet, Pinned } from '@/map/Pinned';
import { ON_MAP, WAR } from '@/config/mapLook';
import { font, z } from '@/config/tokens';
import { UNIT_TYPES } from '@/config/units';
import type { Unit } from '@/sim/units';
import { clickUnit, selectAllOfType } from '@/features/units/orderMove';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { FlagSvg } from '@/features/flags/FlagSvg';
import { useUnitFlag } from '@/features/flags/flagStore';
import made from '../signs.json';
import sheet from '../signs.png';
import { pieceOf, useShown, type Post } from '../shown';

const COLS = 8, ROWS = Math.ceil(made.length / COLS), at = new Map(made.map((id, i) => [id, i])), hue = (v: number) => (v > 0.6 ? WAR.odds.strong : v > 0.35 ? WAR.odds.fair : WAR.odds.hopeless);
let known: { units: readonly Unit[]; by: Map<string, Unit> } | null = null;
const unitOf = (id: string) => { const { units } = useUnitStore.getState(); if (known?.units !== units) known = { units, by: new Map(units.map((u) => [u.id, u])) }; return known.by.get(id); };
/** The strongest kind in a group stands for it. */
export function signFor(ids: readonly string[]): string { let top: Unit | undefined; for (const id of ids) { const u = unitOf(id); if (u && (!top || UNIT_TYPES[u.type].weight > UNIT_TYPES[top.type].weight)) top = u; } return top ? pieceOf(top) : 'soldier'; }

/** The wooden block a marker is glued to: paper on top, the wood below it, and the shadow it throws on the map. */
export const block = (picked = false, paper = `linear-gradient(${WAR.light}, ${WAR.lightLow})`) => ({ background: paper, boxShadow: `${picked ? `0 0 0 2.5px ${ON_MAP.picked}, ` : ''}0 0 0 1px rgb(from ${WAR.ink} r g b / 0.55), 0 3px 0 ${WAR.wood}, 0 3px 0 1px rgb(from ${WAR.ink} r g b / 0.55), 3px 8px 6px rgb(from ${WAR.ink} r g b / 0.4)` });

/** A silhouette from the sheet, `w` dots wide. */
export function Silhouette({ id, w }: { id: string; w: number }) { const i = at.get(id) ?? 0, h = (w * 140) / 240; return <span className="absolute left-0 top-0 block" style={{ width: w, height: h, backgroundImage: `url(${sheet})`, backgroundSize: `${COLS * 100}% ${ROWS * 100}%`, backgroundPosition: `${((i % COLS) / (COLS - 1)) * 100}% ${(Math.floor(i / COLS) / Math.max(1, ROWS - 1)) * 100}%` }} />; }

/** What a marker shows: the silhouette, then the flag, the strength and how many. */
export function MarkerFace({ ids, nation, strength, picked, w }: { ids: readonly string[]; nation: string; strength: number; picked: boolean; w: number }) {
  const flag = useWorldStore.getState().nations.get(nation)?.flag ?? null, own = useUnitFlag(ids, nation), n = ids.length, v = Math.max(0.04, Math.min(1, strength));
  return (
    <>
      <Silhouette id={signFor(ids)} w={w} />
      {own && <span data-testid="own-flag" className="absolute left-0 bottom-[14px] block h-[34px]" style={{ borderLeft: `2px solid ${WAR.ink}` }}><FlagSvg design={own} className="h-[13px]" /></span>}
      <span className="absolute inset-x-0 bottom-0 flex items-center" style={{ height: 14, ...block(picked) }}>
        <Flag iso2={flag} className="h-[10px] shrink-0" />
        <span className="relative mx-1 h-[4px] flex-1" style={{ background: WAR.ink }}><span className="absolute inset-y-0 left-0" style={{ width: `${v * 100}%`, background: hue(v) }} /></span>
        {n > 1 && <span className="pr-1 leading-none" style={{ color: WAR.ink, fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{n}</span>}
      </span>
    </>
  );
}

/** The health of the machines that stand on the ground themselves; a click on them picks them. */
export function Forces() {
  const near = useShown((s) => s.near), posts = useShown((s) => s.posts), selected = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group);
  if (!near || !posts.length) return null;
  return <MapSheet style={{ zIndex: z.mapTheatres, fontFamily: font.sans }} data-testid="forces">{posts.map((p) => <Health key={p.key} p={p} picked={p.ids.some((id) => id === selected || group.includes(id))} />)}</MapSheet>;
}
function Health({ p, picked }: { p: Post; picked: boolean }) {
  const flag = useUnitFlag(p.ids, p.nation), v = Math.max(0.04, Math.min(1, p.strength)), n = p.ids.length, w = 38, own = p.side === 'own', nation = useWorldStore.getState().nations.get(p.nation)?.name ?? p.nation, says = `${own ? 'Ours' : nation}: ${p.label}, ${Math.round(v * 100)}% strength`;
  return (
    <Pinned at={p.at} style={{ width: 0, height: 0 }}>
      <button data-mapmark="" data-plain="" data-side={p.side} title={says} aria-label={says} className="map-mark pointer-events-auto absolute block p-0" style={{ left: -Math.max(w, p.up) / 2 - 4, top: -p.up - 10, width: Math.max(w, p.up) + 8, height: p.up + 22 }}
        onClick={(e) => { if (own) clickUnit([...p.ids], e.ctrlKey || e.metaKey || e.shiftKey); else { useZoneSelect.setState({ pid: p.pid, zone: p.zone ?? null }); useUIStore.getState().select(p.pid); } }} onDoubleClick={() => own && selectAllOfType(p.ids[0])}>
        <span className="absolute left-1/2 top-0 block -translate-x-1/2" style={{ width: w, height: 8, background: WAR.ink, border: `1.5px solid ${WAR.ink}`, boxShadow: picked ? `0 0 0 2px ${ON_MAP.picked}` : `0 0 0 1px ${WAR.light}` }}><span className="absolute inset-y-0 left-0" style={{ width: `${v * 100}%`, background: hue(v) }} /></span>
        {flag && <span data-testid="own-flag" className="absolute left-1/2 top-[-21px] block h-[18px]" style={{ borderLeft: `2px solid ${WAR.ink}` }}><FlagSvg design={flag} className="h-[15px]" /></span>}
        {n > 1 && <span className="absolute top-[-3px] leading-none" style={{ left: `calc(50% + ${w / 2 + 4}px)`, color: WAR.light, fontSize: 12, fontWeight: 700, WebkitTextStroke: `3px ${WAR.ink}`, paintOrder: 'stroke' }}>{n}</span>}
      </button>
    </Pinned>
  );
}
