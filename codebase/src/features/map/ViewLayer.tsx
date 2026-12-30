/** What a view of the map says in figures (docs/SPEC_DOMINATION.md 14A.6a): from afar one on every province there is room for, close by one on every zone, which is painted
 *  in its own step; and the key beside the map. The provinces themselves are painted by map/core/OverlayController, from the same entry of config/overlays. */
import { useEffect, useMemo, useState } from 'react';
import { getOverlay, stepColour, stepColours, cutsFor, zoneCutsFor, wordsAt, type View } from '@/config/overlays';
import { DRAWINGS } from '@/config/mapArt';
import { z } from '@/config/tokens';
import { nameBox } from '@/features/map/CityLabels';
import { useLayers } from '@/features/map/layers';
import { ZonePaint, type ZoneLayer } from '@/features/map/ZonePaint';
import { placeTags, type Box, type Spot } from '@/features/hud/tagPlace';
import { MapSheet, Pinned } from '@/map/Pinned';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { placesNear, windowOnMap } from '@/map/nearby';
import { zonesOf } from '@/sim/zones';
import { useAsked } from '@/store/asked';
import { showPlace } from '@/store/askOrder';
import { useLabelStore } from '@/store/labelStore';
import { useLit } from '@/store/lit';
import { useSettingsStore } from '@/store/settingsStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { usePeoples } from '@/store/peoples';
import { useBuildingStore } from '@/store/buildings';
import { Icon } from '@/ui/icons';

/** So many provinces in sight, and more would only be a crowd of figures. */
const MOST = 6000, SEEN = 70, ZONES = 320;
interface Look { close: boolean; pids: number[]; tags: [number, number][] }

/** What is in sight, looked up again a moment after the map has moved. */
function useLook(on: boolean, zoned: boolean, view: View): Look {
  const [look, set] = useState<Look>({ close: false, pids: [], tags: [] });
  useEffect(() => {
    if (!on) return; let last = '', timer = 0; const p = { x: 0, y: 0 };
    const go = () => {
      timer = 0; const win = windowOnMap(), close = zoned && mapControl.altitude() < DRAWINGS.zones, near: { id: number; c: readonly number[]; n: number }[] = [];
      if (win) for (const q of placesNear(win.x, win.y, win.reach)) if (q.centroid && !q.isSea && q.nationId) near.push({ id: q.id, c: q.centroid, n: q.data.population });
      const spots: Spot[] = [], used: Box[] = [];
      if (!close && near.length < MOST) {
        if (useLayers.getState().names) for (const l of useLabelStore.getState().labels) if (l.alpha >= 0.4 && mapControl.project(l.at[0], l.at[1], p)) used.push(nameBox(l, p));
        for (const q of near.sort((a, b) => b.n - a.n)) { if (spots.length >= SEEN) break; if (mapControl.project(q.c[0], q.c[1], p) && p.x > 0 && p.y > 160 && p.x < window.innerWidth && p.y < window.innerHeight) spots.push({ pid: q.id, x: p.x, y: p.y, w: 6 + (wordsAt(view, useWorldStore.getState().provinces.get(q.id)!)?.length ?? 5) * 3.2 }); }
      }
      const tags = [...placeTags(spots, used)], pids = close ? near.filter((q) => mapControl.project(q.c[0], q.c[1], p) && p.x > -160 && p.y > -60 && p.x < window.innerWidth + 160 && p.y < window.innerHeight + 120).map((q) => q.id) : [], key = `${close}|${pids.join()}|${tags.join(';')}`; if (key !== last) { last = key; set({ close, pids, tags }); }
    };
    go(); const off = onMapFrame(() => { timer ||= window.setTimeout(go, 200); }); return () => { off(); window.clearTimeout(timer); };
  }, [on, zoned, view]);
  return look;
}

/** The names a view of kinds shows most, by how many provinces wear them. */
function Names({ view }: { view: View }) {
  const own = useUIStore((s) => s.selectedProvinceId), day = useSimStore((s) => Math.floor(s.gameHours / 168));
  const rows = useMemo(() => { const by = new Map<string, { color: string; n: number }>(); let all = 0; for (const p of useWorldStore.getState().provinces.values()) { const k = p.isSea ? null : view.kinds!.of(p); if (!k) continue; const n = Math.max(1, p.data.population); all += n; const x = by.get(k.name); if (x) x.n += n; else by.set(k.name, { color: k.color, n }); } return [...by].map(([name, x]) => ({ name, color: x.color, share: x.n / all })).sort((a, b) => b.share - a.share).slice(0, 9); }, [view, day, own]);
  return <>{rows.map((r) => <p key={r.name} className="flex min-h-6 items-center gap-2 text-th-row"><i className="h-4 w-4 shrink-0 border border-th-ink" style={{ background: r.color }} /><span className="min-w-0 flex-1 truncate">{r.name}</span><b className="text-th-label">{r.share < 0.01 ? '<1%' : `${Math.round(r.share * 100)}%`}</b></p>)}<p className="mt-1 text-th-micro text-th-muted">{view.kinds!.whose ?? 'Share of all people in the world'}</p></>;
}

export function ViewKey() {
  const id = useUIStore((s) => s.activeOverlay), asked = useAsked((s) => !!s.asked), topic = useUIStore((s) => s.topic), lit = useLit((s) => !!s.ok); useSettingsStore((s) => s.light); useSimStore((s) => Math.floor(s.gameHours / 168));
  const view = getOverlay(id), [close, setClose] = useState(false), m = view.measure;
  useEffect(() => { const look = () => setClose(mapControl.altitude() < DRAWINGS.zones); look(); return onMapFrame(look); }, []);
  if (view.id === 'sovereignty' || asked || topic || lit) return null;
  const zoned = close && !!m?.zones, cuts = m ? (zoned ? zoneCutsFor(view) : cutsFor(view)) : [], C = m ? stepColours(view) : [];
  return (
    <div data-hud data-testid="view-key" data-view={view.id} className="paper pointer-events-auto w-72 p-3">
      <div className="mb-2 flex items-start justify-between gap-2"><h3 className="font-title text-th-title leading-tight">{view.label}</h3><button data-noorder data-plain aria-label="Back to the countries" title="Back to the countries" onClick={() => useUIStore.getState().setOverlay('sovereignty')}><Icon name="close" size={16} /></button></div>
      {m ? <>
        <p className="mb-1 text-th-label text-th-muted">{m.about}{m.land ? ', by country' : zoned ? ', by zone' : ', by province'}</p>
        <div className="flex border border-th-ink">{C.slice(0, cuts.length + 1).map((c) => <i key={c} className="h-4 flex-1" style={{ background: c }} />)}</div>
        <div className="flex text-th-micro">{[0, ...cuts].map((n, i) => <span key={i} className="flex-1 pr-1">{i ? m.say(n) : 'less'}</span>)}</div>
        {m.zones && !close && <p className="mt-1 text-th-micro text-th-muted">Come closer to see every zone.</p>}
      </> : <Names view={view} />}
    </div>
  );
}

export function ViewLayer() {
  const id = useUIStore((s) => s.activeOverlay), busy = useAsked((s) => !!s.asked), lit = useLit((s) => !!s.ok), view = getOverlay(id), m = view.measure, on = !busy && !lit && (m ? !m.land : id === 'culture' || id === 'religion');
  const look = useLook(on, !!m?.zones, view), day = useSimStore((s) => Math.floor(s.gameHours / 24)), light = useSettingsStore((s) => s.light), control = useUnitStore((s) => s.control), units = useUnitStore((s) => (id === 'units' ? s.units : null)), folk = usePeoples((s) => s.rev), sites = useBuildingStore((s) => s.sites);
  const { layers, words } = useMemo(() => {
    const by = new Map<string, number[]>(), words: { id: number; at: readonly number[]; text: string }[] = []; if (!on || !look.close || !m?.zones) return { layers: [] as ZoneLayer[], words };
    const P = useWorldStore.getState().provinces;
    for (const pid of look.pids) { const p = P.get(pid)!, n = m.zones(p); for (const x of zonesOf(pid)) { const v = n.get(x.id); if (v === undefined) continue; const c = stepColour(view, v, true); (by.get(c) ?? by.set(c, []).get(c)!).push(x.id); if (v) words.push({ id: x.id, at: x.c, text: m.say(v) }); } }
    return { layers: [...by].map(([fill, zones]): ZoneLayer => ({ key: fill, zones, fill, opacity: 0.8, line: '#231d18', width: 1 })), words };
  }, [on, look, view, day, light, control, units, folk, sites]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  const P = useWorldStore.getState().provinces;
  return (<>
    <ZonePaint id="view-zones" layers={layers} />
    <MapSheet className="" style={{ zIndex: z.mapLabels + 1 }} data-testid="view-figures">
      {words.length <= ZONES && words.map((x) => <Pinned key={x.id} at={x.at} style={{ width: 0, height: 0 }}><span className="absolute mt-6 -translate-x-1/2 whitespace-nowrap border border-th-ink bg-th-panel px-1 text-th-micro font-semibold text-th-ink">{x.text}</span></Pinned>)}
      {!look.close && look.tags.map(([pid, dy]) => { const p = P.get(pid), t = p?.centroid && (!m || m.of(p)) && wordsAt(view, p); return t ? <Pinned key={pid} at={p.centroid!} style={{ width: 0, height: 0 }}><button data-noorder data-plain title={p.name} aria-label={`${p.name}: ${t}`} onClick={() => showPlace(pid)} style={{ marginTop: dy }} className="pointer-events-auto absolute flex h-6 -translate-x-1/2 -translate-y-1/2 items-center whitespace-nowrap border border-th-ink bg-th-panel px-1 text-th-micro font-semibold text-th-ink hover:bg-th-header">{t}</button></Pinned> : null; })}
    </MapSheet>
  </>);
}
