/** The two windows of a nuclear weapon (docs/SPEC_DOMINATION.md 6A.4): what it would do and what the world would do, asked twice before it is fired; and what flies at us, before it lands. */
import { useMemo, useRef, useState } from 'react';
import { STRIKE_LABEL, WINTER } from '@/config/nuclear';
import { BombArt } from '@/features/pages/NuclearPage';
import { ProvinceSketch } from '@/features/pages/ProvinceSketch';
import { compact } from '@/lib/format';
import { tiesFrom } from '@/sim/intelligence';
import { answererFor } from '@/sim/nuclear';
import { winterNow } from '@/sim/nuclearChannel';
import { zoneById } from '@/sim/zones';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { answering, seesComing, useNuclearStore, verdicts, type Verdict } from '@/store/nuclearStore';
import { blastPlan, blastRings } from '@/store/nukeBlast';
import { useNukeAsk } from '@/store/nukeAsk';
import { useSimStore } from '@/store/simStore';
import { arrives, loadedCount, shooters, typeLabel, type Carrier } from '@/store/warheads';
import { useWorldStore } from '@/store/worldStore';
import { zoneWords } from '@/store/zoneStrike';
import { useTurns } from '@/store/turns';
import { Flag } from '@/ui/Flag';
import { useSheet } from '@/ui/sheet';
import '@/features/meeting/meeting.css';
import '@/features/pages/pages.css';

const nameOf = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const RING = ['#b5402f', '#c96a4a', '#d99a72', '#e6c39c'];
const Named = ({ n }: { n: string }) => <span className="mr-2 inline-flex items-center gap-1"><Flag iso2={useWorldStore.getState().nations.get(n)?.flag ?? null} />{nameOf(n)}</span>;
function Flags({ list, most = 9 }: { list: readonly Verdict[]; most?: number }) {
  return <div className="nuke-flags">{list.slice(0, most).map((v) => <span key={v.who}><Flag iso2={useWorldStore.getState().nations.get(v.who)?.flag ?? null} className="h-4" />{nameOf(v.who)}</span>)}{list.length > most && <span>and {list.length - most} more</span>}</div>;
}
function Sheeted({ children, up, esc }: { children: React.ReactNode; up: boolean; esc: () => void }) {
  const box = useRef<HTMLDivElement>(null); useSheet(up, box, esc);
  return <div ref={box} tabIndex={-1} data-hud className="meet pointer-events-auto fixed inset-0 z-[56]">{children}</div>;
}

function Ask({ at }: { at: NonNullable<ReturnType<typeof useNukeAsk.getState>['at']> }) {
  const me = playerActor() ?? '', zone = zoneById(at.zone)!, { kind, foe } = at, close = () => useNukeAsk.setState({ at: null });
  const [sure, setSure] = useState(false), [with_, setWith] = useState<Carrier['what'] | null>(null), [msg, setMsg] = useState(''), [done, setDone] = useState('');
  const known = useMemo(() => {
    const plan = blastPlan(me, kind, zone), answer = answering(me, foe), all = verdicts(me, foe, kind, plan.town, answer), guns = shooters(me, kind, zone);
    const tint = new Map<number, string>(); for (const z of plan.wind) tint.set(z.id, '#d9b83b'); blastRings(kind, zone).forEach((l, r) => l.forEach((z) => tint.set(z.id, RING[r])));
    const winter = winterNow(useSimStore.getState().gameHours), after = winter.weight + WINTER.counts[kind], next = WINTER.steps.find(([n]) => winter.weight < n && after >= n);
    return { plan, answer, all, guns, tint, next, back: loadedCount(foe), by: loadedCount(foe) ? null : answererFor(me, foe, tiesFrom(useDiplomacyStore.getState())) };
  }, [me, foe, kind, zone]);
  const { plan, all, guns, tint, back, by } = known, kinds = [...new Map(guns.map((g) => [g.what, g])).values()], gun = kinds.find((g) => g.what === with_) ?? kinds[0], odds = gun ? arrives(gun, zone) : null;
  const war = all.filter((v) => v.does === 'war'), ban = all.filter((v) => v.does === 'embargo'), near = [...new Set([...plan.zones, ...plan.wind].map((z) => z.p))].filter((p) => p !== zone.p).slice(0, 5);
  const answers = done ? useNuclearStore.getState().used.filter((u) => u.on === me && u.at === useSimStore.getState().gameHours) : [];
  const fire = () => { if (!sure) return setSure(true); const r = useNuclearStore.getState().strike(kind, foe, at.zone, gun?.id); if (!r.ok) { setSure(false); return setMsg(r.reason ?? 'Not possible'); } setDone(r.says ?? ''); if (useNuclearStore.getState().incoming.length) close(); };
  return (
    <Sheeted up esc={close}>
      <section className="paper page nuke" data-testid="nuke-ask">
        <button data-plain data-noorder type="button" className="meet-leave" aria-label="Close" title="Close (Esc)" onClick={close}>×</button>
        <header className="page-head"><BombArt kind={kind} size={40} /><h1>{STRIKE_LABEL[kind]}</h1><p>on {zoneWords(zone)}, {nameOf(foe)}</p></header>
        {done ? <div className="page-body"><p className="raise-says">{done}</p>{answers.length > 0 && <p className="raise-says text-th-war">{[...new Set(answers.map((u) => u.by))].map((n) => `${nameOf(n)} answered with ${answers.filter((u) => u.by === n).length}`).join('; ')}.</p>}</div> : (
          <div className="page-body nuke-two">
            <div>
              <ProvinceSketch pid={zone.p} zone={zone.id} also={near} tint={tint} label={`${plan.zones.length} ${plan.zones.length === 1 ? 'zone' : 'zones'} hit${plan.wind.length ? `, ${plan.wind.length} more poisoned by the wind` : ''}`} w={460} h={300} />
              <h3>It can be sent by</h3>
              <div className="atom-orders">{kinds.map((g) => <button key={g.what} data-plain data-noorder type="button" className="meet-chip" aria-pressed={g === gun} onClick={() => setWith(g.what)}>{typeLabel(g)}</button>)}</div>
              <p>{!gun ? 'Nothing that is loaded reaches it.' : gun.what === 'bomber' ? `${Math.round((odds?.chance ?? 0) * 100)}% that it gets through${odds && odds.sites + odds.fighters ? ` ${odds.sites} air defences and ${odds.fighters} fighter wings` : ''}. If it is shot down, the weapon is lost and the world knows what we tried.`.replace('through ', 'through, past ') : 'Nobody can stop it.'}</p>
            </div>
            <div>
              <p className="nuke-dead" data-testid="nuke-dead">{compact(plan.dead)}<small>people would die</small></p>
              <p>{[plan.units && `${plan.units} ${plan.units === 1 ? 'unit' : 'units'} of theirs`, plan.buildings && `${plan.buildings} ${plan.buildings === 1 ? 'building' : 'buildings'}`, plan.bases.length && `${plan.bases.length} ${plan.bases.length === 1 ? 'base' : 'bases'}`].filter(Boolean).join(', ') || 'No unit and no building we know of'} would be hit. Nothing can be built there for years.</p>
              {plan.ours > 0 && <p className="text-th-war"><b>{plan.ours} of our own units stand there.</b></p>}
              {plan.others.some((n) => n !== foe) && <p className="text-th-war">It also falls on {plan.others.filter((n) => n !== foe).map((n) => <Named key={n} n={n} />)}</p>}
              <h3>What {nameOf(foe)} would do</h3>
              <p>{back ? `It has ${back} loaded nuclear ${back === 1 ? 'weapon' : 'weapons'}${seesComing(foe) ? ' and sees ours coming: it answers before ours lands' : ' and answers with what is left'}.` : by ? `It has none, but ${nameOf(by)} stands behind it and would answer.` : 'It has none, and nobody stands behind it.'}</p>
              <h3>What the world would do{known.answer ? ', for this is an answer' : ''}</h3>
              {war.length > 0 && <><p>Join the war against us:</p><Flags list={war} /></>}
              {ban.length > 0 && <><p>Stop trading with us for a while:</p><Flags list={ban} /></>}
              {!war.length && !ban.length && <p>Nobody would do more than condemn it.</p>}
              {known.next && <p className="text-th-war">So many have been used that a nuclear winter begins: every harvest in the world loses {Math.round(known.next[1] * 100)}%.</p>}
            </div>
          </div>)}
        <footer className="page-foot"><p role="status" className={msg || sure ? 'text-th-war' : ''}>{msg || (done ? '' : sure ? 'This cannot be taken back. Are you sure?' : 'Nothing has been fired yet')}</p>
          {done ? <button data-plain data-noorder type="button" className="page-go" onClick={close}>Close</button> : <div className="flex gap-4">{sure && <button data-plain data-noorder type="button" className="page-two" onClick={() => setSure(false)}>No, wait</button>}<button data-plain type="button" data-testid="nuke-fire" className={`page-go ${sure ? 'nuke-fire' : ''}`} disabled={!gun} onClick={fire}>{sure ? 'Yes, fire it' : 'Fire'}</button></div>}</footer>
      </section>
    </Sheeted>
  );
}

/** What flies at us. There is no way round it: it lands when we have answered. */
function Coming() {
  const blows = useNuclearStore((s) => s.incoming), me = playerActor() ?? '', by = [...new Set(blows.map((b) => b.by))], have = loadedCount(me), meet = (how: 'all' | 'one' | 'none') => useNuclearStore.getState().meet(how);
  const at = blows.slice(0, 4).map((b) => { const z = zoneById(b.zone); return `${STRIKE_LABEL[b.kind].toLowerCase()} on ${z ? zoneWords(z) : 'our land'}`; });
  return (
    <Sheeted up esc={() => {}}>
      <section className="paper page nuke" data-testid="nuke-coming">
        <header className="page-head"><h1>Nuclear weapons are flying at us</h1><p>from {by.map((n) => <Named key={n} n={n} />)}</p></header>
        <div className="page-body">
          <p className="nuke-dead">{blows.length}<small>{at.join('; ')}{blows.length > 4 ? ' and others' : ''}</small></p>
          <h3>We saw {blows.length === 1 ? 'it' : 'them'} coming. What do we do before {blows.length === 1 ? 'it lands' : 'they land'}?</h3>
          <div className="nuke-ways">
            <button data-plain type="button" disabled={!have} data-testid="nuke-all" onClick={() => meet('all')}><b>Launch everything</b><small>{have ? `All ${have} loaded weapons, at their silos, their capital and their towns.` : 'We have nothing loaded.'}</small></button>
            <button data-plain type="button" disabled={!have} data-testid="nuke-one" onClick={() => meet('one')}><b>Answer with one</b><small>One back for this, and no more. The world understands an answer far better than a first blow.</small></button>
            <button data-plain type="button" data-testid="nuke-none" onClick={() => meet('none')}><b>Hold our fire</b><small>What stands in its way may be lost. The world will be on our side.</small></button>
          </div>
        </div>
      </section>
    </Sheeted>
  );
}

export function NukeWindow() {
  const at = useNukeAsk((s) => s.at), coming = useNuclearStore((s) => s.incoming.length), running = useTurns((s) => s.running);
  if (coming && !running) return <Coming />;
  return at && zoneById(at.zone) ? <Ask key={`${at.kind}${at.zone}`} at={at} /> : null;
}
