/** How we are seen: reputation, legacy, the last change of government, the papers. */
import { countriesFor } from '@/store/orgStore';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { FlagRow } from '@/ui/Country';
import { Button, Chip, Meter, Row, Section as Fold } from '@/ui/kit';
import { Dial } from '@/ui/kit/pictures';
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
  const does = ([['Living', made.living], ['stability', made.stability], ['security', made.security], ['research', made.research], ['pollution', made.pollution]] as const).filter(([, v]) => Math.abs(v) >= 0.05);
  const life = livingView(nation);
  const clusters = economicZones(nation);
  const where = (pids: number[]) => pids.slice(0, 3).map((p) => useWorldStore.getState().provinces.get(p)?.name ?? '?').join(', ') + (pids.length > 3 ? ` +${pids.length - 3}` : '');
  const rep = reputationOf(nation);
  const legacy = legacyView(nation);
  const change = transitionView(nation);
  const papers = newspaper(undefined, { limit: 3 }).filter((p) => p.headlines.length);

  return (
    <>
      <Section title="Life at home">
        <Meter label="Living" value={life.living / 100} />
        <Meter tone="war" label="Pollution" value={life.pollution / 100} />
        <Fold id="standing.life" title="What moves it" summary={signed(life.drivers.reduce((n, d) => n + d.points, 0))}>
          {life.drivers.map((d) => <Row key={d.label} name={d.label} value={<span className={d.points < 0 ? 'text-th-war' : 'text-th-good'}>{signed(d.points)}</span>} />)}
          <p className="text-th-label text-th-muted">Industry, war and fallout pollute; clean works lower it.</p>
        </Fold>
      </Section>
      <Section title={`The world sees us as ${rep.word}`}>
        <Dial value={50 + rep.global / 2} says={rep.word} />
        {rep.trustedBy.length > 0 && <Row icon="warm" name="Trusted by" value={<FlagRow ids={rep.trustedBy.map((t) => t.nation)} most={8} />} />}
        {rep.distrustedBy.length > 0 && <Row icon="tiesCut" name="Distrusted by" value={<FlagRow ids={rep.distrustedBy.map((t) => t.nation)} most={8} />} />}
        <Fold id="standing.promises" title="Promises" summary={rep.promises.filter((p) => p.state === 'pending').length || 'none'}>
        {rep.promises.filter((p) => p.state === 'pending').map((p) => (
          <p key={p.id} className="text-th-label">
            Promised: {p.text}
            {p.kind === 'aid' && p.by === nation && <Button icon="pay" className="ml-1" onClick={() => setSaid(payAid(p.id).reason ?? '')}>Pay now</Button>}
          </p>
        ))}
        <p className="flex flex-wrap items-center gap-1 text-th-label">
          Give our word to
          <select className="max-w-40 bg-transparent" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Country to promise">
            <option value="">a country</option>
            {countriesFor(nation).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
          {to && (['peace', 'defend', 'aid'] as const).map((k) => (
            <Button key={k} icon={k === 'peace' ? 'pledge' : k === 'defend' ? 'pact' : 'money'} onClick={() => setSaid(promise(k, to).reason ?? '')}>{k === 'peace' ? 'No war' : k === 'defend' ? 'Defence' : 'Money'}</Button>
          ))}
          {said && <span className="text-th-war">{said}</span>}
        </p>
        </Fold>
        <Fold id="standing.deeds" title="What earned it" summary={rep.recent.length || 'nothing yet'}>
          {rep.recent.slice(0, 8).map((r, i) => <Row key={i} name={r.reason} value={<span className={r.delta < 0 ? 'text-th-war' : 'text-th-good'}>{signed(r.delta)}</span>} />)}
        </Fold>
      </Section>

      <Section title={`Our place in history: ${Math.round(legacy.total)} of 100`}>
        {legacy.components.map((c) => <div key={c.id} title={c.says}><Meter label={c.label} value={c.score / 100} /></div>)}
        {legacy.summary.slice(1).map((s) => <p key={s} className="text-th-row">{s}</p>)}
      </Section>

      <Fold id="standing.works" title="Our buildings" summary={`${made.count}${made.damaged ? `, ${made.damaged} damaged` : ''}`}>
        <p className="text-th-row">{made.power.says}</p>
        {does.length > 0 && <p className="text-th-label text-th-muted">{does.map(([k, v]) => `${k} ${signed(v)}`).join(', ')}.</p>}
      </Fold>

      <Fold id="standing.zones" title="Economic zones" summary={clusters.length}>
        {clusters.length === 0 && <Empty>None yet: three developed zones that touch, or share a road or railway, make one.</Empty>}
        {clusters.slice(0, 5).map((c) => (
          <p key={c.zones[0]} className="text-th-row">
            {where(c.provinces)}: {c.zones.length} zones, +{Math.round(c.bonus * 100)}% output, trade and research
            <span className="text-th-muted"> (pollution +{Math.round(c.pollution)}, worth more to an enemy)</span>
          </p>
        ))}
      </Fold>

      {change && (
        <Section title="Change of government">
          <p className="text-th-row">{change.says}</p>
          <p className="text-th-label">{change.fromGovernment} to {change.toGovernment}, {turnWord(change.monthsSince * 30)} ago. Unrest {Math.round(change.instability * 100)}%.</p>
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
          <article key={p.region} className="border-b border-th-hair py-3">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-th-label font-semibold text-th-muted">{p.label}</h4>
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
