/** Our wars, one board each: what it is for, who is winning and why, who still wants to fight, and what can be done now (docs/SPEC_DOMINATION.md 12.1). */
import { useState } from 'react';
import { PEACE } from '@/config/peace';
import { GOALS } from '@/config/warGoals';
import { CallFriends } from '@/features/drawers/PeaceTable';
import { colorsOf } from '@/features/hud/sides';
import { compact, money, pct } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { pairKey } from '@/sim/diplomacy';
import { showBattle } from '@/store/askOrder';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { activeBattles } from '@/store/landWar';
import { openPage } from '@/store/pages';
import { offerFor, openPeace } from '@/store/peaceDesk';
import { canSettle, handOf, settle } from '@/store/peaceTable';
import { useDialogueStore } from '@/store/dialogueStore';
import { useSimStore } from '@/store/simStore';
import { aimsHeld, goalWords, useStatecraft } from '@/store/statecraft';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { guessed, knownSide, useWarLosses, warLoss, type Tally } from '@/store/warLosses';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { Country, FlagRow } from '@/ui/Country';
import { Flag } from '@/ui/Flag';
import { Button } from '@/ui/kit';
import { Painted } from '@/ui/icons/Painted';
import { AlliesAtWar, WarsWeHelp } from './Allies';
import { ScoreBar } from './ScoreBar';
import './peace.css';

const N = (id: string) => useWorldStore.getState().nations.get(id);
const Will = ({ left, color }: { left: number; color: string }) => <span className="war-will" role="img" aria-label={`Will to fight ${pct(left, 0)}`}><i style={{ width: pct(left, 0), background: color }} /></span>;

function Talks({ pk, us, foe }: { pk: string; us: string; foe: string }) {
  const talks = useDiplomacyStore((s) => s.peace[pk]), h = useSimStore((s) => s.gameHours), [said, setSaid] = useState(''), d = useDiplomacyStore.getState();
  const left = (days: number) => turnWord(Math.max(0, days - (h - (talks?.since ?? h)) / 24));
  if (!talks) return <div className="war-talks"><p>The guns speak. Asking for a ceasefire stops them while we talk.</p>{said && <p role="status">{said}</p>}<Button data-testid="ask-ceasefire" onClick={() => { const ch = d.openContact(pk, us, h); setSaid(ch === null ? 'Nobody carries the message now.' : ch === 'PUBLIC' ? `Everybody has heard that we want to stop (${PEACE.contact.standing.PUBLIC} standing).` : 'The message goes to them quietly.'); }}>Ask for a ceasefire</Button></div>;
  if (talks.stage === 'CONTACT') return <div className="war-talks"><p>We asked for a ceasefire. {N(foe)?.name} has {left(PEACE.contact.windowDays)} to answer.</p></div>;
  if (talks.stage === 'RATIFICATION') return <div className="war-talks"><p><b>The terms are agreed.</b> Both parliaments vote on them in {left(PEACE.ratification.days)}.</p></div>;
  return (
    <div className="war-talks"><p><b>The guns are silent.</b> {pct(talks.stability, 0)} sure to hold{talks.mediator && <>, with <Country id={talks.mediator}>{N(talks.mediator)?.name}</Country> as host</>}. It wears out until terms are signed.</p>{said && <p role="status">{said}</p>}
      <div className="flex gap-2"><Button onClick={() => { d.renewCeasefire(pk, h); setSaid('Both sides signed on for longer.'); }}>Renew the ceasefire</Button><Button kind="danger" onClick={() => d.abandonTalks(pk, us, h)}>Fight on</Button></div></div>
  );
}

function WarCard({ pk, us, wide }: { pk: string; us: string; wide: boolean }) {
  const w = useDiplomacyStore((s) => s.wars[pk]), h = useSimStore((s) => s.gameHours), [said, setSaid] = useState(''); useStatecraft((s) => s.aims); useUnitStore((s) => s.control); useWarLosses((s) => s.rev); useDialogueStore((s) => s.pending);
  if (!w) return null;
  const att = w.attacker === us, foe = att ? w.defender : w.attacker, aim = useStatecraft.getState().aims[pk], done = aim ? aimsHeld(pk, aim.who === w.attacker ? 'attacker' : 'defender') : 0, hand = handOf(pk, us), colors = colorsOf(us, foe), offer = offerFor(pk), loss = warLoss(pk);
  const mine = att ? 'a' : 'd', other = att ? 'd' : 'a', num = (s: 'a' | 'd', k: string, f: (t: Tally) => number) => (loss ? guessed(loss, s, k, f(loss[s])) : 0), sure = !loss || knownSide(loss, other);
  const held = provincesOf(foe).filter((p) => controllerOf(p) === us).length, lost = provincesOf(us).filter((p) => controllerOf(p) === foe).length, fights = activeBattles().filter((b) => controllerOf(b.pid) === us || controllerOf(b.pid) === foe), against = att ? w.defenderAllies : w.attackerAllies;
  const rows: [string, string, string][] = [['Provinces taken', String(held), String(lost)], ['Soldiers lost', compact(num(mine, 'killed', (t) => t.killed)), compact(num(other, 'killed', (t) => t.killed))], ['Civilians killed', compact(num(mine, 'civilians', (t) => t.civilians)), compact(num(other, 'civilians', (t) => t.civilians))]];
  return (
    <article className={`war-card ${wide ? 'is-wide' : ''}`} data-testid="war-card" data-war={pk}>
      <header><Flag iso2={N(us)?.flag ?? null} className="h-8" /><Painted name="war" size={24} /><Flag iso2={N(foe)?.flag ?? null} className="h-8" /><h2>War with {N(foe)?.name}</h2><small>{att ? 'We began it' : 'They began it'} {h - w.since < 168 ? 'this turn' : `${turnWord((h - w.since) / 24)} ago`}</small></header>
      {offer && <button type="button" data-plain data-noorder className="war-offer" onClick={() => openPeace(pk)}><Painted name="talk" size={24} /><span><b>{offer.headline}</b>{offer.detail}</span><u>Look at it on the map</u></button>}
      <div className="war-cols">
        <section>
          <h3>Who is winning</h3><ScoreBar pk={pk} us={us} parts />
          {aim?.goal && <div className="war-goal"><Painted name={GOALS[aim.goal].icon} size={32} /><div><b>{aim.who === us ? 'We want to' : 'They want to'} {goalWords(aim.goal, aim.demands.flatMap((x) => (x.id === 'CEDE_LAND' ? x.pids ?? [] : [])))}</b><span className="war-will"><i style={{ width: pct(done, 0), background: 'var(--th-action)' }} /></span><small>{GOALS[aim.goal].how}: {pct(done, 0)}</small></div></div>}
        </section>
        <section>
          <h3>What it does to both</h3>
          <table className="war-table"><thead><tr><th /><th><Flag iso2={N(us)?.flag ?? null} className="h-5" /></th><th><Flag iso2={N(foe)?.flag ?? null} className="h-5" /></th></tr></thead><tbody>
            <tr><th>Will to fight</th><td><Will left={1 - (hand?.ourWear ?? 0)} color={colors[0]} /></td><td><Will left={1 - (hand?.theirWear ?? 0)} color={colors[1]} /></td></tr>
            {rows.map(([label, a, b]) => <tr key={label}><th>{label}</th><td>{a}</td><td>{!sure && label !== 'Provinces taken' ? `about ${b}` : b}</td></tr>)}
          </tbody></table>
          <button type="button" data-plain data-noorder className="page-link" onClick={() => openPage({ kind: 'war', pk })}>All it has cost</button>
          {against.length > 0 && <p className="flex items-center gap-2 pt-2 text-th-row">With them <FlagRow ids={against} /></p>}
        </section>
        <section>
          <h3>{hand?.says ?? ''}</h3>
          <Button kind="primary" className="w-full" data-testid="open-peace" onClick={() => openPeace(pk)}>Make peace on the map</Button>
          {canSettle(pk, us) && <Button className="mt-2 w-full" onClick={() => { const r = settle(pk); setSaid(r.ok ? 'They agree to stop.' : r.reason ?? ''); }}>We have what we came for: offer to stop</Button>}
          {said && <p role="status" className="pt-2 text-th-row">{said}</p>}
          <Talks pk={pk} us={us} foe={foe} />
          {fights.length > 0 && <Button className="mt-2 w-full" onClick={() => showBattle(fights[0].pid)}>{fights.length === 1 ? 'Show the battle' : `Show the greatest of ${fights.length} battles`}</Button>}
        </section>
      </div>
      <div className="war-friends"><AlliesAtWar pk={pk} us={us} /><CallFriends pk={pk} us={us} /></div>
    </article>
  );
}

/** What is still paid for a war that is over. */
function StillPaid({ us }: { us: string }) {
  const peace = useDiplomacyStore((s) => s.peace), list = Object.entries(peace).filter(([, t]) => t.schedule && (t.schedule.payer === us || t.schedule.payee === us)); if (!list.length) return null;
  return <section className="py-3" data-testid="still-paid"><h3 className="text-th-row font-semibold">Paid after a war</h3>{list.map(([pk, t]) => { const s = t.schedule!, we = s.payer === us, who = we ? s.payee : s.payer; return <p key={pk} className="flex items-center gap-2 border-b border-th-hair py-2 text-th-row"><Flag iso2={N(who)?.flag ?? null} className="h-5" /><span className="min-w-0 flex-1">{we ? `We pay ${N(who)?.name}` : `${N(who)?.name} pays us`} {money(s.each)} each time{we ? '. A missed payment breaks the treaty' : ''}</span><b className="tabular-nums">{s.paid} of {s.of}</b></p>; })}</section>;
}

export function ActiveWars({ playerNation: us, only }: { playerNation: string; /** The war with this one, over the table with them. */ only?: string }) {
  const wars = useDiplomacyStore((s) => s.wars), tired = useDiplomacyStore((s) => s.warFatigue[us] ?? 0), mine = Object.values(wars).filter((w) => (w.attacker === us || w.defender === us) && (!only || w.attacker === only || w.defender === only));
  return (<>
    {!only && <WarsWeHelp us={us} />}
    {mine.map((w) => <WarCard key={pairKey(w.attacker, w.defender)} pk={pairKey(w.attacker, w.defender)} us={us} wide={!only} />)}
    {!only && <StillPaid us={us} />}
    {!mine.length && tired > 0.02 && <p className="py-3 text-th-row text-th-muted">People are still tired of the last war ({pct(tired, 0)}). It feeds unrest, and takes years to fade.</p>}
  </>);
}

/** Every war there was or is that is not on a board above: a click opens what it has cost. */
export function OtherWars({ us }: { us: string }) {
  useWarLosses((s) => s.rev); useStatecraft((s) => s.aims);
  const all = Object.entries(useWarLosses.getState().wars).filter(([, w]) => w.end !== undefined || (w.attacker !== us && w.defender !== us)).sort((a, b) => Number(a[1].end !== undefined) - Number(b[1].end !== undefined) || b[1].since - a[1].since); if (!all.length) return null;
  const side = (id: string) => <span className="flex min-w-0 items-center gap-2"><Flag iso2={N(id)?.flag ?? null} className="h-5" /><span className="truncate">{N(id)?.name}</span></span>;
  return (
    <section data-testid="other-wars" className="pt-4"><h2 className="pb-2 text-th-title font-semibold">Wars of the world</h2>
      <ul>{all.slice(0, 40).map(([pk, w]) => { const aim = w.end === undefined ? useStatecraft.getState().aims[pairKey(w.attacker, w.defender)] : undefined; return (
        <li key={pk}><button data-plain data-noorder type="button" className="other-war" onClick={() => openPage({ kind: 'war', pk })}>
          {side(w.attacker)}<Painted name="war" size={20} />{side(w.defender)}
          <small>{w.end !== undefined ? 'Over' : aim?.goal ? `To ${goalWords(aim.goal, aim.demands.flatMap((x) => (x.id === 'CEDE_LAND' ? x.pids ?? [] : [])))}` : 'Still fought'}, about {compact(Math.round((w.a.killed + w.d.killed + w.a.civilians + w.d.civilians) / 100) * 100)} dead</small></button></li>); })}</ul>
    </section>
  );
}
