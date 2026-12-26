/** Land that is ours by law and not yet at heart, and letting land go as a country (docs/SPEC_REALISM.md 7.2 and 7.3): on the card of a province. */
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUIStore } from '@/store/uiStore';
import { WAYS } from '@/config/assimilate';
import type { FlagDesign } from '@/config/flagParts';
import { FlagSvg } from '@/features/flags/FlagSvg';
import { drawFlag } from '@/features/flags/flagStore';
import { compact } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { capitalProvinceOf } from '@/sim/territory';
import { chooseWay, paceOf, settlingAt, useAssimilation, wayPrice, wonOver, yearsLeft } from '@/store/assimilation';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { candidates, freedBy, landAround, ownCost, release, releaseWhyNot, setFree, takeBack, takeBackOffer } from '@/store/release';
import { useSimStore } from '@/store/simStore';
import { lordOf } from '@/store/statecraft';
import { order } from '@/store/undo';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { Button, Meter, Modal } from '@/ui/kit';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const Small = ({ children }: { children: React.ReactNode }) => <p className="text-th-label text-th-muted">{children}</p>;

export function NewLand({ pid }: { pid: number }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useAssimilation((s) => s.land); useDiplomacyStore((s) => s.rev); useUnitStore((s) => s.rev); useWorldStore((s) => s.sovereigntyRev);
  const [open, setOpen] = useState(false), us = playerActor(), p = useWorldStore.getState().provinces.get(pid);
  if (!us || !p || p.isSea || controllerOf(pid) !== p.nationId) return null;
  if (p.nationId !== us) return lordOf(p.nationId) === us && freedBy(p.nationId) ? <Freed id={p.nationId} /> : null;
  const x = settlingAt(pid), taken = !!useDiplomacyStore.getState().annexations[pid];
  return (
    <>
      {x && <Winning pid={pid} />}
      {!x && taken && wonOver(pid) && <Small>It was won, and it is home land now.</Small>}
      {capitalProvinceOf(us) !== pid && (p.data.population || 0) > 0 && (taken
        ? <Button icon="country" className="mt-2 w-full" onClick={() => setOpen(true)}>Release as a country</Button>
        : <button className="mt-1 text-th-label text-th-muted underline decoration-dotted underline-offset-4 hover:text-th-ink" onClick={() => setOpen(true)}>Let it go as a country</button>)}
      {open && <ReleaseSheet pid={pid} onClose={() => setOpen(false)} />}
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

function ReleaseSheet({ pid, onClose }: { pid: number; onClose: () => void }) {
  const all = useMemo(() => landAround(pid), [pid]), [pids, setPids] = useState<number[]>(all), cands = useMemo(() => candidates(pids), [pids]);
  const [key, setKey] = useState<string | null>(null), pick = cands.find((c) => c.key === key) ?? cands[0], [own, setOwn] = useState<string | null>(null), [drawn, setDrawn] = useState<FlagDesign | null>(null), [msg, setMsg] = useState<string | null>(null);
  const name = own ?? pick?.name ?? '', design = drawn ?? pick?.design ?? null, why = releaseWhyNot(pids), cost = ownCost(pids), w = useWorldStore.getState(), people = pids.reduce((n, p) => n + (w.provinces.get(p)?.data.population ?? 0), 0);
  const go = () => { let r: ReturnType<typeof release> = { ok: false }; order(`Release ${name}`, () => (r = release(pids, { name, design, real: pick?.real }))); if (r.ok) onClose(); else setMsg(r.reason ?? null); };
  const drawing = useUIStore((s) => s.flagMakerOpen); // the maker takes the screen for itself meanwhile
  return createPortal(
    <div hidden={drawing}><Modal title="Release as a country" onClose={onClose} esc width="46rem" footer={<div className="flex w-full items-center gap-2"><span className="mr-auto text-th-label">{why ?? msg ?? (cost ? `It was always ours: ${cost} points of standing.` : 'Its anger at us ends today.')}</span><Button onClick={onClose}>Keep it</Button><Button kind="primary" disabled={!!why || !name.trim()} onClick={go}>Release {name}</Button></div>}>
      <div className="grid gap-4 md:grid-cols-2" data-testid="release-sheet">
        <div>
          <p className="mb-1 text-th-row font-semibold">Its land</p>
          <Small>{pids.length} {pids.length === 1 ? 'province' : 'provinces'}, {compact(people)} people</Small>
          <div className="mt-2 max-h-72 overflow-y-auto border border-th-hair">
            {all.map((p) => (
              <label key={p} className="flex min-h-9 cursor-pointer items-center gap-2 border-b border-th-hair px-2 text-th-row hover:bg-th-header">
                <input type="checkbox" className="h-4 w-4 accent-th-action" checked={pids.includes(p)} onChange={() => { setPids(pids.includes(p) ? pids.filter((q) => q !== p) : [...pids, p].sort((a, b) => a - b)); setMsg(null); }} />
                <span className="flex-1 truncate">{place(p)}</span><span className="text-th-label text-th-muted">{compact(w.provinces.get(p)?.data.population ?? 0)}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-th-row font-semibold">Which country</p>
          {cands.map((c) => (
            <button key={c.key} aria-pressed={pick?.key === c.key} className={`flex min-h-11 w-full items-center gap-3 border px-2 text-left text-th-row ${pick?.key === c.key ? 'border-th-ink bg-th-header font-semibold' : 'border-th-hair hover:bg-th-header'}`} onClick={() => { setKey(c.key); setOwn(null); setDrawn(null); }}>
              <span className="w-9 shrink-0">{c.real ? <Flag iso2={w.nations.get(c.real)?.flag ?? null} className="h-6" /> : c.design && <FlagSvg design={c.design} className="h-6" />}</span><span className="flex-1">{c.name}</span><span className="text-th-label text-th-muted">{c.says}</span>
            </button>
          ))}
          {pick && !pick.real && (<>
            <label className="block text-th-label text-th-muted">Its name<input value={name} maxLength={28} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setOwn(e.target.value)} className="mt-1 w-full border-2 border-th-ink bg-th-panel px-2 py-1 text-th-row text-th-ink" /></label>
            <div className="flex items-center gap-3">{design && <FlagSvg design={design} className="h-14" />}<Button onClick={() => drawFlag({ start: design ?? undefined, label: `Give it to ${name || 'the new country'}`, note: 'The flag of the country we let go.', use: setDrawn })}>Draw its flag</Button></div>
          </>)}
          <Small>It starts as our vassal: it pays us tribute, starts no wars and joins ours. We may set it free later, or take it back in after {turnWord(182)}.</Small>
        </div>
      </div>
    </Modal></div>, document.body);
}
