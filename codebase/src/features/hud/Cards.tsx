/** The cards of a battle, a siege, a stretch of sea, a port and a country (S13, SPEC_HUD 3): what it is, the numbers that matter, and only what can be done now. */
import { WhoEarns } from '@/features/district/WhoEarns';
import { unitPicture } from '@/ui/unitPicture';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Country, FlagRow } from '@/ui/Country';
import { useWarfare } from '@/store/warfare';
import { useState } from 'react';
import { BLOCKADE } from '@/config/combatDictionary';
import { straitAt, STRAITS } from '@/config/straits';
import { POSTURES, type Posture } from '@/config/hardWar';
import { turnsOf, turnWord, whenWord } from '@/lib/turnText';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { distanceKm } from '@/sim/movement';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { portCell } from '@/sim/naval';
import { neighbours } from '@/sim/graph';
import { isSea } from '@/sim/naval';
import { askSeaStrike, askSend, openTopic, openTrade, showBattle, showPlace, showUnit } from '@/store/askOrder';
import { assaultPlan, oddsWords } from '@/store/assault';
import { rallyAt, useStanding } from '@/store/standing';
import { battleView, fallBackTo, helpFor, portFor, shipsFor as shipsToSend } from '@/store/battles';
import { seaStrikers } from '@/store/seaStrike';
import { blockadeOrder, blockadesNow, endBlockade, EVERYONE, portsOf, previewBlockade, straitsNow, tradeCut, useBlockades } from '@/store/blockades';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { ourBattles } from '@/store/hudFacts';
import { assaultCity, breakOut, cityZone, offerCorridor, siegeAt, siegeWords, surrenderCity, surroundCity, useSieges } from '@/store/siegeWar';
import { useSimStore } from '@/store/simStore';
import { useTrade } from '@/features/trade/common';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { UNIT_TYPES } from '@/config/units';
import { Button, Meter, Section } from '@/ui/kit';
import { Flag } from '@/ui/Flag';
import { UnitIcon } from '@/ui/kit/UnitIcon';
import { OddsBar } from '@/ui/kit/pictures';
import { colorsOf } from './sides';
import { lordOf } from '@/store/statecraft';
import { OurFlag } from '@/features/flags/OurFlag';
import { RelationSection } from '@/features/district/RelationSection';
import { DiplomacyCard } from '@/features/diplomacy/DiplomacyCard';
import { IntelCard } from '@/features/intel/IntelCard';
import { eventMessage } from '@/features/theatre/gameMessages';
import { usePaperStore } from '@/features/theatre/paperStore';
import { useNotificationStore } from '@/store/notificationStore';
import { kindOf } from '@/store/noticeRules';
import { CardFrame, Stat, Verbs, type Verb } from './CardFrame';

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? 'Nobody';
const place = (pid: number) => straitAt(pid)?.name ?? useWorldStore.getState().provinces.get(pid)?.name ?? 'Open sea';
const useDay = () => { useSimStore((s) => Math.floor(s.gameHours / 24)); useUnitStore((s) => s.rev); };
const close = () => useUIStore.getState().openThing(null);
const flagOf = (id: string) => useWorldStore.getState().nations.get(id)?.flag ?? null;
const pct = (x: number) => `${Math.round(x * 100)}%`;

/* ---- battle ----------------------------------------------------------------------------------------------------------------------------------- */

export function BattleCard({ pid }: { pid: number }) {
  useDay();
  const [said, setSaid] = useState('');
  const me = playerActor() ?? '', v = battleView(pid);
  if (!v) {
    const e = useNotificationStore.getState().log.find((x) => x.pid === pid && kindOf(x) === 'battle' && !!x.detail), rows = (e?.detail ?? '').split('\n').filter((x) => /^(What happened|Losses and gains)/.test(x)).map((x) => x.replace(/^[^:]+: /, ''));
    return (
      <CardFrame title={`Battle of ${place(pid)}`} onClose={close}>
        <p className="font-semibold">{e ? `It is over. ${e.headline}` : 'It is over.'}</p>
        {rows.map((x) => <p key={x} className="mt-1 text-th-row">{x}</p>)}
        {e && <Button className="mt-2 w-full" onClick={() => usePaperStore.getState().open(eventMessage(e))}>Read the whole report</Button>}
        <Button className="mt-2 w-full" onClick={() => showPlace(pid)}>See the place</Button>
      </CardFrame>
    );
  }
  const attacking = v.attackers.some((s) => s?.nation === me) || v.attacker === me, ours = (attacking ? v.attackers : v.defenders).filter((s) => !!s), theirs = (attacking ? v.defenders : v.attackers).filter((s) => !!s);
  const share = attacking ? v.progress : 1 - v.progress, mean = (l: typeof ours) => (l.length ? l.reduce((n, s) => n + s!.strength, 0) / l.length : 0);
  const mine = ours.filter((s) => s!.nation === me).map((s) => s!.id), st = useUnitStore.getState(), sea = isSea(pid), help = sea ? [] : helpFor(pid, me), kind = (n: number) => (sea ? (n === 1 ? 'ship' : 'ships') : n === 1 ? 'brigade' : 'brigades');
  const stance = (p: Posture) => { let why = ''; for (const id of mine) { const r = st.setPosture(id, p); if (!r.ok) why = r.reason ?? ''; } setSaid(why || `Our troops: ${POSTURES[p].label.toLowerCase()}`); };
  const list = (l: typeof ours, own: boolean) => l.map((s) => (
    <button key={s!.id} disabled={!own || s!.nation !== me} onClick={() => showUnit(s!.id)} title={`${UNIT_TYPES[s!.type as keyof typeof UNIT_TYPES].label}, ${pct(s!.strength)} strong${s!.shaken ? ', shaken' : ''}`} className="grid h-10 w-10 place-items-center border border-th-hair bg-th-panel disabled:cursor-default">
      <UnitIcon glyph={UNIT_TYPES[s!.type as keyof typeof UNIT_TYPES].icon} size={18} />
    </button>
  ));
  const verbs: Verb[] = [
    ...help.map((h, i) => ({ icon: unitPicture(h.u.type), label: `Send ${unitName(h.u)}`, sub: `${pct(h.u.strength)} strong, there ${whenWord(h.days)}`, main: i === 0, run: () => { const r = st.move(h.u.id, pid); setSaid(r.ok ? (r.days ? `On the way, there ${whenWord(r.days)}` : 'It has joined them') : r.reason ?? 'It cannot'); } })),
    ...(sea ? [
      ...seaStrikers(pid, me).map((x, i): Verb => ({ icon: unitPicture(x.u.type), label: `Strike with ${unitName(x.u)}`, sub: `At once: ${pct(x.plan.chance)} chance to hit`, main: i === 0, run: () => askSeaStrike([x.u.id], pid) })),
      ...shipsToSend(pid, me).map((h): Verb => ({ icon: unitPicture(h.u.type), label: `Send ${unitName(h.u)}`, sub: `${pct(h.u.strength)} strong, there ${whenWord(h.days)}`, run: () => { const r = st.sail(h.u.id, pid); setSaid(r.ok ? (r.days ? `On the way, there ${whenWord(r.days)}` : 'It has joined them') : r.reason ?? 'It cannot'); } })),
      { icon: 'expel', label: 'Break off', sub: 'Our ships make for port', why: mine.length ? null : 'None of ours is here', run: () => { let why = ''; for (const id of mine) { const u = st.units.find((x) => x.id === id), to = u && portFor(u); if (to === null || to === undefined) why = 'No port of ours can be reached'; else { const r = st.sail(id, to); if (!r.ok) why = r.reason ?? ''; } } setSaid(why || 'They make for port'); } } satisfies Verb,
    ] : []),
    ...(sea ? [] : [{ icon: 'expel', label: 'Pull out', sub: 'To the next province of ours', why: !mine.length ? 'None of ours is here' : fallBackTo(mine[0]) === null ? 'Nowhere to fall back to' : null, run: () => { let why = ''; for (const id of mine) { const to = fallBackTo(id); if (to !== null) { const r = st.move(id, to); if (!r.ok) why = r.reason ?? ''; } } setSaid(why || 'Falling back'); } } satisfies Verb]),
    { icon: 'talk', label: 'Talk of a ceasefire', sub: 'Terms and the state of the war', run: () => openTopic('army.war') },
  ];
  return (
    <CardFrame title={`Battle of ${place(pid)}`} onClose={close}>
      <div data-testid="battle-card">
        <p className="text-th-row text-th-muted">{v.coming ? 'They have met. End the turn to fight it out.' : `Turn ${turnsOf(v.days)}.`} {attacking ? `We attack ${nameOf(v.defender)}.` : `${nameOf(v.attacker)} attacks us.`}</p>
        <div className="my-3"><OddsBar share={share} colors={colorsOf(me, attacking ? v.defender : v.attacker)} says={`We have ${pct(share)} of the strength on the field`} left={<Flag iso2={flagOf(me)} className="h-5" />} right={<Flag iso2={flagOf(attacking ? v.defender : v.attacker)} className="h-5" />} /></div>
        <p className="mb-1 text-th-row font-semibold">{!ours.length && !theirs.length ? 'The field is empty: it is settled when the turn ends' : v.coming ? (share > 0.6 ? 'We are the stronger side' : share < 0.4 ? 'They are the stronger side' : 'The sides are even') : share > 0.6 ? 'We are winning' : share < 0.4 ? 'We are losing' : 'It hangs in the balance'}</p>
        <Stat label="Ours" value={ours.length ? `${ours.length} ${kind(ours.length)}, ${pct(mean(ours))} strong` : 'Nobody left on the field'} /><div className="flex gap-1 py-1">{list(ours, true)}</div>
        <Stat label="Theirs" value={theirs.length ? `${theirs.length} ${kind(theirs.length)}, ${pct(mean(theirs))} strong` : 'Nobody left on the field'} /><div className="flex gap-1 py-1">{list(theirs, false)}</div>
        {(v.support.attacker > 0 || v.support.defender > 0) && <Stat label="Guns firing in support" value={`${attacking ? v.support.attacker : v.support.defender} of ours, ${attacking ? v.support.defender : v.support.attacker} of theirs`} />}
        {v.arriving.map((a) => <Stat key={a.nation} label={`Coming, ${nameOf(a.nation)}`} value={`${a.count} in ${turnWord(a.inDays)}`} bad={mapEnemies(a.nation, me)} />)}
        {!sea && <><p className="pb-1 pt-2 text-th-label font-semibold">How our troops fight</p>
        <div className="mb-2 grid grid-cols-3 gap-2">{(['HOLD', 'ENTRENCH', 'ASSAULT'] as Posture[]).map((p) => <Button key={p} icon={p === 'HOLD' ? 'forces' : p === 'ENTRENCH' ? 'dig' : 'attack'} title={POSTURES[p].reason} disabled={!mine.length} onClick={() => stance(p)} className="!h-auto min-h-10 whitespace-normal leading-tight">{POSTURES[p].label}</Button>)}</div></>}
        <Verbs list={verbs} />
        {said && <p role="status" className="pt-1 text-th-label">{said}.</p>}
        {!sea && <SiegeBlock pid={pid} />}
      </div>
    </CardFrame>
  );
}

/** One fight in the list: what it is, against whom, and how it goes. */
function Fight({ icon, who, title, says, share, good, tip, onClick }: { icon: PaintedName; who: string; title: string; says: string; share: number | null; good: boolean; tip?: string; onClick: () => void }) {
  return (
    <button data-fight title={tip} onClick={onClick} className="flex min-h-12 w-full items-center gap-3 border-b border-th-hair text-left text-th-row last:border-b-0 hover:bg-th-header">
      <Painted name={icon} size={24} />
      <span className="min-w-0 flex-1"><b className="block truncate">{title}</b><Country id={who} className="text-th-label text-th-muted">{says}</Country></span>
      {share !== null && <span className="w-32 shrink-0"><Meter value={share} tone={good ? 'good' : 'war'} /></span>}
    </button>
  );
}

export function Battles({ me }: { me: string }) {
  useDay(); useSieges((s) => s.sieges);
  const fights = ourBattles(me), sieges = Object.values(useSieges.getState().sieges).filter((s) => s.by === me || s.holder === me);
  const u = useUnitStore.getState(), taking = Object.entries(u.contest).map(([p, c]) => ({ pid: Number(p), ...c })).filter((c) => c.by === me || controllerOf(c.pid) === me);
  if (!fights.length && !sieges.length && !taking.length) return <p className="text-th-row text-th-muted">No fighting now.</p>;
  return (
    <>
      {fights.map((b) => { const foe = b.attacker === me ? b.defender : b.attacker, v = battleView(b.pids[0]), share = v ? (b.attacker === me ? v.progress : 1 - v.progress) : null; return (
        <Fight key={b.pids[0]} icon="war" who={foe} title={`${place(b.pids[0])}${b.pids.length > 1 ? ` and ${b.pids.length - 1} more` : ''}`} says={b.attacker === me ? `We attack ${nameOf(foe)}` : b.defender === me ? `We defend against ${nameOf(foe)}` : `${nameOf(b.attacker)} attacks ${nameOf(b.defender)}`} share={share} good={share !== null && share >= 0.5} tip={share === null ? undefined : `We have ${pct(share)} of the strength on the field`} onClick={() => showBattle(b.pids[0])} />
      ); })}
      {taking.map((c) => <Fight key={`t${c.pid}`} icon="country" who={c.by === me ? controllerOf(c.pid) : c.by} title={place(c.pid)} says={c.by === me ? 'We are taking it' : `${nameOf(c.by)} is taking it`} share={c.p} good={c.by === me} onClick={() => showPlace(c.pid)} />)}
      {sieges.map((s) => <Fight key={s.pid} icon="p_homes" who={s.by === me ? s.holder : s.by} title={`Siege of ${s.city}`} says={s.by === me ? 'We surround it' : 'They surround us'} share={s.full > 0 ? s.stores / s.full : null} good={s.by !== me} tip="Food left inside" onClick={() => showPlace(s.pid)} />)}
    </>
  );
}

/* ---- siege -------------------------------------------------------------------------------------------------------------------------------------- */

/** On the card of a province with a city that is surrounded, or that our brigades beside it could surround. */
export function SiegeBlock({ pid }: { pid: number }) {
  useDay(); useSieges((s) => s.sieges);
  const [said, setSaid] = useState(''), [sure, setSure] = useState(false);
  const me = playerActor() ?? '', s = siegeAt(pid), holder = controllerOf(pid);
  const here = useUnitStore.getState().units.some((u) => u.nation === me && u.location === pid && isActive(u) && domainOfType(u.type) === 'land');
  const did = (r: { ok: boolean; reason?: string }, ok: string) => setSaid(r.ok ? ok : r.reason ?? 'It cannot be done');
  if (!s && !(here && mapEnemies(me, holder) && cityZone(pid))) return null;
  const verbs: Verb[] = !s ? [{ icon: 'aim', label: 'Surround the city', sub: 'Hold every road, starve it out', main: true, run: () => did(surroundCity(pid), 'Our brigades spread round it') }]
    : s.by === me ? [
      { icon: s.assault ? 'halt' : 'strike', label: s.assault ? 'Stop the assault' : 'Storm it', sub: s.assault ? 'Dig in and let hunger work' : 'Quick, and costly', main: !s.assault, run: () => did(assaultCity(pid, !s.assault), s.assault ? 'They dig in' : 'They go in this turn') },
      { icon: 'hunger', label: 'Starve it out', sub: s.sea ? 'Ships still feed it' : 'Slow, few of ours fall', why: s.assault ? null : 'That is what we do now', run: () => did(surroundCity(pid), 'They close the ring and wait') },
      { icon: 'refugees', label: s.corridor ? 'Close the way out' : 'Let civilians out', sub: s.corridor ? 'Hunger bites sooner' : 'Fewer die, the food lasts longer', run: () => did(offerCorridor(pid, !s.corridor), s.corridor ? 'The ring is closed to all' : 'Civilians may leave') },
    ] : s.holder === me ? [
      { icon: 'attack', label: 'Break out', sub: 'Costs a quarter of the garrison, the city is lost', main: true, why: s.breakout ? 'It is ordered' : null, run: () => did(breakOut(pid), 'They break out this turn') },
      { icon: 'unrecognise', label: sure ? 'Yes, give it up' : 'Surrender the city', sub: 'The garrison is taken, nobody else dies', why: s.yields ? 'It is ordered' : null, run: () => { if (!sure) return setSure(true); setSure(false); did(surrenderCity(pid), 'It opens its gates this turn'); } },
      ...helpFor(pid, me, 2).map((h) => ({ icon: unitPicture(h.u.type), label: `Relieve it: ${unitName(h.u)}`, sub: `There ${whenWord(h.days)}`, run: () => did(useUnitStore.getState().move(h.u.id, pid), 'On the way') })),
    ] : [];
  return (
    <div data-testid="siege-block" className="my-2 border-b border-th-hair py-3">
      <b className="block text-th-row">{s ? `Siege of ${s.city}` : 'A city we could surround'}</b>
      {siegeWords(pid).map((w) => <p key={w} className="text-th-label">{w}</p>)}
      {s && s.full > 0 && <Meter label="Food inside" value={s.stores / s.full} tone={s.holder === me ? 'war' : 'good'} />}
      <div className="pt-2"><Verbs list={verbs} /></div>
      {said && <p role="status" className="pt-1 text-th-label">{said}.</p>}
    </div>
  );
}

/* ---- the sea: blockades, straits, ports ----------------------------------------------------------------------------------------------------------- */

/** Our warships that could go and hold a stretch of sea, the nearest first. */
const shipsFor = (cell: number, me: string): Unit[] => useUnitStore.getState().units.filter((u) => u.nation === me && isActive(u) && domainOfType(u.type) === 'naval' && !!BLOCKADE.worth[u.type] && !u.order).sort((a, b) => distanceKm(a.location, cell) - distanceKm(b.location, cell));

/** How many ships, what they would stop, and the order. */
function BlockadeMaker({ cell, target, title }: { cell: number; target: string; title: string }) {
  const me = playerActor() ?? '', ships = shipsFor(cell, me), [n, setN] = useState(Math.min(3, Math.max(1, ships.length))), [said, setSaid] = useState('');
  if (!ships.length) return <p className="text-th-label text-th-muted">{title}: we have no warship free. Raise one at a naval base, or call one off its orders.</p>;
  const ids = ships.slice(0, n).map((u) => u.id), would = target === EVERYONE ? null : previewBlockade(ids, [cell], target), war = target !== EVERYONE && mapEnemies(me, target);
  return (
    <div data-testid="blockade-maker" className="space-y-2 border-b border-th-hair py-2 last:border-b-0">
      <b className="block text-th-row">{title}</b>
      <div className="flex items-center gap-2 text-th-row">
        <Button className="w-9" aria-label="Fewer ships" disabled={n <= 1} onClick={() => setN(n - 1)}>−</Button><span className="flex-1 text-center">{n} of {ships.length} ship{ships.length === 1 ? '' : 's'}</span><Button className="w-9" aria-label="More ships" disabled={n >= ships.length} onClick={() => setN(n + 1)}>+</Button>
      </div>
      <p className="text-th-label">{would ? (would.ports ? `Would stop ${pct(would.share)} of ${nameOf(target)}'s sea trade.` : 'That few there would stop nothing: it has another way out.') : 'Stops every country with no other way out.'}{war ? '' : ' We are not at war: it gives them grounds for one.'}</p>
      <Button kind="primary" className="w-full" disabled={!!would && !would.ports} onClick={() => { const r = blockadeOrder(ids, [cell], target); setSaid(r.ok ? r.says : r.reason); }}>Send them</Button>
      {said && <p role="status" className="text-th-label">{said}</p>}
    </div>
  );
}

/** A stretch of sea: who is there, what they stop, and what we could stop. */
export function SeaBlock({ pid }: { pid: number }) {
  useDay(); useBlockades((s) => s.orders);
  const me = playerActor() ?? '', units = useUnitStore.getState().units, hours = useSimStore.getState().gameHours, strait = straitAt(pid);
  const here = units.filter((u) => u.location === pid && isActive(u)), ours = here.filter((u) => u.nation === me && domainOfType(u.type) === 'naval');
  const holds = blockadesNow(units, hours, true).filter((b) => b.held.has(pid)), orders = useBlockades.getState().orders, onIt = ours.filter((u) => orders[u.id]);
  // the countries whose ports open on this water, or on the water next to it
  const near = new Map<string, number>();
  for (const nb of [pid, ...neighbours(pid)]) { const p = useWorldStore.getState().provinces.get(nb); if (p && !p.isSea && p.nationId && p.nationId !== me && portCell(nb) !== null && !near.has(p.nationId)) near.set(p.nationId, portCell(nb)!); }
  const [who, setWho] = useState<string | null>(null), target = who ?? [...near.keys()][0];
  return (
    <div data-testid="sea-block">
      <WhoEarns pid={pid} />
      <Stat label="Ships here" value={here.length ? [...new Set(here.map((u) => u.nation))].map((n) => `${here.filter((u) => u.nation === n).length} of ${n === me ? 'ours' : nameOf(n)}`).join(', ') : 'None seen'} />
      {seaStrikers(pid, me, 3).map((x) => <Button key={x.u.id} kind="primary" className="my-1 w-full" onClick={() => askSeaStrike([x.u.id], pid)}>Strike with {unitName(x.u)}: {pct(x.plan.chance)} chance to hit</Button>)}
      {battleView(pid) && <Button className="my-1 w-full" onClick={() => showBattle(pid)}>See the battle</Button>}
      <Stat label="Blockade" value={holds.length ? holds.map((b) => `${pct(b.held.get(pid) ?? 0)} shut to ${nameOf(b.target)}`).join(', ') : 'None'} bad={holds.some((b) => b.target === me)} />
      {strait && <p className="py-1 text-th-label">{strait.behind ? `Every country on ${strait.behind} has its way out through here.` : 'A narrow passage: a few ships can close it.'}</p>}
      {ours.map((u) => <button key={u.id} onClick={() => showUnit(u.id)} className="flex min-h-9 w-full items-center justify-between border-b border-th-hair text-left text-th-row hover:bg-th-header"><span>{unitName(u)}</span><span className="text-th-label text-th-muted">{pct(u.strength)} strong</span></button>)}
      {onIt.length > 0 && <Button className="my-2 w-full" onClick={() => endBlockade(onIt.map((u) => u.id))}>Lift our blockade here</Button>}
      {near.size > 1 && <div className="flex flex-wrap gap-1 py-2">{[...near.keys()].slice(0, 6).map((n) => <Button key={n} kind={n === target ? 'primary' : 'secondary'} onClick={() => setWho(n)}>{nameOf(n)}</Button>)}</div>}
      {target && <BlockadeMaker key={target} cell={pid} target={target} title={`Blockade ${nameOf(target)} from here`} />}
      {strait && <BlockadeMaker cell={pid} target={EVERYONE} title={`Close ${strait.name} to everyone`} />}
    </div>
  );
}

/** On the card of a coastal province of another country: shut its port. On ours: who shuts it. */
export function PortBlock({ pid }: { pid: number }) {
  useDay();
  const cell = portCell(pid), me = playerActor() ?? '', owner = controllerOf(pid);
  if (cell === null || !owner) return null;
  const b = blockadesNow(useUnitStore.getState().units, useSimStore.getState().gameHours, true).find((x) => x.target === owner), cut = b?.cut.get(pid) ?? 0;
  if (owner === me && !cut) return null;
  return (
    <Section id="card.port" title="Its port" picture="port" summary={cut ? `${pct(cut)} shut` : 'open'}>
      {cut > 0 && b && <p className="flex flex-wrap items-center gap-2 text-th-label"><FlagRow ids={b.by} />stop {pct(cut)} of what passes here.</p>}
      {owner !== me && <BlockadeMaker cell={cell} target={owner} title={`Blockade ${nameOf(owner)} here`} />}
      <Button className="mt-1 w-full" onClick={() => showPlace(cell)}>See the water off it</Button>
    </Section>
  );
}

/** Every blockade that touches us, and the straits of the world. */
export function Blockades({ me }: { me: string }) {
  const [straits, setStraits] = useState(false);
  useDay(); useBlockades((s) => s.orders);
  const units = useUnitStore.getState().units, list = blockadesNow(units, useSimStore.getState().gameHours, true), held = straitsNow(), orders = useBlockades.getState().orders;
  const by = list.filter((b) => b.by.includes(me)), on = list.filter((b) => b.target === me);
  return (
    <>
      {!by.length && !on.length && <p className="text-th-row text-th-muted">No blockade of ours, and none on us. To start one, click the water off a port, a port, or a strait below.</p>}
      {on.map((b) => <Stat key={`on${b.by[0]}`} label={<span className="flex items-center gap-2"><FlagRow ids={b.by} />against us</span>} value={`${pct(tradeCut(b))} of our sea trade`} bad />)}
      {by.map((b) => { const ids = units.filter((u) => u.nation === me && (orders[u.id] === b.target || orders[u.id] === EVERYONE)).map((u) => u.id); return (
        <div key={b.target} className="border-b border-th-hair py-1"><Stat label={<Country id={b.target}>Ours against {nameOf(b.target)}</Country>} value={`${pct(tradeCut(b))} of its sea trade`} />{ids.length > 0 && <Button className="mt-1 w-full" onClick={() => endBlockade(ids)}>Lift it</Button>}</div>
      ); })}
      <p className="pb-1 pt-2 text-th-row font-semibold">Straits</p>
      {!held.length && !straits && <p className="flex items-center justify-between gap-2 text-th-row"><span className="text-th-muted">All {STRAITS.length} are open.</span><Button onClick={() => setStraits(true)}>Show them</Button></p>}
      {STRAITS.filter((s) => straits || held.some((x) => x.cell === s.cell)).map((s) => { const h = held.find((x) => x.cell === s.cell); return (
        <button key={s.cell} onClick={() => showPlace(s.cell)} className="flex min-h-9 w-full items-center justify-between gap-2 border-b border-th-hair text-left text-th-row last:border-b-0 hover:bg-th-header"><Painted name={h ? 'borderShut' : 'ship'} size={24} /><span className="flex-1">{s.name[0].toUpperCase() + s.name.slice(1)}</span><span className={`text-th-label ${h ? 'text-th-war' : 'text-th-muted'}`}>{h ? <Country id={h.by}>{pct(h.share)} shut</Country> : 'open'}</span></button>
      ); })}
    </>
  );
}

/* ---- country ------------------------------------------------------------------------------------------------------------------------------------- */

/** The same block stands on the card of any of its provinces. */
export function NationBlock({ id }: { id: string }) {
  const me = playerActor() ?? '';
  return (
    <>
      {lordOf(id) === me && <Section id="card.flag" title="Its flag" picture="prestige"><OurFlag key={id} target={id} /></Section>}
      <Section id="card.country" title="Between us" picture="ally" defaultOpen><DiplomacyCard targetNationId={id} /><RelationSection key={id} us={me} them={id} /></Section>
      <Section id="card.intel" picture="spy" title="What our spies know"><IntelCard targetNationId={id} /></Section>
    </>
  );
}
export function NationCard({ id }: { id: string }) {
  useDay(); useDiplomacyStore((s) => s.rev);
  const n = useWorldStore.getState().nations.get(id), at = capitalProvinceOf(id), me = playerActor() ?? '', port = portsOf(id)[0];
  if (!n) return null;
  return (
    <CardFrame title={n.name} icon={<Flag iso2={n.flag} className="h-4" />} onClose={close} back={() => openTopic('world.countries')}>
      <div data-testid="nation-card">
        <NationBlock id={id} />
        <div className="pt-2"><Verbs list={[
          { icon: 'trade', label: 'Make a deal', sub: 'Buy, sell or swap', run: () => { openTrade(useTrade.getState().want ?? 'OIL', 'deals'); useTrade.setState({ partner: id }); } },
          { icon: 'map', label: 'See it on the map', sub: 'Its capital', why: at === null ? 'It holds no land' : null, run: () => { if (at !== null) showPlace(at); } },
        ]} /></div>
        {port && id !== me && <Section id="card.port" title="Blockade it" picture="port"><BlockadeMaker cell={port[1]} target={id} title={`Off ${place(port[0])}`} /></Section>}
      </div>
    </CardFrame>
  );
}

/** Who has the sky over a place, when anybody flies there. */
export function SkyLine({ pid }: { pid: number }) {
  const sky = useWarfare((s) => s.skies[pid]);
  if (!sky) return null;
  return <Stat label="The sky" value={sky === 'ours' ? 'Ours' : sky === 'theirs' ? 'Theirs' : 'Fought over'} bad={sky === 'theirs'} why="Who has the stronger patrols here. Whoever holds it strikes with fewer losses." />;
}

/** On the card of a place we hold: who could come and stand here, and whether new units gather here. On an enemy's: who could attack it, at what odds. */
export function TroopsBlock({ pid }: { pid: number }) {
  useDay();
  const rally = useStanding((s) => s.rally), me = playerActor() ?? '', holder = controllerOf(pid), ours = holder === me;
  if (!ours && !mapEnemies(me, holder)) return null;
  const near = helpFor(pid, me, 3);
  const attack = (ids: string[]) => { const p = assaultPlan(ids, pid); return { sub: p.ok ? [oddsWords(p), `there ${whenWord(p.etaDays ?? 0)}`].filter(Boolean).join(', ') : undefined, why: p.ok ? null : p.reason ?? 'Not now' }; };
  const list: Verb[] = near.map(({ u, days }) => ({ icon: unitPicture(u.type), label: `${ours ? 'Send' : 'Attack with'} ${unitName(u)}`, ...(ours ? { sub: `${pct(u.strength)} strong, there ${whenWord(days)}` } : attack([u.id])), run: () => askSend([u.id], pid) }));
  if (!ours && near.length > 1) list.unshift({ icon: 'war', label: `Attack with all ${near.length}`, main: true, ...attack(near.map((x) => x.u.id)), run: () => askSend(near.map((x) => x.u.id), pid) });
  if (ours) list.push({ icon: rally === pid ? 'base' : 'goal', label: rally === pid ? 'New units stay at base' : 'New units gather here', sub: rally === pid ? 'Now they march here' : 'They march here once ready', run: () => rallyAt(rally === pid ? null : pid) });
  return (
    <Section id={ours ? 'card.guard' : 'card.attack'} title={ours ? 'Guard it' : 'Attack it'} picture={ours ? 'forces' : 'war'} defaultOpen={!ours}>
      {!near.length && <p className="pb-1 text-th-label text-th-muted">No brigade of ours is free to come.</p>}
      <Verbs list={list} />
    </Section>
  );
}

/** Our units standing on a place, one click from their card. */
export function UnitsHere({ pid }: { pid: number }) {
  useUnitStore((s) => s.rev);
  const me = playerActor(), list = useUnitStore.getState().units.filter((u) => u.nation === me && u.location === pid && u.strength > 0);
  const fight = battleView(pid);
  if (!list.length && !fight) return null;
  return (
    <Section id="card.units" title="Our units here" picture="soldiers" summary={String(list.length)} defaultOpen={list.length <= 4}>
      {fight && [...fight.attackers, ...fight.defenders].some((s) => s?.nation === me) && <Button kind="primary" className="mb-1 w-full" onClick={() => showBattle(pid)}>See the battle</Button>}
      {list.map((u) => <button key={u.id} onClick={() => showUnit(u.id)} className="flex min-h-9 w-full items-center justify-between gap-2 border-b border-th-hair text-left text-th-row last:border-b-0 hover:bg-th-header"><span className="min-w-0 truncate">{unitName(u)}</span><span className="text-th-label text-th-muted">{pct(u.strength)} strong</span></button>)}
    </Section>
  );
}
