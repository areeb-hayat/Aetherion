/** On the map, what the card beside it is about. The places themselves are coloured (store/asked); here are the figures written on them, one for each place that makes it
 *  and one for the best ground to open next, and lines for what comes from abroad. Also the ochre frame on a place that advice points at. */
import { SHADE_COLOR, shadeAmount, shadeFor, shadeOf, usePeopleMap } from '@/store/shades';
import { ZonePaint, type ZoneLayer } from '@/features/map/ZonePaint';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { DRAWINGS } from '@/config/mapArt';
import { MAP_LIGHT } from '@/config/mapLook';
import { resourceById } from '@/config/resources';
import { placesNear, windowOnMap } from '@/map/nearby';
import { zoneById, zonesOf } from '@/sim/zones';
import { useSettingsStore } from '@/store/settingsStore';
import { placeTags, type Box, type Spot } from './tagPlace';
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
import { zoneProvince } from '@/config/zones';
import { askedOf, showAsked, zonesAsked, type AskedZones } from '@/store/asked';
import { VALUES } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { useHints } from '@/store/hints';
import { useSimStore } from '@/store/simStore';
import { chancesFor, placesOf, sourcesOf, suppliesOf, type Chance } from '@/store/sources';
import { gwText } from '@/store/grid';
import { ourStations } from '@/store/gridWays';
import { useBuildingStore } from '@/store/buildings';
import { FORCES, forcePlaces } from '@/store/forceBook';
import { supplyWays } from '@/store/supplyLines';
import { FIND_ITEMS, foundPlaces, useFind, type FindItem } from '@/store/mapFind';
import { Sign } from './FindCard';
import { useUIStore, type Subject } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

interface Ring { pid: number; at: readonly number[]; text: string; kind: 'source' | 'chance' | 'place'; chance?: Chance; /** Its own signs, where one place has several things that were looked for. */ signs?: readonly FindItem[]; icon?: PaintedName; says?: string }
interface Line { from: string; a: readonly number[]; b: readonly number[]; text: string; bad: boolean; /** A line that runs over the ground, place by place, instead of an arc. */ via?: (readonly number[])[] }
const RINGS = 40;
const at = (pid: number | null | undefined) => (pid === null || pid === undefined ? undefined : useWorldStore.getState().provinces.get(pid)?.centroid);

function ringsOf(s: Subject): { rings: Ring[]; lines: Line[] } {
  const me = playerActor() ?? '', rings: Ring[] = [], lines: Line[] = [];
  if (s.kind === 'stock') {
    const list = sourcesOf(s.id).slice(0, RINGS), home = at(capitalProvinceOf(me));
    for (const c of chancesFor(s.id)) { const c0 = at(c.pid); if (c0) rings.push({ pid: c.pid, at: c0, text: `+${amountNumber(s.id, c.gain)}`, kind: 'chance', chance: c }); }
    for (const x of list) { const c = at(x.pid); if (c && !rings.some((r) => r.pid === x.pid)) rings.push({ pid: x.pid, at: c, text: `+${amountNumber(s.id, x.amount)}`, kind: 'source' }); }
    for (const x of suppliesOf(s.id).slice(0, 8)) { const a = at(capitalProvinceOf(x.from)); if (a && home) lines.push({ from: x.from, a, b: home, text: `${useWorldStore.getState().nations.get(x.from)?.name ?? ''} +${amountNumber(s.id, x.amount)}`, bad: !!x.trouble }); }
  } else if (s.kind === 'force') {
    for (const x of forcePlaces(s.id)) { const c = at(x.pid); if (c && !rings.some((r) => r.pid === x.pid)) rings.push({ pid: x.pid, at: c, text: x.text === '0' ? 'empty' : x.text, kind: 'place', icon: x.kind === 'factory' ? 'build' : FORCES[s.id].icon, says: x.says }); }
  } else if (s.kind === 'grid') {
    const by = new Map<number, number>(); for (const x of ourStations(me)) by.set(x.pid, (by.get(x.pid) ?? 0) + x.gw);
    for (const [pid, gw] of by) { const c = at(pid); if (c) rings.push({ pid, at: c, text: `${gwText(gw)} GW`, kind: 'place' }); }
  } else if (s.kind === 'find') {
    if (useFind.getState().ticks.includes('supply')) for (const w of supplyWays(me)) lines.push({ from: `s${w.pid}`, a: w.pts[w.pts.length - 1], b: w.pts[0], text: w.says, bad: w.cut, via: w.pts });
    for (const x of foundPlaces(useFind.getState().ticks.filter((t) => t !== 'supply')).slice(0, 600)) { const c = at(x.pid); if (c) rings.push({ pid: x.pid, at: c, text: x.items.length > 4 ? `+${x.items.length - 4}` : '', kind: 'place', signs: x.items.slice(0, 4).map((i) => FIND_ITEMS.get(i.id)!), says: x.items.map((i) => FIND_ITEMS.get(i.id)!.label.toLowerCase()).join(', ') }); }
  } else {
    const list = placesOf(s.id);
    for (const x of list) { const c = at(x.pid); if (c) rings.push({ pid: x.pid, at: c, text: s.id === 'money' ? money(x.amount) : s.id === 'unrest' || s.id === 'support' ? String(Math.round(x.amount)) : s.id === 'prestige' ? '' : compact(x.amount), kind: 'place' }); }
  }
  return { rings, lines };
}

/** Which places show their figure, and how far above or below their middle (`tagPlace.ts`). Zooming in brings out the rest. */
function useTags(rings: readonly Ring[], lit?: number): Map<number, number> {
  const [on, setOn] = useState<Map<number, number>>(new Map());
  useEffect(() => {
    let last = '', timer = 0;
    const look = () => {
      timer = 0;
      const p = { x: 0, y: 0 }, used: Box[] = [], spots: Spot[] = [];
      if (useLayers.getState().names) for (const l of useLabelStore.getState().labels) if (l.alpha >= 0.4 && mapControl.project(l.at[0], l.at[1], p)) used.push(nameBox(l, p));
      for (const r of rings) {
        if (!mapControl.project(r.at[0], r.at[1], p)) continue;
        if (r.signs && (p.x < 0 || p.y < 0 || p.x > window.innerWidth || p.y > window.innerHeight || spots.length > 160)) continue; // (a whole world of them: only what is on the screen is laid out)
        spots.push({ pid: r.pid, x: p.x, y: p.y, w: (r.signs ? 6 + r.signs.length * 9 : 20) + r.text.length * 5 });
      }
      const out = placeTags(spots, used, lit);
      const key = [...out].join(';'); if (key !== last) { last = key; setOn(out); }
    };
    look();
    const off = onMapFrame(() => { timer ||= window.setTimeout(look, 250); });
    return () => { off(); window.clearTimeout(timer); };
  }, [rings, lit]);
  return on;
}

function Lines({ lines }: { lines: readonly Line[] }) {
  const [paths, setPaths] = useState<{ key: string; d: string; bad: boolean; x: number; y: number; text: string }[]>([]);
  useEffect(() => {
    const draw = () => {
      const p = { x: 0, y: 0 }, q = { x: 0, y: 0 }, out: typeof paths = [];
      for (const l of lines) {
        if (l.via) {
          const seen = l.via.flatMap((v) => (mapControl.project(v[0], v[1], p) ? [[p.x, p.y]] : [])), end = seen[seen.length - 1];
          if (seen.length > 1) out.push({ key: l.from, d: seen.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''), bad: l.bad, x: end[0], y: end[1] - 30, text: l.text });
          continue;
        }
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
        if (!p.text) return null; const x = Math.max(110, Math.min(window.innerWidth - 110, p.x)), y = Math.max(120, Math.min(window.innerHeight - 40, p.y));
        if (seen.some(([a, b]) => Math.abs(a - x) < 130 && Math.abs(b - y) < 26)) return null; seen.push([x, y]);
        const w = 16 + p.text.length * 6.6;
        return <g key={`t${p.key}`}><rect x={x - w / 2} y={y - 12} width={w} height={24} fill="var(--th-panel)" stroke="var(--th-ink)" strokeWidth={2} /><text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--th-ink)">{p.text}</text></g>;
      })}
    </svg>
  );
}

/** What kind of ground each of those zones is, written on it when one stands close enough to read it. */
function ZoneWords({ ground, words }: { ground: AskedZones; words?: (zone: number) => string }) {
  const [near, setNear] = useState<{ id: number; res: string; works: boolean }[]>([]);
  useEffect(() => {
    let last = ''; const q = { x: 0, y: 0 };
    const look = () => {
      const win = mapControl.altitude() < DRAWINGS.zones ? windowOnMap() : null, out: typeof near = [];
      if (win && ground.made.size + ground.could.size) for (const p of placesNear(win.x, win.y, win.reach)) for (const zone of zonesOf(p.id)) { const m = ground.made.get(zone.id), res = m ?? ground.could.get(zone.id); if (res && mapControl.project(zone.c[0], zone.c[1], q) && q.x > 0 && q.y > 0 && q.x < window.innerWidth && q.y < window.innerHeight) out.push({ id: zone.id, res, works: !!m }); }
      const sig = out.length > 120 ? '' : out.map((x) => x.id).join(); if (sig === last) return; last = sig; setNear(sig ? out : []);
    };
    look(); return onMapFrame(look);
  }, [ground]);
  return (<MapSheet className="" style={{ zIndex: z.mapLabels + 1 }} data-testid="zone-words">
    {near.map((x) => { const zone = zoneById(x.id)!; return <Pinned key={x.id} at={[zone.c[0], zone.c[1]]} style={{ width: 0, height: 0 }}><span className={`absolute mt-6 -translate-x-1/2 whitespace-nowrap border border-th-ink px-1 text-th-micro font-semibold text-th-ink ${x.works ? 'bg-th-panel' : 'bg-th-header'}`}>{words ? words(x.id) : BUILDING_BY_CODE.get(x.res)?.name ?? resourceById.get(x.res)?.name ?? x.res}</span></Pinned>; })}
  </MapSheet>);
}

const signedPercent = (n: number): string => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(1)}%`;
function Shown({ subject }: { subject: Subject }) {
  const day = useSimStore((s) => Math.floor(s.gameHours / 24)), sites = useBuildingStore((s) => s.sites);
  const find = useFind();
  const grows = usePeopleMap((s) => s.growth) && subject.kind === 'value' && subject.id === 'people';
  const { rings, lines } = useMemo(() => { const r = ringsOf(subject); return grows ? { ...r, rings: r.rings.map((x) => ({ ...x, text: signedPercent(shadeAmount('growth', x.pid)) })) } : r; }, [subject, day, sites, find, grows]); // eslint-disable-line react-hooks/exhaustive-deps
  const lit = useHints().chance, tags = useTags(rings, lit?.pid);
  useEffect(() => () => showAsked(null), []);
  const ground = useMemo(() => zonesAsked(subject), [subject, day, sites, find]), A = MAP_LIGHT[useSettingsStore((s) => s.light)].asked; // eslint-disable-line react-hooks/exhaustive-deps
  // from far whole provinces are lit; close by only the zones themselves, and their provinces' signs give way to the zones' own words
  const [close, setClose] = useState(false), zoned = useMemo(() => new Set([...ground.made.keys(), ...ground.could.keys()].map(zoneProvince)), [ground]);
  useEffect(() => { const look = () => setClose(mapControl.altitude() < DRAWINGS.zones); look(); return onMapFrame(look); }, []);
  const light = useSettingsStore((s) => s.light), growth = usePeopleMap((s) => s.growth), shadeId = subject.kind === 'value' ? shadeFor(subject.id, growth) : null, shade = useMemo(() => (shadeId ? shadeOf(shadeId) : null), [shadeId, day, sites]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (shade) { const C = SHADE_COLOR[shade.id][light]; showAsked({ made: new Set(), could: new Set(), tint: close ? new Map() : new Map([...shade.provinces].map(([p, i]) => [p, C[i]])) }); return; }
    const a = askedOf(subject), only = (s: ReadonlySet<number>) => (close && zoned.size ? new Set([...s].filter((p) => !zoned.has(p))) : s); showAsked({ made: only(a.made), could: only(a.could) });
  }, [subject, day, sites, find, close, zoned, shade, light]);
  const layers = useMemo<ZoneLayer[]>(() => (shade ? SHADE_COLOR[shade.id][light].map((fill, i) => ({ key: `s${i}`, zones: [...shade.zones].filter(([, k]) => k === i).map(([z]) => z), fill, opacity: 0.8, line: '#231d18', width: 1 })) : ground.made.size + ground.could.size ? [{ key: 'could', zones: ground.could.keys(), fill: A.could, opacity: 0.45, line: A.made, width: 2, dash: '6 4' }, { key: 'made', zones: ground.made.keys(), fill: A.made, opacity: 0.8, line: '#231d18', width: 2.5 }].map((l) => ({ ...l, zones: [...l.zones] })) : []), [ground, A, shade, light]);
  const amounts = useMemo<AskedZones>(() => ({ made: new Map(shade ? [...shade.amounts.keys()].map((z) => [z, 'x']) : []), could: new Map() }), [shade]);
  const icon = (subject.kind === 'stock' ? subject.id : subject.kind === 'find' ? 'map' : subject.kind === 'grid' ? 'volt' : subject.kind === 'force' ? FORCES[subject.id].icon : subject.id === 'support' ? 'protest' : VALUES[subject.id].icon) as PaintedName;
  return (
    <>
      <ZonePaint id="good-zones" layers={layers} />
      {shade ? <ZoneWords ground={amounts} words={(z) => (shade.id === 'money' ? money : shade.id === 'growth' ? signedPercent : compact)(shade.amounts.get(z) ?? 0)} /> : <ZoneWords ground={ground} />}
      {lines.length > 0 && <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapLabels + 2 }}><Lines lines={lines} /></div>}
      <MapSheet className="" style={{ zIndex: z.mapLabels + 3 }} data-testid="subject-map">
        {rings.filter((r) => tags.has(r.pid) && !(close && !r.chance && (shade || zoned.has(r.pid)))).map((r) => (
          <Pinned key={`${r.kind}${r.pid}`} at={r.at} style={{ width: 0, height: 0 }}>
            <button style={{ marginTop: tags.get(r.pid) }} data-noorder data-plain data-ring={r.kind} aria-label={`${useWorldStore.getState().provinces.get(r.pid)?.name}: ${r.says ?? r.text}`} title={`${useWorldStore.getState().provinces.get(r.pid)?.name}${r.says ? `: ${r.says}` : ''}${r.chance ? `: open it for ${r.text} a turn` : ''}`} onClick={() => (r.chance ? askBuild(r.chance) : showPlace(r.pid))}
              className={`${r.chance && lit?.pid === r.pid ? 'hud-lit ' : ''}pointer-events-auto absolute flex h-6 -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap border-th px-1 text-th-micro font-semibold ${r.kind === 'chance' ? 'border-dashed border-th-line bg-th-header text-th-ink hover:bg-th-action hover:text-th-onAction' : 'border-th-line bg-th-panel text-th-ink hover:bg-th-header'}`}>
              {r.kind === 'chance' ? <Icon name="plus" size={12} /> : r.signs ? r.signs.map((i) => <Sign key={i.id} it={i} />) : <Painted name={r.icon ?? icon} size={16} />}{r.text.replace(/^\+/, '')}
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

/** The factory or the neighbour of the first steps: over whatever the map shows. */
function FirstMark() {
  const { mark } = useHints(), m = mark && at(mark.pid);
  return mark && m ? <MapSheet style={{ zIndex: z.mapLabels + 4 }}><Pinned at={m} style={{ width: 0, height: 0 }}><button data-noorder data-testid="first-mark" title={mark.label} aria-label={mark.label} onClick={mark.run} className="hud-lit pointer-events-auto absolute grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center border-[3px] border-th-line bg-th-action">{mark.icon === 'factory' ? <Icon name="factory" size={32} /> : <Painted name="talk" size={32} />}</button></Pinned></MapSheet> : null;
}

export function SubjectMap() {
  const subject = useUIStore((s) => s.subject);
  return <>{subject ? <Shown key={`${subject.kind}${subject.id}`} subject={subject} /> : <Pointed />}<FirstMark /></>;
}
