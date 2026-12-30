/** Internal security: budgets, laws, armed groups, attacks, foreign agents. */
import { Place } from '@/ui/Place';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { contaminationView } from '@/sim/nuclearChannel';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useState } from 'react';
import { Button, Chip, Meter } from '@/ui/kit';
import { useSecurity, guardMoney, securityView, terrorView, setDial, setLaw, crackdown, type Dial, type Law } from '@/store/security';
import { money, gameDate } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { LEVEL_OF_US } from '@/config/agents';
import { cellsOf, sendOff, watchers } from '@/store/agents';
import { AGENTS } from '@/config/agents';
import { useAgents } from '@/store/agentState';
import { playerActor } from '@/store/diplomacyStore';
import { openTable } from '@/store/meeting';
import { FlagRow } from '@/ui/Country';
import { Section, Empty, useDay } from './common';

const DIALS: [Dial, string][] = [['police', 'Police'], ['intel', 'Guard'], ['counterTerror', 'Counter-terror']];

const DIAL_ICON: Record<Dial, PaintedName> = { police: 'police', intel: 'spy', counterTerror: 'guard' };
const LAW_ICON: Record<Law, PaintedName> = { surveillance: 'camera', detention: 'cuffs', emergency: 'siren' };

/** One service or law, as steps that rise: a click sets it. */
function Levels({ icon, label, count, value, onPick, says }: { icon: PaintedName; label: string; count: number; value: number; onPick: (n: number) => void; says: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-th-hair pb-2 text-th-row">
      <Painted name={icon} size={32} />
      <span className="min-w-0 flex-1"><b className="block">{label}</b><span className="block text-th-label text-th-muted">{says}</span></span>
      {Array.from({ length: count }, (_, n) => (
        <button key={n} aria-label={`${label}: ${n} of ${count - 1}`} aria-pressed={n === value} onClick={() => onPick(n)} className="flex h-9 w-7 items-end justify-center pb-1 hover:bg-th-hair"><span className={`w-5 ${n <= value ? 'bg-th-action' : 'bg-th-hair ring-1 ring-th-line'}`} style={{ height: 8 + n * 6 }} /></button>
      ))}
    </div>
  );
}

/** What our Guard believes others know of us, and whom it has caught. */
function WhatTheyKnow() {
  useAgents((s) => s.held); useAgents((s) => s.nets);
  const list = watchers(), held = useAgents.getState().held.filter((h) => h.by === playerActor()), nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
  return (
    <Section title="What others know of us">
      {!list.length && <Empty>Our Guard has marked nobody. A stronger Guard sees more.</Empty>}
      {list.slice(0, 8).map((w) => <p key={w.who} data-watcher={w.who} className="flex items-center gap-2 border-b border-th-hair py-2 text-th-row"><FlagRow ids={[w.who]} /><span className="min-w-0 flex-1"><b>{nm(w.who)}</b> knows {LEVEL_OF_US[w.level]}</span><span className="text-th-label text-th-muted">{w.sure ? `caught ${w.turns ? `${turnsText(w.turns)} ago` : 'this turn'}` : 'we believe'}</span></p>)}
      {held.length > cellsOf(playerActor() ?? '') && <p className="py-2 text-th-row text-th-war">Our police stations have cells for {cellsOf(playerActor() ?? '')} of the {held.length} we hold. The rest slip away within {turnsText(AGENTS.cells.slips)}: build a police station.</p>}
      {held.map((h) => <div key={h.id} data-held={h.from} className="flex flex-wrap items-center gap-2 border-b border-th-hair py-2 text-th-row"><p className="flex w-full items-center gap-2"><Painted name="cuffs" size={24} /><span>An agent of <b>{nm(h.from)}</b> in our prison</span></p><Button onClick={() => sendOff(h.id, 'public')}>Make public</Button><Button onClick={() => openTable(h.from, { partner: h.from, turns: 1, give: [{ kind: 'agent' }], get: [] })}>Trade him</Button><Button onClick={() => sendOff(h.id, 'expel')}>Expel</Button></div>)}
    </Section>
  );
}

export function SecurityTab({ nation }: { nation: string }) {
  useDay();
  useSecurity((s) => s.posture);
  useSecurity((s) => s.groups);
  const [error, setError] = useState('');
  const view = securityView(nation);
  const terror = terrorView(nation);
  const report = (r: { ok: boolean; reason?: string }) => setError(r.ok ? '' : r.reason ?? '');
  const groups = terror.groups.filter((g) => !g.crushed);

  return (
    <>
      {error && <p role="status" className="mb-2 text-th-row font-semibold">{error}</p>}
      <Section title={`Budgets and laws: ${money(view.costPerYear)} a year`}>
        {DIALS.map(([id, label]) => (
          <Levels key={id} icon={DIAL_ICON[id]} label={label} count={4} value={view.levels[id].level} says={id === 'intel' ? `${view.levels[id].label}, ${money(guardMoney(nation))} a turn. Catches foreign agents` : view.levels[id].label} onPick={(n) => report(setDial(id, n))} />
        ))}
        {(Object.keys(view.laws) as Law[]).map((id) => (
          <Levels key={id} icon={LAW_ICON[id]} label={view.laws[id].label} count={3} value={view.laws[id].level} says={view.laws[id].says} onPick={(n) => report(setLaw(id, n))} />
        ))}
        <Meter label="Freedom" value={view.freedom / 100} />
        <Meter label="Plots found" value={view.detection} />
        <Meter label="Terror threat" value={view.threat / 100} tone="war" />
        {view.says.map((s) => <p key={s} className="text-th-label text-th-muted">{s}</p>)}
      </Section>

      <WhatTheyKnow />

      <Section title="Armed groups">
        {groups.length === 0 && <Empty>No active groups.</Empty>}
        {groups.map((g) => (
          <article key={g.id} className="border-b border-th-hair py-3">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-th-row font-semibold">{g.name}</h4>
              <Chip tone="war">{g.cause}</Chip>
            </div>
            <Meter label="Strength" value={g.strength / 100} tone="war" />
            <p className="text-th-label text-th-muted">Cells in {g.cellProvinces.length} provinces{g.backers.length ? `. Backed by ${g.backers.join(', ')}` : ''}.</p>
            <Button className="mt-1" title="Costs money and goodwill" onClick={() => report(crackdown(g.id))}>Crack down</Button>
          </article>
        ))}
        {terror.incidents.slice(0, 5).map((i) => (
          <p key={i.id} className="text-th-label"><span className="text-th-muted">{gameDate(i.at)}</span> {i.text}</p>
        ))}
      </Section>

      {contaminationView(useSimStore.getState().gameHours).length > 0 && (
        <Section title="Poisoned ground">
          {contaminationView(useSimStore.getState().gameHours).slice(0, 8).map((c) => (
            <p key={c.pid} className="text-th-label"><b><Place pid={c.pid} /></b> {Math.round(c.level * 100)}%. {c.note}</p>
          ))}
        </Section>
      )}

    </>
  );
}
