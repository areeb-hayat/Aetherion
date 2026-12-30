/** Land that is ours by law and not yet at heart, and letting land go as a country (docs/SPEC_REALISM.md 7.2 and 7.3): on the card of a province. */
import { useState } from 'react';
import { openPage } from '@/store/pages';
import { WAYS } from '@/config/assimilate';
import { turnWord } from '@/lib/turnText';
import { capitalProvinceOf } from '@/sim/territory';
import { chooseWay, paceOf, settlingAt, useAssimilation, wayPrice, wonOver, yearsLeft } from '@/store/assimilation';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { freedBy, landAround, setFree, takeBack, takeBackOffer } from '@/store/release';
import { useSimStore } from '@/store/simStore';
import { lordOf } from '@/store/statecraft';
import { order } from '@/store/undo';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Button, Meter } from '@/ui/kit';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const Small = ({ children }: { children: React.ReactNode }) => <p className="text-th-label text-th-muted">{children}</p>;

export function NewLand({ pid }: { pid: number }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useAssimilation((s) => s.land); useDiplomacyStore((s) => s.rev); useUnitStore((s) => s.rev); useWorldStore((s) => s.sovereigntyRev);
  const us = playerActor(), p = useWorldStore.getState().provinces.get(pid);
  if (!us || !p || p.isSea || controllerOf(pid) !== p.nationId) return null;
  if (p.nationId !== us) return lordOf(p.nationId) === us && freedBy(p.nationId) ? <Freed id={p.nationId} /> : null;
  const x = settlingAt(pid), taken = !!useDiplomacyStore.getState().annexations[pid];
  return (
    <>
      {x && <Winning pid={pid} />}
      {!x && taken && wonOver(pid) && <Small>It was won, and it is home land now.</Small>}
      {capitalProvinceOf(us) !== pid && (p.data.population || 0) > 0 && (taken
        ? <Button icon="country" className="mt-2 w-full" onClick={() => openPage({ kind: 'release', pids: landAround(pid) })}>Release as a country</Button>
        : <button className="mt-1 text-th-label text-th-muted underline decoration-dotted underline-offset-4 hover:text-th-ink" onClick={() => openPage({ kind: 'release', pids: landAround(pid) })}>Let it go as a country</button>)}
    </>
  );
}

function Winning({ pid }: { pid: number }) {
  const x = settlingAt(pid)!, pace = paceOf(pid, x), years = yearsLeft(x, pace);
  return (
    <div className="mt-2 space-y-2 border border-th-hair p-2" data-testid="winning-land">
      <Meter value={x.done} tone="good" label="Truly ours" />
      <Small>{years === null ? 'It is slipping back.' : `Truly ours in about ${turnWord(Math.max(7, years * 364))}. Until then it gives us less, and its people hold a grudge.`}</Small>
      <div className="flex gap-2">{WAYS.map((w) => <Button key={w.id} className="flex-1" kind={x.way === w.id ? 'primary' : 'secondary'} title={`${w.says} About ${w.years} years. ${wayPrice(pid, w.id)}`} onClick={() => order(`${w.label} in ${place(pid)}`, () => chooseWay([pid], w.id))}>{w.label}</Button>)}</div>
      <Small>{WAYS.find((w) => w.id === x.way)!.says} {wayPrice(pid, x.way)}.</Small>
      <ul className="text-th-label">{pace.helps.map((h) => <li key={h.label} className={`flex justify-between ${h.has ? '' : 'text-th-muted'}`}><span>{h.label}</span><span>{h.has ? 'speeds it' : 'not here'}</span></li>)}
        {pace.harms.map((h) => <li key={h} className="flex justify-between text-th-war"><span>{h}</span><span>turns it back</span></li>)}</ul>
    </div>
  );
}

function Freed({ id }: { id: string }) {
  const [sure, setSure] = useState<'free' | 'back' | null>(null), [msg, setMsg] = useState<string | null>(null), offer = takeBackOffer(id), name = useWorldStore.getState().nations.get(id)?.name ?? id;
  return (
    <div className="mt-2 space-y-2 border border-th-hair p-2" data-testid="freed-country">
      <p className="text-th-row font-semibold">{name} is our vassal</p>
      <Small>It pays us tribute, starts no wars and joins ours.</Small>
      <div className="flex gap-2">
        <Button className="flex-1" kind={sure === 'free' ? 'primary' : 'secondary'} title="It pays nothing more and goes its own way, and thinks well of us" onClick={() => { if (sure !== 'free') return setSure('free'); setSure(null); setMsg(setFree(id).reason ?? null); }}>{sure === 'free' ? 'Yes, set it free' : 'Set it free'}</Button>
        <Button className="flex-1" kind={sure === 'back' ? 'danger' : 'secondary'} disabled={!offer.ok} title={offer.reason ?? (offer.willing ? 'Its people agree' : 'It does not want this, and the world will mind')} onClick={() => { if (sure !== 'back') return setSure('back'); setSure(null); setMsg(takeBack(id).reason ?? null); }}>{sure === 'back' ? 'Yes, take it in' : 'Take it back in'}</Button>
      </div>
      <Small>{offer.reason ?? (offer.willing ? 'Its people would agree to join us.' : 'Its people do not want to join us: the world would mind.')}{offer.reason ? '.' : ''}</Small>
      {msg && <p role="status" className="text-th-label">{msg}.</p>}
    </div>
  );
}
