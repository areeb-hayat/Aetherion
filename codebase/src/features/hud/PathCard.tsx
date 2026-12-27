/** The way to one weapon (owner, 2026-12-27; docs/SPEC_WORKFLOWS.md): its steps from nothing to a unit on the map, what each still takes, the button for the one that waits for us; and under them who would sell it, who would not and why.
 *  store/weaponPath and store/weaponSellers know it all; nothing is worked out here. */
import { useMemo, useState } from 'react';
import { DESIGNS, isKit, isMissileId, MISSILES, pieces } from '@/config/armsDictionary';
import { STOCKS } from '@/config/stockpiles';
import { modelByCode } from '@/config/models';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { openTopic, openTrade, showNation, showPath } from '@/store/askOrder';
import { TURN_H } from '@/store/dealCase';
import { sendDeal } from '@/store/dealDesk';
import { useDeals } from '@/store/dealState';
import { followed, followPath, MOST_FOLLOWED } from '@/store/pathFollow';
import { usePlants } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore } from '@/store/unitStore';
import { useBuildingStore } from '@/store/buildings';
import { useNuclearStore } from '@/store/nuclearStore';
import { useResearchStore } from '@/store/research';
import { worldKnows } from '@/store/nuclearPath';
import { NUCLEAR } from '@/config/nuclear';
import { playerActor } from '@/store/diplomacyStore';
import { launcherOf, pathOf, type PathStep } from '@/store/weaponPath';
import { oneLot, sellersOf, shortWords, teachersOf, type Seller } from '@/store/weaponSellers';
import { useTrade } from '@/features/trade/common';
import { Shot, shot, shotOfBuilding, shotOfUnit } from '@/features/living/Shot';
import { Country } from '@/ui/Country';
import { Button, Meter, Section } from '@/ui/kit';
import { CardFrame } from './CardFrame';

const close = () => useUIStore.setState({ thing: null });
/** Its picture: the unit it becomes, the missile, the soldiers who carry it, the silo. */
export function pathShot(id: string): string {
  const x = modelByCode.get(id);
  if (x) return shotOfUnit({ type: x.type, model: x.code });
  if (isMissileId(id)) return shot(MISSILES[id].as === 'BALLISTIC' ? 'ballistic' : MISSILES[id].land ? 'cruise' : 'coastal');
  return id === 'NUKE' ? shotOfBuilding('MIL-03') : isKit(id) ? shot('rifles') : shot('airDefence');
}

/** Open the deal desk on a country with this already on the table. */
const talk = (s: Seller) => { useTrade.setState({ want: useTrade.getState().want ?? 'OIL', tab: 'deals', partner: s.id, draft: s.deal ?? s.ask }); useUIStore.getState().openTopic('trade'); };

/** Those who would, and those who would not and what stops them. */
function Sellers({ list, onSay, lesson, id }: { list: Seller[]; onSay: (s: string) => void; lesson?: boolean; id: string }) {
  const yes = list.filter((s) => s.deal), no = list.filter((s) => !s.deal), [all, setAll] = useState(false);
  const take = (s: Seller) => { const r = sendDeal(s.deal!); useStockpiles.setState((x) => ({ rev: x.rev + 1 })); onSay(r.ok ? (r.waits ? `They must ask at home: an answer in ${turnsText(r.waits)}.` : lesson ? 'Agreed: they teach us.' : 'Ordered. We pay as it arrives.') : r.reason ?? 'They say no.'); };
  return (
    <div data-testid={lesson ? 'path-teachers' : 'path-sellers'}>
      {!list.length && <p className="text-th-row text-th-muted">{lesson ? 'Nobody else knows it.' : 'Nobody else can make it.'}</p>}
      {yes.map((s) => (
        <div key={s.id} data-seller={s.id} className="border-b border-th-hair py-2 text-th-row last:border-b-0">
          <p className="flex items-baseline justify-between gap-2"><b className="min-w-0 truncate"><Country id={s.id} /></b><span className="shrink-0">{money(s.price)}{lesson || oneLot(id) === 1 ? '' : ' each'}</span></p>
          <p className="text-th-label text-th-muted">{lesson ? s.words : `The first in ${turnsText(s.turns)}`}</p>
          <div className="mt-1 flex gap-1"><Button kind="primary" title={s.words} onClick={() => take(s)}>{lesson ? 'Learn it' : 'Order'}</Button><Button title="Offer goods, a treaty or a vote instead of money" onClick={() => talk(s)}>Negotiate</Button></div>
        </div>
      ))}
      {list.length > 0 && !yes.length && <p className="text-th-row">Nobody would say yes today. The nearest to it stand first.</p>}
      {no.slice(0, all ? 99 : yes.length ? 2 : 4).map((s) => (
        <div key={s.id} data-refuses={s.id} className="border-b border-th-hair py-2 text-th-row last:border-b-0">
          <p className="flex items-baseline justify-between gap-2"><b className="min-w-0 truncate"><Country id={s.id} /></b><span className="shrink-0 text-th-label text-th-muted">not yet</span></p>
          <p className="text-th-label">{shortWords(s) ?? s.why}</p>
          {s.short && <><Meter bare value={Math.max(0, s.short.have / s.short.need)} /><Button className="mt-1" title="Gifts, trade, treaties and drills bring us closer" onClick={() => showNation(s.id)}>Win them over</Button></>}
        </div>
      ))}
      {no.length > (yes.length ? 2 : 4) && <Button className="mt-1 w-full" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${no.length} who will not`}</Button>}
    </div>
  );
}

const MARK = { done: '✓', going: '…', never: '×' } as Record<string, string>;
function Step({ s, n, main, id, onSay }: { s: PathStep; n: number; main: boolean; id: string; onSay: (s: string) => void }) {
  const [ask, setAsk] = useState(false), turn = useSimStore((x) => Math.floor(x.gameHours / TURN_H));
  const teachers = useMemo(() => (ask && s.tech ? teachersOf(s.tech) : []), [ask, s.tech, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  const tone = s.state === 'done' ? 'bg-th-header text-th-muted' : s.state === 'later' ? 'text-th-muted' : '';
  return (
    <li data-step={s.id} data-state={s.state} className={`flex gap-3 border-b border-th-hair py-3 last:border-b-0 ${s.state === 'later' ? 'text-th-muted' : ''}`}>
      <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center border-th border-th-line text-th-row font-semibold ${main ? 'bg-th-action text-th-onAction' : tone}`}>{MARK[s.state] ?? n}</span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-2 text-th-row"><b>{s.title}</b>{s.free ? <span className="shrink-0 text-th-label text-th-muted">{s.state === 'done' ? '' : 'if we want'}</span> : s.state !== 'done' && s.turns > 0 && <span className="shrink-0 text-th-label">{turnsText(s.turns)}</span>}</p>
        <p className="text-th-label">{s.says}</p>
        {s.bar !== undefined && s.state === 'going' && <Meter bare value={s.bar} />}
        <div className="mt-1 flex flex-wrap gap-1 empty:hidden">
          {s.act && s.state !== 'done' && <Button kind={main ? 'primary' : undefined} title={s.act.hint} onClick={() => { const r = s.act!.run(); if (r) onSay(r); }}>{s.act.label}</Button>}
          {s.lacks?.slice(0, 3).map((r, i) => <Button key={r} kind={main && !s.act && !i ? 'primary' : undefined} onClick={() => openTrade(r)}>Buy {STOCKS[r].label.toLowerCase()}</Button>)}
          {s.friends?.slice(0, 2).map((n) => <Button key={n} title="Gifts, trade, treaties and drills bring us closer" onClick={() => showNation(n)}>Win over {useWorldStore.getState().nations.get(n)?.name ?? n}</Button>)}
          {s.tech && s.state !== 'done' && <Button aria-expanded={ask} onClick={() => setAsk(!ask)}>{ask ? 'Close' : 'Learn it from another country'}</Button>}
          {s.id === 'launcher' && s.state === 'now' && launcherOf(id) && <Button onClick={() => showPath(launcherOf(id)!)}>The way to a launcher</Button>}
        </div>
        {ask && <Sellers list={teachers} onSay={onSay} lesson id={id} />}
      </div>
    </li>
  );
}

/** Whatever moves a step on: the factories, the depot, the deals, the laboratories, the bases, the clock. */
function usePath(id: string) {
  const turn = useSimStore((s) => Math.floor(s.gameHours / TURN_H)); useSimStore((s) => Math.floor(s.gameHours / 24));
  usePlants((s) => s.lines); usePlants((s) => s.made); usePlants((s) => s.follow); useStockpiles((s) => s.rev); useBuildingStore((s) => s.sites); useUnitStore((s) => s.rev); useNuclearStore((s) => s.rev); useResearchStore((s) => s.current);
  return { p: pathOf(id), turn };
}

/** The steps themselves, with the button for the one that waits for us. The nuclear page shows them too. */
export function PathSteps({ id }: { id: string }) {
  const { p } = usePath(id), cash = useSimStore((s) => s.treasury), [msg, setMsg] = useState(''), on = usePlants((s) => s.follow), main = p.next, tied = !!on && id in on, lot = oneLot(id), full = followed().length >= MOST_FOLLOWED && !tied;
  return (
    <div data-testid="path-steps">
      <p role="status" className="mt-3 text-th-row font-semibold">{p.line}</p>
      {p.stands !== 'buy' && p.cost > 0 && <p className="text-th-label text-th-muted">{money(p.cost)} still to pay, all steps together{id !== 'NUKE' && DESIGNS[id] ? `, for ${pieces(lot, id)}` : ''}. {p.cost > cash ? `We hold ${money(Math.max(0, cash))} now: the rest has to come in on the way.` : ''}</p>}
      {msg && <p role="alert" className="mt-1 text-th-row font-semibold">{msg}</p>}
      <ol className="mt-2 border-t border-th-hair">{p.steps.map((s, i) => <Step key={s.id} s={s} n={i + 1} main={s === main} id={id} onSay={setMsg} />)}</ol>
      {(tied || p.stands !== 'buy' && p.steps.some((s) => s.state !== 'done' && !s.free)) && <Button className="mt-1 w-full" disabled={full} title={full ? `We follow ${MOST_FOLLOWED} already` : 'A notice tells us each time the next step waits for us'} onClick={() => followPath(id, !tied)}>{tied ? 'Stop following it' : 'Follow it: tell me each next step'}</Button>}
    </div>
  );
}

/** What the others have found out about our nuclear weapon. */
export function WorldKnows() {
  useNuclearStore((s) => s.rev);
  const me = playerActor(), p = me ? useNuclearStore.getState().programmes[me] : undefined, seen = worldKnows();
  if (!p) return null;
  return (
    <Section id="path.world" title="What the world knows" summary={seen.length ? `${seen.reduce((n, x) => n + x.who.length, 0)} countries` : 'nothing'} defaultOpen>
      <div data-testid="world-knows">
        {!seen.length && <p className="text-th-row">Nobody has found it out.</p>}
        {seen.map((x) => <p key={x.stage} className="border-b border-th-hair py-2 text-th-row last:border-b-0"><b>{x.who.length}</b> {x.says}: {x.who.slice(0, 6).map((n, i) => <span key={n}>{i > 0 && ', '}<Country id={n} /></span>)}{x.who.length > 6 && ' and others'}.</p>)}
        {p.secret && <p className="text-th-label">{`Our bomb is a secret: only those whose spies find it out fear it, and by ${Math.round(100 * (1 - NUCLEAR.secret.awe))}% less than a tested one.`}</p>}
      </div>
    </Section>
  );
}

export function PathCard({ id }: { id: string }) {
  const { p, turn } = usePath(id);
  const arms = useDeals((s) => s.arms), learning = useDeals((s) => s.learning), [msg, setMsg] = useState('');
  const sellers = useMemo(() => (id === 'NUKE' ? [] : sellersOf(id)), [id, turn, arms, learning]); // eslint-disable-line react-hooks/exhaustive-deps
  const will = sellers.filter((s) => s.deal).length, lot = oneLot(id);
  return (
    <CardFrame title={p.name} onClose={close} back={() => openTopic('army.paths')}>
      <div data-testid="path-card">
        <div className="flex gap-3">
          <Shot src={pathShot(id)} className="h-24 w-32 shrink-0" />
          <div className="min-w-0"><p className="text-th-row">{p.says}</p><p className="mt-1 text-th-row">{p.have > 0 ? <>We have <b>{p.have.toLocaleString('en-US')}</b></> : 'We have none yet'}{p.coming > 0 && `, ${p.coming} on the way`}</p></div>
        </div>
        <PathSteps id={id} />
        {id === 'NUKE' && <WorldKnows />}
        {msg && <p role="alert" className="mt-1 text-th-row font-semibold">{msg}</p>}
        {id !== 'NUKE' && !p.steps.some((s) => s.id === 'base' && s.state === 'never') && (
          <Section id="path.buy" title={will ? 'Buy it from others' : 'Who else makes it'} summary={will ? `${will} would sell` : sellers.length ? 'nobody would sell today' : 'nobody'} defaultOpen>
            {will > 0 && lot > 1 && <p className="text-th-label text-th-muted">Sold {DESIGNS[id] ? `${lot} at a time` : 'one by one'}, paid as they arrive.</p>}
            <Sellers list={sellers} onSay={setMsg} id={id} />
          </Section>
        )}
      </div>
    </CardFrame>
  );
}
