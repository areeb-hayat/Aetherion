/** Buildings in our district (P-043): what stands and its state, repairs, the
 *  build menu, and the river port (P-030). */
import { resourceById } from '@/config/resources';
import { zonesOf } from '@/sim/zones';
import { depositsOf, worksFor } from '@/store/deposits';
import { RawIcon } from '@/features/paper/RawIcon';
import { turnWord } from '@/lib/turnText';
import { useEffect, useState } from 'react';
import { useZoneOutline } from '@/features/units3d/WorksLayer';
import { Button, Chip, Meter, Tile } from '@/ui/kit';
import { DevGlyph } from '@/features/paper/paper';
import { assetByCode } from '@/features/units3d/catalog';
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
import { BasesBlock } from './BasesBlock';
import { mapControl } from '@/map/mapControl';

const NAMES = new Map([...MORE, ...CIVIC].map((a) => [a.code, a.name]));
/** The same cut-paper drawing the map shows, small. */
export const art = (code: string, _pid: number) => {
  const name = code === 'SOC-04' ? 'City district' : NAMES.get(code) ?? assetByCode.get(code)?.name.replace(/ \(.*\)$/, '') ?? BUILDING_BY_CODE.get(code)?.name;
  return name ? <DevGlyph name={name} size={72} /> : undefined;
};

/** The build list in five tabs rather than one per group. */
const TABS: Record<string, string[]> = {
  Resources: ['Resources', 'Power'],
  Military: ['Military'],
  People: ['Society', 'Settlement', 'Public life'],
  State: ['State', 'Transport', 'Future'],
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
  // building here: come close enough that the zones and what lies on them can be read
  useEffect(() => {
    if (!menu) return;
    const c = useWorldStore.getState().provinces.get(pid)?.centroid;
    if (c && mapControl.altitude() > 0.07) mapControl.focus(c[0], c[1], 'close');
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
  // "Economy" is the earners: what adds to output or trade, best return first
  const nation = playerActor() ?? '';
  const earns = (c: string) => revenueOf(c, pid, nation).revenue;
  const kind = group || 'Earners';
  const deposits = useWorldStore.getState().provinces.get(pid)?.data.resources ?? {};
  const found = Object.keys(deposits).filter((r) => deposits[r as keyof typeof deposits]! > 0);
  // a resource building shows only where its deposit is
  const shown = options.filter((o) => { const d = BUILDING_BY_CODE.get(o.code)!; return d.group !== 'Resources' || d.needs!.some((r) => found.includes(r)); });
  const listed = kind === 'Earners'
    ? shown.filter((o) => earns(o.code) > 0).sort((x, y) => Number(y.ok) - Number(x.ok) || earns(y.code) / Math.max(1, y.cost) - earns(x.code) / Math.max(1, x.cost))
    : shown.filter((o) => TABS[kind].includes(groupOf(o.code))).sort((x, y) => Number(y.group === 'Resources') - Number(x.group === 'Resources') || Number(y.ok) - Number(x.ok));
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
            {d.state !== 'intact' && <Chip tone={d.state === 'pillaged' ? 'war' : 'info'}>{d.state}{d.daysLeft !== undefined ? `, ${turnWord(d.daysLeft)}` : ''}</Chip>}
            {d.state === 'pillaged' && (
              <Button title={d.repairDays === undefined ? undefined : turnWord(d.repairDays)} onClick={() => report(repair(d.id))}>Repair {money(d.repairCost ?? 0)}</Button>
            )}
          </div>
          {(d.state === 'building' || d.state === 'repairing') && <Meter value={d.progress} />}
        </div>
      ))}
      {menu && !code && (
        <div className="mb-2">
          <div className="mb-1 grid grid-cols-5 gap-0.5" role="tablist" aria-label="Kind of building" data-testid="build-kinds">
            {['Earners', ...Object.keys(TABS)].map((g) => (
              <button key={g} role="tab" aria-selected={kind === g} onClick={() => setGroup(g)}
                className={`min-h-8 overflow-hidden border-th border-th-ink text-th-micro font-semibold ${kind === g ? 'bg-th-action text-th-onAction' : 'bg-th-panel hover:bg-th-header'}`}>{g}</button>
            ))}
          </div>
          {kind === 'Military' && <BasesBlock pid={pid} />}
          {kind === 'Resources' && (found.length ? (
            <ul className="mb-1 text-th-label">
              {found.map((r) => {
                const on = depositsOf(pid).filter((d) => d.res === r).map((d) => zonesOf(pid).findIndex((z) => z.id === d.zone) + 1);
                return (
                  <li key={r} className="flex items-center gap-1.5">
                    <RawIcon res={r} size={16} /> <b>{resourceById.get(r)?.name ?? r}</b>
                    <span className="text-th-muted">{on.length ? `zone ${on.join(', ')}` : ''}{worksFor(r) ? '' : ' (no works)'}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mb-1 text-th-label">No raw resources in this province.</p>)}
          {here !== undefined && <p className="mb-1 text-th-label">On the zone you picked.</p>}
          {listed.length === 0 && <p className="text-th-label text-th-muted">Nothing of this kind here.</p>}
          <div className="grid grid-cols-3 gap-1">
            {listed.map((o) => (
              <Tile key={o.code} name={o.name} art={art(o.code, pid)} meta={`${money(o.cost)} · ${turnWord(o.days)}${earns(o.code) > 0 ? ` · +${money(earns(o.code) / 52)}/turn` : ''}`} locked={o.ok ? undefined : o.reason}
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
          <p className="text-th-label text-th-muted">Click a zone.</p>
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
