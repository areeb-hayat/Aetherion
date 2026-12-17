/** Internal security: budgets, laws, armed groups, attacks, foreign agents. */
import { contaminationView } from '@/sim/nuclearChannel';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useState } from 'react';
import { Button, Chip, Meter } from '@/ui/kit';
import { useSecurity, securityView, terrorView, espionageView, setDial, setLaw, crackdown, type Dial, type Law } from '@/store/security';
import { money, gameDate } from '@/lib/format';
import { Section, Empty, useDay } from './common';

const DIALS: [Dial, string][] = [['police', 'Police'], ['intel', 'Intelligence'], ['counterTerror', 'Counter-terror']];

function Levels({ label, count, value, onPick, says }: { label: string; count: number; value: number; onPick: (n: number) => void; says: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-th-row">
      <span className="w-full text-th-muted">{label}</span>
      {Array.from({ length: count }, (_, n) => (
        <Button key={n} kind={n === value ? 'primary' : 'secondary'} aria-pressed={n === value} onClick={() => onPick(n)}>{n}</Button>
      ))}
      <span className="text-th-label">{says}</span>
    </div>
  );
}

export function SecurityTab({ nation }: { nation: string }) {
  useDay();
  useSecurity((s) => s.posture);
  useSecurity((s) => s.groups);
  const [error, setError] = useState('');
  const view = securityView(nation);
  const terror = terrorView(nation);
  const spies = espionageView(nation);
  const report = (r: { ok: boolean; reason?: string }) => setError(r.ok ? '' : r.reason ?? '');
  const groups = terror.groups.filter((g) => !g.crushed);

  return (
    <>
      {error && <p role="status" className="mb-2 text-th-row font-semibold">{error}</p>}
      <Section title={`Budgets and laws: ${money(view.costPerYear)} a year`}>
        {DIALS.map(([id, label]) => (
          <Levels key={id} label={label} count={4} value={view.levels[id].level} says={view.levels[id].label} onPick={(n) => report(setDial(id, n))} />
        ))}
        {(Object.keys(view.laws) as Law[]).map((id) => (
          <Levels key={id} label={view.laws[id].label} count={3} value={view.laws[id].level} says={view.laws[id].says} onPick={(n) => report(setLaw(id, n))} />
        ))}
        <Meter label="Freedom" value={view.freedom / 100} />
        <Meter label="Plots found" value={view.detection} />
        <Meter label="Terror threat" value={view.threat / 100} tone="war" />
        {view.says.map((s) => <p key={s} className="text-th-label text-th-muted">{s}</p>)}
      </Section>

      <Section title="Armed groups">
        {groups.length === 0 && <Empty>No active groups.</Empty>}
        {groups.map((g) => (
          <article key={g.id} className="border-th border-th-ink bg-th-panel p-2">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-th-row font-bold">{g.name}</h4>
              <Chip tone="war">{g.cause}</Chip>
            </div>
            <Meter label="Strength" value={g.strength / 100} tone="war" />
            <p className="text-th-label text-th-muted">Cells in {g.cellProvinces.length} districts{g.backers.length ? `. Backed by ${g.backers.join(', ')}` : ''}.</p>
            <Button className="mt-1" title="Costs money and goodwill" onClick={() => report(crackdown(g.id))}>Crack down</Button>
          </article>
        ))}
        {terror.incidents.slice(0, 5).map((i) => (
          <p key={i.id} className="text-th-label"><span className="font-mono text-th-muted">{gameDate(i.at)}</span> {i.text}</p>
        ))}
      </Section>

      {contaminationView(useSimStore.getState().gameHours).length > 0 && (
        <Section title="Contaminated ground">
          {contaminationView(useSimStore.getState().gameHours).slice(0, 8).map((c) => (
            <p key={c.pid} className="text-th-label"><b>{useWorldStore.getState().provinces.get(c.pid)?.name}</b> {Math.round(c.level * 100)}%. {c.note}</p>
          ))}
        </Section>
      )}

      <Section title="Spies">
        {spies.against.length + spies.by.length === 0 && <Empty>Nobody has been caught.</Empty>}
        {spies.against.slice(0, 6).map((a) => <p key={a.id} className="text-th-label"><Chip tone="war">Against us</Chip> {a.text}</p>)}
        {spies.by.slice(0, 6).map((a) => <p key={a.id} className="text-th-label"><Chip tone="info">Ours, caught</Chip> {a.text}</p>)}
      </Section>
    </>
  );
}
