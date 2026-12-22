/** How we are seen: reputation, legacy, the last change of government, the papers. */
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Chip, Meter } from '@/ui/kit';
import { promise, payAid } from '@/store/pledges';
import { reputationOf, useReputation } from '@/store/reputation';
import { useBonds } from '@/store/bonds';
import { legacyView, newspaper } from '@/store/legacy';
import { transitionView } from '@/store/transition';
import { livingView } from '@/store/living';
import { useBuildingStore, buildingEffectsView, economicZones } from '@/store/buildings';
import { useWorldStore } from '@/store/worldStore';
import { Section, Empty, useDay } from './common';

const signed = (n: number) => `${n > 0 ? '+' : ''}${Math.round(n * 10) / 10}`;

export function StandingTab({ nation }: { nation: string }) {
  useDay();
  const [to, setTo] = useState('');
  const [said, setSaid] = useState('');
  useBonds((s) => s.trust);
  useReputation((s) => s.pledges);
  useBuildingStore((s) => s.sites);
  const made = buildingEffectsView(nation);
  const life = livingView(nation);
  const clusters = economicZones(nation);
  const where = (pids: number[]) => pids.slice(0, 3).map((p) => useWorldStore.getState().provinces.get(p)?.name ?? '?').join(', ') + (pids.length > 3 ? ` +${pids.length - 3}` : '');
  const rep = reputationOf(nation);
  const legacy = legacyView(nation);
  const change = transitionView(nation);
  const papers = newspaper(undefined, { limit: 3 }).filter((p) => p.headlines.length);

  return (
    <>
      <Section title={`Standard of living: ${life.living} of 100`}>
        {life.drivers.map((d) => <p key={d.label}>{d.label}: <b className={d.points < 0 ? 'text-th-war' : ''}>{d.points > 0 ? `+${d.points}` : d.points}</b></p>)}
        <p className="text-th-muted">Pollution {life.pollution} of 100. Industry, war and fallout raise it; green works lower it.</p>
      </Section>
      <Section title={`Reputation: ${rep.word} (${Math.round(rep.global)})`}>
        <p className="text-th-row">{rep.says}</p>
        {rep.trustedBy.length > 0 && <p className="text-th-label">Trusted by: {rep.trustedBy.map((t) => t.name).join(', ')}</p>}
        {rep.distrustedBy.length > 0 && <p className="text-th-label">Distrusted by: {rep.distrustedBy.map((t) => t.name).join(', ')}</p>}
        {rep.promises.filter((p) => p.state === 'pending').map((p) => (
          <p key={p.id} className="text-th-label">
            Promised: {p.text}
            {p.kind === 'aid' && p.by === nation && <button className="ml-1 underline" onClick={() => setSaid(payAid(p.id).reason ?? '')}>pay now</button>}
          </p>
        ))}
        <p className="flex flex-wrap items-center gap-1 text-th-label">
          Give our word to
          <select className="max-w-40 bg-transparent" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Nation to promise">
            <option value="">…</option>
            {[...useWorldStore.getState().nations.values()].filter((n) => n.id !== nation).sort((a, b) => a.name.localeCompare(b.name)).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
          {to && (['peace', 'defend', 'aid'] as const).map((k) => (
            <button key={k} className="underline" onClick={() => setSaid(promise(k, to).reason ?? '')}>{k === 'peace' ? 'no war' : k === 'defend' ? 'defence' : 'money'}</button>
          ))}
          {said && <span className="text-th-war">{said}</span>}
        </p>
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

      <Section title={`Our buildings: ${made.count}${made.damaged ? `, ${made.damaged} damaged` : ''}`}>
        <p className="text-th-row">{made.power.says}</p>
        <p className="text-th-label text-th-muted">Living {signed(made.living)}, stability {signed(made.stability)}, security {signed(made.security)}, research {signed(made.research)}, pollution {signed(made.pollution)}.</p>
      </Section>

      <Section title={`Economic zones: ${clusters.length}`}>
        {clusters.length === 0 && <Empty>None yet: three developed zones that touch, or share a road or railway, make one.</Empty>}
        {clusters.slice(0, 5).map((c) => (
          <p key={c.zones[0]} className="text-th-row">
            {where(c.provinces)}: {c.zones.length} zones, +{Math.round(c.bonus * 100)}% output, trade and research
            <span className="text-th-muted"> (pollution +{Math.round(c.pollution)}, worth more to an enemy)</span>
          </p>
        ))}
      </Section>

      {change && (
        <Section title="Change of government">
          <p className="text-th-row">{change.says}</p>
          <p className="text-th-label">{change.fromGovernment} to {change.toGovernment}, {turnWord(change.monthsSince * 30)} ago. Instability {Math.round(change.instability * 100)}%.</p>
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
