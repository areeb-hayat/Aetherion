/** Training (S9): a unit's skills and its exercises, and the national doctrine. Bare; the figures are store/training's. */
import { FlagRow } from '@/ui/Country';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { turnsText } from '@/lib/turnText';
import { money } from '@/lib/format';
import { DOCTRINES, DOCTRINE_CHANGE, DOCTRINE_IDS, DRILL, SKILL_LABELS, type DoctrineId, type Skill } from '@/config/combatDictionary';
import { TURN_DAYS } from '@/config/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { useUnitStore } from '@/store/unitStore';
import { adoptDoctrine, doctrineCost, doctrineOf, drillPrice, drillWatchers, drillWhyNot, hostHere, skillLines, useTraining } from '@/store/training';
import type { Unit } from '@/sim/units';

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
const pick = 'min-h-9 w-full rounded-th border border-th-hair bg-th-panel px-1 text-th-row';
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

export function UnitTraining({ unit: u }: { unit: Unit }) {
  const now = useSimStore((s) => s.gameHours);
  useUnitStore((s) => s.rev);
  const lines = skillLines(u), S = useUnitStore.getState();
  const [wanted, setWanted] = useState<Skill | ''>(''), [partner, setPartner] = useState(hostHere(u) ?? ''), [said, setSaid] = useState('');
  const can = lines.filter((l) => l.canDrill).sort((a, b) => a.learnt - b.learnt), skill = can.some((l) => l.skill === wanted) ? (wanted as Skill) : can[0]?.skill;
  const partners = S.exercisePartners(u.id), why = drillWhyNot(u, skill, partner || undefined), watch = partner ? drillWatchers(u.nation, partner) : [];
  return (
    <div data-testid="unit-training" className="space-y-1 text-th-row">
      {lines.length === 0 && <p className="text-th-label text-th-muted">It has no fighting skill to drill; an exercise still seasons it.</p>}
      {lines.map((l) => (
        <div key={l.skill} className="flex items-baseline gap-2 border-b border-th-hair">
          <span className="min-w-0 flex-1">{cap(l.label)}{(l.doctrine !== 0 || l.general !== 0) && <span className="block text-th-label text-th-muted">learnt {l.learnt}{l.doctrine ? `, doctrine ${signed(l.doctrine)}` : ''}{l.general ? `, general ${signed(l.general)}` : ''}</span>}</span>
          <b className="tabular-nums">{l.total}</b>
        </div>
      ))}
      {u.order?.kind === 'EXERCISE' ? (
        <div>
          <p role="status">On exercise{u.order.skill ? `: ${SKILL_LABELS[u.order.skill].toLowerCase()}` : ''}{u.order.partner ? `, with ${nameOf(u.order.partner)}` : ''}. {turnsText(Math.max(1, Math.ceil((u.order.until - now) / 24 / TURN_DAYS)))} left.</p>
          <Button onClick={() => S.halt(u.id)} title="It comes back to the line and has learnt nothing; what it cost is spent">Call it off</Button>
        </div>
      ) : (
        <>
          {can.length > 0 && <select aria-label="Skill to drill" className={pick} value={skill} onChange={(e) => setWanted(e.target.value as Skill)}>{can.map((l) => <option key={l.skill} value={l.skill}>Drill {l.label.toLowerCase()}</option>)}</select>}
          {partners.length > 0 && <select aria-label="Train with" className={pick} value={partner} onChange={(e) => setPartner(e.target.value)}><option value="">On our own</option>{partners.map((p) => <option key={p} value={p}>With {nameOf(p)}</option>)}</select>}
          <p className="text-th-label text-th-muted">{turnsText(DRILL.turns)} off the line. Costs {drillPrice(u)}.</p>
          {watch.length > 0 && <p className="flex flex-wrap items-center gap-2 text-th-label text-th-muted"><FlagRow ids={watch} most={6} />will take it as a threat.</p>}
          <Button disabled={!!why} title={why ?? undefined} onClick={() => { const r = S.exercise(u.id, partner || undefined, skill); setSaid(r.ok ? '' : r.reason ?? 'Not possible'); }}>Begin the exercise</Button>
          {why && <p className="text-th-label">{why}</p>}
        </>
      )}
      {said && <p role="status" className="text-th-label">{said}</p>}
    </div>
  );
}

const DOCTRINE_ICON: Record<DoctrineId, PaintedName> = { manoeuvre: 'armour', depth: 'dig', firepower: 'gun', sea: 'ship', air: 'jet', people: 'infantry' };
export function DoctrinePicker() {
  useTraining((s) => s.doctrine);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const us = playerActor(), [said, setSaid] = useState('');
  if (!us) return null;
  const now = doctrineOf(us), cost = doctrineCost(us), short = useSimStore.getState().treasury < cost;
  return (
    <div data-testid="doctrine" className="space-y-2 text-th-row">
      <p className="text-th-label text-th-muted">What the whole army trains for. A change costs {money(cost)}, takes {turnsText(DOCTRINE_CHANGE.turns)} to learn, and cannot be changed again for {turnsText(DOCTRINE_CHANGE.again)}. Until it is learnt our battles are less certain.{now.locked > 0 && ` We can change again in ${turnsText(now.locked)}.`}</p>
      {DOCTRINE_IDS.map((id) => {
        const d = DOCTRINES[id], ours = now.id === id;
        return (
          <div key={id} className={`rounded-th border border-th-hair p-2 ${ours ? 'bg-th-header' : 'bg-th-panel'}`}>
            <div className="flex items-center gap-2"><Painted name={DOCTRINE_ICON[id]} size={32} /><b className="flex-1">{d.name}</b>{ours ? <span className="text-th-label">{now.learnt < 1 ? `Ours, ${Math.round(now.learnt * 100)}% learnt` : 'Ours'}</span> : <Button disabled={now.locked > 0 || short} title={now.locked ? `In ${turnsText(now.locked)}` : short ? 'We have too little money' : undefined} onClick={() => { const r = adoptDoctrine(id); setSaid(r.ok ? `The army begins to learn ${d.name.toLowerCase()}` : r.reason ?? 'Not possible'); }}>Adopt</Button>}</div>
            <p className="text-th-label">{d.says}</p>
            <p className="text-th-label text-th-muted">{cap(Object.entries(d.skills).map(([k, v]) => `${SKILL_LABELS[k as Skill].toLowerCase()} ${signed(v)}`).join(', '))}</p>
          </div>
        );
      })}
      {said && <p role="status" className="text-th-label">{said}</p>}
    </div>
  );
}
