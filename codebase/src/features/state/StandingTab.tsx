/** How we are seen: reputation, legacy, the last change of government, the papers. */
import { Chip, Meter } from '@/ui/kit';
import { reputationOf, useReputation } from '@/store/reputation';
import { legacyView, newspaper } from '@/store/legacy';
import { transitionView } from '@/store/transition';
import { Section, Empty, useDay } from './common';

export function StandingTab({ nation }: { nation: string }) {
  useDay();
  useReputation((s) => s.trust);
  const rep = reputationOf(nation);
  const legacy = legacyView(nation);
  const change = transitionView(nation);
  const papers = newspaper(undefined, { limit: 3 }).filter((p) => p.headlines.length);

  return (
    <>
      <Section title={`Reputation: ${rep.word} (${Math.round(rep.global)})`}>
        <p className="text-th-row">{rep.says}</p>
        {rep.trustedBy.length > 0 && <p className="text-th-label">Trusted by: {rep.trustedBy.map((t) => t.name).join(', ')}</p>}
        {rep.distrustedBy.length > 0 && <p className="text-th-label">Distrusted by: {rep.distrustedBy.map((t) => t.name).join(', ')}</p>}
        {rep.promises.filter((p) => p.state === 'pending').map((p) => <p key={p.id} className="text-th-label">Promised: {p.text}</p>)}
        {rep.recent.slice(0, 5).map((r, i) => (
          <p key={i} className="text-th-label text-th-muted">{r.delta > 0 ? '+' : ''}{Math.round(r.delta)}: {r.reason}</p>
        ))}
      </Section>

      <Section title={`Legacy: ${Math.round(legacy.total)} of 100`}>
        {legacy.components.map((c) => (
          <div key={c.id}>
            <Meter label={c.label} value={c.score / 100} />
            <p className="pl-[5.5rem] text-th-label text-th-muted">{c.says}</p>
          </div>
        ))}
        {legacy.summary.map((s) => <p key={s} className="text-th-row">{s}</p>)}
      </Section>

      {change && (
        <Section title="Change of government">
          <p className="text-th-row">{change.says}</p>
          <p className="text-th-label">{change.fromGovernment} to {change.toGovernment}, {change.monthsSince} months ago. Instability {Math.round(change.instability * 100)}%.</p>
          {change.strengths.map((s) => <p key={s} className="text-th-label"><Chip tone="good">Better</Chip> {s}</p>)}
          {change.weaknesses.map((s) => <p key={s} className="text-th-label"><Chip tone="war">Worse</Chip> {s}</p>)}
          {change.ministersChanged.map((m) => <p key={m.role} className="text-th-label text-th-muted">{m.role}: {m.before} → {m.after}</p>)}
          {change.recognition.filter((r) => r.status === 'withheld').length > 0 && (
            <p className="text-th-label">Not recognised by: {change.recognition.filter((r) => r.status === 'withheld').map((r) => r.name).join(', ')}</p>
          )}
        </Section>
      )}

      <Section title="The papers">
        {papers.length === 0 && <Empty>Nothing in the news yet.</Empty>}
        {papers.map((p) => (
          <article key={p.region} className="border-th border-th-ink bg-th-panel p-2">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-th-label font-bold text-th-muted">{p.label}</h4>
              <Chip tone={p.tone === 'hostile' ? 'war' : p.tone === 'friendly' ? 'good' : 'neutral'}>{p.tone}</Chip>
            </div>
            {p.headlines.map((h) => (
              <p key={h.entryId} className="mt-1 text-th-row"><b>{h.headline}</b> <span className="text-th-muted">{h.standfirst}</span></p>
            ))}
          </article>
        ))}
      </Section>
    </>
  );
}
