/** Buildings in our district (P-043): what stands and its state, repairs, the
 *  build menu, and the river port (P-030). */
import { amountGoods, amountOf } from '@/lib/amount';
import { resourceById } from '@/config/resources';
import { zonesOf } from '@/sim/zones';
import { depositsOf, depositOn, worksFor } from '@/store/deposits';
import { earningsOf, type Earning } from '@/store/earnings';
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
import { BunkerWords, Raise } from './Raise';
import { useBuildingStore, developmentsAt, buildOptions, build, repair, zoneChoices, growthOf, revenueOf } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { realDays, slowWhy } from '@/sim/stockChannel';
import { useRiverPorts, riverPortView, buildRiverPort } from '@/store/riverPorts';
import { useSimStore } from '@/store/simStore';
import { portView } from '@/store/tradeViews';
import { money } from '@/lib/format';
import { BUILD_RULES_OF, BUILDING_BY_CODE, BUILDING_BY_NAME } from '@/config/buildings';
import { BasesBlock, baseChoices, useBasePick } from './BasesBlock';
import { PlantCard, SiloCard, StationCard } from './PlantCard';
import { STATION } from '@/store/atom';
import { SILO } from '@/config/armsDictionary';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useBuildAsk } from '@/store/buildAsk';
import { mapControl } from '@/map/mapControl';

const NAMES = new Map([...MORE, ...CIVIC].map((a) => [a.code, a.name]));
/** The same cut-paper drawing the map shows, small. */
export const art = (code: string, _pid: number) => {
  const name = code === 'SOC-04' ? 'City district' : NAMES.get(code) ?? assetByCode.get(code)?.name.replace(/ \(.*\)$/, '') ?? BUILDING_BY_CODE.get(code)?.name;
  return name ? <DevGlyph name={name} size={72} /> : undefined;
};

/** The build list in a few tabs rather than one per group. */
const TABS: Record<string, string[]> = {
  Resources: ['Resources', 'Power'],
  Industry: ['Industry'],
  Military: ['Military'],
  People: ['Society', 'Settlement', 'Public life'],
  State: ['State', 'Transport', 'Future'],
};

/** `menu`: the build picker is open (the card's Build button). */
export function BuildingsSection({ pid, menu, at, onDone }: { pid: number; menu: boolean; at?: number; onDone?: () => void }) {
  useBuildingStore((s) => s.sites);
  useBasePick((s) => s.kind);
  useBuildingStore((s) => s.hurt);
  useRiverPorts((s) => s.built);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState<string | null>(null);
  // picked in the search box before the place was (store/buildAsk)
  useEffect(() => { const a = useBuildAsk.getState(); if (!menu || a.pid !== pid) return; setCode(a.code || null); setMsg(a.why); useBuildAsk.setState({ pid: null, code: null, why: '' }); }, [menu, pid]);
  const [openDev, setOpenDev] = useState<string | null>(null);
  useEffect(() => () => useBasePick.setState({ kind: null }), []);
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
    // a base being placed lights the zones the same way a building does
    const bk = useBasePick.getState().kind;
    if (bk && !code) {
      const opts = baseChoices(bk, pid);
      useZoneOutline.setState({ pid, reasons: Object.fromEntries(opts.map((c) => [c.zone.id, c.reason])), pick: (zone: number) => {
        const why = opts.find((c) => c.zone.id === zone)?.reason;
        if (why) return setMsg(why);
        const r = useUnitStore.getState().buildBase(pid, bk, zone);
        report(r);
        if (r.ok) { useBasePick.setState({ kind: null }); onDone?.(); }
      } });
      return () => useZoneOutline.setState({ pid: null, reasons: undefined, pick: undefined });
    }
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
  // a click on a zone that holds a raw resource, with the build menu open and nothing chosen yet, starts that resource's works right there
  useEffect(() => {
    if (!menu || code || at === undefined) return;
    const d = depositOn(pid, at);
    const works = d ? worksFor(d.res) : undefined;
    const def = works ? BUILDING_BY_NAME.get(works) : undefined;
    if (!def) return;
    const taken = (useBuildingStore.getState().sites[pid] ?? []).some((s) => s.zone === at);
    if (taken) return;
    const r = build(def.code, pid, undefined, at);
    report(r);
    if (r.ok) onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, menu]);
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
  /** What it would give each turn, a line for each. */
  const gain = (c: string) => { const e = earningsOf(c, pid, here); return [...(e.net > 0 ? [`+${money(e.net)} a turn`] : []), ...e.stock.map((s) => `+${amountGoods(s.id, s.perTurn)} a turn`)]; };
  const kind = group || 'Earners';
  const deposits = useWorldStore.getState().provinces.get(pid)?.data.resources ?? {};
  const found = Object.keys(deposits).filter((r) => deposits[r as keyof typeof deposits]! > 0);
  // a resource building shows only where its deposit is
  const shown = options.filter((o) => { const d = BUILDING_BY_CODE.get(o.code)!; return d.group !== 'Resources' || d.needs!.some((r) => found.includes(r)); });
  const mine = controllerOf(pid) === nation;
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
          <div className="flex items-center gap-2 text-th-row">
            <button className="min-w-0 flex-1 truncate text-left hover:underline" title={d.code ? 'What it earns each turn' : d.says} aria-expanded={openDev === d.id} onClick={() => d.code && setOpenDev(openDev === d.id ? null : d.id)}>{d.kind}{d.code ? <span className="text-th-muted">{openDev === d.id ? ' ▾' : ' ▸'}</span> : null}</button>
            {d.state !== 'intact' && <Chip tone={d.state === 'pillaged' ? 'war' : 'info'}>{d.gone && d.state === 'pillaged' ? 'destroyed' : d.state}{d.daysLeft !== undefined ? `, ${turnWord(realDays(playerActor() ?? '', d.daysLeft))}` : ''}</Chip>}
            {d.state === 'pillaged' && (
              <Button title={d.repairDays === undefined ? undefined : turnWord(d.repairDays)} onClick={() => report(repair(d.id))}>{d.gone ? 'Build it again' : 'Repair'} {money(d.repairCost ?? 0)}</Button>
            )}
          </div>
          {(d.state === 'building' || d.state === 'repairing') && <Meter value={d.progress} />}
          {openDev === d.id && d.code && <EarnBox code={d.code} pid={pid} zone={d.zone ?? undefined} says={d.says} />}
          {openDev === d.id && mine && <><BunkerWords d={d} /><Raise d={d} place={useWorldStore.getState().provinces.get(pid)?.name ?? ''} onSay={setMsg} /></>}
          {openDev === d.id && d.code && mine && <PlantCard id={d.id} />}
          {openDev === d.id && d.code === STATION && mine && d.state === 'intact' && <StationCard />}
          {openDev === d.id && d.code === SILO.code && mine && <SiloCard site={d.id} />}
        </div>
      ))}
      {menu && !code && (
        <div className="mb-2">
          <div className="mb-1 grid grid-cols-3 gap-1" role="tablist" aria-label="Kind of building" data-testid="build-kinds">
            {['Earners', ...Object.keys(TABS)].map((g) => (
              <button key={g} role="tab" aria-selected={kind === g} onClick={() => setGroup(g)}
                className={`min-h-8 overflow-hidden border border-th-hair text-th-row font-semibold ${kind === g ? 'bg-th-action text-th-onAction' : 'bg-th-panel hover:bg-th-header'}`}>{g}</button>
            ))}
          </div>
          {kind === 'Military' && <BasesBlock pid={pid} at={at} />}
          {kind === 'Resources' && (found.length ? (
            <ul className="mb-1 text-th-label">
              {found.map((r) => {
                const on = depositsOf(pid).filter((d) => d.res === r).map((d) => zonesOf(pid).findIndex((z) => z.id === d.zone) + 1);
                return (
                  <li key={r} className="flex items-center gap-2">
                    <RawIcon res={r} size={16} /> <b>{resourceById.get(r)?.name ?? r}</b>
                    <span className="text-th-muted">{on.length ? `zone ${on.join(', ')}` : ''}{worksFor(r) ? '' : ' (no works)'}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mb-1 text-th-label">No raw resources in this province.</p>)}
          {here !== undefined && <p className="mb-1 text-th-label">On the zone you picked.</p>}
          {listed.length === 0 && <p className="text-th-label text-th-muted">Nothing of this kind here.</p>}
          {slowWhy(playerActor() ?? '') && <p className="mb-2 text-th-label text-th-war">{slowWhy(playerActor() ?? '')}</p>}
          <div className="grid grid-cols-2 gap-2">
            {listed.map((o) => (
              <Tile key={o.code} name={o.name} art={art(o.code, pid)} meta={<><span className="block">{money(o.cost)}, {turnWord(realDays(playerActor() ?? '', o.days))}</span>{gain(o.code).map((g) => <span key={g} className="block font-semibold">{g}</span>)}</>} locked={o.ok ? undefined : o.reason}
                onClick={() => { setMsg(''); if (here !== undefined) start(build(o.code, pid, undefined, here)); else if (zoneChoices(o.code, pid).length) setCode(o.code); else start(build(o.code, pid)); }} />
            ))}
          </div>
        </div>
      )}
      {menu && code && (
        <div>
          <div className="flex items-center gap-2 text-th-row">
            <b className="min-w-0 flex-1 truncate">Where? {buildOptions(pid).find((o) => o.code === code)?.name}</b>
            <Button onClick={() => setCode(null)}>Back</Button>
          </div>
          <p className="text-th-label text-th-muted">Click a zone.</p>
          <ul className="mt-1 divide-y divide-th-hair">
            {choices.map((c) => (
              <li key={c.zone.id}>
                <button data-order={`Build ${buildOptions(pid).find((o) => o.code === code)?.name.toLowerCase() ?? ''}`} onClick={() => place(c.zone.id)} className={`flex min-h-8 w-full items-baseline gap-2 text-left text-th-row ${c.reason ? 'text-th-muted' : 'hover:bg-th-header'}`}>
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
          <p className="text-th-row">{['No river port', 'River landing', 'River port', 'Great river port'][port.tier]}</p>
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
      {g.full && ` Full: growth spills into ${g.spillsTo.length || 'no'} neighbouring province${g.spillsTo.length === 1 ? '' : 's'}.`}
    </p>
  );
}

const fmt = (e: Earning): string => {
  if (e.kind === 'money') return `${e.value < 0 ? '-' : '+'}${money(Math.abs(e.value))}`;
  if (e.kind === 'stock') return `${e.value < 0 ? '-' : '+'}${e.res ? amountOf(e.res, Math.abs(e.value)) : `${Math.abs(Math.round(e.value * 10) / 10)} ${e.unit}`}`;
  return `${e.value > 0 ? '+' : ''}${Math.round(e.value * 10) / 10}`;
};

/** A development's earnings a turn: money, raw resources, and what it does for the people. */
function EarnBox({ code, pid, zone, says }: { code: string; pid: number; zone?: number; says: string }) {
  const e = earningsOf(code, pid, zone);
  return (
    <div className="mt-1 border-th border-th-hair bg-th-header p-2 text-th-label" data-testid="earnings">
      <p className="text-th-muted">{says}</p>
      <ul className="mt-1">
        {e.lines.map((l) => (
          <li key={l.label} className="flex justify-between gap-2"><span>{l.label}</span><b className={l.kind === 'money' && l.value < 0 ? 'text-th-war' : ''}>{fmt(l)}{l.kind === 'money' && !/year/.test(l.label) ? '/turn' : l.kind === 'stock' ? '/turn' : ''}</b></li>
        ))}
        {e.lines.length === 0 && <li className="text-th-muted">Nothing it earns by itself.</li>}
      </ul>
      {e.lines.length > 0 && <p className="mt-1 flex justify-between border-t border-th-hair pt-1"><span>To the treasury</span><b>{e.net >= 0 ? '+' : '-'}{money(Math.abs(e.net))} a turn</b></p>}
      {e.lines.length > 0 && <p className="text-th-muted">It starts small when it opens and pays in full {turnWord(BUILD_RULES_OF.rampDays)} later.</p>}
    </div>
  );
}
