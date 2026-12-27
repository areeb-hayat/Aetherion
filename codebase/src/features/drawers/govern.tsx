/** Governing on screen (S12): the people a war takes, our aims and our glory, the advisor, front commanders, standing orders, and land we occupy. */
import { bagGoods, typedToUnits, typedUnit, unitsToTyped } from '@/lib/amount';
import { stockView } from '@/store/stockpiles';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Country } from '@/ui/Country';
import { useState } from 'react';
import { AIMS, MOBILISE, OCCUPY, PROPAGANDA, WAR_ECONOMY, type FrontAim, type Guard, type Level, type Story } from '@/config/govern';
import { STOCKS, type StockId } from '@/config/stockpiles';
import type { UnitType } from '@/config/units';
import { RAISE_TURNS } from '@/config/installations';
import type { SlotId } from '@/config/people';
import { Button, Meter} from '@/ui/kit';
import { compact, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { worldView } from '@/store/goals';
import { aimsNow, gloryTable, useAims } from '@/store/aims';
import { afterWarPerYear, goingTo, levelOf, mobilise, poolOf, storyOf, storyPerYear, tellPeople, useManpower, warFactories, worksOf } from '@/store/manpower';
import { annex, annexOffer, guardBill, guardCost, haulOf, moodOf, requisition, revoltChance, setGuard, setStandingGuard, useOccupation } from '@/store/occupation';
import { setStandingWay, settlingBill, settlingLand, useAssimilation } from '@/store/assimilation';
import { WAYS } from '@/config/assimilate';
import { useSimStore } from '@/store/simStore';
import { addStockRule, addUnitRule, dropRule, foesWeFace, generals, giveFront, haveOf, keepApart, ruleWords, takeBackFront, unitWords, useStanding } from '@/store/standing';
import { useUIStore } from '@/store/uiStore';
import { frontierWith } from '@/store/landWar';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { mapControl } from '@/map/mapControl';
import { Icon } from '@/ui/icons';
import { openTopic } from '@/store/askOrder';

const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
const day = () => useSimStore((s) => Math.floor(s.gameHours / 24));
export function show(pid: number) { const c = useWorldStore.getState().provinces.get(pid)?.centroid; useUIStore.getState().select(pid); if (c) mapControl.focus(c[0], c[1]); }
const Says = ({ children }: { children: React.ReactNode }) => <p className="text-th-label text-th-muted">{children}</p>;
const Line = ({ label, value, tone = '' }: { label: string; value: string; tone?: string }) => <div className="flex justify-between gap-2 text-th-row"><span>{label}</span><b className={`text-right ${tone}`}>{value}</b></div>;
const Pick = <T extends string | number>({ value, options, onPick, label }: { value: T | ''; options: { id: T; label: string }[]; onPick: (v: T) => void; label: string }) => (
  <select aria-label={label} value={value} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => { const o = options.find((x) => String(x.id) === e.target.value); if (o) onPick(o.id); }}
    className="min-h-9 w-full border border-th-hair bg-th-panel px-1 text-th-row text-th-ink">
    {value === '' && <option value="">{label}</option>}
    {options.map((o) => <option key={String(o.id)} value={String(o.id)}>{o.label}</option>)}
  </select>
);

/* ---- the people a war takes ---------------------------------------------------------------------------------------------------------------- */

export function PeopleForWar({ me }: { me: string }) {
  day(); useManpower((s) => s.level); useManpower((s) => s.works); useManpower((s) => s.story); useUnitStore((s) => s.rev);
  const [msg, setMsg] = useState<string | null>(null);
  const p = poolOf(me), lv = levelOf(me), going = goingTo(me), w = worksOf(me), after = afterWarPerYear(me), h = useSimStore.getState().gameHours;
  return (
    <div className="space-y-2" data-testid="people-for-war">
      <Meter value={p.cap > 0 ? p.left / p.cap : 0} tone={p.left < 0.15 * p.cap ? 'war' : 'good'} label="Left to call" />
      <Says>{compact(p.left)} of {compact(p.cap)} people of service age can still be called. {p.serving + p.lost > 0 ? `${compact(p.serving)} serve in new units; ${compact(p.lost)} are lost, and made up slowly.` : 'The army we began with is not counted.'}</Says>
      <p className="text-th-row font-semibold">How far we call up</p>
      <div className="flex gap-2">
        {MOBILISE.levels.map((l, i) => (
          <Button key={l.label} icon={(['calm', 'recruit', 'soldiers'] as const)[i]} className="flex-1" kind={(going?.to ?? lv) === i ? 'primary' : 'secondary'} title={`${l.says}${l.output ? ` Output falls ${Math.round(l.output * 1000) / 10}%, units form faster, neighbours grow afraid.` : ''}`}
            onClick={() => { const x = mobilise(i as Level); setMsg(x.ok ? null : x.reason ?? null); }}>{l.label}</Button>
        ))}
      </div>
      <Says>{going ? `${MOBILISE.levels[lv].label} now; the next step comes in ${turnWord(Math.max(0, (going.at - h) / 24))}.` : MOBILISE.levels[lv].says}</Says>
      <div className="flex items-center justify-between gap-2">
        <span className="text-th-row font-semibold">Factories</span>
        <Button icon={w?.to ? 'shopping' : 'AMMO'} onClick={() => { const x = warFactories(!(w?.to ?? false)); setMsg(x.ok ? null : x.reason ?? null); }}
          title={`Arms ${Math.round((WAR_ECONOMY.arms - 1) * 100)}% and shells ${Math.round((WAR_ECONOMY.shells - 1) * 100)}% faster; output ${Math.round(WAR_ECONOMY.output * 100)}% lower, and unrest that grows`}>{w?.to ? 'Back to peacetime work' : 'Turn to war work'}</Button>
      </div>
      <Says>{w && w.on !== w.to ? `They change over in ${turnWord(Math.max(0, (w.at - h) / 24))}.` : w?.on ? 'They work for the war: more arms and shells, fewer goods.' : 'They work for the shops.'}</Says>
      <p className="text-th-row font-semibold">What we tell our people</p>
      <div className="flex gap-2">
        {PROPAGANDA.modes.map((x, i) => (
          <Button key={x.label} icon={(['talk', 'denounce', 'goal'] as const)[i]} className="flex-1" kind={storyOf(me) === i ? 'primary' : 'secondary'} title={x.says} onClick={() => { const r = tellPeople(i as Story); setMsg(r.ok ? null : r.reason ?? null); }}>{x.label}</Button>
        ))}
      </div>
      <Says>{PROPAGANDA.modes[storyOf(me)].says}</Says>
      {storyOf(me) > 0 && <Line label="It costs" value={`${money(storyPerYear(me) / 52)} a turn`} />}
      {after > 0 && <Line label="Pensions and rebuilding" value={`${money(after / 52)} a turn`} />}
      {msg && <p role="status" className="text-th-label text-th-war">{msg}.</p>}
      <Says>Volunteers or a draft: set it under Policy.</Says>
    </div>
  );
}

/* ---- goal and advice ------------------------------------------------------------------------------------------------------------------------ */

export function OurAims() {
  day(); useAims((s) => s);
  return (
    <div data-testid="aims" className="divide-y divide-th-hair">
      {aimsNow().map((a) => (
        <button key={a.says} data-noorder data-plain onClick={() => openTopic(a.go)} className="flex w-full items-center gap-3 py-2 text-left leading-tight hover:bg-th-header">
          <Painted name={a.icon} size={32} />
          <span className="min-w-0 flex-1"><b className="block text-th-row">{a.says}</b><span className="block text-th-label text-th-muted">{a.stands}</span>
            <span className="mt-1 block h-2 bg-th-hair"><span className={`block h-full ${a.done ? 'bg-th-good' : 'bg-th-action'}`} style={{ width: `${Math.max(2, a.progress * 100)}%` }} /></span></span>
          {a.done ? <Icon name="check" size={20} className="shrink-0 text-th-good" /> : <b className="w-10 shrink-0 text-right text-th-label tabular-nums">{Math.round(a.progress * 100)}%</b>}
        </button>
      ))}
    </div>
  );
}
export function OurGlory() {
  day(); useAims((s) => s); const all = gloryTable(), us = all.find((g) => g.nation === playerActor()), w = worldView(); if (!us) return null;
  return (
    <div data-testid="glory" className="space-y-1">
      <Says>The end counts what we made of the country, not how big it is.</Says>
      {us.parts.map((p) => <div key={p.id} title={p.says}><Meter value={p.points / p.of} label={`${p.label}: ${p.points} of ${p.of}`} /></div>)}
      {all.filter((g) => g !== us).map((g) => <Line key={g.nation} label={nm(g.nation)} value={`${g.total} of 100`} />)}
      <Line label="Provinces of the world, ours and quiet" value={`${w.quiet.toLocaleString('en-US')} of ${w.all.toLocaleString('en-US')}`} />
    </div>
  );
}

/* ---- fronts and standing orders ------------------------------------------------------------------------------------------------------------- */

const AIM_ICON: Record<FrontAim, PaintedName> = { hold: 'dig', push: 'move', take: 'goal' };
function Front({ foe, beside }: { foe: string; beside: string | null }) {
  const f = useStanding((s) => s.fronts.find((x) => x.foe === foe)), [slot, setSlot] = useState<SlotId>(f?.slot ?? 'general1'), [msg, setMsg] = useState<string | null>(null);
  const give = (aim: FrontAim, target?: number, who: SlotId = slot) => { const r = giveFront(foe, who, aim, target); setMsg(r.ok ? null : r.reason ?? null); };
  const pick = () => useUIStore.getState().setPick({ label: 'Which place should they take?', go: (pid) => { useUIStore.getState().setPick(null); give('take', pid); } });
  useUnitStore((s) => s.control); const none = !frontierWith(playerActor() ?? '', foe).length;
  if (none) return (
    <div className="space-y-2 border-b border-th-hair py-2 last:border-b-0" data-testid={`front-${foe}`}>
      <p className="text-th-row font-semibold"><Country id={foe}>Against {nm(foe)}</Country></p>
      <Says>{beside ? `Our land does not touch theirs. Troops we send to ${nm(beside)} take their orders on the map.` : 'Our land does not touch theirs. Land brigades from the sea, and a general can run the front.'}</Says>
      {f && <Button className="w-full" onClick={() => takeBackFront(foe)}>Take command back</Button>}
    </div>
  );
  return (
    <div className="space-y-2 border-b border-th-hair py-2 last:border-b-0" data-testid={`front-${foe}`}>
      <p className="text-th-row font-semibold"><Country id={foe}>Against {nm(foe)}</Country></p>
      <Pick<SlotId> label="Who runs it" value={f?.slot ?? slot} options={generals().map((g) => ({ id: g.slot, label: g.name }))} onPick={(s) => { setSlot(s); if (f) give(f.aim, f.target, s); }} />
      <div className="flex gap-2">
        {(Object.keys(AIMS) as FrontAim[]).map((k) => <Button key={k} icon={AIM_ICON[k]} className="flex-1" kind={f?.aim === k ? 'primary' : 'secondary'} title={AIMS[k].says} onClick={() => (k === 'take' ? pick() : give(k))}>{AIMS[k].label}</Button>)}
      </div>
      <Says>{f ? `${AIMS[f.aim].says}${f.target !== undefined ? ` The place: ${place(f.target)}.` : ''}` : 'We command it ourselves.'}</Says>
      {f && <Button className="w-full" onClick={() => takeBackFront(foe)}>Take command back</Button>}
      {msg && <p role="status" className="text-th-label text-th-war">{msg}.</p>}
    </div>
  );
}
export function Fronts({ me }: { me: string }) {
  useDiplomacyStore((s) => s.rev); day();
  const foes = foesWeFace(me);
  if (!foes.length) return <Says>At peace. In a war a general can run a front for us: hold it, push, or take one place.</Says>;
  return <>{foes.map((f) => <Front key={f.foe} foe={f.foe} beside={f.beside} />)}</>;
}
/** On a unit's card: keep it under our own hand while a general runs the front. */
export function KeepApart({ id }: { id: string }) {
  const on = useStanding((s) => !!s.apart[id]), any = useStanding((s) => s.fronts.length > 0);
  if (!any && !on) return null;
  return <Button className="w-full" onClick={() => keepApart(id, !on)} title="No general moves a unit we keep for ourselves">{on ? 'Let the generals have it' : 'Keep it under our own hand'}</Button>;
}

/** Four turns of what we use of it: a fair amount to keep. */
const fourTurns = (id: StockId): number => Math.max(1, Math.round((stockView(playerActor() ?? '').find((r) => r.id === id)?.used ?? 1) * 4));
export function StandingOrders() {
  day();
  const rules = useStanding((s) => s.rules), done = useStanding((s) => s.done);
  const [what, setWhat] = useState<string>('INFANTRY'), [n, setN] = useState('4'), [msg, setMsg] = useState<string | null>(null);
  const stock = what in STOCKS, options = [...(Object.keys(RAISE_TURNS) as UnitType[]).map((t) => ({ id: t as string, label: sentence(unitWords(t)) })), ...(Object.keys(STOCKS) as StockId[]).map((s) => ({ id: s as string, label: `${STOCKS[s].label} in store` }))];
  const add = () => { const r = stock ? addStockRule(what as StockId, typedToUnits(what as StockId, Number(n))) : addUnitRule(what as UnitType, Number(n)); setMsg(r.ok ? null : r.reason ?? null); };
  return (
    <div className="space-y-2" data-testid="standing-orders">
      {!rules.length && <Says>Say how many to keep; it is raised or bought by itself, and we are told when money or stock runs short.</Says>}
      {rules.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2 border-b border-th-hair pb-1 text-th-row">
          <Painted name={r.kind === 'units' ? 'recruit' : 'stocks'} size={24} /><span className="min-w-0 flex-1"><b className="block truncate">{ruleWords(r)}</b><span className="block text-th-label text-th-muted">{r.stuck ? `Waits: ${r.stuck}` : r.kind === 'units' ? `${haveOf(r.type)} now` : 'Kept up'}</span></span>
          <Button aria-label={`Stop: ${ruleWords(r)}`} onClick={() => dropRule(r.id)}>Stop</Button>
        </div>
      ))}
      <div className="flex gap-2">
        <div className="min-w-0 flex-1"><Pick label="What to keep" value={what} options={options} onPick={(v) => { setWhat(v); setN(v in STOCKS ? String(unitsToTyped(v as StockId, fourTurns(v as StockId))) : '4'); }} /></div>
        <input aria-label="How many" type="number" min={1} value={n} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setN(e.target.value)} className="min-h-9 w-20 border border-th-hair bg-th-panel px-1 text-right text-th-row" />
        {stock && <span className="self-center text-th-label text-th-muted">{typedUnit(what as StockId)}</span>}
        <Button onClick={add}>Keep</Button>
      </div>
      {msg && <p role="status" className="text-th-label text-th-war">{msg}.</p>}
      {done.length > 0 && <><p className="text-th-row font-semibold">This turn</p>{done.map((d) => <Says key={d}>{d}</Says>)}</>}
    </div>
  );
}

/* ---- land we occupy ------------------------------------------------------------------------------------------------------------------------- */

const G = OCCUPY.guards, GUARD_ICON: PaintedName[] = ['halt', 'police', 'infantry'];
export function OccupiedLand({ me }: { me: string }) {
  day();
  const land = useOccupation((s) => s.land), standing = useOccupation((s) => s.standing), mine = Object.entries(land).filter(([, h]) => h.by === me), [every, setEvery] = useState(false);
  return (
    <div className="space-y-2" data-testid="occupied-land">
      <p className="text-th-row font-semibold">Who keeps order in what we take</p>
      <div className="flex gap-2">{G.map((g, i) => <Button key={g.id} icon={GUARD_ICON[i]} className="flex-1" kind={standing === i ? 'primary' : 'secondary'} title={g.says} onClick={() => setStandingGuard(i as Guard)}>{g.label}</Button>)}</div>
      {mine.length > 0 && <Line label={`${mine.length} ${mine.length === 1 ? 'province' : 'provinces'} held`} value={`${money(guardBill(me) / 52)} a turn`} />}
      {mine.length > 0 && <Says>The bar is how angry the people there are.</Says>}
      {mine.sort((a, b) => b[1].anger - a[1].anger).slice(0, every ? undefined : 8).map(([k, h]) => (
        <button key={k} className="flex min-h-9 w-full items-center justify-between gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header" onClick={() => show(Number(k))}>
          <Country id={useWorldStore.getState().provinces.get(Number(k))?.nationId ?? ''} className="flex-1">{place(Number(k))}</Country><span className="w-32 shrink-0" title={`Anger ${Math.round(h.anger)} of 100`}><Meter value={h.anger / 100} tone={h.anger >= OCCUPY.revoltFrom ? 'war' : 'good'} /></span>
        </button>
      ))}
      {mine.length > 8 && <Button className="w-full" onClick={() => setEvery(!every)}>{every ? 'Show the 8 angriest' : `Show all ${mine.length}`}</Button>}
    </div>
  );
}
/** Land that is ours by law and not yet at heart: one way for all of it, and each place with how far it is. */
export function LandToWin({ me }: { me: string }) {
  day(); useAssimilation((s) => s.land);
  const standing = useAssimilation((s) => s.standing), mine = settlingLand(me).sort((a, b) => b[1].done - a[1].done || a[0] - b[0]), [every, setEvery] = useState(false);
  return (
    <div className="mt-4 space-y-2" data-testid="land-to-win">
      <p className="text-th-row font-semibold">How we win over land that became ours</p>
      <div className="flex gap-2">{WAYS.map((w) => <Button key={w.id} className="flex-1" kind={standing === w.id ? 'primary' : 'secondary'} title={`${w.says} About ${w.years} years.`} onClick={() => setStandingWay(w.id)}>{w.label}</Button>)}</div>
      <Says>{WAYS.find((w) => w.id === standing)!.says} It holds for all of it, and for what we win next. Single places can go another way.</Says>
      {mine.length > 0 && <Line label={`${mine.length} ${mine.length === 1 ? 'province' : 'provinces'} not yet ours at heart`} value={`${money(settlingBill(me) / 52)} a turn`} />}
      {mine.slice(0, every ? undefined : 8).map(([pid, x]) => (
        <button key={pid} className="flex min-h-9 w-full items-center justify-between gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header" onClick={() => show(pid)}>
          <span className="flex-1 truncate">{place(pid)}</span><span className="text-th-label text-th-muted">{WAYS.find((w) => w.id === x.way)!.label}</span><span className="w-32 shrink-0" title={`${Math.round(x.done * 100)} of 100`}><Meter value={x.done} tone="good" /></span>
        </button>
      ))}
      {mine.length > 8 && <Button className="w-full" onClick={() => setEvery(!every)}>{every ? 'Show the 8 furthest' : `Show all ${mine.length}`}</Button>}
    </div>
  );
}
/** On the card of a province we hold and do not own. */
export function OccupiedBlock({ pid }: { pid: number }) {
  day(); useUnitStore((s) => s.rev);
  const h = useOccupation((s) => s.land[pid]), [msg, setMsg] = useState<string | null>(null), [sure, setSure] = useState<'take' | 'annex' | null>(null);
  if (!h || h.by !== playerActor()) return null;
  const mood = moodOf(pid), haul = haulOf(pid), offer = annexOffer(pid), risk = revoltChance(h.anger, mood.troops), bag = bagGoods(haul.bag);
  return (
    <div className="mt-2 space-y-2 border border-th-hair p-2" data-testid="occupied">
      <Meter value={h.anger / 100} tone={h.anger >= OCCUPY.revoltFrom ? 'war' : 'good'} label="Anger" />
      <Says>{risk > 0 ? `Rebels may take it back: ${Math.max(1, Math.round(risk * 100))} in 100 each turn.` : mood.troops ? 'Our soldiers there keep it quiet.' : 'Too calm to rise.'} {Math.round(mood.level) === Math.round(h.anger) ? 'It stays there.' : `It is heading to ${Math.round(mood.level)}.`}</Says>
      <ul className="text-th-label text-th-muted">{mood.parts.map((p) => <li key={p.label} className="flex justify-between"><span>{p.label}</span><span>{p.points > 0 ? '+' : '−'}{Math.abs(Math.round(p.points))}</span></li>)}</ul>
      <div className="flex gap-2">{G.map((g, i) => <Button key={g.id} icon={GUARD_ICON[i]} className="flex-1" kind={h.guard === i ? 'primary' : 'secondary'} title={`${g.says} ${money(guardCost(pid, i as Guard) / 52)} a turn`} onClick={() => setGuard(pid, i as Guard)}>{g.label}</Button>)}</div>
      <Button icon="stocks" className="w-full" disabled={!haul.ok} title={haul.reason ?? 'Their people, the world and our own streets will remember it'} onClick={() => { if (sure !== 'take') return setSure('take'); setSure(null); const x = requisition(pid); setMsg(x.ok ? `Taken: ${money(x.money)}${bag ? `, ${bag}` : ''}` : x.reason ?? null); }}>{sure === 'take' ? 'Yes, take it' : `Take ${money(haul.money)}${bag ? ` and ${bag}` : ''}`}</Button>
      <Button icon="country" className="w-full" kind={sure === 'annex' ? 'danger' : 'secondary'} disabled={!offer.ok} title={offer.reason ?? (offer.quiet ? 'The world has got used to it' : 'The world will call it theft')} onClick={() => { if (sure !== 'annex') return setSure('annex'); setSure(null); const x = annex(pid); setMsg(x.ok ? null : x.reason ?? null); }}>{sure === 'annex' ? 'Yes, make it ours' : offer.price ? `Make it ours, ${money(offer.price)}` : 'Make it ours, for nothing'}</Button>
      {!offer.ok && offer.reason && <Says>{offer.reason}.</Says>}
      {msg && <p role="status" className="text-th-label">{msg}.</p>}
    </div>
  );
}
