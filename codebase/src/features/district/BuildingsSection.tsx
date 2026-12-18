/** Buildings in our district (P-043): what stands and its state, repairs, the
 *  build menu, and the river port (P-030). */
import { useEffect, useState } from 'react';
import { useZoneOutline } from '@/features/units3d/WorksLayer';
import { Button, Chip, Meter, Tile } from '@/ui/kit';
import { IsoModel } from '@/features/units3d/iso';
import { assetByCode } from '@/features/units3d/catalog';
import { cityTier } from '@/features/units3d/cities';
import { useWorldStore } from '@/store/worldStore';
import { MORE } from '@/features/units3d/more';
import { CIVIC } from '@/features/units3d/civic';
import { useBuildingStore, developmentsAt, buildOptions, build, repair, zoneChoices, growthOf, revenueOf } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useRiverPorts, riverPortView, buildRiverPort } from '@/store/riverPorts';
import { useSimStore } from '@/store/simStore';
import { portView } from '@/store/tradeViews';
import { money } from '@/lib/format';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { mapControl } from '@/map/mapControl';

const MODELS = new Map([...MORE, ...CIVIC].map((a) => [a.code, a.parts]));
/** The same model the map draws, small. */
const art = (code: string, pid: number) => {
  // the skyline is the province's own city, at the size its people make it
  const parts = code === 'SOC-04' ? cityTier(useWorldStore.getState().provinces.get(pid)?.data.population ?? 0).parts : MODELS.get(code) ?? assetByCode.get(code)?.parts;
  return parts ? <IsoModel parts={parts} size={72} scale={0.5} /> : undefined;
};

/** `menu`: the build picker is open (the card's Build button). */
export function BuildingsSection({ pid, menu, at, onDone }: { pid: number; menu: boolean; at?: number; onDone?: () => void }) {
  useBuildingStore((s) => s.sites);
  useBuildingStore((s) => s.hurt);
  useRiverPorts((s) => s.built);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const choices = menu && code ? zoneChoices(code, pid) : [];
  const place = (zone: number) => {
    const why = choices.find((c) => c.zone.id === zone)?.reason;
    if (why) return setMsg(why);
    const r = build(code!, pid, undefined, zone);
    report(r);
    if (r.ok) { setCode(null); onDone?.(); }
  };
  // the zone edges show on the map only while we are choosing what to build
  useEffect(() => {
    if (!menu) return;
    useZoneOutline.setState({ pid, reasons: code ? Object.fromEntries(choices.map((c) => [c.zone.id, c.reason])) : undefined, pick: code ? place : undefined });
    return () => useZoneOutline.setState({ pid: null, reasons: undefined, pick: undefined });
  });
  // choosing a zone: come close enough that the zone numbers can be read
  useEffect(() => {
    if (!menu || !code) return;
    const c = useWorldStore.getState().provinces.get(pid)?.centroid;
    if (c && mapControl.altitude() > 0.07) mapControl.focus(c[0], c[1]);
  }, [menu, code, pid]);
  const report = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible');
  /** Start it; once started the picker has done its job. */
  const start = (r: { ok: boolean; reason?: string }) => { report(r); if (r.ok) onDone?.(); };
  // forty-odd buildings: one group of pictures at a time
  const [group, setGroup] = useState('');
  // with a zone already picked on the map, only what may stand there
  // land buildings on land, sea ones at sea
  const atSea = !!useWorldStore.getState().provinces.get(pid)?.isSea;
  const every = menu && !code ? buildOptions(pid).filter((o) => !!BUILDING_BY_CODE.get(o.code)!.atSea === atSea) : [];
  const fits = (c: string) => zoneChoices(c, pid).some((z) => z.zone.id === at && !z.reason);
  // a picked zone that is already used (or the city) is no restriction: choose the zone after
  const here = at !== undefined && every.some((o) => fits(o.code)) ? at : undefined;
  const options = here === undefined ? every : every.filter((o) => fits(o.code));
  const groupOf = (c: string) => BUILDING_BY_CODE.get(c)!.group as string;
  const groups = [...new Set(options.map((o) => groupOf(o.code)))];
  // "Economy" is the earners: what adds to output or trade, best return first
  const nation = playerActor() ?? '';
  const earns = (c: string) => revenueOf(c, pid, nation).revenue;
  const kind = group || 'Economy';
  const listed = kind === 'Economy'
    ? options.filter((o) => earns(o.code) > 0).sort((x, y) => Number(y.ok) - Number(x.ok) || earns(y.code) / Math.max(1, y.cost) - earns(x.code) / Math.max(1, x.cost))
    : options.filter((o) => groupOf(o.code) === kind).sort((x, y) => Number(y.ok) - Number(x.ok));
  // slot developments are listed above; here they only matter when damaged
  const standing = developmentsAt(pid).filter((d) => d.code !== null || d.state !== 'intact');
  const port = riverPortView(pid);

  return (
    <div>
      {!menu && <People pid={pid} />}
      {!menu && portView(pid)?.coastal && <p className="mb-1 text-th-label text-th-muted">{portView(pid)!.says}</p>}
      {msg && <p role="status" className="text-th-label text-th-war">{msg}</p>}
      {!menu && standing.map((d) => (
        <div key={d.id} className="border-b border-th-hair py-1 last:border-b-0">
          <div className="flex items-center gap-1.5 text-th-row">
            <span className="min-w-0 flex-1 truncate" title={d.says}>{d.kind}</span>
            {d.state !== 'intact' && <Chip tone={d.state === 'pillaged' ? 'war' : 'info'}>{d.state}{d.daysLeft !== undefined ? `, ${d.daysLeft} days` : ''}</Chip>}
            {d.state === 'pillaged' && (
              <Button title={`${d.repairDays ?? '?'} days`} onClick={() => report(repair(d.id))}>Repair {money(d.repairCost ?? 0)}</Button>
            )}
          </div>
          {(d.state === 'building' || d.state === 'repairing') && <Meter value={d.progress} />}
        </div>
      ))}
      {menu && !code && (
        <div className="mb-2">
          <div className="mb-1 flex flex-wrap gap-1" role="tablist" aria-label="Kind of building" data-testid="build-kinds">
            {['Economy', ...groups].map((g) => (
              <button key={g} role="tab" aria-selected={(group || 'Economy') === g} onClick={() => setGroup(g)}
                className={`min-h-8 border-th border-th-ink px-2 text-th-label font-semibold ${(group || 'Economy') === g ? 'bg-th-action text-th-onAction' : 'bg-th-panel hover:bg-th-header'}`}>{g}</button>
            ))}
          </div>
          {here !== undefined && <p className="mb-1 text-th-label">Building on the zone you picked.</p>}
          {listed.length === 0 && <p className="text-th-label text-th-muted">Nothing of this kind here.</p>}
          <div className="grid grid-cols-3 gap-1">
            {listed.map((o) => (
              <Tile key={o.code} name={o.name} art={art(o.code, pid)} meta={`${money(o.cost)} · ${o.days}d${earns(o.code) > 0 ? ` · +${money(earns(o.code))}/yr` : ''}`} locked={o.ok ? undefined : o.reason}
                onClick={() => { setMsg(''); if (here !== undefined) start(build(o.code, pid, undefined, here)); else if (zoneChoices(o.code, pid).length) setCode(o.code); else start(build(o.code, pid)); }} />
            ))}
          </div>
        </div>
      )}
      {menu && code && (
        <div>
          <div className="flex items-center gap-1.5 text-th-row">
            <b className="min-w-0 flex-1 truncate">Where? {buildOptions(pid).find((o) => o.code === code)?.name}</b>
            <Button onClick={() => setCode(null)}>Back</Button>
          </div>
          <p className="text-th-label text-th-muted">Click a numbered zone on the map, or here. Hatched zones cannot take it.</p>
          <ul className="mt-1 divide-y divide-th-hair">
            {choices.map((c) => (
              <li key={c.zone.id}>
                <button onClick={() => place(c.zone.id)} className={`flex min-h-8 w-full items-baseline gap-2 text-left text-th-row ${c.reason ? 'text-th-muted' : 'hover:bg-th-header'}`}>
                  <b className="w-5 shrink-0 text-right tabular-nums">{c.zone.k + 1}</b>
                  <span className="min-w-0 flex-1 truncate">{c.zone.n ?? c.zone.t.toLowerCase().replace(/_/g, ' ')}{c.zone.g.length ? `, ${c.zone.g.join(', ')}` : ''}</span>
                  <span className={c.reason ? 'text-th-war' : 'text-th-good'}>{c.reason ?? 'free'}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!menu && port && (
        <div className="mt-1">
          <p className="text-th-row">River port {port.tier ? `tier ${port.tier}` : 'none'}</p>
          <p className="text-th-label text-th-muted">{port.says}</p>
          <div className="flex flex-wrap gap-1">
            {port.options.map((o) => (
              <Button key={o.tier} disabled={!o.ok} title={o.ok ? o.label : o.reason} onClick={() => report(buildRiverPort(pid, o.tier))}>{o.label} {money(o.cost)}</Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Where its people live, zone by zone, and whether it has room left. */
function People({ pid }: { pid: number }) {
  const g = growthOf(pid);
  if (!g.zones.length) return null;
  const count = (stage: string) => g.zones.filter((z) => z.stage === stage).length;
  const parts = (['city', 'town', 'village'] as const).map((s) => [count(s), s] as const).filter(([n]) => n > 0)
    .map(([n, s]) => `${n} ${n === 1 ? s : s === 'city' ? 'cities' : `${s}s`}`);
  return (
    <p className="mb-1 text-th-label text-th-muted">
      {parts.length ? `Settled: ${parts.join(', ')}.` : 'Thinly settled.'}
      {g.full && ` Full: growth spills into ${g.spillsTo.length || 'no'} neighbouring district${g.spillsTo.length === 1 ? '' : 's'}.`}
    </p>
  );
}
