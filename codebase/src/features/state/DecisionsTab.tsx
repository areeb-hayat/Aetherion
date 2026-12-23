/** What needs an answer: dilemmas with a deadline, warnings, national objectives.
 *  Reads views only (store/dilemmas, store/warnings, store/objectives). */
import { turnWord } from '@/lib/turnText';
import { useEffect, useState } from 'react';
import { useSimStore } from '@/store/simStore';
import { Button, Chip, Meter } from '@/ui/kit';
import { useDilemmas, dilemmas, choose } from '@/store/dilemmas';
import { optionChips, shortTitle } from "@/store/dilemmaChips";
import { StoryHead } from '@/features/home/Stories';
import { stepOf } from '@/store/stories';
import { warnings } from '@/store/warnings';
import { useObjectives, objectives, chooseObjective, dropObjective, type ObjectiveView } from '@/store/objectives';
import { Section, Empty, useDay } from './common';

/** The questions with a deadline: a crisis that runs comes first. */
export function Questions({ nation }: { nation: string }) {
  useDay();
  useDilemmas((s) => s.list);
  const [result, setResult] = useState(''), day = useSimStore((x) => Math.floor(x.gameHours / 24));
  useEffect(() => setResult(''), [day]); // what we just decided, until the next week
  const open = [...dilemmas(nation)].sort((a, b) => Number(!!stepOf(b.tpl)) - Number(!!stepOf(a.tpl)));
  if (!open.length && !result) return null;
  return (
    <Section title="Decisions">
      {result && <p role="status" className="text-th-row font-semibold">{result}</p>}
      {open.map((d) => (
        <article key={d.id} className="border-b border-th-hair py-3">
          <StoryHead tpl={d.tpl} />
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-th-title font-semibold" title={d.title}>{stepOf(d.tpl) ? d.title : shortTitle(d.title)}</h4>
            <Chip tone={d.daysLeft <= 7 ? 'war' : 'neutral'}>{turnWord(d.daysLeft)} left</Chip>
          </div>
          {stepOf(d.tpl) ? <p className="mt-1 text-th-row">{d.body}</p> : <details className="text-th-label text-th-muted"><summary className="cursor-pointer font-semibold">Why? {d.raisedBy}, {d.raisedByRole}</summary><p className="mt-1 text-th-row">{d.body}</p></details>}
          <div className="mt-2 grid grid-cols-2 gap-2">
            {d.options.map((o) => (
              <button key={o.id} title={o.says} className="flex flex-col items-start gap-1 rounded-th bg-th-header p-3 text-left last:odd:col-span-2 hover:ring-2 hover:ring-th-action" onClick={() => { const r = choose(d.id, o.id); setResult(r.ok ? `${stepOf(d.tpl) ? d.title : shortTitle(d.title)}: ${r.result}` : r.reason ?? ''); }}>
                <span className="text-th-row font-semibold">{o.label}</span>
                {stepOf(d.tpl) && <span className="text-th-label text-th-muted">{o.says}</span>}
                <span className="flex flex-wrap gap-1">{optionChips(d, o.id).map((c) => <Chip key={c.text} tone={c.tone === 'good' ? 'good' : c.tone === 'bad' ? 'war' : 'neutral'}>{c.text}</Chip>)}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-th-label text-th-muted">If we say nothing: {d.defaultLabel}</p>
        </article>
      ))}
    </Section>
  );
}

/** What we are warned of, and the goals we could take on. */
export function DecisionsTab({ nation }: { nation: string }) {
  useDay();
  useObjectives((s) => s.list);
  const [result, setResult] = useState('');
  const warned = warnings();
  const goals = objectives(nation);
  const full = goals.active.length >= 3;

  return (
    <>
      <Section title="Warnings">
        {warned.length === 0 && <Empty>No warnings.</Empty>}
        {warned.map((w) => (
          <article key={w.id} className="border-b border-th-hair py-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-th-row">{w.text}</p>
              <Chip tone={w.level === 'certain' ? 'war' : w.level === 'likely' ? 'info' : 'neutral'}>{w.level}, {Math.round(w.confidence * 100)}%</Chip>
            </div>
            <p className="text-th-label text-th-muted">{w.from}, {w.fromRole}</p>
            {w.actions.length > 0 && <p className="text-th-label">You can: {w.actions.join(' · ')}</p>}
          </article>
        ))}
      </Section>

      {result && <p role="status" className="text-th-row font-semibold">{result}</p>}
      <Section title={`Extra goals (${goals.active.length} of 3)`}>
        {goals.active.map((o) => (
          <Goal key={o.id} o={o}>
            <Meter label={`${Math.ceil(o.yearsLeft)} years left`} value={o.progress} />
            <p className="text-th-label text-th-muted">Dropping it: {o.dropCost}</p>
            <Button onClick={() => { const r = dropObjective(o.id); setResult(r.ok ? '' : r.reason ?? ''); }}>Drop</Button>
          </Goal>
        ))}
        {goals.offered.map((o) => (
          <Goal key={o.id} o={o}>
            <Button kind="primary" disabled={full} title={full ? 'Three at most' : undefined} onClick={() => { const r = chooseObjective(o.id); setResult(r.ok ? '' : r.reason ?? ''); }}>Take it on</Button>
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
    <article className="flex flex-col items-start gap-1 border-b border-th-hair py-3 [&>[role=meter]]:w-full [&>div]:w-full">
      <h4 className="text-th-row font-semibold">{o.label}</h4>
      <p className="text-th-label">{o.says} Reward: {o.reward}.</p>
      {children}
    </article>
  );
}
