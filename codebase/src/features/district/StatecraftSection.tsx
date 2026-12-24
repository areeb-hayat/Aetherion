/** Treaties, demands and other people's wars (S7), inside "Where we stand". Bare on purpose (screens: S13). */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Country, FlagRow } from '@/ui/Country';
import { TREATY_ICON } from '@/ui/treatyIcons';
import { useMemo, useState } from 'react';
import { Button } from '@/ui/kit';
import { borderLand, breakPact, captivesOf, coalitionAgainst, demandOdds, demandProblem, demandWords, giveNotice, infamyOf, lordOf, mediateWar, pactsWith, privateDemand, releasePrisoners, sendUltimatum, useStatecraft, worldOpinionOf, worldWord } from '@/store/statecraft';
import { trustOf } from '@/store/reputation';
import type { Demand, DemandId } from '@/sim/dialogue';
import { ULTIMATUM } from '@/config/diplomacyDictionary';
import { turnWord } from '@/lib/turnText';
import { TURN_DAYS } from '@/config/stockpiles';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';

const MONEY: [DemandId, string, PaintedName][] = [['TRIBUTE', 'pay an indemnity', 'money'], ['LIFT_SANCTIONS', 'lift its sanctions', 'sanctionOff'], ['RETURN_LAND', 'return the land it took', 'map'], ['HALT_PROGRAMME', 'give up its nuclear programme', 'URANIUM'], ['REGIME', 'change its government', 'council'], ['VASSAL', 'become our vassal', 'unrecognise']];

export function StatecraftSection({ us, them }: { us: string; them: string }) {
  const [picked, setPicked] = useState<DemandId[]>([]);
  const [pids, setPids] = useState<number[]>([]);
  const [how, setHow] = useState<'CEDE_LAND' | 'DEMILITARISE'>('CEDE_LAND');
  const [turns, setTurns] = useState(4);
  const [said, setSaid] = useState('');
  useStatecraft((s) => s.pacts); useStatecraft((s) => s.ultimatums);
  const wars = useDiplomacyStore((s) => s.wars), here = useUIStore((s) => s.selectedProvinceId), rev = useWorldStore((s) => s.sovereigntyRev);
  const near = useMemo(() => borderLand(us, them, here), [us, them, here, rev]);
  const name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id, land = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '?';
  const demands: Demand[] = [...(pids.length ? [{ id: how, pids }] : []), ...picked.map((id) => ({ id }))];
  const bad = demandProblem(us, them, demands), odds = !bad ? demandOdds(us, them, demands) : null, sent = useStatecraft.getState().ultimatums.find((u) => u.from === us && u.to === them);
  const theirWars = Object.entries(wars).filter(([k, w]) => k.split('|').includes(them) && w.attacker !== us && w.defender !== us), lord = lordOf(them), against = coalitionAgainst(them);
  return (
    <div className="mt-2 border-t border-th-hair pt-1 text-th-label">
      <p>They trust us {Math.round(trustOf(them, us))} of 100. The world finds them {worldWord(worldOpinionOf(them))} ({Math.round(worldOpinionOf(them))} of 100{infamyOf(them) >= 1 ? `, bad name ${Math.round(infamyOf(them))}` : ''}) and us {worldWord(worldOpinionOf(us))} ({Math.round(worldOpinionOf(us))}).</p>
      {lord && <p>They are a vassal of {lord === us ? 'ours' : name(lord)}.</p>}
      {against && <p className="flex flex-wrap items-center gap-2">A coalition stands against them <FlagRow ids={against.members} /></p>}
      {pactsWith(them).map((p) => (
        <div key={p.type} className="mt-1">
          <p className="flex items-start gap-2"><Painted name={TREATY_ICON[p.type]} size={24} /><span><b>{p.label}</b>. {p.oblige} {p.runs}.</span></p>
          <p className="text-th-muted">{p.notice}. {p.breaking}.</p>
          {p.type !== 'VASSAL' && <Button onClick={() => setSaid(giveNotice(us, them, p.type).reason ?? 'Notice given')}>Give notice</Button>} <Button kind="danger" onClick={() => setSaid(breakPact(us, them, p.type).reason ?? 'Torn up')}>Break it now</Button>
        </div>
      ))}
      <p className="mt-1 font-semibold">Demand that they</p>
      {near.length > 0 && <p>
        <select className="bg-transparent" value={how} onChange={(e) => setHow(e.target.value as 'CEDE_LAND')} aria-label="What to do with the land"><option value="CEDE_LAND">hand over</option><option value="DEMILITARISE">keep troops out of</option></select>{' '}
        {near.map((p) => <label key={p} className="mr-2 inline-flex items-center gap-1"><input type="checkbox" checked={pids.includes(p)} onChange={() => setPids((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]))} />{land(p)}</label>)}
      </p>}
      <div className="grid grid-cols-3 gap-2 py-1">{MONEY.map(([id, label, icon]) => <button key={id} aria-pressed={picked.includes(id)} onClick={() => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))} className={`flex min-h-20 flex-col items-center gap-1 rounded-th px-1 py-2 text-center leading-tight ${picked.includes(id) ? 'bg-th-hair font-semibold ring-2 ring-th-action' : 'bg-th-header hover:brightness-95'}`}><Painted name={icon} size={32} />{label}</button>)}</div>
      {demands.length > 0 && (bad ? <p className="text-th-war">{bad}</p> : odds && <><p><b>{odds.says}</b> ({Math.round(odds.chance * 100)}%).</p>{odds.reasons.slice(0, 4).map((r) => <p key={r.label} className="text-th-muted">{r.points > 0 ? '+' : ''}{Math.round(r.points * 100)}: {r.label}</p>)}
        <p className="text-th-muted">If they refuse we have a fair reason for a war over this and no more. If we then do nothing for {turnWord(ULTIMATUM.act * TURN_DAYS)}, we lose {ULTIMATUM.bluff.prestige} prestige and nobody will believe our next threat.</p></>)}
      {sent ? <p>{sent.state === 'refused' ? 'They refused our ultimatum.' : 'Our ultimatum is with them.'} It asks them to {sent.demands.map(demandWords).join('; ')}.</p> : (
        <p className="flex flex-wrap items-center gap-1">
          <select className="bg-transparent" value={turns} onChange={(e) => setTurns(Number(e.target.value))} aria-label="Deadline">{[2, 4, 8, 12].map((t) => <option key={t} value={t}>{turnWord(t * TURN_DAYS)}</option>)}</select>
          <Button kind="danger" disabled={!!bad} onClick={() => { const r = sendUltimatum(them, demands, turns); setSaid(r.reason ?? 'Sent'); if (r.ok) { setPicked([]); setPids([]); } }}>Send an ultimatum</Button>
          <Button disabled={!!bad || demands.length !== 1} title="One thing at a time, with no threat behind it" onClick={() => setSaid(privateDemand(them, demands[0]).reason ?? 'They agree')}>Ask in private</Button>
        </p>
      )}
      {captivesOf(us, them) > 0 && <Button onClick={() => setSaid(releasePrisoners(them).reason ?? 'Sent home')}>Send their {captivesOf(us, them).toLocaleString('en-US')} prisoners home</Button>}
      {theirWars.map(([k, w]) => <p key={k} className="flex flex-wrap items-center gap-2 py-1"><Country id={w.attacker} /><Painted name="war" size={20} title="at war with" /><Country id={w.defender} /><Button icon="talk" onClick={() => setSaid(mediateWar(k).reason ?? 'They will talk')}>Offer to host talks</Button></p>)}
      {said && <p className="font-semibold">{said}</p>}
    </div>
  );
}
