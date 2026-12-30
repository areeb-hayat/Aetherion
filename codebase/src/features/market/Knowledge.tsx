/** Technology on the arms market (docs/SPEC_DOMINATION.md 10.2, 12.6): what others know and would teach us, and what we know and could be paid for. */
import { useEffect, useMemo, useState } from 'react';
import { isNuclearTech } from '@/config/nuclear';
import { TECHS, type Tech } from '@/config/research';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { modelByCode } from '@/config/models';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { isSovereign } from '@/sim/sovereignty';
import { nm, TURN_H } from '@/store/dealCase';
import { sendDeal } from '@/store/dealDesk';
import { absorbTurns } from '@/store/dealItems';
import { useDeals } from '@/store/dealState';
import { playerActor } from '@/store/diplomacyStore';
import { closeMarket, useMarket } from '@/store/marketOpen';
import { openMeeting } from '@/store/meeting';
import { knows, licencePrice, useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { pupilsOf, teachersOf } from '@/store/weaponSellers';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { Shot } from '@/features/living/Shot';
import { pictureOf } from '@/features/pages/ResearchPage';
import { flagOf } from './parts';

const opens = (x: Tech): string => x.unlocks.map((c) => BUILDING_BY_CODE.get(c)?.name ?? modelByCode.get(c)?.name).filter(Boolean).slice(0, 4).join(', ');

export function Knowledge() {
  const me = playerActor() ?? '', pick = useMarket((s) => s.pick), [way, setWay] = useState<'learn' | 'teach'>('learn'), [msg, setMsg] = useState(''), turn = useSimStore((s) => Math.floor(s.gameHours / TURN_H)), done = useResearchStore((s) => s.done), learning = useDeals((s) => s.learning);
  const list = useMemo(() => {
    void turn; void done; const others = [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && isSovereign(n));
    return TECHS.filter((x) => !isNuclearTech(x.id) && knows(me, x.id) === (way === 'teach')).map((x) => ({ x, know: others.filter((n) => knows(n, x.id)).length, of: others.length, ready: x.needs.every((n) => knows(me, n)), going: learning.some((l) => l.nation === me && l.what === x.id) }))
      .filter((r) => (way === 'learn' ? r.know > 0 : r.know < r.of)).sort((a, b) => (way === 'learn' ? Number(b.ready) - Number(a.ready) || b.know - a.know : a.know - b.know) || a.x.cost - b.x.cost);
  }, [me, way, turn, done, learning]);
  const at = list.find((r) => r.x.id === pick) ?? list[0], id = at?.x.id;
  useEffect(() => setMsg(''), [id, way]);
  const teachers = useMemo(() => { void turn; void learning; return way === 'learn' && id ? teachersOf(id) : []; }, [way, id, turn, learning]), pupils = useMemo(() => { void turn; void learning; return way === 'teach' && id ? pupilsOf(id) : []; }, [way, id, turn, learning]);
  const yes = teachers.filter((t) => t.deal), no = teachers.filter((t) => !t.deal), talk = (n: string) => { closeMarket(); openMeeting(n); };
  return (<>
    <div className="mk-wants hud-scroll" data-testid="market-tech">
      <div role="group" aria-label="Which way" className="mk-kinds mk-way">{([['learn', 'What others know'], ['teach', 'What we could teach']] as const).map(([k, l]) => <button key={k} data-noorder data-plain aria-pressed={way === k} onClick={() => { setWay(k); useMarket.setState({ pick: null }); }}>{l}</button>)}</div>
      {list.map(({ x, know, ready, going }) => (
        <button key={x.id} type="button" data-noorder data-plain data-tech={x.id} aria-pressed={id === x.id} onClick={() => useMarket.setState({ pick: x.id })} className={way === 'learn' && !ready ? 'mk-far' : ''}>
          {pictureOf(x.id) && <Shot src={pictureOf(x.id)} className="mk-thumb" />}<span className="mk-is"><b>{x.name}</b><small>{x.branch}{opens(x) ? `. Opens ${opens(x)}` : ''}</small></span>
          <span className="mk-end"><b>about {money(licencePrice(x))}</b><small>{going ? 'We are learning it' : way === 'learn' && !ready ? 'We need more before it' : `${know} ${know === 1 ? 'country knows' : 'countries know'} it`}</small></span>
        </button>))}
      {!list.length && <p className="mk-none">{way === 'learn' ? 'Nobody knows anything that we do not.' : 'Everybody knows what we know.'}</p>}
    </div>
    <aside className="fac-side" data-testid="market-teachers">
      {at && <>{pictureOf(at.x.id) && <Shot src={pictureOf(at.x.id)} className="fac-large" />}<h3>{at.x.name}</h3><div className="fac-mid hud-scroll"><p>{at.x.says}</p>{opens(at.x) && <p>Opens: {opens(at.x)}.</p>}
        {way === 'learn' ? (<>
          <h4>Who would teach us</h4>
          {yes.map((t) => <div key={t.id} data-teacher={t.id} className="mk-maker"><Flag iso2={flagOf(t.id)} className="h-4" /><span><b>{nm(t.id)}</b><small>{money(t.price)}, {turnsText(absorbTurns(me, at.x))} to learn</small></span><button data-plain className="fac-two" onClick={() => { const r = sendDeal(t.deal!); setMsg(r.ok ? `${nm(t.id)} sends us its teachers.` : r.reason ?? 'They say no'); }}>Learn it</button></div>)}
          {!yes.length && <p>Nobody would teach us now.</p>}
          {no.length > 0 && <details open={!yes.length}><summary>{no.length} will not</summary>{no.slice(0, 12).map((t) => <div key={t.id} className="mk-maker"><Flag iso2={flagOf(t.id)} className="h-4" /><span><b>{nm(t.id)}</b><small>{t.why}</small></span><button data-noorder data-plain className="fac-two" onClick={() => talk(t.id)}>Talk</button></div>)}</details>}
        </>) : (<>
          <h4>Who would pay to learn it</h4>
          {pupils.slice(0, 20).map((t) => <div key={t.id} data-pupil={t.id} className="mk-maker"><Flag iso2={flagOf(t.id)} className="h-4" /><span><b>{nm(t.id)}</b><small>pays {money(t.price)}</small></span><button data-plain className="fac-two" onClick={() => { const r = sendDeal(t.deal); setMsg(r.ok ? `We teach ${nm(t.id)}, for ${money(t.price)}.` : r.reason ?? 'They say no'); }}>Teach</button></div>)}
          {!pupils.length && <p>Nobody we are close to could use it and pay for it.</p>}
        </>)}</div>
        {msg && <p role="status" className="fac-note">{msg}</p>}</>}
    </aside>
  </>);
}
