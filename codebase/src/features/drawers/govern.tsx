/** Governing on screen (S12): regions and their ministers, the people a war takes, the goal, the advisor, front commanders, standing orders, and land we occupy. */
import { bagGoods, typedToUnits, typedUnit, unitsToTyped } from '@/lib/amount';
import { stockView } from '@/store/stockpiles';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Country } from '@/ui/Country';
import { Bar } from '@/ui/Bar';
import { useState } from 'react';
import { AIMS, GOALS, MINISTER, MOBILISE, OCCUPY, PROPAGANDA, WAR_ECONOMY, type FrontAim, type Guard, type Level, type Policy, type Story } from '@/config/govern';
import { STOCKS, type StockId } from '@/config/stockpiles';
import type { UnitType } from '@/config/units';
import { RAISE_TURNS } from '@/config/installations';
import type { SlotId } from '@/config/people';
import { Button, Meter} from '@/ui/kit';
import { neighbours } from '@/sim/graph';
import { touching } from '@/sim/regions';
import { compact, gameDate, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { goalView, useGoals, worldView } from '@/store/goals';
import { afterWarPerYear, goingTo, levelOf, mobilise, poolOf, storyOf, storyPerYear, tellPeople, useManpower, warFactories, worksOf } from '@/store/manpower';
import { annex, annexOffer, guardBill, guardCost, haulOf, moodOf, requisition, revoltChance, setGuard, setStandingGuard, useOccupation } from '@/store/occupation';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { addStockRule, addUnitRule, dropRule, generals, giveFront, haveOf, keepApart, ruleWords, takeBackFront, unitWords, useStanding } from '@/store/standing';
import * as R from '@/store/regions';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { mapControl } from '@/map/mapControl';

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

/* ---- regions ------------------------------------------------------------------------------------------------------------------------------- */

const word = (v: number, words: [string, string, string]) => (v < 0.4 ? words[0] : v < 0.65 ? words[1] : words[2]);

function RegionCard({ id, most, open, onOpen }: { id: string; /** What the richest of them brings, for the bars. */ most: number; open: boolean; onOpen: () => void }) {
  const [msg, setMsg] = useState<string | null>(null), [name, setName] = useState<string | null>(null), [sure, setSure] = useState(false);
  const r = R.regionById(id), post = useRegions((s) => s.posts[id]);
  if (!r) return null;
  const who = R.ministerOf(id), budgets = R.budgetsFor(r), a = post?.audit;
  const near = open ? R.regionsNow().filter((x) => x.id !== id && touching(r.pids, x.pids, neighbours)) : [];
  const did = (x: { ok: boolean; reason?: string }) => setMsg(x.ok ? null : x.reason ?? null);
  return (
    <div className="border-b border-th-hair py-1 last:border-b-0" data-testid={`region-${id}`}>
      <button className="flex min-h-11 w-full items-center gap-2 text-left hover:bg-th-header" aria-expanded={open} onClick={onOpen}>
        {post && <Painted name="envoy" size={24} />}
        <span className="min-w-0 flex-1"><b className="block truncate text-th-row">{r.name}</b><span className="block text-th-label text-th-muted">{r.pids.length} {r.pids.length === 1 ? 'province' : 'provinces'}{who ? `, run by ${who.name}` : ''}</span></span>
        <span className="w-28 shrink-0 text-right text-th-label" title={`Brings the treasury ${money(R.regionYield(r))} a year${post ? `; its minister spends ${money(post.budget)}` : ''}`}>{money(R.regionYield(r))} a year<Bar value={R.regionYield(r) / most} color="var(--th-action)" height={5} /></span>
      </button>
      {open && (
        <div className="space-y-2 pb-2">
          <Line label="Brings the treasury" value={`${money(R.regionYield(r))} a year`} />
          {post && who ? (
            <>
              <Says>{who.name}. {word(who.stats.competence, ['A poor hand', 'An able hand', 'A skilled hand'])}; {word(who.stats.loyalty, ['not ours', 'loyal enough', 'loyal'])}.</Says>
              <Line label="Given so far" value={money(post.given)} />
              <Line label="Seen in works and order" value={money(post.spent)} tone={post.given > 0 && post.spent < post.given * 0.5 ? 'text-th-war' : ''} />
              <Line label="Not spent yet" value={money(post.purse)} />
              {a && 'found' in a && <Says>{!a.found ? `Audit of ${gameDate(a.at)}: nothing found.` : a.share > 0.02 ? `Audit of ${gameDate(a.at)}: ${Math.round(a.share * 100)}% of the budget is stolen.` : `Audit of ${gameDate(a.at)}: honest books.`}</Says>}
              <Pick label="Budget" value={budgets.findIndex((b) => Math.abs(b - post.budget) < 1) >= 0 ? budgets.findIndex((b) => Math.abs(b - post.budget) < 1) : ''} options={budgets.map((b, i) => ({ id: i, label: `${money(b)} a year` }))} onPick={(i) => R.setBudget(id, budgets[i])} />
              <Pick<Policy> label="What to do first" value={post.policy} options={(Object.entries(MINISTER.policies) as [Policy, string][]).map(([k, label]) => ({ id: k, label }))} onPick={(p) => R.setPolicyOf(id, p)} />
              <div className="flex gap-2">
                <Button className="flex-1" disabled={!!a && 'until' in a} onClick={() => did(R.audit(id))} title="Auditors look through the books">{a && 'until' in a ? 'Auditors at work' : `Audit, ${money(R.auditPrice(id))}`}</Button>
                <Button className="flex-1" kind={sure ? 'danger' : 'secondary'} onClick={() => { if (!sure) return setSure(true); setSure(false); did(R.letGo(id)); }} title="Some unrest there; friends of theirs may hit back">{sure ? 'Yes, let them go' : 'Take it back'}</Button>
              </div>
            </>
          ) : (
            <>
              <Says>Put a minister in charge. They build, repair and keep order with the money we set.</Says>
              {R.candidates(id).map(({ salt, person }) => (
                <div key={salt} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-th-label"><b className="block truncate text-th-row">{person.name}</b>{word(person.stats.competence, ['Poor hand', 'Able', 'Skilled'])}, {word(person.stats.loyalty, ['not ours', 'loyal enough', 'loyal'])}, {word(person.stats.ambition, ['modest', 'ambitious', 'very ambitious'])}</span>
                  <Button className="shrink-0" onClick={() => did(R.appoint(id, salt, budgets[1]))} title={`${money(budgets[1])} a year; change it afterwards`}>Appoint, {money(budgets[1])} a year</Button>
                </div>
              ))}
            </>
          )}
          <div className="flex gap-2">
            <input aria-label="Name of the region" value={name ?? r.name} maxLength={28} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setName(e.target.value)} className="min-h-9 min-w-0 flex-1 border border-th-hair bg-th-panel px-2 text-th-row" />
            <Button disabled={name === null || name === r.name} onClick={() => { const x = R.renameRegion(id, name ?? ''); did(x); if (x.ok) setName(null); }}>Rename</Button>
          </div>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1"><Pick label="Join it with" value="" options={near.map((x) => ({ id: x.id, label: `${x.name} joins it` }))} onPick={(b) => did(R.mergeRegions(id, b))} /></div>
            <Button disabled={r.pids.length < 2} onClick={() => did(R.splitRegion(id))}>Split</Button>
          </div>
          {msg && <p role="status" className="text-th-label text-th-war">{msg}.</p>}
        </div>
      )}
    </div>
  );
}
const useRegions = R.useRegions;
export function RegionsList() {
  day(); useRegions((s) => s.regions); useRegions((s) => s.posts); useWorldStore((s) => s.sovereigntyRev);
  const [open, setOpen] = useState<string | null>(null), list = R.regionsNow();
  if (!list.length) return null;
  const most = Math.max(1, ...list.map((r) => R.regionYield(r)));
  return <>{list.map((r) => <RegionCard key={r.id} id={r.id} most={most} open={open === r.id} onOpen={() => { setOpen(open === r.id ? null : r.id); if (open !== r.id) { const c = useWorldStore.getState().provinces.get(r.pids[0])?.centroid; if (c) mapControl.focus(c[0], c[1]); } }} />)}</>;
}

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

export function Goal() {
  day(); useGoals((s) => s);
  const g = goalView(), w = worldView(), set = (id: keyof typeof GOALS) => useSessionStore.getState().setOptions({ goal: id });
  return (
    <div className="space-y-2" data-testid="goal">
      <Pick label="Goal" value={g.id} options={(Object.keys(GOALS) as (keyof typeof GOALS)[]).map((id) => ({ id, label: GOALS[id].label }))} onPick={set} />
      <Says>{g.says} {g.stands}</Says>
      {g.id !== 'free' && <Meter value={g.progress} tone={g.failed ? 'war' : 'good'} label={g.reached ? 'Reached' : 'So far'} />}
      <Line label="Provinces of the world, ours and quiet" value={`${w.quiet.toLocaleString('en-US')} of ${w.all.toLocaleString('en-US')}`} />
    </div>
  );
}

/* ---- fronts and standing orders ------------------------------------------------------------------------------------------------------------- */

const AIM_ICON: Record<FrontAim, PaintedName> = { hold: 'dig', push: 'move', take: 'goal' };
function Front({ foe }: { foe: string }) {
  const f = useStanding((s) => s.fronts.find((x) => x.foe === foe)), [slot, setSlot] = useState<SlotId>(f?.slot ?? 'general1'), [msg, setMsg] = useState<string | null>(null);
  const give = (aim: FrontAim, target?: number, who: SlotId = slot) => { const r = giveFront(foe, who, aim, target); setMsg(r.ok ? null : r.reason ?? null); };
  const pick = () => useUIStore.getState().setPick({ label: 'Which place should they take?', go: (pid) => { useUIStore.getState().setPick(null); give('take', pid); } });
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
  const foes = Object.values(useDiplomacyStore.getState().wars).flatMap((w) => (w.attacker === me ? [w.defender] : w.defender === me ? [w.attacker] : []));
  if (!foes.length) return <Says>At peace. In a war a general can run a front for us: hold it, push, or take one place.</Says>;
  return <>{foes.map((f) => <Front key={f} foe={f} />)}</>;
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
