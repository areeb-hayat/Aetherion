/** Abroad: who fears whom, money and bases in other countries, trade, refugees. */
import { countriesFor } from '@/store/orgStore';
import { useState } from 'react';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { Button, Chip, Meter, Row, Slider } from '@/ui/kit';
import { Country } from '@/ui/Country';
import { Painted } from '@/ui/icons/Painted';
import { fearView, fearOfList, whoFears } from '@/store/fear';
import {
  useOverseasStore, investOptions, invest, divest, investmentsOf, basesOf, basesIn,
} from '@/store/overseas';
import { baseOptions, baseTitle, billPerTurn, closeBase, quitCost, renewal, renewLease, requestBase, tellToLeave, turnsTo } from '@/store/leases';
import { sitesFor } from '@/store/leaseTerms';
import { dependence, economyView, tradeRoutes } from '@/store/tradeViews';
import { letSmuggle, smuggleView } from '@/store/tradeActs';
import { refugeesOf } from '@/store/refugees';
import { useWorldStore } from '@/store/worldStore';
import { money, compact, pct } from '@/lib/format';
import { investmentsIn } from '@/store/overseas';
import { portsShut } from '@/store/tradeViews';
import { Section, Empty, useDay } from './common';

/** Where to begin: a country that would have us, of those near enough to matter; else the one we look at most. */
function bestHost(me: string, feared: string[]): string {
  const all = countriesFor(me).map((c) => ({ id: c.id, like: useDiplomacyStore.getState().opinionOf(c.id, me) })).sort((a, b) => b.like - a.like).slice(0, 12);
  return all.find((c) => baseOptions(c.id).some((o) => o.ok))?.id ?? all[0]?.id ?? feared[0] ?? '';
}

/** One country and one thing it supplies, or takes: how much hangs on it. */
function Lean({ x, bad }: { x: { partner: string; name: string; what: string; share: number; says: string }; bad?: boolean }) {
  return <div title={x.says} className="flex min-h-8 items-center gap-2 border-b border-th-hair text-th-row last:border-b-0"><Country id={x.partner} className="flex-1" /><span className="max-w-32 truncate text-th-label text-th-muted">{x.what}</span><span className="w-28 shrink-0"><Meter value={x.share} tone={bad ? 'war' : 'good'} /></span></div>;
}

export function AbroadTab({ nation }: { nation: string }) {
  useDay();
  useOverseasStore((s) => s.stakes);
  useOverseasStore((s) => s.bases);
  const nations = useWorldStore((s) => s.nations);
  const feared = fearOfList(nation);
  const [host, setHost] = useState(() => bestHost(nation, feared.map((f) => f.nation)));
  const [share, setShare] = useState(0);
  const [note, setNote] = useState('');
  const [where, setWhere] = useState<number | undefined>(undefined);
  const options = host ? baseOptions(host, where) : [];
  const name = (id: string) => nations.get(id)?.name ?? id;
  const report = (r: { ok: boolean; reason?: string }, done: string) => setNote(r.ok ? done : r.reason ?? '');

  const stake = host ? investOptions(host) : null;
  const amount = stake ? stake.min + (stake.max - stake.min) * share : 0;
  const stakes = investmentsOf(nation);
  const ours = basesOf(nation);
  const theirs = basesIn(nation);
  const eco = economyView(nation), lean = dependence(nation), smuggle = smuggleView(nation);
  const routes = tradeRoutes(nation).slice(0, 8);
  const people = refugeesOf(nation);
  const fear = host ? fearView(nation, host) : null;

  return (
    <>
      <Section title="Invest or station forces">
        <select value={host} onChange={(e) => { setHost(e.target.value); setWhere(undefined); setNote(''); }} aria-label="Country" className="rounded-th border border-th-hair bg-th-panel px-2 py-1 text-th-row text-th-ink">
          {countriesFor(nation).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
        </select>
        {note && <p role="status" className="text-th-row font-semibold">{note}</p>}
        {fear && <p className="text-th-label">How we see them: {fear.band}. {fear.drivers.slice(0, 2).map((d) => d.label).join(', ')}</p>}
        {stake && (
          <div className="border-b border-th-hair py-3">
            <p className="text-th-row font-semibold">Invest: returns {stake.yieldPct.toFixed(1)}% a year, {stake.risk} risk</p>
            {stake.risks.map((r) => <p key={r} className="text-th-label text-th-muted">{r}</p>)}
            {stake.ok ? (
              <>
                <Slider value={share} onChange={setShare} label="Amount" show={() => money(amount)} />
                <Button onClick={() => report(invest(host, amount), `Invested ${money(amount)} in ${stake.name}`)}>Invest</Button>
              </>
            ) : <p className="text-th-label">{stake.reason}</p>}
          </div>
        )}
        {host && (
          <div className="border-b border-th-hair py-3" data-testid="lease-options">
            <p className="text-th-row font-semibold">Lease land for a base</p>
            <p className="text-th-label text-th-muted">We pay to build it, then rent and running costs every turn. Other terms: Trade, Deals.</p>
            <select value={where ?? ''} onChange={(e) => setWhere(e.target.value ? Number(e.target.value) : undefined)} aria-label="Where" className="my-2 block min-h-9 w-full min-w-0 rounded-th border border-th-hair bg-th-panel px-2 py-1 text-th-row text-th-ink">
              <option value="">Wherever suits it best</option>
              {[...new Map((['AIR', 'NAVAL', 'GARRISON'] as const).flatMap((k) => sitesFor(host, k)).map((s) => [s.province, s.name])).entries()].map(([pid, n]) => <option key={pid} value={pid}>{n}</option>)}
            </select>
            {options.length > 0 && options.every((b) => !b.ok) && <p className="text-th-row text-th-war">{options[0].reason}</p>}
            {options.some((b) => b.ok) && options.map((b) => (
              <Row key={`${b.kind}${b.tier}`} name={<span title={b.says}>{b.label}{b.place ? ` in ${b.place}` : ''}</span>} value={`${money(b.cost)}, then ${money((b.rent + b.upkeep) * 7 / 360)} a turn${b.rent ? '' : ' and rent'}`}>
                <Button disabled={!b.ok} title={b.reason ?? `${b.says}, for ${b.turns} turns`} onClick={() => report(requestBase(host, b.kind, b.tier, where), `${b.label} agreed in ${name(host)}`)}>Lease</Button>
              </Row>
            ))}
          </div>
        )}
      </Section>

      <Section title="What we hold abroad">
        {stakes.length + ours.length === 0 && <Empty>No investments or bases.</Empty>}
        {stakes.map((s) => (
          <Row key={s.id} name={<Country id={s.host}>{s.hostName}: {money(s.amount)}</Country>} chip={s.frozen ? <Chip tone="war">frozen</Chip> : undefined} value={`${money(s.annualReturn)} a year`}>
            <Button onClick={() => report(divest(s.id), 'Sold')}>Sell</Button>
          </Row>
        ))}
        {ours.map((b) => {
          const r = b.until === undefined ? null : renewal(b.id), quit = quitCost(b);
          return (
            <Row key={b.id} name={<Country id={b.host}>{baseTitle(b).replace(/^./, (c) => c.toUpperCase())}, {b.hostName}</Country>}
              chip={b.leaveBy !== undefined ? <Chip tone="war">{b.defied ? 'unwanted' : `leave in ${turnsTo(b.leaveBy)}`}</Chip> : b.until !== undefined ? <Chip tone={turnsTo(b.until) <= 4 ? 'war' : 'neutral'}>{turnsTo(b.until)} turns left</Chip> : undefined}
              value={`${money(billPerTurn(b))} a turn`}>
              {r && <Button disabled={!r.ok} title={r.ok ? `${r.turns} more turns at ${money(r.rent)} a year` : r.reason} onClick={() => report(renewLease(b.id), `Renewed for ${r.turns} turns`)}>Renew</Button>}
              <Button title={quit > 0 ? `Leaving early costs ${money(quit)}` : 'The ground goes back to them'} onClick={() => report(closeBase(b.id), 'The base is closed, and what stood there is leaving')}>Close</Button>
            </Row>
          );
        })}
        {investmentsIn(nation).length > 0 && <p className="text-th-label font-semibold">Foreign money here</p>}
        {investmentsIn(nation).map((s) => <Row key={s.id} name={<Country id={s.investor} />} value={money(s.amount)} />)}
        {theirs.map((b) => (
          <Row key={b.id} name={<Country id={b.owner}>{b.ownerName} here: {baseTitle(b)}</Country>} chip={b.leaveBy !== undefined ? <Chip>leaves in {turnsTo(b.leaveBy)}</Chip> : undefined}>
            <Button disabled={b.leaveBy !== undefined} title="They will hold it against us" onClick={() => report(tellToLeave(b.id), `${b.ownerName} has been told to go`)}>Tell them to leave</Button>
          </Row>
        ))}
      </Section>

      <Section title="Who fears whom">
        {([['We fear', feared], ['They fear us', whoFears(nation)]] as const).map(([title, list]) => list.length > 0 && (
          <div key={title}>
            <p className="flex items-center gap-2 pt-1 text-th-label font-semibold"><Painted name={title === 'We fear' ? 'fear' : 'showForce'} size={20} />{title}</p>
            {list.slice(0, 5).map((f) => <div key={f.nation} title={`${f.band}, ${Math.round(f.value)} of 100`} className="flex min-h-8 items-center gap-2 border-b border-th-hair text-th-row last:border-b-0"><Country id={f.nation} className="flex-1" /><span className="text-th-label text-th-muted">{f.band}</span><span className="w-32 shrink-0"><Meter value={f.value / 100} tone={title === 'We fear' ? 'war' : 'good'} /></span></div>)}
          </div>
        ))}
      </Section>

      <Section title={`Trade: ${money(eco.exports)} out, ${money(eco.imports)} in`}>
        {eco.drivers.map((d) => <p key={d} className="text-th-label">{d}</p>)}
        {portsShut(nation).map((p) => <p key={p.pid} className="text-th-label"><Chip tone="war">{p.why}</Chip> Port of {p.name}</p>)}
        {routes.map((r) => (
          <Row key={r.partner} name={<span title={r.why.join(' ')}><Country id={r.partner}>{r.name} by {r.mode}</Country></span>} chip={<Chip tone={r.status === 'open' ? 'good' : r.status === 'tariffed' ? 'neutral' : 'war'}>{r.status}</Chip>} value={pct(r.share)} />
        ))}
        {lean.weNeed.length > 0 && <p className="pt-1 text-th-label font-semibold">Whom we depend on</p>}
        {lean.weNeed.map((x) => <Lean key={x.says} x={x} bad />)}
        {lean.theyNeed.length > 0 && <p className="pt-1 text-th-label font-semibold">Who depends on us</p>}
        {lean.theyNeed.map((x) => <Lean key={x.says} x={x} />)}
        {smuggle.needed && (
          <Row icon="smugglers" name={smuggle.on ? <span title={`Smugglers bring in ${pct(smuggle.share)} of what ${name(smuggle.by!)} stops${smuggle.doors.length ? `, mostly through ${smuggle.doors.slice(0, 2).map((d) => d.name).join(' and ')}` : ''}. ${smuggle.risk}`}><Country id={smuggle.by!}>Smugglers beat {pct(smuggle.share)}</Country></span> : <span title={smuggle.risk}>We stop our smugglers</span>}>
            <Button title={smuggle.risk} onClick={() => { const r = letSmuggle(!smuggle.on); setNote(r.ok ? r.says : r.reason); }}>{smuggle.on ? 'Stop them' : 'Let them'}</Button>
          </Row>
        )}
      </Section>

      <Section title="Refugees">
        <p className="text-th-row">{people.says}</p>
        <Row icon="refugees" name="Displaced at home" value={compact(people.displacedInside)} /><Row icon="expel" name="Fled abroad" value={compact(people.fledAbroad)} /><Row icon="asylum" name="Sheltering here" value={compact(people.hosted)} />
        {people.hostedFrom.slice(0, 4).map((h) => <Row key={h.from} name={<Country id={h.from}>From {h.name}</Country>} value={compact(h.people)} />)}
      </Section>
    </>
  );
}
