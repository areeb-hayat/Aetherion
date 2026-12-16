/** Buildings in our district (P-043): what stands and its state, repairs, the
 *  build menu, and the river port (P-030). */
import { useEffect, useState } from 'react';
import { useZoneOutline } from '@/features/units3d/WorksLayer';
import { Button, Chip, Meter } from '@/ui/kit';
import { useBuildingStore, developmentsAt, buildOptions, build, repair, zoneChoices, growthOf } from '@/store/buildings';
import { useRiverPorts, riverPortView, buildRiverPort } from '@/store/riverPorts';
import { useSimStore } from '@/store/simStore';
import { portView } from '@/store/tradeViews';
import { money } from '@/lib/format';
import { TERRAIN_NAMES } from '@/config/terrain';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { TECHS } from '@/config/research';

/** The store names a technology by its id; the player reads its name. */
const plain = (why?: string) => why?.replace(/Needs research: (\w+)/, (all, id) => { const t = TECHS.find((x) => x.id === id); return t ? `Needs research: ${t.name}` : all; });

export function BuildingsSection({ pid }: { pid: number }) {
  useBuildingStore((s) => s.sites);
  useBuildingStore((s) => s.hurt);
  useRiverPorts((s) => s.built);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const choices = menu && code ? zoneChoices(code, pid) : [];
  const place = (zone: number) => {
    const why = choices.find((c) => c.zone.id === zone)?.reason;
    if (why) return setMsg(why);
    const r = build(code!, pid, undefined, zone);
    report(r);
    if (r.ok) setCode(null);
  };
  // the zone edges show on the map only while we are choosing what to build
  useEffect(() => {
    if (!menu) return;
    useZoneOutline.setState({ pid, reasons: code ? Object.fromEntries(choices.map((c) => [c.zone.id, c.reason])) : undefined, pick: code ? place : undefined });
    return () => useZoneOutline.setState({ pid: null, reasons: undefined, pick: undefined });
  });
  const report = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : plain(r.reason) ?? 'Not possible');
  // forty-odd buildings: one group at a time, and by default only what can be built here
  const [group, setGroup] = useState('');
  const [all, setAll] = useState(false);
  const options = menu && !code ? buildOptions(pid) : [];
  const groupOf = (c: string) => BUILDING_BY_CODE.get(c)!.group as string;
  const groups = [...new Set(options.map((o) => groupOf(o.code)))];
  const listed = options.filter((o) => (all || o.ok) && (!group || groupOf(o.code) === group));
  // slot developments are listed above; here they only matter when damaged
  const standing = developmentsAt(pid).filter((d) => d.code !== null || d.state !== 'intact');
  const port = riverPortView(pid);

  return (
    <div className="mt-3 border-t border-th-hair pt-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-sans text-[10px] uppercase tracking-wide text-th-muted">Buildings</span>
        <Button aria-expanded={menu} onClick={() => setMenu((v) => !v)}>{menu ? 'Close' : 'Build'}</Button>
      </div>
      <People pid={pid} />
      {portView(pid)?.coastal && <p className="mb-1 text-th-label text-th-muted">{portView(pid)!.says}</p>}
      {msg && <p role="status" className="text-th-label text-th-war">{msg}</p>}
      {standing.map((d) => (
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
        <div className="mb-1">
          <div className="flex flex-wrap gap-1">
            {['', ...groups].map((g) => <Button key={g || 'all'} kind={group === g ? 'primary' : 'secondary'} aria-pressed={group === g} onClick={() => setGroup(g)}>{g || 'All groups'}</Button>)}
          </div>
          <label className="mt-1 flex items-center gap-1 text-th-label text-th-muted">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show what we cannot build yet ({options.filter((o) => !o.ok).length})
          </label>
        </div>
      )}
      {menu && !code && listed.length === 0 && <p className="text-th-label text-th-muted">Nothing here can be built right now.</p>}
      {listed.map((o) => (
        <div key={o.code} className="border-b border-th-hair py-1 last:border-b-0">
          <div className="flex items-center gap-1.5 text-th-row">
            <span className="min-w-0 flex-1 truncate">{o.name}</span>
            <Button disabled={!o.ok} title={`${o.days} days`} onClick={() => { setMsg(''); if (zoneChoices(o.code, pid).length) setCode(o.code); else report(build(o.code, pid)); }}>{money(o.cost)}</Button>
          </div>
          <p className="text-th-label text-th-muted">{o.ok ? o.says : plain(o.reason)}</p>
        </div>
      ))}
      {menu && code && (
        <div>
          <div className="flex items-center gap-1.5 text-th-row">
            <b className="min-w-0 flex-1 truncate">Where? {buildOptions(pid).find((o) => o.code === code)?.name}</b>
            <Button onClick={() => setCode(null)}>Back</Button>
          </div>
          <p className="text-th-label text-th-muted">Pick a numbered zone here or on the map.</p>
          {choices.map((c, i) => (
            <div key={c.zone.id} className="flex items-center gap-1.5 border-b border-th-hair py-1 text-th-row last:border-b-0">
              <span className="min-w-0 flex-1">{i + 1}. {TERRAIN_NAMES[c.zone.t]?.toLowerCase()}{c.zone.g.includes('coast') ? ', coast' : ''}{c.zone.g.includes('river') ? ', river' : ''}
                {c.reason && <span className="block text-th-label text-th-muted">{c.reason}</span>}
              </span>
              <Button disabled={!!c.reason} onClick={() => place(c.zone.id)}>Build</Button>
            </div>
          ))}
        </div>
      )}
      {port && (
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
