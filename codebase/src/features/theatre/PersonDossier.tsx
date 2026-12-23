/** One person's file: who they are, what has happened to them, and what we can
 *  do about it. Odds, costs and risks come from the sim; this only shows them. */
import { useState } from 'react';
import { money } from '@/lib/format';
import { appoint, candidates, dismiss, personality, type PersonView } from '@/store/peopleViews';
import { playerActor } from '@/store/diplomacyStore';
import { shadowAct, shadowOptions } from '@/store/shadow';
import { Button } from '@/ui/kit';
import { CharacterRenderer } from './CharacterRenderer';
import { asPersonality } from './people';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const card = 'rounded-th border border-th-hair bg-th-panel p-2';

const Bar = ({ v }: { v: number }) => (
  <span className="inline-block h-2 w-24 shrink-0 rounded-th border border-th-hair bg-th-header align-middle">
    <span className="block h-full bg-th-action" style={{ width: pct(v) }} />
  </span>
);

export function PersonDossier({ id, onOpen }: { id: string; onOpen: (id: string | null) => void }) {
  const [asking, setAsking] = useState('');
  const [result, setResult] = useState('');
  const [picking, setPicking] = useState(false);
  const v: PersonView | null = personality(id);
  if (!v) return <p className="text-th-row">No such file.</p>;
  const me = playerActor();
  const ours = v.nation === me;
  const serving = v.status === 'in office';
  const options = serving && !ours && me ? shadowOptions(v.id) : [];
  const names = candidates;

  return (
    <div className="flex flex-col gap-3 text-th-row text-th-ink">
      <button className="self-start underline" onClick={() => onOpen(null)}>← Back to the list</button>
      {result && <p role="status" className="rounded-th border border-th-hair bg-th-action px-2 py-1 text-th-onAction">{result}</p>}
      <div className="flex gap-3 rounded-th border border-th-hair bg-th-header p-2">
        <CharacterRenderer person={asPersonality(v)} pose="confident" className="h-48 w-40 shrink-0" />
        <div className="min-w-0">
          <h3 className="text-th-title font-semibold">{v.name}</h3>
          <p>{v.role}, {v.nationName} · age {v.age} · {v.cultureLabel}</p>
          <p>{serving ? 'In office' : `No longer in office: ${v.status}`}</p>
          <p>Public support <Bar v={v.popularity.public} /> {pct(v.popularity.public)}</p>
          <p>Army support <Bar v={v.popularity.army} /> {pct(v.popularity.army)}</p>
          {!ours && <p>Feeling towards us: {v.relationToPlayer > 0 ? '+' : ''}{v.relationToPlayer} (from -100 to 100)</p>}
        </div>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        <ul className={card}>
          {v.stats.map((s) => <li key={s.id} className="flex items-center gap-2"><span className="w-24 shrink-0">{s.label}</span><Bar v={s.value} /><span className="truncate text-th-muted">{s.words}</span></li>)}
        </ul>
        <ul className={card}>
          {v.skills.map((s) => <li key={s.id}><b>{s.label}.</b> {s.says}</li>)}
          {!v.skills.length && <li className="text-th-muted">No particular skills.</li>}
          {v.bio.slice(0, 5).map((e) => <li key={e.id} className="mt-1 text-th-muted">{e.text}</li>)}
        </ul>
      </div>

      {options.length > 0 && (
        <section>
          <h4 className="text-th-label font-semibold">In secret</h4>
          <ul className="mt-1 flex flex-col gap-2">
            {options.map((o) => (
              <li key={o.op} className={card}>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1"><b>{o.label}</b> · {money(o.cost)} · success {pct(o.success)} · chance of exposure {pct(o.exposure)}</span>
                  <Button disabled={!o.ok} onClick={() => setAsking(o.op)}>Plan</Button>
                </div>
                <p className="text-th-muted">{o.ok ? o.risks.map((t) => t.replace(/\.?$/, '.')).join(' ') : o.reason}</p>
                {asking === o.op && (
                  <div className="mt-1 flex items-center gap-2 border-t-2 border-th-ink pt-1">
                    <span className="flex-1">Order this against {v.name}? The money is spent whether or not it works.</span>
                    <Button kind="danger" onClick={() => { const r = shadowAct(o.op, v.id); setResult(r.text ?? r.reason ?? 'Done.'); setAsking(''); }}>Give the order</Button>
                    <Button onClick={() => setAsking('')}>Do nothing</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {ours && serving && (
        <section className={card}>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => { setPicking((x) => !x); setAsking(''); }}>Appoint someone else</Button>
            <Button kind="danger" onClick={() => setAsking('dismiss')}>Dismiss</Button>
          </div>
          {asking === 'dismiss' && (
            <div className="mt-1 flex items-center gap-2">
              <span className="flex-1">Dismiss {v.name}? The office is filled at once by someone new.</span>
              <Button kind="danger" onClick={() => { const r = dismiss(v.id); setResult(r.ok ? `${v.name} has been dismissed.` : r.reason ?? ''); setAsking(''); }}>Dismiss them</Button>
              <Button onClick={() => setAsking('')}>Keep them</Button>
            </div>
          )}
          {picking && me && (
            <ul className="mt-2 grid gap-2 md:grid-cols-3">
              {names(me, v.slot).map((c) => (
                <li key={c.id} className="flex flex-col items-center rounded-th border border-th-hair bg-th-header p-1 text-center">
                  <CharacterRenderer person={asPersonality(c.view)} bust expression="neutral" className="h-28 w-24" />
                  <b>{c.view.name}</b>
                  <span className="text-th-label">age {c.view.age} · {c.view.skills.map((s) => s.label).join(', ')}</span>
                  <span className="text-th-label text-th-muted">{c.view.stats.slice(0, 2).map((s) => `${s.label}: ${s.words}`).join(' · ')}</span>
                  <Button kind="primary" onClick={() => { const r = appoint(v.slot, c.id); setResult(r.ok ? `${c.view.name} is appointed.` : r.reason ?? ''); setPicking(false); }}>Appoint</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
