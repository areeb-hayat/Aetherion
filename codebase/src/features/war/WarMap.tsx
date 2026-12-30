/**
 * The war and what needs us, painted on the map (SPEC_SHIP 7). What is shown, where and how large is settled in store/warMap, so that
 * nothing lies on anything else; a marker moved off its spot keeps a thin line to it. Under them lie the ways of all that is on the move,
 * zone by zone (OrderWays).
 */
import { useHurt } from '@/store/hurt';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MapSheet, Pinned } from '@/map/Pinned';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { openPage } from '@/store/pages';
import { markBoxes, warMap, POST, SIZE, type PostMark, type WorkMark, type BattleMark, type HappeningMark, type Mark, type Place, type ProjectMark, type SignMark, type StretchMark, type UnitMark } from '@/store/warMap';
import { anchorsOf, pinned, type Anchor } from '@/features/map/anchor';
import { useRoadDraw } from '@/store/roadCrew';
import { useWayAhead } from '@/store/wayAhead';
import { useFrontDraw } from '@/store/frontDraw';
import { useStanding as useArmies } from '@/store/standing';
import { drawFronts, FrontLines, type DrawnFront } from './FrontLines';
import { Ahead, drawAhead, drawWays, OrderWays, type DrawnAhead, type DrawnWay } from './OrderWays';
import { drawSpans, Spans, type DrawnSpan } from './Spans';
import { clickUnit, selectAllOfType } from '@/features/units/orderMove';
import { useLayers } from '@/features/map/layers';
import { goNeed } from '@/features/map/Pulses';
import { useStanding } from '@/features/units3d/standing';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { block, MarkerFace } from '@/features/living/page/Forces';
import { NEAR, useShown } from '@/features/living/shown';
import { WAR } from '@/config/mapLook';
import { font, z } from '@/config/tokens';
import { publishFronts } from '@/store/landWar';
import { useAssaults } from '@/store/assault';
import { openTopic, showBattle, showPlace } from '@/store/askOrder';
import { openBase } from '@/store/basePanel';
import { playerActor } from '@/store/diplomacyStore';
import { useSessionStore } from '@/store/sessionStore';
import { useProjects } from '@/store/projects';
import { useSimStore } from '@/store/simStore';
import { useTurns } from '@/store/turns';
import { useWalks } from '@/store/walks';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useLabelStore } from '@/store/labelStore';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { Flag } from '@/ui/Flag';
import { signOfBase } from '@/config/signs';
import { usePlants } from '@/store/plants';
import { useWorks } from '@/store/works';
import { useZoneOutline } from '@/features/units3d/WorksLayer';
import { WorkTag } from './WorkTag';

const PASSING = 400; // ...and while the week goes by, when every day moves something
const WALKING = 45; // ...and while somebody is seen walking to where they were sent
const EVERY = 170; // ms between two layouts while the map moves; the places themselves ride every picture
const colourOf = (id: string) => useWorldStore.getState().nations.get(id)?.color ?? WAR.nobody;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const flagOf = (id: string) => useWorldStore.getState().nations.get(id)?.flag ?? null;
const cssMatrix = (m: string) => m.replace(/matrix\(([^)]*)\)/, (_, a: string) => `matrix(${a.trim().split(/\s+/).join(',')})`);

export function WarMap({ signs }: { signs: boolean }) {
  const [marks, setMarks] = useState<Mark[]>([]);
  const [ways, setWays] = useState<{ list: DrawnWay[]; spans: DrawnSpan[]; ahead: DrawnAhead | null; fronts: DrawnFront[]; anchors: Anchor[] }>({ list: [], spans: [], ahead: null, fronts: [], anchors: [] });
  const player = useSessionStore((s) => s.playerNation), svg = useRef<SVGSVGElement>(null), pins = useRef<Anchor[]>([]);
  // a campaign saved before units existed raises its order of battle on load
  useEffect(() => { if (player) useUnitStore.getState().ensureOrbat(player); publishFronts(); }, [player]);
  useEffect(() => {
    let last = 0, later = 0, said = '';
    const lay = () => {
      later = 0; last = performance.now();
      const w = window.innerWidth, h = window.innerHeight, alt = mapControl.altitude(), st = useUnitMarkerStore.getState(), on = useLayers.getState();
      const panels = Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.width < w).map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom }));
      const got = warMap({ capitals: useLabelStore.getState().labels.filter((l) => l.cls === 1).map((l) => ({ l: l.x - 7, r: l.x + 7, t: l.y - 7, b: l.y + 7 })), alt, w, h, project: mapControl.project, panels, standing: new Set(useStanding.getState().ids), units: on.counters, works: on.works, quiet: useZoneOutline.getState().pid, living: useShown.getState().on, close: useShown.getState().on ? (useLayers.getState().units ? NEAR : 0) : undefined, picked: st.group.length ? st.group : st.selectedUnit ? [st.selectedUnit] : [] });
      const list = signs ? got.marks : got.marks.filter((m) => m.kind === 'units' || m.kind === 'stretch' || m.kind === 'battle');
      const p = { x: 0, y: 0 }; markBoxes.length = 0;
      for (const m of list) if (mapControl.project(m.at[0], m.at[1], p)) markBoxes.push({ l: p.x + m.dx - m.w / 2, r: p.x + m.dx + m.w / 2, t: p.y + m.dy - m.h / 2, b: p.y + m.dy + m.h / 2 });
      st.setMarkers(got.markers);
      const says = JSON.stringify(list); if (says !== said) { said = says; setMarks(list); }
      // the ways are drawn for this view and slid with the ground till the next
      const { list: fronts, places: along } = drawFronts(w, h), { list: drawn, places: pts } = drawWays(w, h), { list: spans, places: shores } = drawSpans(w, h), { ahead, places: far } = drawAhead();
      pts.push(...shores, ...far, ...along);
      if (drawn.length || spans.length || ahead || fronts.length) { const v = mapControl.view(); void v; for (const k of useWorldStore.getState().provinces.values()) { if (pts.length > 40) break; if (!k.isSea && mapControl.project(k.centroid[0], k.centroid[1], p) && p.x > 0 && p.x < w && p.y > 0 && p.y < h) pts.push(k.centroid as Place); } }
      setWays((o) => (drawn.length || spans.length || ahead || fronts.length || o.fronts.length || o.ahead || o.list.length || o.spans.length ? { list: drawn, spans, ahead, fronts, anchors: anchorsOf(pts) } : o));
    };
    const ask = () => { if (later) return; const wait = (useTurns.getState().running ? PASSING : useWalks.getState().going ? WALKING : EVERY) - (performance.now() - last); if (wait <= 0) lay(); else later = window.setTimeout(lay, wait); };
    const slide = () => { if (svg.current && pins.current.length) svg.current.style.transform = cssMatrix(pinned(pins.current)); };
    const off = [onMapFrame(() => { slide(); ask(); }), useUnitStore.subscribe(ask), useHurt.subscribe(ask), useWayAhead.subscribe(ask), useRoadDraw.subscribe(ask), useFrontDraw.subscribe(ask), useArmies.subscribe(ask), useAssaults.subscribe(ask), useUnitMarkerStore.subscribe((s, o) => { if (s.selectedUnit !== o.selectedUnit || s.group !== o.group) ask(); }), useLayers.subscribe(ask), useProjects.subscribe(ask), useWorks.subscribe(ask), useZoneOutline.subscribe(ask), usePlants.subscribe(ask), useShown.subscribe((s, o) => { if (s.on !== o.on || s.near !== o.near) ask(); }), useWalks.subscribe(ask), useSimStore.subscribe((s, o) => { if (Math.floor(s.gameHours / 24) !== Math.floor(o.gameHours / 24)) ask(); })];
    lay();
    return () => { off.forEach((f) => f()); window.clearTimeout(later); useUnitMarkerStore.getState().setMarkers([]); markBoxes.length = 0; };
  }, [signs]);
  useEffect(() => { pins.current = ways.anchors; if (svg.current) svg.current.style.transform = ''; }, [ways]);
  return (
    <>
      <svg ref={svg} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" style={{ zIndex: z.mapTheatres - 1, transformOrigin: '0 0', willChange: 'transform' }} aria-hidden>
        <Spans list={ways.spans} />
        <FrontLines list={ways.fronts} />
        <OrderWays list={ways.list} />
        {ways.ahead && <Ahead d={ways.ahead} />}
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
        {m.kind === 'units' ? <Brigades m={m} /> : m.kind === 'stretch' ? <Front m={m} /> : m.kind === 'battle' ? <Fight m={m} /> : m.kind === 'project' ? <Project m={m} /> : m.kind === 'post' ? <Post m={m} /> : m.kind === 'work' ? <Work m={m} /> : m.kind === 'happening' ? <Happens m={m} /> : <Sign m={m} />}
      </div>
    </Pinned>
  );
}

const Btn = ({ children, ...rest }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string | undefined>) => (
  <button data-mapmark="" data-plain="" className="map-mark pointer-events-auto absolute inset-0 block p-0 leading-none" {...rest}>{children}</button>
);

/** A click on a brigade of theirs means that brigade: what is picked to strike aims at the ground it stands on, not at the best target of the province. */
function aimAt(m: UnitMark) {
  const u = useUnitStore.getState().units.find((x) => x.id === m.ids[0]);
  useZoneSelect.setState({ pid: m.pid, zone: u && u.order?.kind !== 'MOVE' ? u.zone ?? null : null });
  useUIStore.getState().select(m.pid);
}

/** Brigades: the silhouette of what they are, their flag and their strength (features/living/page/Forces). */
function Brigades({ m }: { m: UnitMark }) {
  const [w, h] = SIZE.units, own = m.side === 'own', n = m.ids.length, fill = Math.max(0.04, Math.min(1, m.strength / Math.max(1, n)));
  const says = `${own ? 'Ours' : nationName(m.nation)}: ${m.label}, ${Math.round(fill * 100)}% strength${m.short ? '. Short of supply' : ''}`;
  return (
    <Btn title={says} aria-label={says} data-unitcounter={own ? '' : undefined} data-picked={m.picked ? '1' : undefined} data-side={m.side}
      onClick={(e) => (own ? clickUnit(m.ids, e.ctrlKey || e.metaKey || e.shiftKey) : aimAt(m))} onDoubleClick={() => own && selectAllOfType(m.ids[0])}>
      <MarkerFace ids={m.ids} nation={m.nation} strength={fill} picked={m.picked} w={w} />
      <svg width={w} height={h} className="absolute inset-0 overflow-visible" aria-hidden>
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
      <span className="absolute inset-0" style={block(false, WAR.ground)} />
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
      {going && <svg className="absolute bottom-0 left-0" width={m.w} height={bar + 1} aria-hidden>{Array.from({ length: m.stages }, (_, i) => { const full = i < m.stage ? 1 : i === m.stage ? m.part : 0; return <g key={i}><rect x={i * each} width={each} height={bar + 1} fill="var(--th-header)" /><rect x={i * each} width={each * full} height={bar + 1} fill={m.stop ? '#9b948a' : 'var(--th-action)'} /><rect x={i * each + 1} y={0.75} width={each - 2} height={bar - 0.5} fill="none" stroke="var(--th-ink)" strokeWidth={1.5} /></g>; })}</svg>}
      {m.stop && <span className="work-more work-halt" style={{ fontSize: 12 }}>!</span>}
    </Btn>
  );
}

const Work = ({ m }: { m: WorkMark }) => <WorkTag m={m}>{(face, go) => <Btn title={m.says} aria-label={m.says} data-testid="work-tag" data-kind={m.first.kind} data-count={String(m.count)} onClick={go}>{face}</Btn>}</WorkTag>;

/** Something that happens in this one place. */
function Happens({ m }: { m: HappeningMark }) {
  return <Btn title={m.says} aria-label={m.says} data-testid="happening-marker" onClick={() => (m.disaster ? openPage({ kind: 'disaster', id: m.disaster }) : showPlace(m.pid))}><Round r={16} fill={m.bad ? WAR.trouble : WAR.calm} edge={WAR.ink}><span style={{ color: m.bad ? WAR.light : WAR.ink }}><Painted name={m.icon} size={20} /></span></Round></Btn>;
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

/** The bases of a province: their kinds on a slip of paper with its owner's colour, and how many units stood there when we last saw it. */
function Post({ m }: { m: PostMark }) {
  const near = m.kinds.length === m.count, c = colourOf(m.nation);
  return (
    <Btn data-testid="base-marker" data-nation={m.nation} title={m.says} aria-label={m.says} onClick={() => { if (near) openBase(m.pid, m.kinds.length === 1 ? m.kinds[0].kind : null, m.nation); else mapControl.focus(m.at[0], m.at[1]); }}>
      <span className="absolute inset-0 border-2 bg-th-panel text-th-ink" style={{ borderColor: c, boxShadow: `2px 2px 0 ${WAR.ink}` }} />
      <span className="absolute bottom-0 left-0 top-0 w-1.5" style={{ background: c }} />
      <span className="absolute inset-0 flex items-center pl-2 text-th-ink" style={{ fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{m.kinds.map((k) => <span key={k.kind} className="flex items-center"><span className="grid place-items-center" style={{ width: POST.icon - 2 }}><Painted name={signOfBase(k.kind)} size={16} /></span>{k.n !== null && <span style={{ opacity: k.old ? 0.55 : 1 }}>{k.n}</span>}</span>)}</span>
      {!near && <span className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center bg-th-ink px-1 text-th-panel" style={{ fontSize: 12, fontWeight: 700 }}>{m.count}</span>}
    </Btn>
  );
}
function Sign({ m }: { m: SignMark }) {
  if (m.kind === 'rebels') return (
    <Btn data-testid="rebel-marker" title={m.says} aria-label={m.says} onClick={() => useUIStore.getState().select(m.pid)}>
      <Round r={14} fill={WAR.trouble} edge={WAR.ink} n={m.count}><span style={{ color: WAR.light }}><Painted name="revolt" size={20} /></span></Round>
    </Btn>
  );
  if (m.kind === 'town') return (
    <Btn data-testid="town-health" data-health={Math.round((m.health ?? 1) * 100)} title={m.says} aria-label={m.says} onClick={() => useUIStore.getState().select(m.pid)}>
      <svg viewBox="-22 -22 44 44" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden><circle r={18} fill="none" stroke={WAR.ink} strokeWidth={9} /><circle r={18} fill="none" stroke={WAR.light} strokeWidth={5} opacity={0.35} /><circle r={18} fill="none" stroke={(m.health ?? 1) >= 0.5 ? WAR.calm : WAR.trouble} strokeWidth={5} strokeDasharray={`${113.1 * (m.health ?? 1)} 113.1`} transform="rotate(-90)" /></svg>
    </Btn>
  );
  if (m.kind === 'beat') return (
    <Btn data-testid="beat-down" title={m.says} aria-label={m.says} onClick={() => useUIStore.getState().select(m.pid)}><Left v={m.health ?? 1} className="absolute inset-0" /></Btn>
  );
  if (m.kind === 'broken') return (
    <Btn data-testid="broken-marker" title={m.says} aria-label={m.says} onClick={() => useUIStore.getState().openThing({ kind: 'broken', pid: m.pid })}>
      <Round r={14} fill={m.bad ? WAR.trouble : WAR.light} edge={WAR.ink} n={m.count}><Icon name="wrench" size={16} style={{ color: m.bad ? WAR.light : WAR.ink }} /></Round>
      {m.health !== undefined && <Left v={m.health} className="absolute -bottom-2 left-0 h-1.5 w-full" />}
      {m.part !== undefined && <span className="absolute -bottom-2 left-0 h-1.5 w-full border-th border-th-line bg-th-panel text-th-ink"><span className="block h-full bg-th-action" style={{ width: `${Math.round(m.part * 100)}%` }} /></span>}
    </Btn>
  );
  return <Btn data-testid="pulse" title={m.says} aria-label={m.says} onClick={() => m.need && goNeed(m.need)}><Round r={16} fill={m.bad ? WAR.trouble : WAR.calm} edge={WAR.ink}><Icon name={m.bad ? 'alert' : 'check'} size={17} style={{ color: m.bad ? WAR.light : WAR.ink }} /></Round></Btn>;
}
/** What is left of it, as a bar. */
const Left = ({ v, className }: { v: number; className: string }) => <span className={className} style={{ background: WAR.ink, padding: 1 }}><span className="block h-full" style={{ width: `${Math.max(4, Math.round(v * 100))}%`, background: v >= 0.5 ? WAR.calm : WAR.trouble }} /></span>;
/** The square a sign stands on, with how many there are at its corner. */
function Round({ r, fill, edge, n = 1, children }: { r: number; fill: string; edge: string; n?: number; children: ReactNode }) {
  return (
    <>
      <svg width={r * 2} height={r * 2} className="absolute inset-0 overflow-visible" aria-hidden><path d={`M3 3H${r * 2 + 2}V${r * 2 + 2}H3Z`} fill={WAR.ink} opacity={0.85} /><path d={`M1 1H${r * 2 - 1}V${r * 2 - 1}H1Z`} fill={fill} stroke={edge} strokeWidth={2} />{n > 1 && <text x={r * 2 - 1} y={6} fontSize={12} fontWeight={600} textAnchor="middle" fill={WAR.light} stroke={WAR.ink} strokeWidth={3} paintOrder="stroke">{n}</text>}</svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </>
  );
}
