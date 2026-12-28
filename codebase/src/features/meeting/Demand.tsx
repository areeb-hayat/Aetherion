/** What we demand of a country: one thing asked in private, or several with a threat behind them. Laid on the paper of the meeting (docs/SPEC_CLEAR_PLAY.md 9). */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { useMemo, useState } from 'react';
import { Button } from '@/ui/kit';
import { answerAcross, borderLand, demandOdds, demandProblem, demandWords, privateDemand, sendUltimatum, useStatecraft } from '@/store/statecraft';
import type { Demand, DemandId } from '@/sim/dialogue';
import { ULTIMATUM } from '@/config/diplomacyDictionary';
import { turnWord } from '@/lib/turnText';
import { TURN_DAYS } from '@/config/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';

const MONEY: [DemandId, string, PaintedName][] = [['TRIBUTE', 'pay an indemnity', 'money'], ['LIFT_SANCTIONS', 'lift its sanctions', 'sanctionOff'], ['RETURN_LAND', 'return the land it took', 'map'], ['HALT_PROGRAMME', 'give up its nuclear programme', 'URANIUM'], ['REGIME', 'change its government', 'council'], ['VASSAL', 'become our vassal', 'unrecognise']];

/** `run`: does it through the meeting, which shows what it did to how they see us. */
export function DemandPaper({ us, them, run }: { us: string; them: string; run: (says: string, go: () => { ok: boolean; reason?: string; reply?: string }) => void }) {
  const [picked, setPicked] = useState<DemandId[]>([]), [pids, setPids] = useState<number[]>([]), [how, setHow] = useState<'CEDE_LAND' | 'DEMILITARISE'>('CEDE_LAND'), [turns, setTurns] = useState(4);
  useStatecraft((s) => s.ultimatums);
  const here = useUIStore((s) => s.selectedProvinceId), rev = useWorldStore((s) => s.sovereigntyRev), near = useMemo(() => borderLand(us, them, here), [us, them, here, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const land = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '?';
  const demands: Demand[] = [...(pids.length ? [{ id: how, pids }] : []), ...picked.map((id) => ({ id }))];
  const bad = demandProblem(us, them, demands), odds = !bad ? demandOdds(us, them, demands) : null, sent = useStatecraft.getState().ultimatums.find((u) => u.from === us && u.to === them);
  if (sent) return <p>{sent.state === 'refused' ? `They refused our ultimatum. Act on it within ${turnWord(Math.max(7, ((sent.actBy ?? 0) - useSimStore.getState().gameHours) / 24))}, or everybody will know it was a bluff.` : 'They offered less than we asked: the letter lies on the table.'} It asked them to {sent.demands.map(demandWords).join('; ')}.</p>;
  return (
    <div data-testid="demand" className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-2">{MONEY.map(([id, label, icon]) => <button key={id} type="button" aria-pressed={picked.includes(id)} onClick={() => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))} className={`flex min-h-11 items-center gap-2 px-2 py-1 text-left leading-tight ${picked.includes(id) ? 'bg-th-action text-th-onAction' : 'bg-th-header text-th-ink'}`}><Painted name={icon} size={24} />{label}</button>)}</div>
      {near.length > 0 && <p className="flex flex-wrap items-center gap-2">
        <select className="meet-pick" value={how} onChange={(e) => setHow(e.target.value as 'CEDE_LAND')} aria-label="What to do with the land"><option value="CEDE_LAND">Hand over</option><option value="DEMILITARISE">Keep troops out of</option></select>
        {near.map((p) => <label key={p} className="inline-flex items-center gap-1"><input type="checkbox" checked={pids.includes(p)} onChange={() => setPids((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]))} />{land(p)}</label>)}
      </p>}
      {demands.length > 0 && (bad ? <p className="text-th-war">{bad}</p> : odds && <p><b>{odds.says}</b> ({Math.round(odds.chance * 100)}%). <span className="text-th-muted">{odds.reasons.slice(0, 4).map((r) => `${r.label} ${r.points > 0 ? '+' : ''}${Math.round(r.points * 100)}`).join(', ')}</span></p>)}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!!bad || demands.length !== 1} title="One thing at a time, with no threat behind it" onClick={() => run('Asked in private', () => { const r = privateDemand(them, demands[0]); return r.ok ? { ok: true, reply: '“Between us: yes.”' } : r; })}>Ask in private</Button>
        <Button kind="danger" disabled={!!bad} title={`Refused, it is a fair reason for a war over this and no more. If we then do nothing for ${turnWord(ULTIMATUM.act * TURN_DAYS)}, we lose ${ULTIMATUM.bluff.prestige} prestige.`} onClick={() => run('Sent an ultimatum', () => { const r = sendUltimatum(them, demands, turns); if (!r.ok) return r; const a = answerAcross(them); setPicked([]); setPids([]); return { ok: true, reply: a === 'gave in' ? '“You leave us no choice. We give in.”' : a === 'offers less' ? '“We could give a part of it.” Their offer lies on the table.' : '“Never.” They refuse.' }; })}>Give an ultimatum</Button>
        <label className="inline-flex items-center gap-2">to act on within<select className="meet-pick" value={turns} onChange={(e) => setTurns(Number(e.target.value))} aria-label="Deadline">{[2, 4, 8, 12].map((t) => <option key={t} value={t}>{turnWord(t * TURN_DAYS)}</option>)}</select></label>
      </div>
    </div>
  );
}
