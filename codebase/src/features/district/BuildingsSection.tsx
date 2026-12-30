/** Buildings in our district (P-043): what stands and its state, repairs, the
 *  build menu, and the river port (P-030). */
import { openPage } from '@/store/pages';
import { canTear } from '@/store/tearDown';
import { Cure } from '@/ui/Cure';
import { earnerOf } from '@/store/zoneHold';
import { amountOf } from '@/lib/amount';
import { earningsOf, type Earning } from '@/store/earnings';
import { Paused } from '@/features/money/Money';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Shot, shotOfBuilding, shotOfNamed } from '@/features/living/Shot';
import { Button, Meter } from '@/ui/kit';
import { DevGlyph } from '@/features/paper/paper';
import { assetByCode } from '@/features/units3d/catalog';
import { useWorldStore } from '@/store/worldStore';
import { MORE } from '@/features/units3d/more';
import { CIVIC } from '@/features/units3d/civic';
import { BunkerWords, Raise } from './Raise';
import { MendHere } from './Broken';
import { useBuildingStore, developmentsAt, stateWord, growthOf, type DevelopmentView } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useRiverPorts, riverPortView, buildRiverPort } from '@/store/riverPorts';
import { useSimStore } from '@/store/simStore';
import { portView } from '@/store/tradeViews';
import { money } from '@/lib/format';
import { BUILD_RULES_OF, BUILDING_BY_CODE } from '@/config/buildings';
import { PlantCard, SiloCard, StationCard } from './PlantCard';
import { STATION } from '@/store/atom';
import { ENRICH, WARHEAD_PLANT } from '@/config/nuclear';
import { SILO } from '@/config/armsDictionary';
import { controllerOf } from '@/store/unitStore';

const NAMES = new Map([...MORE, ...CIVIC].map((a) => [a.code, a.name]));
/** The same cut-paper drawing the map shows, small. */
export const art = (code: string, _pid: number) => {
  const name = code === 'SOC-04' ? 'City district' : NAMES.get(code) ?? assetByCode.get(code)?.name.replace(/ \(.*\)$/, '') ?? BUILDING_BY_CODE.get(code)?.name;
  return name ? <DevGlyph name={name} size={72} /> : undefined;
};

/** What one building brings and what can be done with it: raised, set to other work, aimed. */
export function Works({ d, pid, onSay }: { d: DevelopmentView; pid: number; onSay: (s: string) => void }) {
  const mine = controllerOf(pid) === (playerActor() ?? ''), runs = !!d.code && earnerOf(pid, d.zone ?? undefined) === (playerActor() ?? '');
  return (
    <>
      {runs && <PlantCard id={d.id} />}
      {d.code && <EarnBox code={d.code} pid={pid} zone={d.zone ?? undefined} says={d.says} />}
      {mine && <><BunkerWords d={d} /><Raise d={d} place={useWorldStore.getState().provinces.get(pid)?.name ?? ''} onSay={onSay} /></>}
      {[STATION, ENRICH.code, WARHEAD_PLANT].includes(d.code ?? '') && mine && d.state === 'intact' && <StationCard />}
      {mine && canTear(d.id) && <Button className="mt-2 w-full" data-noorder data-testid="tear" onClick={() => openPage({ kind: 'tear', id: d.id })}>Tear it down</Button>}
      {d.code === SILO.code && mine && <SiloCard site={d.id} />}
    </>
  );
}

/** What stands in the province: its state, its earnings, what can be raised or repaired. Building something new is done on the table (features/hud/BuildRow). */
export function BuildingsSection({ pid, onBuild }: { pid: number; onBuild?: () => void }) {
  useBuildingStore((s) => s.sites);
  useBuildingStore((s) => s.hurt);
  useRiverPorts((s) => s.built);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState(''), [openDev, setOpenDev] = useState<string | null>(null);
  const report = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible');
  // slot developments are listed above; here they only matter when damaged
  const standing = developmentsAt(pid).filter((d) => d.code !== null || d.state !== 'intact');
  const port = riverPortView(pid), open = standing.find((d) => d.id === openDev);

  return (
    <div>
      {<People pid={pid} />}
      {portView(pid)?.coastal && <p className="mb-1 text-th-label text-th-muted">{portView(pid)!.says}</p>}
      {msg && <div className="flex flex-wrap items-center gap-2"><p role="status" className="text-th-label text-th-war">{msg}</p><Cure why={msg} at={{ pid }} onSaid={setMsg} /></div>}
      <MendHere pid={pid} />
      <div className="tiles">
        {onBuild && <button data-noorder data-plain type="button" className="paper sheet-press unit tile-add" data-testid="build-new" onClick={onBuild}><b aria-hidden>+</b><span>Build something new</span></button>}
        {standing.map((d) => (
          <button key={d.id} data-noorder data-plain type="button" className="paper sheet-press unit" title={d.code ? 'What it earns each turn' : d.says} aria-expanded={openDev === d.id} onClick={() => d.code && setOpenDev(openDev === d.id ? null : d.id)}>
            <Shot src={d.code ? shotOfBuilding(d.code) : shotOfNamed(d.kind)} className="unit-shot" /><b>{d.kind}</b>
            {d.state === 'building' ? <Meter value={d.progress} /> : <span className={d.state === 'pillaged' ? 'text-th-war' : ''}>{d.state === 'intact' ? (d.level ? `Level ${d.level}` : 'At work') : `${stateWord(d)}${d.daysLeft !== undefined ? `, ${turnWord(d.daysLeft)}` : ''}`}</span>}
          </button>
        ))}
      </div>
      {open && <section className="place-open" data-testid="open-building"><h2>{open.kind}</h2>{open.state !== 'repairing' && <Paused id={open.id} />}<Works d={open} pid={pid} onSay={setMsg} /></section>}
      {port && (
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
  return `${e.value > 0 ? '+' : ''}${Math.abs(e.value) < 1 ? Math.round(e.value * 100) / 100 : Math.round(e.value * 10) / 10}`;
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
      {Math.abs(e.worth) >= 1000 && <p className="flex justify-between"><span>The goods are worth</span><b>{e.worth >= 0 ? '+' : '-'}{money(Math.abs(e.worth))} a turn</b></p>}
      {e.lines.length > 0 && <p className="text-th-muted">It starts small when it opens and pays in full {turnWord(BUILD_RULES_OF.rampDays)} later.</p>}
    </div>
  );
}
