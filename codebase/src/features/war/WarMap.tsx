/**
 * The war and what needs us, painted on the map (SPEC_SHIP 7). What is shown, where and how large is settled in store/warMap, so that
 * nothing lies on anything else; a marker moved off its spot keeps a thin line to it. Orders are arrows: as wide as the force is strong,
 * in the colour of the odds; a click on one picks those units, to send them elsewhere.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MapSheet, Pinned } from '@/map/Pinned';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { arrows, markBoxes, warMap, SIZE, type Arrow, type BattleMark, type Mark, type Place, type ProjectMark, type SignMark, type StretchMark, type UnitMark } from '@/store/warMap';
import { anchorsOf, pinned, type Anchor } from '@/features/map/anchor';
import { arrowPath } from '@/lib/spread';
import { clickUnit, selectAllOfType } from '@/features/units/orderMove';
import { useLayers } from '@/features/map/layers';
import { goNeed } from '@/features/map/Pulses';
import { useStanding } from '@/features/units3d/standing';
import { UNIT_ART } from '@/features/paper/mapIcons';
import { ON_MAP, WAR } from '@/config/mapLook';
import { font, z } from '@/config/tokens';
import { publishFronts } from '@/store/landWar';
import { openTopic, showBattle } from '@/store/askOrder';
import { openBase } from '@/store/basePanel';
import { leasesAt } from '@/sim/leaseChannel';
import { playerActor } from '@/store/diplomacyStore';
import { useSessionStore } from '@/store/sessionStore';
import { useProjects } from '@/store/projects';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useLabelStore } from '@/store/labelStore';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { Flag } from '@/ui/Flag';

const EVERY = 170; // ms between two layouts while the map moves; the places themselves ride every picture
const colourOf = (id: string) => useWorldStore.getState().nations.get(id)?.color ?? WAR.nobody;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const flagOf = (id: string) => useWorldStore.getState().nations.get(id)?.flag ?? null;
const cssMatrix = (m: string) => m.replace(/matrix\(([^)]*)\)/, (_, a: string) => `matrix(${a.trim().split(/\s+/).join(',')})`);

export function WarMap({ signs }: { signs: boolean }) {
  const [marks, setMarks] = useState<Mark[]>([]);
  const [ways, setWays] = useState<{ list: (Arrow & { d: string })[]; anchors: Anchor[] }>({ list: [], anchors: [] });
  const player = useSessionStore((s) => s.playerNation), svg = useRef<SVGSVGElement>(null), pins = useRef<Anchor[]>([]);
  // a campaign saved before units existed raises its order of battle on load
  useEffect(() => { if (player) useUnitStore.getState().ensureOrbat(player); publishFronts(); }, [player]);
  useEffect(() => {
    let last = 0, later = 0, said = '';
    const lay = () => {
      later = 0; last = performance.now();
      const w = window.innerWidth, h = window.innerHeight, alt = mapControl.altitude(), st = useUnitMarkerStore.getState(), on = useLayers.getState();
      const panels = Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.width < w).map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom }));
      const got = warMap({ capitals: useLabelStore.getState().labels.filter((l) => l.cls === 1).map((l) => ({ l: l.x - 7, r: l.x + 7, t: l.y - 7, b: l.y + 7 })), alt, w, h, project: mapControl.project, panels, standing: new Set(useStanding.getState().ids), units: on.counters, picked: st.group.length ? st.group : st.selectedUnit ? [st.selectedUnit] : [] });
      const list = signs ? got.marks : got.marks.filter((m) => m.kind === 'units' || m.kind === 'stretch' || m.kind === 'battle');
      const p = { x: 0, y: 0 }; markBoxes.length = 0;
      for (const m of list) if (mapControl.project(m.at[0], m.at[1], p)) markBoxes.push({ l: p.x + m.dx - m.w / 2, r: p.x + m.dx + m.w / 2, t: p.y + m.dy - m.h / 2, b: p.y + m.dy + m.h / 2 });
      st.setMarkers(got.markers);
      const says = JSON.stringify(list); if (says !== said) { said = says; setMarks(list); }
      // the arrows are drawn for this view and slid with the ground till the next
      const q = { x: 0, y: 0 }, drawn: (Arrow & { d: string })[] = [], pts: Place[] = [];
      for (const a of alt < 0.055 ? [] : arrows(alt, h)) {
        if (!mapControl.project(a.from[0], a.from[1], p) || !mapControl.project(a.to[0], a.to[1], q)) continue;
        if ((p.x < -200 && q.x < -200) || (p.x > w + 200 && q.x > w + 200) || (p.y < -200 && q.y < -200) || (p.y > h + 200 && q.y > h + 200)) continue;
        const d = arrowPath(p.x, p.y, q.x, q.y, a.width); if (d) { drawn.push({ ...a, d }); pts.push(a.from, a.to); }
      }
      if (drawn.length) { const v = mapControl.view(); void v; for (const k of useWorldStore.getState().provinces.values()) { if (pts.length > 40) break; if (!k.isSea && mapControl.project(k.centroid[0], k.centroid[1], p) && p.x > 0 && p.x < w && p.y > 0 && p.y < h) pts.push(k.centroid as Place); } }
      setWays((o) => (drawn.length || o.list.length ? { list: drawn, anchors: anchorsOf(pts) } : o));
    };
    const ask = () => { if (later) return; const wait = EVERY - (performance.now() - last); if (wait <= 0) lay(); else later = window.setTimeout(lay, wait); };
    const slide = () => { if (svg.current && pins.current.length) svg.current.style.transform = cssMatrix(pinned(pins.current)); };
    const off = [onMapFrame(() => { slide(); ask(); }), useUnitStore.subscribe(ask), useUnitMarkerStore.subscribe((s, o) => { if (s.selectedUnit !== o.selectedUnit || s.group !== o.group) ask(); }), useLayers.subscribe(ask), useProjects.subscribe(ask), useSimStore.subscribe((s, o) => { if (Math.floor(s.gameHours / 24) !== Math.floor(o.gameHours / 24)) ask(); })];
    lay();
    return () => { off.forEach((f) => f()); window.clearTimeout(later); useUnitMarkerStore.getState().setMarkers([]); markBoxes.length = 0; };
  }, [signs]);
  useEffect(() => { pins.current = ways.anchors; if (svg.current) svg.current.style.transform = ''; }, [ways]);
  return (
    <>
      <svg ref={svg} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" style={{ zIndex: z.mapTheatres - 1, transformOrigin: '0 0', willChange: 'transform' }} aria-hidden>
        {ways.list.map((a) => (
          <path key={a.key} d={a.d} data-testid="order-arrow" fill={a.odds ? WAR.odds[a.odds] : WAR.way[a.how]} fillOpacity={0.92} stroke={WAR.ink} strokeWidth={1.5} strokeLinejoin="round" strokeDasharray={a.odds === 'thin' || a.odds === 'hopeless' ? '5 3' : undefined}
            style={{ pointerEvents: 'fill', cursor: 'pointer' }} onClick={() => { const m = useUnitMarkerStore.getState(); useUIStore.setState({ pick: null, selectedProvinceId: null }); if (a.ids.length > 1) m.setGroup(a.ids); else m.selectUnit(a.ids[0]); }}><title>{a.says}</title></path>
        ))}
      </svg>
      <MapSheet style={{ zIndex: z.mapTheatres, fontFamily: font.sans }} data-testid="war-map">
        {marks.map((m) => Math.hypot(m.dx, m.dy) > 12 && <Tie key={`t${m.key}`} m={m} />)}
        {marks.map((m) => <Marker key={m.key} m={m} />)}
      </MapSheet>
    </>
  );
}

/** The thin line from a marker that had to stand aside to the place it belongs to; under every marker. */
const Tie = ({ m }: { m: Mark }) => (
  <Pinned at={m.at} style={{ width: 0, height: 0 }}>
    <svg className="absolute overflow-visible" width={1} height={1} aria-hidden><path d={`M0 0L${m.dx} ${m.dy}`} stroke={WAR.ink} strokeWidth={3} opacity={0.75} /><path d={`M0 0L${m.dx} ${m.dy}`} stroke={WAR.light} strokeWidth={1.2} /><path d="M-3-3h6v6h-6z" fill={WAR.light} stroke={WAR.ink} strokeWidth={1.5} /></svg>
  </Pinned>
);

function Marker({ m }: { m: Mark }) {
  return (
    <Pinned at={m.at} style={{ width: 0, height: 0, zIndex: m.kind === 'units' && m.picked ? 2 : 1 }}>
      <div className="absolute" style={{ left: m.dx - m.w / 2, top: m.dy - m.h / 2, width: m.w, height: m.h }}>
        {m.kind === 'units' ? <Brigades m={m} /> : m.kind === 'stretch' ? <Front m={m} /> : m.kind === 'battle' ? <Fight m={m} /> : m.kind === 'project' ? <Project m={m} /> : <Sign m={m} />}
      </div>
    </Pinned>
  );
}

const Btn = ({ children, ...rest }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string | undefined>) => (
  <button data-mapmark="" data-plain="" className="map-mark pointer-events-auto absolute inset-0 block p-0 leading-none" {...rest}>{children}</button>
);

/** Brigades: a plate in the country's colour. Ours has square shoulders, theirs is cut to points, so they differ without the colour. */
function Brigades({ m }: { m: UnitMark }) {
  const [w, h] = SIZE.units, art = UNIT_ART[m.icon], own = m.side === 'own', n = m.ids.length, fill = Math.max(0.04, Math.min(1, m.strength / Math.max(1, n)));
  const plate = own ? `M1 1H${w - 1}V${h - 1}H1Z` : `M8 1H${w - 8}L${w - 1} ${h / 2}L${w - 8} ${h - 1}H8L1 ${h / 2}Z`;
  const says = `${own ? 'Ours' : nationName(m.nation)}: ${m.label}, ${Math.round(fill * 100)}% strength${m.short ? '. Short of supply' : ''}`;
  return (
    <Btn title={says} aria-label={says} data-unitcounter={own ? '' : undefined} data-picked={m.picked ? '1' : undefined} data-side={m.side}
      onClick={(e) => (own ? clickUnit(m.ids, e.ctrlKey || e.metaKey || e.shiftKey) : useUIStore.getState().select(m.pid))} onDoubleClick={() => own && selectAllOfType(m.ids[0])}>
      <svg width={w} height={h} className="absolute inset-0 overflow-visible" aria-hidden>
        {m.picked && <path d={plate} fill="none" stroke={ON_MAP.picked} strokeWidth={7} strokeLinejoin="round" />}
        <path d={plate} fill={colourOf(m.nation)} stroke={WAR.ink} strokeWidth={2} strokeLinejoin="round" />
        <path d={plate} fill={WAR.ink} opacity={0.18} />
        {art && <svg x={n > 1 ? 3 : 7} y={1} width={n > 1 ? 33 : w - 14} height={h - 11} viewBox={`0 ${512 - (art.height ?? 512)} 512 ${art.height ?? 512}`} preserveAspectRatio="xMidYMax meet" color={WAR.light} dangerouslySetInnerHTML={{ __html: art.body }} />}
        {n > 1 && <text x={w - (own ? 11 : 14)} y={18} textAnchor="middle" fontSize={14} fontWeight={600} fill={WAR.light} stroke={WAR.ink} strokeWidth={2.5} paintOrder="stroke">{n}</text>}
        <path d={`M8 ${h - 6.5}H${w - 8}`} stroke={WAR.ink} strokeWidth={4} /><path d={`M8 ${h - 6.5}H${8 + (w - 16) * fill}`} stroke={fill > 0.6 ? WAR.odds.strong : fill > 0.35 ? WAR.odds.fair : WAR.odds.hopeless} strokeWidth={2.5} />
        {/* supply is only shown when something is wrong: a red can with a broken line */}
        {m.short && <g transform={`translate(${w - 4} -3)`} data-testid="short-of-supply"><path d="M-26 0h5M-17 0h5" stroke={WAR.trouble} strokeWidth={2.5} /><path d="M-8-7h6l3-3h4v5l2 2v11h-15z" fill={WAR.trouble} stroke={WAR.ink} strokeWidth={1.3} strokeLinejoin="round" /><path d="M-5-3 4 5M4-3-5 5" stroke={WAR.light} strokeWidth={1.5} /></g>}
      </svg>
    </Btn>
  );
}

/** One stretch of the front: both flags, how many stand there, and how the strength is split. */
function Front({ m }: { m: StretchMark }) {
  const [w, h] = SIZE.stretch, a = Math.round(m.share * (w - 12)), says = `Front with ${nationName(m.them)}: ${m.ours} of our brigades, ${m.theirs ? `at least ${m.theirs}` : 'none'} of theirs in sight`;
  return (
    <Btn title={says} aria-label={says} data-testid="front-marker" onClick={() => { const c = useWorldStore.getState().provinces.get(m.pid)?.centroid; if (c) mapControl.focus(c[0], c[1]); }}>
      <span className="absolute inset-0" style={{ background: WAR.ground, border: 'var(--th-outline)', boxShadow: 'var(--th-shadow-btn)' }} />
      <span className="absolute flex items-center gap-1" style={{ left: 5, right: 5, top: 3, height: 16, color: WAR.on, fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        <Flag iso2={flagOf(m.us)} className="h-3" /><span>{m.ours}</span><span className="flex-1" /><span>{m.theirs ? `${m.theirs}+` : '?'}</span><Flag iso2={flagOf(m.them)} className="h-3" />
      </span>
      <svg className="absolute" style={{ left: 5, bottom: 3 }} width={w - 10} height={6} aria-hidden><rect width={w - 10} height={6} fill={WAR.on} /><rect x={1} y={1} width={Math.max(0, a)} height={4} fill={colourOf(m.us)} /><rect x={a + 1} y={1} width={Math.max(0, w - 12 - a)} height={4} fill={colourOf(m.them)} /><rect x={a} width={2} height={6} fill={WAR.ground} /></svg>
      <span className="sr-only">{h}</span>
    </Btn>
  );
}

/** A national project: its picture grows with it; a row of stages under it while it is being built. */
function Project({ m }: { m: ProjectMark }) {
  // a square of paper; the bar at its foot is the stages, and fills as the work goes on
  const own = m.nation === playerActor(), going = m.stage < m.stages, bar = 6, each = m.w / m.stages;
  return (
    <Btn title={m.says} aria-label={m.says} data-testid="project-marker" data-stage-of={String(m.stage)} onClick={() => (own ? openTopic('build.projects') : useUIStore.getState().select(m.pid))}>
      <span className={`absolute inset-0 border-th border-th-line text-th-ink shadow-th-btn ${own && !going ? 'bg-th-action !text-th-onAction' : 'bg-th-panel'}`} />
      <span className="absolute inset-x-0 top-0 grid place-items-center" style={{ height: going ? m.h - bar : m.h, color: own && !going ? 'var(--th-on-action)' : 'var(--th-ink)' }}><Painted name={m.icon} size={m.art} /></span>
      {going && <svg className="absolute bottom-0 left-0" width={m.w} height={bar + 1} aria-hidden>{Array.from({ length: m.stages }, (_, i) => { const full = i < m.stage ? 1 : i === m.stage ? m.part : 0; return <g key={i}><rect x={i * each} width={each} height={bar + 1} fill="var(--th-header)" /><rect x={i * each} width={each * full} height={bar + 1} fill="var(--th-action)" /><rect x={i * each + 1} y={0.75} width={each - 2} height={bar - 0.5} fill="none" stroke="var(--th-ink)" strokeWidth={1.5} /></g>; })}</svg>}
    </Btn>
  );
}

/** A battle: a square marker, crossed swords over a bar split like the odds. */
function Fight({ m }: { m: BattleMark }) {
  const w = 36, a = Math.round(m.share * w), name = useWorldStore.getState().provinces.get(m.pid)?.name ?? '', says = `Battle at ${name}: ${nationName(m.attacker)} attacks ${nationName(m.defender)}`;
  return (
    <Btn title={says} aria-label={says} data-testid="battle-marker" onClick={() => showBattle(m.pid)}>
      <svg width={40} height={40} className="absolute inset-0 overflow-visible" aria-hidden>
        <path d="M4 4h38v38H4z" fill={WAR.ink} opacity={0.85} /><path d="M1 1h38v38H1z" fill={WAR.trouble} stroke={WAR.ink} strokeWidth={2} />
        <rect x={2} y={31} width={a} height={7} fill={colourOf(m.attacker)} /><rect x={2 + a} y={31} width={w - a} height={7} fill={colourOf(m.defender)} /><path d={`M1 30h38M${2 + a} 30v9`} stroke={WAR.ink} strokeWidth={2} />
      </svg>
      <span className="absolute left-2 top-1" style={{ color: WAR.light }}><Painted name="war" size={24} /></span>
    </Btn>
  );
}

const KIND_ICON = { ACADEMY: 'army', AIR_BASE: 'plane', NAVAL_YARD: 'anchor' } as const;
function Sign({ m }: { m: SignMark }) {
  const me = playerActor();
  if (m.kind === 'base') {
    const leased = leasesAt(m.pid).some((l) => l.owner === me);
    return <Btn data-testid="base-marker" title={`${m.says}: ${leased ? 'leased' : 'recruit'}`} aria-label={m.says} onClick={() => (leased ? useUIStore.getState().select(m.pid) : openBase(m.pid))}><Round r={13} fill={WAR.ground} edge={WAR.edge} n={m.count}><Icon name={KIND_ICON[m.bases![0]]} size={14} style={{ color: WAR.on }} /></Round></Btn>;
  }
  if (m.kind === 'rebels') return (
    <Btn data-testid="rebel-marker" title={m.says} aria-label={m.says} onClick={() => useUIStore.getState().select(m.pid)}>
      <Round r={14} fill={WAR.trouble} edge={WAR.ink} n={m.count}><span style={{ color: WAR.light }}><Painted name="revolt" size={20} /></span></Round>
    </Btn>
  );
  return <Btn data-testid="pulse" title={m.says} aria-label={m.says} onClick={() => m.need && goNeed(m.need)}><Round r={16} fill={m.bad ? WAR.trouble : WAR.calm} edge={WAR.ink}><Icon name={m.bad ? 'alert' : 'check'} size={17} style={{ color: m.bad ? WAR.light : WAR.ink }} /></Round></Btn>;
}
/** The square a sign stands on, with how many there are at its corner. */
function Round({ r, fill, edge, n = 1, children }: { r: number; fill: string; edge: string; n?: number; children: ReactNode }) {
  return (
    <>
      <svg width={r * 2} height={r * 2} className="absolute inset-0 overflow-visible" aria-hidden><path d={`M3 3H${r * 2 + 2}V${r * 2 + 2}H3Z`} fill={WAR.ink} opacity={0.85} /><path d={`M1 1H${r * 2 - 1}V${r * 2 - 1}H1Z`} fill={fill} stroke={edge} strokeWidth={2} />{n > 1 && <text x={r * 2 - 1} y={6} fontSize={12} fontWeight={600} textAnchor="middle" fill={WAR.light} stroke={WAR.ink} strokeWidth={3} paintOrder="stroke">{n}</text>}</svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </>
  );
}
