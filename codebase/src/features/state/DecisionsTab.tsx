/** What needs an answer: dilemmas with a deadline, warnings, national objectives.
 *  Reads views only (store/dilemmas, store/warnings, store/objectives). */
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Chip, Meter } from '@/ui/kit';
import { useDilemmas, dilemmas, choose } from '@/store/dilemmas';
import { optionChips, shortTitle } from "@/store/dilemmaChips";
import { warnings } from '@/store/warnings';
import { useObjectives, objectives, chooseObjective, dropObjective, type ObjectiveView } from '@/store/objectives';
import { Section, Empty, useDay } from './common';

export function DecisionsTab({ nation }: { nation: string }) {
  useDay();
  useDilemmas((s) => s.list);
  useObjectives((s) => s.list);
  const [result, setResult] = useState('');
  const open = dilemmas(nation);
  const warned = warnings();
  const goals = objectives(nation);
  const full = goals.active.length >= 3;

  return (
    <>
      <Section title="Waiting for your answer">
        {result && <p role="status" className="text-th-row font-semibold">{result}</p>}
        {open.length === 0 && <Empty>Nothing to decide. Your ministers will bring the next one.</Empty>}
        {open.map((d) => (
          <article key={d.id} className="border-th border-th-ink bg-th-panel p-2 shadow-th-card">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-th-title font-bold" title={d.title}>{shortTitle(d.title)}</h4>
              <Chip tone={d.daysLeft <= 7 ? 'war' : 'neutral'}>{turnWord(d.daysLeft)} left</Chip>
            </div>
            <details className="text-th-label text-th-muted"><summary className="cursor-pointer font-semibold">Why? {d.raisedBy}, {d.raisedByRole}</summary><p className="mt-1 text-th-row">{d.body}</p></details>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {d.options.map((o) => (
                <button key={o.id} title={o.says} className="flex flex-col items-start gap-1 border-th border-th-ink bg-th-header p-2 text-left hover:bg-th-action hover:text-th-onAction" onClick={() => { const r = choose(d.id, o.id); setResult(r.ok ? `${shortTitle(d.title)}: ${r.result}` : r.reason ?? ''); }}>
                  <span className="text-th-row font-bold">{o.label}</span>
                  <span className="flex flex-wrap gap-1">{optionChips(d, o.id).map((c) => <span key={c.text} className={`border border-th-ink px-1 text-th-micro font-semibold text-th-ink ${c.tone === 'good' ? 'bg-green-200' : c.tone === 'bad' ? 'bg-red-200' : 'bg-th-panel'}`}>{c.text}</span>)}</span>
                </button>
              ))}
            </div>
            <p className="mt-1 text-th-label text-th-muted">Else: {d.defaultLabel}</p>
          </article>
        ))}
      </Section>

      <Section title="Warnings">
        {warned.length === 0 && <Empty>No warnings.</Empty>}
        {warned.map((w) => (
          <article key={w.id} className="border-th border-th-ink bg-th-panel p-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-th-row">{w.text}</p>
              <Chip tone={w.level === 'certain' ? 'war' : w.level === 'likely' ? 'info' : 'neutral'}>{w.level}, {Math.round(w.confidence * 100)}%</Chip>
            </div>
            <p className="text-th-label text-th-muted">{w.from}, {w.fromRole}</p>
            {w.actions.length > 0 && <p className="text-th-label">You can: {w.actions.join(' · ')}</p>}
          </article>
        ))}
      </Section>

      <Section title={`National objectives (${goals.active.length} of 3)`}>
        {goals.active.map((o) => (
          <Goal key={o.id} o={o}>
            <Meter label={`${Math.ceil(o.yearsLeft)} years left`} value={o.progress} />
            <p className="text-th-label text-th-muted">Dropping it: {o.dropCost}</p>
            <Button onClick={() => { const r = dropObjective(o.id); setResult(r.ok ? '' : r.reason ?? ''); }}>Drop</Button>
          </Goal>
        ))}
        {goals.offered.map((o) => (
          <Goal key={o.id} o={o}>
            <Button kind="primary" disabled={full} title={full ? 'Three objectives at most' : undefined} onClick={() => { const r = chooseObjective(o.id); setResult(r.ok ? '' : r.reason ?? ''); }}>Take it on</Button>
          </Goal>
        ))}
        {goals.finished.map((o) => (
          <p key={o.id} className="text-th-label text-th-muted">{o.label}: {o.state}</p>
        ))}
      </Section>
    </>
  );
}

function Goal({ o, children }: { o: ObjectiveView; children: React.ReactNode }) {
  return (
    <article className="flex flex-col items-start gap-1 border-th border-th-ink bg-th-panel p-2 [&>[role=meter]]:w-full [&>div]:w-full">
      <h4 className="text-th-row font-bold">{o.label}</h4>
      <p className="text-th-label">{o.says} Reward: {o.reward}.</p>
      {children}
    </article>
  );
}
