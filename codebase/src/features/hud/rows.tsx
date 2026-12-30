/** What can lie on the table (Table.tsx), one thing at a time: an order to confirm, a base, a unit, several units, a place, the week, or the notices that wait. Each is a row of sheets of the same height. */
import { zonePeople } from '@/store/census';
import { baseZones } from '@/store/baseZones';
import { heldWords } from '@/store/heldWords';
import { knownFor } from '@/features/district/Landmarks';
import { forwardRef, useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { signOfNotice } from '@/config/signs';
import { motion as M } from '@/config/tokens';
import { INSTALLATION_LABEL, RAISED_AT, type InstallationKind } from '@/config/installations';
import { NOTICES, type NoticeKind } from '@/config/notices';
import { purposeOf } from '@/config/purpose';
import type { Bag } from '@/config/stockpiles';
import { ORBAT, UNIT_TYPES, type Domain } from '@/config/units';
import { specOf } from '@/config/unitSpecs';
import { BaseHealth } from '@/features/units/Stationed';
import { Shot, shot, shotOfBase, shotOfBuilding, shotOfNamed, shotOfUnit } from '@/features/living/Shot';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { departmentOf } from '@/features/theatre/DepartmentRegistry';
import { eventMessage, noticeMessage, saidBy, speakerOfEvent } from '@/features/theatre/gameMessages';
import { toneOfEvent } from '@/features/theatre/MessageThemeResolver';
import { usePaperStore } from '@/features/theatre/paperStore';
import { UnitVerbs, unitDoing } from '@/features/units/UnitVerbs';
import { compact, money, signedMoney } from '@/lib/format';
import { damAtWall, damOfBasin } from '@/sim/dams';
import { DamLines } from '@/features/district/DamLines';
import { TERRAIN_NAMES } from '@/config/terrain';
import { bookOf, wouldEarn } from '@/store/provinceBooks';
import { growthOfProvince, peopleOf } from '@/store/provinceLife';
import { outputOfProvince } from '@/store/townLife';
import { domainOfType, drives, unitName, type Unit } from '@/sim/units';
import { waterZone } from '@/sim/waterZones';
import { GroupOrders, groupSays, InGroup } from '@/features/units/ArmyGroup';
import { useStanding } from '@/store/standing';
import { fedWords } from '@/store/supplyLines';
import { isLake, zonesOf, type Zone, zoneName } from '@/sim/zones';
import { mainZone } from '@/store/zonePlace';
import { besiegedZones, zoneHealth } from '@/store/zoneSiege';
import { townHealth } from '@/store/townHealth';
import { depositOn, worksFor } from '@/store/deposits';
import { resourceById } from '@/config/resources';
import { HealthBar } from '@/ui/HealthBar';
import { openPage } from '@/store/pages';
import { launcherById, TUBES } from '@/store/silos';
import { MISSILES, SILO } from '@/config/armsDictionary';
import { missileOf } from '@/sim/reach';
import { openTopic, showNation, showPlace, showWorks } from '@/store/askOrder';
import { openFactory } from '@/store/factoryOpen';
import { plantView } from '@/store/plants';
import { earnerOf, zoneHolder } from '@/store/zoneHold';
import { openAttack, targetAt } from '@/store/attackFlow';
import { baseState, basesTitle } from '@/store/baseHealth';
import { openBase, useBasePanel } from '@/store/basePanel';
import { airports, placesFor, standsAtBase, type BasePlaces } from '@/store/baseRoom';
import { moreRoom } from '@/store/placing';
import type { Installation } from '@/sim/orbat';
import { baseSays, HOW, scout, scoutPlan, seenOn, seenTurns, typeWords, useBaseSight } from '@/store/baseSight';
import { basesIn, holderOf, type WorldBase } from '@/store/worldBases';
import { forgetOrders } from '@/store/undo';
import { developmentsAt, useBuildingStore, type DevelopmentView } from '@/store/buildings';
import { allSpent, strikersPicked } from '@/store/clickStrike';
import { clearDesk, openPlace, setJob, useDesk, type Job } from '@/store/desk';
import { seenIn } from './seen';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore, type Notice } from '@/store/notificationStore';
import { toastLine } from '@/store/pings';
import { recruitOptions } from '@/store/recruit';
import { provincesReached } from '@/store/shields';
import { radarNear, useWarfare } from '@/store/warfare';
import { RAID } from '@/config/strikes';
import { useSettingsStore } from '@/store/settingsStore';
import { useSimStore } from '@/store/simStore';
import { recruitPrice, stockView } from '@/store/stockpiles';
import { turnsOf } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { closeWeek, useWeekCard, type WeekLine } from '@/store/weekCard';
import { useWorldStore } from '@/store/worldStore';
import { strikerOf, strikerWhyNot, zoneReach } from '@/store/zoneStrike';
import { seen, useHurt } from '@/store/hurt';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { Flag } from '@/ui/Flag';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Meter } from '@/ui/kit';
import { BagChips } from './BagChips';
import { BuildRow, Tile } from './BuildRow';
import { useNow } from './useNow';

const placeName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'Open sea';
/** Sheets are dealt onto the table one after another. */
export const Dealt = ({ i = 0, className = '', children }: { i?: number; className?: string; children: ReactNode }) => (
  <motion.div className={className} initial={{ y: 26, opacity: 0, rotate: 1.2 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ ...M.spring.soft, delay: Math.min(i, 8) * 0.035 }}>{children}</motion.div>
);

/** The first sheet of a row: what is picked, how it is, a way out, and its full sheet. */
function Head({ title, flag, src, close, more = true, onMore, children, wide }: { /** What "Open" opens, when it is a page and not the sheet at the right. */ onMore?: () => void; title: string; flag?: string | null; src?: string; close: () => void; more?: boolean; children?: ReactNode; wide?: boolean }) {
  const full = useDesk((s) => s.full);
  // the full sheet says all this itself, and the row needs the room
  if (full && more && !onMore) return null;
  return (
    <section data-card-title={title} className={`paper head ${wide ? 'head-wide' : ''}`}>
      {src !== undefined && <Shot src={src} className="head-shot" />}
      <div className="head-says">
        <header>{flag !== undefined && <Flag iso2={flag} className="h-4 shrink-0" />}<h2 title={title}>{title}</h2><button data-noorder data-plain aria-label="Put it away" title="Put it away (Esc)" onClick={close}><Icon name="close" size={16} /></button></header>
        <div className="head-body">{children}</div>
        {more && <button data-noorder data-plain className="head-more" onClick={onMore ?? (() => useDesk.setState({ full: true }))}>{onMore ? 'Open' : 'The full sheet'}<Icon name="right" size={16} /></button>}
      </div>
    </section>
  );
}

/* ---- units ----------------------------------------------------------------------------------------------------------------------------------------- */

const reach = (u: Unit): string => { const km = zoneReach(u).km; return km > 0 ? `${provincesReached(u.location, km).toLocaleString('en-US')} places in reach` : 'It shells the coast it lies off'; };
/** Fighters meet enemy aircraft by themselves: how many of its own are up in time, with radar over their base and without. */
const risesSays = (u: Unit): string => { const n = Math.round(u.strength * ORBAT.squadron); return `Meets enemy aircraft by itself: ${n} of ${n} are up in time with radar, ${Math.round(n * RAID.scramble)} without. ${radarNear(u.nation, u.location) ? 'There is radar here.' : 'There is no radar here.'}`; };
/** Whether it can strike today, in three words. */
const readyOf = (u: Unit): { text: string; ok: boolean } | null => { if (!strikerOf(u)) return null; const why = strikerWhyNot(u); return { text: why ?? 'Ready to strike', ok: !why }; };

export function UnitSheet({ u, on, says, onClick }: { u: Unit; on?: boolean; /** Said in place of how it stands. */ says?: string; onClick: () => void }) {
  const r = readyOf(u); useHurt((s) => s.n);
  return (
    <button data-noorder data-plain aria-pressed={on} title={purposeOf(specOf(u)?.code ?? '')} onClick={onClick} className={`paper sheet-press unit ${on ? 'unit-on' : ''}`}>
      <Shot src={shotOfUnit(u)} className="unit-shot" /><b>{unitName(u)}</b>
      <span className="unit-bar" role="meter" aria-label="Strength" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(seen(u) * 100)}><i style={{ width: `${seen(u) * 100}%` }} className={seen(u) > 0.6 ? 'bg-th-good' : seen(u) > 0.3 ? 'bg-th-action' : 'bg-th-war'} /></span>
      <span className={r && !says ? (r.ok ? 'text-th-good font-semibold' : '') : ''}>{says ?? r?.text ?? `${Math.round(seen(u) * 100)}% strong`}</span>
    </button>
  );
}

/** What a click on the map does with what is picked. */
function guide(ids: string[]): string {
  const me = playerActor(), foes = !!me && [...useWorldStore.getState().nations.keys()].some((n) => mapEnemies(n, me));
  return strikersPicked().length && !foes ? 'We are at war with nobody: there is nothing to strike.' : strikersPicked().length ? 'Click a red sign to strike there. The line shows how far it reaches.' : allSpent(ids) ? (ids.length > 1 ? 'They have struck this turn.' : 'It has struck this turn.') : `Click a lit place to send ${ids.length > 1 ? 'them' : 'it'} there.`;
}

export function UnitRow({ u }: { u: Unit }) {
  useHurt((s) => s.n); // the bar goes down when the blow is seen on the map, not before
  useUnitStore((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24));
  const stack = useUnitMarkerStore((s) => s.stack), ours = u.nation === playerActor(), nation = useWorldStore((s) => s.nations.get(u.nation)), i = stack.indexOf(u.id), go = (d: number) => useUnitMarkerStore.getState().selectUnit(stack[(i + d + stack.length) % stack.length]);
  const k = strikerOf(u);
  return (
    <>
      <Dealt><Head wide title={unitName(u)} flag={nation?.flag ?? null} src={shotOfUnit(u)} close={() => useUnitMarkerStore.getState().selectUnit(null)}>
        <p className="font-semibold">{unitDoing(u)}</p><Meter label="Strength" value={seen(u)} tone={seen(u) > 0.5 ? 'good' : 'war'} />
        {!(ours && fedWords(u)) && <p className="dim">{(purposeOf(specOf(u)?.code ?? '') || UNIT_TYPES[u.type].label).replace(/\.?$/, '.')}{k && ours ? ` ${reach(u)}.` : ''}</p>}{ours && fedWords(u) && <p className={fedWords(u)!.bad ? 'font-semibold text-th-war' : 'dim'} data-testid="unit-fed">{fedWords(u)!.text}</p>}{ours && <InGroup id={u.id} />}{ours && u.type === 'FIGHTER' && <p className="dim" data-testid="fighter-radar">{risesSays(u)}</p>}
      </Head></Dealt>
      {ours && <div className="lay-col lay-orders">
        <div className="felt-line" data-testid="order-guide"><b>{k && !strikerWhyNot(u) ? 'Ready to strike' : 'Orders'}</b><span>{k && strikerWhyNot(u) ? strikerWhyNot(u) : guide([u.id])}</span>
          {stack.length > 1 && <span className="felt-step" data-testid="unit-stack"><button data-noorder data-plain aria-label="Previous unit" title="Previous unit" onClick={() => go(-1)}><Icon name="right" size={16} className="rotate-180" /></button>{i + 1} of {stack.length} here<button data-noorder data-plain aria-label="Next unit" title="Next unit" onClick={() => go(1)}><Icon name="right" size={16} /></button></span>}</div>
        <UnitVerbs unit={u} row />
      </div>}
    </>
  );
}

/** A silo that is being aimed. */
export function SiloRow({ id }: { id: string }) {
  useWarfare((s) => s.silos);
  const u = launcherById(id); if (!u) return null;
  const why = strikerWhyNot(u);
  return (
    <>
      <Dealt><Head wide title="Missile silo" src={shotOfBuilding(SILO.code)} close={() => useUnitMarkerStore.getState().selectUnit(null)} more={false}>
        <p className="font-semibold">{u.loaded ?? 0} of {TUBES} loaded: {MISSILES[missileOf(u)].short.toLowerCase()}</p><p className="dim">It fires them all at one target.</p>
        <button data-noorder data-plain className="head-more" onClick={() => openPage({ kind: 'silo', site: id.slice(5) })}>Open the silo<Icon name="right" size={16} /></button>
      </Head></Dealt>
      <div className="lay-col lay-orders"><div className="felt-line" data-testid="order-guide"><b>{why ? 'It cannot fire' : 'Pick a target'}</b><span>{why ?? guide([id])}</span></div></div>
    </>
  );
}

export function GroupRow({ ids }: { ids: string[] }) {
  useHurt((s) => s.n);
  useUnitStore((s) => s.rev);
  const units = useUnitStore.getState().units.filter((u) => ids.includes(u.id)), strength = units.reduce((s, u) => s + seen(u), 0) / Math.max(1, units.length), kept = useStanding((s) => s.groups.find((g) => g.ids.length === ids.length && g.ids.every((id) => ids.includes(id))));
  return (
    <>
      <Dealt><Head title={kept?.name ?? `${units.length} units together`} close={() => useUnitMarkerStore.getState().setGroup([])}><Meter label="Strength" value={strength} tone={strength > 0.5 ? 'good' : 'war'} /><p data-testid="order-guide">{kept ? groupSays(kept) : guide(ids)}</p></Head></Dealt>
      {units.some((u) => domainOfType(u.type) === 'land') && <div className="lay-col lay-orders"><div className="felt-line"><b>{kept ? 'Its order' : 'Orders'}</b><span>{kept ? guide(ids) : 'A group keeps to its front by itself, turn after turn'}</span></div><GroupOrders ids={ids} /></div>}
      {!kept && <div className="felt-run hud-run felt-tall">{units.map((u, i) => <Dealt key={u.id} i={i + 1}><UnitSheet u={u} onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)} /></Dealt>)}</div>}
    </>
  );
}

/* ---- a base ---------------------------------------------------------------------------------------------------------------------------------------- */

const PLACES: Record<InstallationKind, readonly BasePlaces[]> = { ACADEMY: ['squadrons'], AIR_BASE: ['squadrons', 'batteries'], NAVAL_YARD: ['squadrons'] };
/** "2 of 3 squadrons, 1 of 3 batteries" */
const placesSays = (b: Installation): string => { const s = useUnitStore.getState(), n = s.capacity(b); return b.kind === 'AIR_BASE' ? (b.civil ? 'One squadron may live here' : `${s.occupancy(b)} of ${n} squadrons, ${s.occupancy(b, 'batteries')} of ${n} batteries`) : `${s.occupancy(b)} of ${n} places taken`; };
/** Who stands on a base: brigades and batteries on its own zone, squadrons and ships that live there. */
const livesAt = (u: Unit, pid: number, kind: InstallationKind): boolean => { if (!LIVES[kind](u)) return false; const b = drives(u.type) ? useUnitStore.getState().installations.find((i) => i.province === pid && i.kind === kind && !i.lease) : undefined; return !b || standsAtBase(u, b); };
const LIVES: Record<InstallationKind, (u: Unit) => boolean> = { ACADEMY: (u) => domainOfType(u.type) === 'land', AIR_BASE: (u) => !['land', 'naval'].includes(domainOfType(u.type)), NAVAL_YARD: (u) => domainOfType(u.type) === 'naval' };

/** Everything that can be raised here, a tile for each: what it is for, what it costs, how long. */
function RecruitRun({ pid, only, onAway }: { pid: number; only?: InstallationKind | null; onAway: () => void }) {
  useUnitStore((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState(''), store = useUnitStore.getState(), me = playerActor() ?? '', bases = store.installations.filter((i) => i.nation === me && i.province === pid && (!only || i.kind === only)), have: Bag = Object.fromEntries(stockView(me).map((r) => [r.id, r.stock]));
  const all = bases.length ? recruitOptions(me) : [], forming = store.units.filter((u) => u.nation === me && u.location === pid && u.order?.kind === 'FORMING').length;
  if (!bases.length) return <p className="felt-none">No base of ours stands here. An army base raises brigades, an air base aircraft, a naval base ships: build one first.</p>;
  return (
    <div className="lay-col">
      <div className="felt-line">{bases.map((b) => <span key={b.id}><b>{INSTALLATION_LABEL[b.kind]}</b> {placesSays(b)}</span>)}{bases.map((b) => { const more = [...new Set(PLACES[b.kind])].every((x) => store.occupancy(b, x) >= store.capacity(b)) ? moreRoom(pid, b.kind) : null; return more && <span key={`${b.id}more`} className="flex items-center gap-2"><b className="bad">Full</b><button data-noorder data-plain className="felt-link" onClick={onAway}>Move a unit away</button><button data-noorder data-plain className="felt-link" title={more.hint} onClick={() => { const r = more.run(); setMsg(r.ok ? (more.label.startsWith('Go') ? '' : 'It is being built') : r.reason ?? 'Not possible'); }}>{more.label}</button></span>; })}{forming > 0 && <span>{forming} forming now</span>}{msg && <span role="alert" className="bad">{msg}</span>}</div>
      <div className="felt-run hud-run">
        {bases.flatMap((b) => all.filter((o) => RAISED_AT[o.domain as Domain] === b.kind).sort((x, y) => Number(y.ok) - Number(x.ok)).map((o) => {
          const q = recruitPrice(me, o.type, o.code), price = o.made ? { money: o.cost, bag: o.bag, turns: o.turns } : q.money ? q : { money: o.cost, bag: q.bag, turns: turnsOf(o.months * 30) }, full = store.occupancy(b, placesFor(o.type)) >= store.capacity(b);
          return <Tile key={`${b.id}${o.code}`} wide src={shotOfUnit({ type: o.type, model: o.code })} name={o.name} order={`Recruit ${o.name.toLowerCase()}`} why={full ? 'The base is full' : o.ok ? undefined : o.reason}
            sub={`${o.made ? (o.made.held < o.made.size ? `${o.made.held} of ${o.made.size} made` : `${o.made.held} ready${o.cost > 0 ? `, ${money(o.cost)}` : ''}`) : money(price.money)}, ${price.turns} turn${price.turns === 1 ? '' : 's'}`} gain={<BagChips bag={price.bag} have={have} />}
            onClick={() => { const r = store.raise(o.type, pid, o.code); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }} />;
        }))}
      </div>
    </div>
  );
}

export function BaseRow({ pid, kind }: { pid: number; kind: InstallationKind | null }) {
  useUnitStore((s) => s.rev);
  const me = playerActor(), here = useUnitStore.getState().units.filter((u) => u.nation === me && u.location === pid && u.strength > 0 && !u.carrier && (kind ? livesAt(u, pid, kind) : true)), ready = here.filter((u) => strikerOf(u) && !strikerWhyNot(u)), [tab, setTab] = useState<'here' | 'new'>(here.length ? 'here' : 'new');
  const own = kind ? useUnitStore.getState().installations.find((i) => i.province === pid && i.kind === kind && i.nation === me && !i.lease) ?? airports().find((i) => kind === 'AIR_BASE' && i.province === pid) : undefined;
  const s = kind ? baseState(pid, kind) : null, pick = (ids: string[]) => { const m = useUnitMarkerStore.getState(); if (ids.length > 1) m.setGroup(ids); else { m.setStack(here.map((u) => u.id)); m.selectUnit(ids[0]); } };
  return (
    <>
      <Dealt><Head title={basesTitle(pid, kind)} src={kind ? shotOfBase(kind) : undefined} wide={!!kind} close={() => useBasePanel.setState({ pid: null })}>
        <p className="font-semibold">{placeName(pid)}</p>{s && s.health >= 1 && <p className="dim">In good order. {ready.length ? `${ready.length} of ${here.length} can strike now.` : here.length ? `${here.length} stationed here.` : 'Nobody is stationed here.'}</p>}{own && <p className="dim" data-testid="base-places">{placesSays(own)}</p>}{kind && <BaseHealth pid={pid} kind={kind} />}
        <button data-noorder data-plain className="line-link" onClick={() => showPlace(pid)}>See the province</button>
      </Head></Dealt>
      <div className="lay-col" data-testid="base-panel">
        <div className="felt-line"><div className="felt-tabs" role="tablist" aria-label="The base">{([['here', kind === 'NAVAL_YARD' ? `In port, ${here.length}` : `Stationed here, ${here.length}`], ['new', kind === 'NAVAL_YARD' ? 'Build a ship' : 'Recruit']] as const).map(([id, says]) => <button key={id} role="tab" data-noorder data-plain aria-selected={tab === id} onClick={() => setTab(id)}>{says}</button>)}</div>
          {tab === 'here' && <span>{here.length ? 'Pick one to give it a target' : ''}</span>}{tab === 'here' && ready.length > 1 && kind === 'AIR_BASE' && <button data-noorder data-plain className="felt-link" onClick={() => pick(ready.map((u) => u.id))}>Strike with all {ready.length}</button>}</div>
        {tab === 'here' ? <div className="felt-run hud-run" data-testid="stationed">{here.map((u) => <UnitSheet key={u.id} u={u} onClick={() => pick([u.id])} />)}{!here.length && <p className="felt-none">Nobody is stationed here yet.</p>}</div> : <RecruitTiles pid={pid} only={kind} onAway={() => setTab('here')} />}
      </div>
    </>
  );
}
/** A base of somebody else: that it is there is known; what stands on it only as we last saw it. */
const AttackSheet = ({ pid, zone }: { pid: number; zone: number | null }) => <Dealt i={1}><button data-noorder data-plain data-testid="attack" className="paper sheet-press attack-go" onClick={() => openAttack(pid, { zone })}><Painted name="attack" size={48} /><b>Attack</b></button></Dealt>;

export function TheirBaseRow({ pid, kind, of }: { pid: number; kind: InstallationKind | null; of: string }) {
  useUnitStore((s) => s.rev); useBaseSight((s) => s.seen); useNow();
  const [msg, setMsg] = useState(''), nation = useWorldStore.getState().nations.get(of), list = basesIn(pid).filter((b) => holderOf(b) === of && (!kind || b.kind === kind)), p = scoutPlan(pid), odds = Math.round(p.risk * 10), at = targetAt(pid);
  // the base itself is what was clicked: its own zone, where it is an enemy's
  const target = at !== undefined && list.length === 1 && mapEnemies(of, playerActor() ?? '') ? baseZones(pid, basesIn(pid)).find((b) => b.kind === list[0].kind && b.nation === list[0].nation)?.zone ?? at : at;
  return (
    <>
      <Dealt><Head title={list.length === 1 ? INSTALLATION_LABEL[list[0].kind] : 'Bases'} src={list.length === 1 ? shotOfBase(list[0].kind) : undefined} wide={list.length === 1} more={false} close={() => useBasePanel.setState({ pid: null })}>
        <p className="font-semibold">{placeName(pid)}, {nation?.name}</p>
        <button data-noorder data-plain className="line-link" onClick={() => showPlace(pid)}>See the province</button>
      </Head></Dealt>
      {target !== undefined && <AttackSheet pid={pid} zone={target} />}
      <div className="lay-col" data-testid="their-base">
        <div className="felt-line"><span role="status">{msg || (list.length === 1 ? seenLine(list[0]) : 'What stood there when we last saw it')}</span></div>
        <div className="felt-run hud-run">
          <Dealt i={1}><button data-noorder data-plain data-testid="scout" disabled={!p.ok} title={p.why} onClick={() => { const r = scout(pid); forgetOrders(); setMsg(r.says ?? r.reason ?? ''); }} className="paper sheet-press unit"><Shot src={shotOfUnit({ type: p.unit?.type ?? 'DRONE_STRIKE', model: p.unit?.model })} className="unit-shot" /><b>Send a flight to look</b><span>{p.why ?? (odds >= 1 ? `${odds} in 10 that it is shot down` : p.noticed ? 'They will see it' : 'Nothing there can touch it')}{p.ok && p.peace && p.noticed ? '. They will not like it' : ''}</span></button></Dealt>
          {list.flatMap((b, k) => { const s = seenOn(b); return s ? s.n.map(([t, n], i) => <Dealt key={`${b.kind}${t}`} i={k + i + 2}><span className="paper unit" data-seen={t} title={typeWords(t, n)}><Shot src={shotOfUnit({ type: t })} className="unit-shot" /><b>{typeWords(t, n).replace(/^./, (c) => c.toUpperCase())}</b><span>{seenTurns(s) === 0 ? 'Seen this turn' : seenTurns(s) === 1 ? 'Seen last turn' : `Seen ${seenTurns(s)} turns ago`}</span></span></Dealt>) : []; })}
        </div>
      </div>
    </>
  );
}
const seenLine = (b: WorldBase): string => { const s = seenOn(b); return `${baseSays(b)}${s && s.n.length ? `, ${HOW[s.how]}` : ''}.`; };
const RecruitTiles = (p: { pid: number; only: InstallationKind | null; onAway: () => void }) => <div className="nested"><RecruitRun {...p} /></div>;

/* ---- a place --------------------------------------------------------------------------------------------------------------------------------------- */

const JOBS: [Job, string, PaintedName][] = [['build', 'Build', 'build'], ['recruit', 'Recruit', 'recruit'], ['defend', 'Defend', 'forces'], ['connect', 'Connect', 'rail']];

/** How many live here, what they make, how fast it grows, and what it leaves us a turn: the whole of it is on the full sheet. */
export function PlaceFigures({ pid }: { pid: number }) {
  useNow();
  const p = useWorldStore.getState().provinces.get(pid)!; if (!(p.data.population > 0) || !p.nationId) return <p>Nobody lives here.</p>;
  const g = growthOfProvince(pid), ours = controllerOf(pid) === playerActor(), b = ours ? bookOf(pid) : null, left = b ? b.left / 52 : 0;
  return (
    <dl><div><dt>People</dt><dd>{compact(peopleOf(pid))}</dd></div><div><dt>Makes a year</dt><dd>{money(b ? b.output : outputOfProvince(pid))} <span className={g.rate < 0 ? 'text-th-war' : 'text-th-good'}>{g.rate < 0 ? '−' : '+'}{Math.abs(g.rate).toFixed(1)}%</span></dd></div>
      {b ? <div><dt>Leaves us a turn</dt><dd className={left < 0 ? 'text-th-war' : ''}>{signedMoney(left)}</dd></div> : p.nationId !== playerActor() && <div><dt>Ours, it would bring</dt><dd>{money(wouldEarn(pid).ours / 52)} a turn</dd></div>}</dl>
  );
}

/** Units and buildings, a sheet each: a click on a unit picks it, one on a building opens it. */
export function Standing({ pid, units, stands, from }: { pid: number; units: Unit[]; stands: DevelopmentView[]; from: number }) {
  const me = playerActor();
  return (
    <>
      {units.map((u, i) => <Dealt key={u.id} i={i + from}>{u.nation === me ? <UnitSheet u={u} onClick={() => { const m = useUnitMarkerStore.getState(); m.setStack(units.filter((x) => x.nation === me).map((x) => x.id)); m.selectUnit(u.id); }} /> : <span className="paper unit"><Shot src={shotOfUnit(u)} className="unit-shot" /><b>{unitName(u)}</b><span className={mapEnemies(u.nation, me ?? '') ? 'text-th-war' : 'text-th-muted'}>{useWorldStore.getState().nations.get(u.nation)?.name}</span></span>}</Dealt>)}
      {stands.map((d, i) => <Dealt key={d.id} i={units.length + i + from}><button data-noorder data-plain title={d.says} onClick={() => { if (plantView(d.id) && earnerOf(pid, d.zone ?? undefined) === me) openFactory(d.id); else if (launcherById(`silo:${d.id}`)?.nation === me) openPage({ kind: 'silo', site: d.id }); else showWorks(pid, d.id); }} className="paper sheet-press unit"><Shot src={d.code ? shotOfBuilding(d.code) : shotOfNamed(d.kind)} className="unit-shot" /><b>{d.kind}</b>{(d.health ?? 1) < 1 && !d.gone && <HealthBar value={d.health ?? 0} label="" />}<span className={d.state === 'pillaged' ? 'text-th-war' : ''}>{d.state === 'intact' ? (d.level ? `Level ${d.level}` : 'At work') : d.state === 'pillaged' ? (d.gone ? 'Destroyed' : 'Damaged') : d.state === 'building' ? `Being built, ${Math.round(d.progress * 100)}%` : `Under repair, ${Math.round(d.progress * 100)}%`}</span></button></Dealt>)}
    </>
  );
}

/** One zone of a province, clicked from close by: what the ground is, who holds it, who stands there, what is built there and what can be. */
export function ZoneRow({ pid, zone }: { pid: number; zone: Zone }) {
  useUnitStore((s) => s.control); useUnitStore((s) => s.rev); useBuildingStore((s) => s.sites); useBuildingStore((s) => s.hurt); useUnitMarkerStore((s) => s.markers);
  const p = useWorldStore((s) => s.provinces.get(pid))!, me = playerActor(), job = useDesk((s) => s.job), town = mainZone(pid) === zone.id, holder = zoneHolder(zone.id), ours = holder === me && controllerOf(pid) === me, nation = useWorldStore.getState().nations.get(holder);
  const units = seenIn(pid).filter((u) => (u.zone ?? mainZone(pid)) === zone.id), stands = developmentsAt(pid).filter((d) => (d.zone ?? mainZone(pid)) === zone.id), dep = depositOn(pid, zone.id), taken = heldWords(pid, zone.id), target = targetAt(pid), left = townHealth(pid), siege = besiegedZones().some((b) => b.zone === zone.id);
  const res = dep && resourceById.get(dep.res), works = dep && worksFor(dep.res);
  return (
    <>
      <Dealt><Head title={town ? `${p.name}, the town` : `${!isLake(zone) && zoneName(zone) || (isLake(zone) ? 'Lake' : TERRAIN_NAMES[zone.t] ?? zone.t)}, ${p.name}`} flag={nation ? nation.flag ?? null : undefined} close={clearDesk} onMore={() => openPlace('overview')}>
        {!isLake(zone) && p.nationId && <p className="dim" data-testid="zone-people">{compact(Math.round(zonePeople(zone.id)))} people live here</p>}
        {taken && <p className={`font-semibold ${taken.lost ? 'text-th-war' : ''}`} data-testid="held-words">{taken.text}</p>}
        {res && <p className="dim" data-testid="zone-ground">{isLake(zone) && res.id === 'fish' ? (stands.some((d) => d.state !== 'building') ? 'Boats fish here' : 'Fish in the lake: a fishing harbour can stand here') : stands.some((d) => d.state !== 'building') ? `${res.name} is dug here` : `${res.name} in the ground${works ? `: a ${works.toLowerCase()} would dig it` : ''}`}</p>}
        {!res && !stands.length && !town && !damAtWall(zone.id) && !damOfBasin(zone.id) && <p className="dim">Nothing is built here</p>}
        <DamLines zone={zone.id} foreign={!ours} />
        {town && (left < 1 || nation?.id !== p.nationId) && <HealthBar value={left} label="Town" />}
        {siege && <HealthBar value={zoneHealth(pid, zone.id)} label="What stands here" />}
        <button data-noorder data-plain className="head-more" onClick={() => useZoneSelect.setState({ pid: null, zone: null })}>The province<Icon name="right" size={16} /></button>
      </Head></Dealt>
      {target !== undefined && <AttackSheet pid={pid} zone={target} />}
      {ours && <Dealt i={1} className="views jobs"><button data-noorder data-plain data-tour="build" aria-pressed={job === 'build'} onClick={() => setJob(job === 'build' ? null : 'build')}>{job === 'build' && <motion.span layoutId="job" className="paper views-on" transition={M.spring.snappy} />}<Painted name="build" size={24} /><span>Build here</span></button></Dealt>}
      {ours && job === 'build' ? <BuildRow pid={pid} at={zone.id} onDone={() => setJob(null)} /> : units.length + stands.length > 0 && <div className="felt-run hud-run felt-tall"><Standing pid={pid} units={units} stands={stands} from={2} /></div>}
    </>
  );
}

export function PlaceRow({ pid }: { pid: number }) {
  useUnitStore((s) => s.control); useUnitStore((s) => s.rev); useBuildingStore((s) => s.sites);
  const p = useWorldStore((s) => s.provinces.get(pid))!, nation = useWorldStore((s) => s.nations.get(p.nationId)), me = playerActor(), job = useDesk((s) => s.job), zone = useZoneSelect((s) => (s.pid === pid ? s.zone : null)); useUnitMarkerStore((s) => s.markers);
  const holder = controllerOf(pid), owned = p.nationId === me && holder === me, buildable = holder === me, water = p.isSea || !!waterZone(pid), stands = developmentsAt(pid).filter((d) => d.code !== null || d.state !== 'intact');
  const units = seenIn(pid), zs = zone === null ? [] : zonesOf(pid), z = zs.find((x) => x.id === zone);
  if (z && !p.isSea) return <ZoneRow key={z.id} pid={pid} zone={z} />;
  const famous = p.isSea ? [] : knownFor(pid), taken = heldWords(pid);
  const target = targetAt(pid);
  const jobs = JOBS.filter(([id]) => id === 'build' ? buildable : owned && !p.isSea);
  return (
    <>
      <Dealt><Head title={p.name} flag={nation ? nation.flag ?? null : undefined} close={clearDesk} onMore={() => openPlace('overview')}>
        {water ? <p>{waterZone(pid) ? 'A river ships can use' : nation ? `The waters of ${nation.name}` : 'International waters'}</p> : <>
          <p className="dim">{nation && p.nationId !== me ? <button data-noorder data-plain className="line-link" onClick={() => showNation(p.nationId)}>{nation.name}</button> : taken ? '' : 'Ours'}</p>
          {taken && <p className={`font-semibold ${taken.lost ? 'text-th-war' : ''}`} data-testid="held-words">{taken.text}</p>}
          <PlaceFigures pid={pid} /></>}
      </Head></Dealt>
      {target !== undefined && <AttackSheet pid={pid} zone={target} />}
      {jobs.length > 0 && <Dealt i={1} className="views jobs">{jobs.map(([id, label, icon]) => <button key={id} data-noorder data-plain data-tour={id} aria-pressed={job === id} onClick={() => setJob(job === id ? null : id)}>{job === id && <motion.span layoutId="job" className="paper views-on" transition={M.spring.snappy} />}<Painted name={icon} size={24} /><span>{label}</span></button>)}</Dealt>}
      {buildable && job === 'build' ? <BuildRow pid={pid} onDone={() => setJob(null)} /> : owned && job === 'recruit' ? <RecruitRun pid={pid} onAway={() => openBase(pid)} />
        : (stands.length > 0 || units.length > 0 || famous.length > 0) && (
          <div className="felt-run hud-run felt-tall">
            {famous.map((x, i) => <Dealt key={x.id} i={i + 2}><button data-noorder data-plain data-testid="famous" title={x.says} onClick={() => openPlace('overview')} className="paper sheet-press unit"><Shot src={shot(x.id)} className="unit-shot" /><b>{x.name}</b><span className={x.ours ? 'text-th-good font-semibold' : ''}>{x.gain}</span></button></Dealt>)}
            <Standing pid={pid} units={units} stands={stands} from={2} />
          </div>)}
    </>
  );
}

/* ---- the week and the notices ---------------------------------------------------------------------------------------------------------------------- */

const TONE = { 1: 'text-th-good', 0: '', [-1]: 'text-th-war' } as const;
function follow(l: WeekLine): void {
  const o = l.open; closeWeek(); if (!o) return;
  if ('topic' in o) openTopic(o.topic); else if ('stock' in o) useUIStore.getState().openSubject({ kind: 'stock', id: o.stock }); else if ('pid' in o) showPlace(o.pid);
  else if ('support' in o) useUIStore.getState().openSubject({ kind: 'value', id: 'support' });
  else { const e = useNotificationStore.getState().log.find((x) => x.id === o.event); if (e) usePaperStore.getState().open(eventMessage(e)); }
}
/** The paper after a week: five lines at most, worst first; a line opens the thing itself. */
export function WeekSheet() {
  const sheet = useWeekCard((s) => s.sheet);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); closeWeek(); } }; window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true); }, []);
  if (!sheet) return null;
  return (
    <Dealt><section data-testid="week-card" aria-label={`Turn ${sheet.turn}`} className="paper week">
      <header><h2>The week</h2><span>{sheet.date}</span><button data-noorder data-plain aria-label="Put it away" title="Put it away (Esc)" onClick={closeWeek}><Icon name="close" size={16} /></button></header>
      <ul>{sheet.lines.map((l, i) => <li key={i}><button data-noorder data-plain data-testid="week-line" onClick={() => follow(l)}><Painted name={l.icon} size={24} /><span>{l.says}{l.why && <small data-testid="week-why">{l.why}</small>}</span>{l.ask ? <b className="week-ask">{l.ask}</b> : l.value && <b className={TONE[l.tone]}>{l.value}</b>}</button></li>)}</ul>
    </section></Dealt>
  );
}

/** The picture and the name of each kind. */
export const NOTICE_FACE: Record<NoticeKind, { icon: PaintedName; label: string }> = {
  answer: { icon: 'waiting', label: 'Waiting for our answer' }, offers: { icon: 'trade', label: 'Offers' }, battle: { icon: 'attack', label: 'Battles' }, strikes: { icon: 'strike', label: 'Strikes' }, war: { icon: 'war', label: 'The war' }, made: { icon: 'recruit', label: 'Units ready' },
  home: { icon: 'country', label: 'At home' }, supplies: { icon: 'stocks', label: 'Our stocks' }, power: { icon: 'blackout', label: 'Our Power' }, money: { icon: 'money', label: 'Our money' }, abroad: { icon: 'world', label: 'The world' }, secret: { icon: 'spy', label: 'Secret service' },
  race: { icon: 'goal', label: 'The world' }, works: { icon: 'build', label: 'Works finished' }, forces: { icon: 'forces', label: 'Our units' }, trade: { icon: 'trade', label: 'Trade' }, said: { icon: 'talk', label: 'What was said' }, account: { icon: 'chronicle', label: 'The week' },
};
const read = (n: Notice) => { const e = n.items[0]; if (e.topic && n.items.every((x) => x.topic === e.topic)) { useNotificationStore.getState().dismiss(n.id); openTopic(e.topic); } else usePaperStore.getState().open(noticeMessage(n)); };

/** A question, closed: who asks and what, nothing more. All of it is pressed; it opens over the whole screen, and the answers are there. */
export const Note = forwardRef<HTMLButtonElement, { n: Notice; i?: number }>(function Note({ n, i = 0 }, ref) {
  const night = useSettingsStore((s) => s.light === 'night'), who = speakerOfEvent(n), tone = toneOfEvent(n), dept = departmentOf(who.department);
  return (
    <motion.button ref={ref} layout data-noorder data-plain data-testid="notice" data-kind={n.kind} aria-label={`Open: ${n.headline}`} onClick={() => read(n)} className="paper note"
      initial={{ y: 60, rotate: 5, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} exit={{ y: 70, rotate: -4, opacity: 0, transition: { duration: 0.18 } }} transition={{ ...M.spring.soft, delay: i * 0.06 }}>
      <span className="snap" style={{ background: dept.sheetA[night ? 1 : 0] }}><CharacterRenderer person={who} expression={tone.expression} bust className="absolute -bottom-1 left-0 w-full" /></span>
      <span className="note-says"><b>{toastLine(saidBy(n.headline, who.role), 14)}</b><small>{who.name}<br />{who.role}</small></span>
    </motion.button>
  );
});
/** The rest, in one pile: a line for each kind, worst first. */
export function Pile({ list: all, most }: { list: readonly Notice[]; most: number }) {
  const [open, setOpen] = useState(false), shown = open ? all : all.slice(0, most);
  return (
    <motion.section layout className="pile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <h3><span>{all.some((n) => n.kind === 'answer') ? 'Also waiting' : 'To read'}</span>{all.length > most && <button data-noorder data-plain data-testid="notice-all" onClick={() => setOpen(!open)}>{open ? 'Fewer' : `All ${all.length}`}</button>}</h3>
      <div className={open ? 'hud-scroll pile-all' : ''}>{shown.map((n) => <button key={n.id} data-noorder data-plain data-testid="notice" data-kind={n.kind} title={n.headline} onClick={() => read(n)}><Painted name={signOfNotice(n, NOTICE_FACE[n.kind].icon)} size={20} /><span className={n.severity === 'CRITICAL' || n.severity === 'HIGH' ? 'font-semibold' : ''}>{saidBy(n.headline, speakerOfEvent(n).role)}</span></button>)}</div>
    </motion.section>
  );
}
/** What waits, questions first. */
export const waitingNotices = (toasts: readonly Notice[]): Notice[] => [...toasts].reverse().filter((n) => n.kind !== 'account').sort((a, b) => Number(b.severity === 'CRITICAL') - Number(a.severity === 'CRITICAL') || NOTICES[a.kind].order - NOTICES[b.kind].order);
