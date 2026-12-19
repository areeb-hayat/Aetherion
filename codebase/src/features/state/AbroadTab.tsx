/** Abroad: who fears whom, money and bases in other countries, trade, refugees. */
import { useState } from 'react';
import { Button, Chip, Row, Slider } from '@/ui/kit';
import { fearView, fearOfList, whoFears } from '@/store/fear';
import {
  useOverseasStore, investOptions, invest, divest, investmentsOf, baseOptions, requestBase, closeBase, basesOf, basesIn,
} from '@/store/overseas';
import { economyView, tradeRoutes } from '@/store/tradeViews';
import { refugeesOf } from '@/store/refugees';
import { useWorldStore } from '@/store/worldStore';
import { money, compact, pct } from '@/lib/format';
import { investmentsIn } from '@/store/overseas';
import { portsShut } from '@/store/tradeViews';
import { Section, Empty, useDay } from './common';

export function AbroadTab({ nation }: { nation: string }) {
  useDay();
  useOverseasStore((s) => s.stakes);
  useOverseasStore((s) => s.bases);
  const nations = useWorldStore((s) => s.nations);
  const feared = fearOfList(nation);
  const [host, setHost] = useState(() => feared[0]?.nation ?? '');
  const [share, setShare] = useState(0);
  const [note, setNote] = useState('');
  const name = (id: string) => nations.get(id)?.name ?? id;
  const report = (r: { ok: boolean; reason?: string }, done: string) => setNote(r.ok ? done : r.reason ?? '');

  const stake = host ? investOptions(host) : null;
  const amount = stake ? stake.min + (stake.max - stake.min) * share : 0;
  const stakes = investmentsOf(nation);
  const ours = basesOf(nation);
  const theirs = basesIn(nation);
  const eco = economyView(nation);
  const routes = tradeRoutes(nation).slice(0, 8);
  const people = refugeesOf(nation);
  const fear = host ? fearView(nation, host) : null;

  return (
    <>
      <Section title="Invest or station forces">
        <select value={host} onChange={(e) => { setHost(e.target.value); setNote(''); }} aria-label="Country" className="border-th border-th-ink bg-th-panel px-2 py-1 text-th-row text-th-ink">
          {[...nations.values()].filter((n) => n.id !== nation).sort((a, b) => a.name.localeCompare(b.name)).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
        </select>
        {note && <p role="status" className="text-th-row font-semibold">{note}</p>}
        {fear && <p className="text-th-label">How we see them: {fear.band}. {fear.drivers.slice(0, 2).map((d) => d.label).join(', ')}</p>}
        {stake && (
          <div className="border-th border-th-ink bg-th-panel p-2">
            <p className="text-th-row font-bold">Invest: returns {stake.yieldPct.toFixed(1)}% a year, {stake.risk} risk</p>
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
          <div className="border-th border-th-ink bg-th-panel">
            {baseOptions(host).map((b) => (
              <Row key={`${b.kind}${b.tier}`} name={<span title={b.says}>{b.label}</span>} chip={<Chip tone={b.consent === 'likely' ? 'good' : b.consent === 'refused' ? 'war' : 'neutral'}>{b.consent}</Chip>} value={`${money(b.cost)} + ${money((b.upkeep * 12) / 52)}/turn`}>
                <Button disabled={!b.ok} title={b.reason ?? b.says} onClick={() => report(requestBase(host, b.kind, b.tier), `${b.label} agreed in ${name(host)}`)}>Ask</Button>
              </Row>
            ))}
          </div>
        )}
      </Section>

      <Section title="What we hold abroad">
        {stakes.length + ours.length === 0 && <Empty>No investments or bases.</Empty>}
        {stakes.map((s) => (
          <Row key={s.id} name={`${s.hostName}: ${money(s.amount)}`} chip={s.frozen ? <Chip tone="war">frozen</Chip> : undefined} value={`${money(s.annualReturn)}/yr`}>
            <Button onClick={() => report(divest(s.id), 'Sold')}>Sell</Button>
          </Row>
        ))}
        {ours.map((b) => (
          <Row key={b.id} name={`${b.label} in ${b.hostName}`}>
            <Button onClick={() => report(closeBase(b.id), 'Closed')}>Close</Button>
          </Row>
        ))}
        {investmentsIn(nation).length > 0 && <p className="text-th-label text-th-muted">Foreign money here: {investmentsIn(nation).map((s) => `${s.investorName} ${money(s.amount)}`).join(', ')}</p>}
        {theirs.length > 0 && <p className="text-th-label text-th-muted">Foreign bases here: {theirs.map((b) => `${b.ownerName} (${b.label})`).join(', ')}</p>}
      </Section>

      <Section title="Who fears whom">
        {feared.slice(0, 5).map((f) => <Row key={f.nation} name={`We fear ${name(f.nation)}`} chip={<Chip>{f.band}</Chip>} value={Math.round(f.value)} />)}
        {whoFears(nation).slice(0, 5).map((f) => <Row key={f.nation} name={`${name(f.nation)} fears us`} chip={<Chip>{f.band}</Chip>} value={Math.round(f.value)} />)}
      </Section>

      <Section title={`Trade: ${money(eco.exports)} out, ${money(eco.imports)} in`}>
        {eco.drivers.map((d) => <p key={d} className="text-th-label">{d}</p>)}
        {portsShut(nation).map((p) => <p key={p.pid} className="text-th-label"><Chip tone="war">{p.why}</Chip> Port of {p.name}</p>)}
        {routes.map((r) => (
          <Row key={r.partner} name={<span title={r.why.join('. ')}>{r.name} by {r.mode}</span>} chip={<Chip tone={r.status === 'open' ? 'good' : r.status === 'tariffed' ? 'neutral' : 'war'}>{r.status}</Chip>} value={pct(r.share)} />
        ))}
      </Section>

      <Section title="Refugees">
        <p className="text-th-row">{people.says}</p>
        <p className="text-th-label">Displaced at home {compact(people.displacedInside)} · fled abroad {compact(people.fledAbroad)} · sheltering {compact(people.hosted)}</p>
      </Section>
    </>
  );
}
