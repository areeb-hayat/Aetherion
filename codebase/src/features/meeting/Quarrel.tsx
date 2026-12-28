/** Where a quarrel stands, how to calm it, and the way out of an old hatred: read in the drawer, done at the table (docs/SPEC_CLEAR_PLAY.md 9b). */
import { useState } from 'react';
import { PATH, QUARREL, STEP_LABEL, STEP_SAYS } from '@/config/quarrel';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { oldHatred } from '@/sim/diplomacy';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { angered, ANGER, atStake, joiners } from '@/store/embargo';
import { never, oldEnemies, pathBlock, propose, settlePrice, stageOf, verdict, type Settle } from '@/store/peacePath';
import { calm, calmOdds, calmPrice, hostFor, stepOf, turnsToNext, whyWords, type Calming } from '@/store/quarrel';
import { liftedOf, quarrelOf, useQuarrels } from '@/store/quarrelState';
import { useSimStore } from '@/store/simStore';
import { borderLand, demandWords, giveAfterAll, stillAsked } from '@/store/statecraft';
import { useWorldStore } from '@/store/worldStore';
import { FlagRow } from '@/ui/Country';
import { Button } from '@/ui/kit';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Num } from './Num';

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
type Run = (says: string, go: () => { ok: boolean; reason?: string; reply?: string }) => void;
const went = (r: { ok: boolean; says: string }) => (r.ok ? { ok: true, reply: `“${r.says}.”`.replace('..', '.') } : { ok: false, reason: r.says });

function Track({ labels, at, war, testid }: { labels: readonly string[]; at: number; war?: boolean; testid: string }) {
  return <ol data-testid={testid} data-at={at} className="step-track">{labels.map((l, i) => <li key={l} data-on={i <= at || undefined} data-now={i === at || undefined} data-war={war || undefined}>{l}</li>)}</ol>;
}
/** Calm to War, where we stand, why, and what comes next. Nothing while all is calm. */
export function QuarrelTrack({ them, always = false }: { them: string; always?: boolean }) {
  useQuarrels((s) => s.quarrels); useSimStore((s) => Math.floor(s.gameHours / 168));
  const us = playerActor() ?? '', step = stepOf(us, them), q = quarrelOf(us, them), left = turnsToNext(us, them);
  if (!step && !always) return null;
  return (
    <div data-testid="quarrel" className="text-th-row">
      <p className="pb-1 text-th-label font-semibold">The quarrel between us</p>
      <Track testid="quarrel-track" labels={STEP_LABEL} at={step} war />
      <p className="pt-1 text-th-label">{q ? `${whyWords(q).replace(/^“?[a-z]/, (c) => c.toUpperCase())}.` : STEP_SAYS[step]}</p>
      {q && <p className="text-th-label text-th-muted">{left ? `${STEP_LABEL[q.step + 1]} in ${turnsText(left)} at the earliest` : `${STEP_LABEL[q.step + 1]} may come any turn`}. Left alone, it cools by itself.</p>}
    </div>
  );
}

interface Way { id: string; icon: PaintedName; label: string; says: string; price?: number; go: () => { ok: boolean; reason?: string; reply?: string }; no?: string | null }
/** Everything that would calm it at the step it stands on. */
export function CalmPaper({ them, run }: { them: string; run: Run }) {
  const us = playerActor() ?? '', q = quarrelOf(us, them); if (!q) return <p>There is nothing to calm.</p>;
  const D = useDiplomacyStore.getState(), asks = stillAsked(them, us), host = hostFor(them), ways: Way[] = [];
  const ban: Record<string, 'EMBARGO' | 'SANCTIONS'> = { lift_embargo: 'EMBARGO', lift_sanctions: 'SANCTIONS' };
  const act = (id: string, icon: PaintedName, label: string, says: string) => { if (!(QUARREL.calms[id] ?? []).includes(q.step) || (ban[id] && !(D.sanctions[`${us}>${them}`] ?? []).includes(ban[id]))) return; const a = D.availability(id, them); ways.push({ id, icon, label, says, no: a.ok ? null : a.reason ?? 'Not now', go: () => useDiplomacyStore.getState().act(id, them) }); };
  const ask = (how: Calming, icon: PaintedName, label: string, says: string) => ways.push({ id: how, icon, label, says: `${says} ${Math.round(calmOdds(them, how) * 100)}% that they agree`, price: calmPrice(how), go: () => went(calm(them, how)) });
  if (asks.length) ways.push({ id: 'give', icon: 'pledge', label: 'Do what they asked', says: `We ${asks.map(demandWords).join('; ')}. The quarrel is over`.replace('its', 'our'), go: () => went(giveAfterAll(them)) });
  act('envoy', 'talk', 'Send an envoy', 'The quarrel falls a step');
  act('lift_embargo', 'embargoOff', 'Trade with them again', 'The quarrel falls a step');
  act('lift_sanctions', 'sanctionOff', 'Lift our sanctions', 'The quarrel falls a step');
  if (q.step === 2) { ask('talks', 'talk', 'Ask for talks', 'The two of us alone.'); if (host) ask('host', 'support', `Ask ${nameOf(host)} to host talks`, 'Both of us like them.'); }
  if (q.step === 3) ask('apart', 'borderOpen', 'Both pull back', `Neither side can attack for ${turnsText(QUARREL.apart)}.`);
  act('summit', 'talk', 'Meet their leader', 'The quarrel falls a step');
  return (<>
    <QuarrelTrack them={them} />
    <div data-testid="calm-ways">{ways.map((w) => <button key={w.id} type="button" data-calm={w.id} disabled={!!w.no} className="meet-line" onClick={() => run(w.label, w.go)}><Painted name={w.icon} size={24} /><span className="min-w-0 flex-1"><b>{w.label}</b><small className="text-th-muted">{w.no ?? w.says}</small></span>{w.price ? <span className="inline-flex items-center gap-1 text-th-label font-semibold"><Painted name="influence" size={16} />{w.price}</span> : null}</button>)}</div>
  </>);
}

const cost = (s: Settle) => (s.kind === 'money' ? `We pay ${money(s.sum ?? 0)}` : s.kind === 'land' ? `We hand over ${useWorldStore.getState().provinces.get(s.pid ?? -1)?.name ?? 'a province'}` : 'The border stays as it is, for good');
/** The five steps, and how much of the old hatred is gone. Only between old enemies. */
export function PathStrip({ them }: { them: string }) {
  useQuarrels((s) => s.paths);
  const us = playerActor() ?? ''; if (!us || !oldEnemies(us, them)) return null;
  const at = stageOf(us, them), gone = Math.round(liftedOf(us, them)), all = Math.round(-oldHatred(us, them));
  return (
    <div data-testid="path-strip" className="text-th-row">
      <p className="flex items-baseline justify-between pb-1 text-th-label"><b>The way to friendship</b><span className="text-th-muted">{Math.round((all * gone) / 100)} of {all} old hatred gone</span></p>
      <Track testid="path-track" labels={PATH.map((p) => p.label)} at={at - 1} />
      {at < PATH.length && <p className="pt-1 text-th-label">{never(them) ? 'Its leader never will. Another one may.' : pathBlock(us, them) ?? `Next: ${PATH[at].label.toLowerCase()}. We can ask now.`}</p>}
    </div>
  );
}
/** The next step, laid on the paper: what it does, what it needs, whether they would. */
export function PathPaper({ them, run }: { them: string; run: Run }) {
  const us = playerActor() ?? '', at = stageOf(us, them), row = PATH[at], near = borderLand(them, us, null), fair = settlePrice(them, us);
  const [kind, setKind] = useState<Settle['kind']>('line'), [sum, setSum] = useState(() => Math.max(1e6, fair ?? 1e9)), [pid, setPid] = useState<number | undefined>(near[0]);
  if (!row) return <><PathStrip them={them} /><p>We are friends now. Nothing of the old hatred is left between us.</p></>;
  const block = pathBlock(us, them), how: Settle | undefined = at === 3 ? { kind, ...(kind === 'money' ? { sum } : {}), ...(kind === 'land' ? { pid } : {}) } : undefined, v = verdict(them, us, how);
  return (<>
    <PathStrip them={them} />
    <p>{row.does} It takes <b>{Math.round((-oldHatred(us, them) * row.lifts) / 100)}</b> off the old hatred, for good.</p>
    {at === 3 && <div className="flex flex-wrap items-center gap-2" data-testid="settle">
      <select className="meet-pick" value={kind} onChange={(e) => setKind(e.target.value as Settle['kind'])} aria-label="How it is settled"><option value="line">The border as it is</option><option value="money">We pay for it</option>{near.length > 0 && <option value="land">We hand over land</option>}</select>
      {kind === 'money' && <Num label="Sum" before="$" after="M" value={sum / 1e6} onChange={(n) => setSum(Math.max(0, Math.round(n * 1e6)))} />}
      {kind === 'land' && <select className="meet-pick" value={pid} onChange={(e) => setPid(Number(e.target.value))} aria-label="Which province">{near.map((p) => <option key={p} value={p}>{useWorldStore.getState().provinces.get(p)?.name ?? '?'}</option>)}</select>}
      <span className="text-th-muted">{cost(how!)}.</span>
    </div>}
    <p data-testid="path-verdict" className={block ? '' : v.yes ? 'text-th-good' : 'text-th-war'}><b>{block ? 'Not yet' : v.yes ? 'They would agree' : 'They would refuse'}:</b> {block ? `${block[0].toLowerCase()}${block.slice(1)}` : v.never ? 'its leader never will. Another one may' : v.yes ? 'they are ready for it' : `they need to like and trust us more, by about ${Math.max(1, Math.round((v.need - v.score) / 0.35))} regard${at === 3 && fair !== null && kind !== 'land' ? `, or ${money(fair)}` : ''}`}.</p>
    <p>It costs <b>{row.price} Influence{kind === 'money' && at === 3 ? ` and ${money(sum)}` : ''}</b>. Sanctions, an embargo or a shut border throw us two steps back; a war, to the start.</p>
    <div className="flex justify-end pt-1"><Button data-do="path" kind="primary" disabled={!!block} title={block ?? undefined} onClick={() => run(row.label, () => went(propose(them, how)))}>{v.yes || block ? 'Propose it' : 'Ask all the same'}</Button></div>
  </>);
}
/** What an embargo on them ends, before it is pressed, and who takes a side. */
export function EmbargoList({ them }: { them: string }) {
  const us = playerActor() ?? '', list = atStake(them), with_ = joiners(us, them), against = angered(us, them);
  return (<div data-testid="embargo-list" className="text-th-row">
    <p className="font-semibold">What ends</p>
    {list.length ? <div className="hud-scroll max-h-44 overflow-y-auto">{list.map((x) => <p key={x.id} data-stake={x.id} className="flex items-baseline justify-between gap-3 border-b border-th-hair py-1 last:border-b-0"><span>{x.says}</span><b className="shrink-0 text-th-label text-th-war">{x.when}</b></p>)}</div> : <p className="text-th-muted">Nothing runs between us.</p>}
    {with_.length > 0 && <p className="flex flex-wrap items-center gap-2 pt-2">Will join us: <FlagRow ids={with_} most={8} /></p>}
    {against.length > 0 && <p className="flex flex-wrap items-center gap-2 pt-2">Its friends, who will like us {-ANGER} less: <FlagRow ids={against} most={8} /></p>}
    <p className="pt-1 text-th-muted">To lift it later brings none of this back.</p>
  </div>);
}
