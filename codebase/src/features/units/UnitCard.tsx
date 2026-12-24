/** The picked unit, on the right: what it is doing, where it lives, and its
 *  orders. An order that needs a place asks the map for it (uiStore pick). */
import { KeepApart } from '@/features/drawers/govern';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Meter, Section } from '@/ui/kit';
import { CardFrame } from '@/features/hud/CardFrame';
import { UnitVerbs } from './UnitVerbs';
import { useUnitStore, usableBases, movesFor } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { unitName, domainOfType, earnedAwards, isActive, type Unit } from '@/sim/units';
import { AWARDS, UNIT_TYPES } from '@/config/units';
import { MISSION_LABEL } from '@/config/air';
import { RAISED_AT } from '@/config/installations';
import { UnitTraining } from './Training';
import { UnitWarControls } from '@/features/war/UnitWarControls';
import { CommanderBadge } from '@/features/theatre/CommanderBadge';
import { useFlagStore, isInsignia
, useInsignia
 } from '@/features/flags/flagStore';
import { askPlace, span, tell } from './orderMove';
import { ROLE_LINE, ArmsMix } from './ArmsMix';
import { MODELS } from '@/config/models';
import { specOf } from '@/config/unitSpecs';
import { ModelCard, SIDE_COLOUR, modelOfUnit } from '@/features/paper/paper';
import { canHitWords } from '@/sim/specFire';
import { reachKm } from '@/sim/reach';
import { provincesReached } from '@/store/shields';
import { useDeals } from '@/store/dealState';
import { KITS } from '@/config/armsDictionary';
import { giveKit, kitsFor, usePlants } from '@/store/plants';
import { ageView, refit, retire, upgrade } from '@/store/aging';
import { UNIT_STATE } from '@/config/combatDictionary';
import { listUnit, usedPriceOf } from '@/store/dealDesk';
import { money } from '@/lib/format';
import { MissilePicker } from './MissilePicker';
import { shotsOf } from '@/sim/airFight';
import { shotsUsed } from '@/store/warfare';
import { TURN_DAYS } from '@/config/stockpiles';
import { hostedOn, wingCapacity } from '@/store/carriers';
import { NAVAL } from '@/config/naval';

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';

/** Send it to any base of its kind, ours or leased, with a free berth; the ones it cannot go to say why (S7b). */
function DeployTo({ id }: { id: string }) {
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const s = useUnitStore.getState(), u = s.units.find((x) => x.id === id)!;
  const moves = open ? movesFor(id) : [];
  return (
    <div data-testid="deploy-to">
      <div className="flex gap-2">
        <Button className="flex-1" disabled={!!u.order} title={u.order ? 'It is under orders' : undefined} onClick={() => setOpen(!open)}>{open ? 'Close the list' : 'Move to another base'}</Button>
      </div>
      {said && <p role="status" className={`text-th-label ${said.bad ? 'text-th-war' : ''}`}>{said.text}</p>}
      {open && moves.length === 0 && <p className="text-th-label text-th-muted">We have no other base of its kind. Build one, or lease one abroad.</p>}
      {moves.slice(0, 30).map((m) => (
        <button key={m.province} disabled={!!m.reason} title={m.reason} className="flex min-h-9 w-full items-baseline gap-2 border-b border-th-hair text-left text-th-row disabled:text-th-muted"
          onClick={() => { const r = s.rebase(id, m.province); setSaid({ text: r.ok ? `On its way to ${m.name}: ${span(r.days ?? 0)}` : r.reason ?? 'Not possible', bad: !r.ok }); if (r.ok) setOpen(false); }}>
          <span className="min-w-0 flex-1">{m.name}{m.host ? `, ${useWorldStore.getState().nations.get(m.host)?.name}` : ''}{m.reason && <span className="block text-th-label">{m.reason}</span>}</span>
          {!m.reason && <span className="text-th-label">{span(m.days ?? 0)}</span>}
        </button>
      ))}
    </div>
  );
}

export function UnitCard({ unit: u }: { unit: Unit }) {
  const [msg, setMsg] = useState('');
  const stack = useUnitMarkerStore((s) => s.stack);
  const gameHours = useSimStore((s) => s.gameHours);
  const insignia = useInsignia(u.id);
  const badges = useFlagStore((s) => s.designs).filter(isInsignia);
  const store = useUnitStore.getState();
  const domain = domainOfType(u.type);
  const name = unitName(u);
  const ours = u.nation === playerActor(), listed = useDeals((s) => s.listed.includes(u.id));
  usePlants((s) => s.made);
  const base = RAISED_AT[domain];
  const bases = usableBases(u.nation, base); // ours and captured; a lost one is not on the list
  const home = domain === 'land' ? undefined : domain === 'naval' ? (bases.some((b) => b.province === u.home) ? u.home : bases[0]?.province) : u.location;
  const order = u.order;
  const days = order && 'arrive' in order ? Math.max(0, (order.arrive - gameHours) / 24) : 0;
  const doing = order?.kind === 'MOVE' ? `Marching to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'SAIL' ? `Sailing to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'LANDING' ? `${order.air ? 'In the air' : 'At sea'}, bound for ${provinceName(order.dest)}`
    : order?.kind === 'MISSION' ? `${MISSION_LABEL[order.mission]} over ${provinceName(order.target)}`
    : order?.kind === 'TRANSFER' ? `Moving to ${provinceName(order.dest)}: ${span(Math.max(0, (order.until - gameHours) / 24))} left`
    : order?.kind === 'EXERCISE' ? 'On exercise' : order?.kind === 'RAID' ? 'Raiding' : order?.kind === 'FIRE' ? 'Shelling'
    : `In ${provinceName(u.location)}`;

  const ask = (label: string, run: (pid: number) => { ok: boolean; reason?: string; days?: number }, done: (pid: number) => string) => { setMsg(''); askPlace(label, run, done); };


  const age = isActive(u) && u.born !== undefined ? ageView(u) : null;
  const [sure, setSure] = useState('');
  const act = (r: { ok: boolean; reason?: string }, said: string) => setMsg(r.ok ? said : r.reason ?? 'Not possible');
  return (
    <CardFrame title={name} onClose={() => useUnitMarkerStore.getState().selectUnit(null)}>
      {stack.length > 1 && (() => {
        const i = Math.max(0, stack.indexOf(u.id)), go = (d: number) => useUnitMarkerStore.getState().selectUnit(stack[(i + d + stack.length) % stack.length]);
        return (
          <div className="mb-2 flex items-center gap-1" data-testid="unit-stack">
            <button aria-label="Previous unit" title="Previous unit" className="grid h-9 w-9 place-items-center rounded-th border border-th-hair bg-th-header" onClick={() => go(-1)}>◀</button>
            <span className="flex-1 text-center text-th-row">{i + 1} of {stack.length} here</span>
            <button aria-label="Next unit" title="Next unit" className="grid h-9 w-9 place-items-center rounded-th border border-th-hair bg-th-header" onClick={() => go(1)}>▶</button>
          </div>
        );
      })()}
      <p className="mb-2 text-th-label text-th-muted">{UNIT_TYPES[u.type].label}{u.model && MODELS.find((m) => m.code === u.model) ? `, ${MODELS.find((m) => m.code === u.model)!.name}` : ''}{ours ? '' : `, of ${useWorldStore.getState().nations.get(u.nation)?.name ?? ''}`}</p>
      <div className="space-y-2" data-testid="unit-card">
        {modelOfUnit(u) && <div className="flex justify-center" data-testid="unit-art"><ModelCard code={modelOfUnit(u)!} width={168} height={88} owner={ours ? SIDE_COLOUR.own : SIDE_COLOUR.enemy} /></div>}
        <p role="status" className="rounded-th bg-th-header px-2 py-1 text-th-row font-semibold">{doing}</p>
        <Meter label="Strength" value={u.strength} tone="good" />
        {ours && <UnitVerbs unit={u} />}
        {ours && shotsOf(u.type) > 0 && <p className="text-th-label" data-testid="unit-shots">Shots at missiles left this turn: <b>{Math.max(0, shotsOf(u.type) - shotsUsed(u.id, Math.floor(gameHours / (TURN_DAYS * 24))))}</b> of {shotsOf(u.type)}</p>}
        {u.supply !== undefined && u.supply < 1 && <Meter label={u.supply <= 0 ? `Cut off ${turnWord(u.cutDays ?? 0)}` : 'Supply'} value={u.supply} tone="war" />}
        {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
        {ours && <MissilePicker u={u} />}
        {ours && domain === 'land' && <ArmsMix units={store.units.filter((x) => x.nation === u.nation && x.location === u.location && isActive(x))} />}
        <Section id="unit.about" picture="goal" title="What it can do"><div className="space-y-2">
        {ROLE_LINE[u.type] && <p className="text-th-label text-th-muted" data-testid="unit-role">{ROLE_LINE[u.type]}</p>}
        {specOf(u) && <p className="text-th-label text-th-muted" data-testid="unit-spec">Health {specOf(u)!.hp.toLocaleString('en-US')} · upkeep {Math.round(specOf(u)!.upkeep.money * 100)}% of its price a year</p>}
        {specOf(u) && <p className="text-th-label text-th-muted" data-testid="unit-hits">Can hit {canHitWords(u)}{reachKm(store.units, u) > 0 ? (provincesReached(u.location, reachKm(store.units, u)) ? `, in ${provincesReached(u.location, reachKm(store.units, u)).toLocaleString('en-US')} provinces from where it stands` : ', next door') : ' in the zone it stands in or beside'}.</p>}
        {u.type === 'CARRIER' && <p className="text-th-label text-th-muted" data-testid="unit-wing">Air wing {hostedOn(store.units, u.id).length} of {wingCapacity(u)} places{u.strength < NAVAL.damagedAt ? ' · flight deck out: the wing cannot launch until it is mended' : ''}. Sink it and every aircraft aboard goes down with it.</p>}
        {!!u.kit?.length && <p className="text-th-label" data-testid="unit-kit">Carries {u.kit.map((k) => KITS[k]?.name.toLowerCase()).join(', ')}</p>}
        {ours && kitsFor(u).map((k) => <Button key={k} className="w-full" onClick={() => { const r = giveKit(k, u.id); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>Give it {KITS[k].name.toLowerCase()}</Button>)}
        </div></Section>
        {(ours || home !== undefined || age) && <Section id="unit.care" picture="base" title="Base and age" summary={age ? age.says : undefined}><div className="space-y-2">
        {home !== undefined && (
          <div className="flex items-center gap-2 text-th-row">
            <span className="min-w-0 flex-1 truncate">Home {domain === 'naval' ? 'port' : 'base'}: <b>{provinceName(home)}</b></span>
            {ours && domain === 'naval' && <Button onClick={() => ask('Click one of our naval yards', (pid) => store.setHome(u.id, pid), (pid) => `${name} now based at ${provinceName(pid)}`)}>Change</Button>}
          </div>
        )}
        {age && <p className="text-th-label" data-testid="unit-age">{age.says}: {age.years} of about {age.life} years{age.fights < 0.995 ? `. It fights at ${Math.round(age.fights * 100)}%` : ''}</p>}
        {ours && age && age.wear >= UNIT_STATE.sound && (
          <div className="flex flex-wrap gap-1" data-testid="unit-old">
            {age.next && <Button disabled={!!age.upgradeWhy} title={age.upgradeWhy ?? 'Out of what we made'} onClick={() => act(upgrade(u.id), 'It gets its new weapons')}>New: {age.next.name.toLowerCase()}</Button>}
            <Button disabled={!!age.refitWhy} title={age.refitWhy ?? 'Overhauled in the workshops'} onClick={() => act(refit(u.id), 'Off to the workshops')}>Refurbish{Number.isFinite(age.refitCost) ? ` ${money(age.refitCost)}` : ''}</Button>
            <Button disabled={!!age.retireWhy} title={age.retireWhy ?? 'It leaves the army for good'} onClick={() => { if (sure !== u.id) { setSure(u.id); return; } act(retire(u.id), 'Retired with honour'); }}>{sure === u.id ? 'Yes, retire it' : 'Retire'}</Button>
          </div>
        )}
        {ours && isActive(u) && (
          <Button className="w-full" title={listed ? 'No buyer will be looked for' : 'A buyer has to be found: their offer comes in under Trade, Offers'} onClick={() => { const r = listUnit(u.id, !listed); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>
            {listed ? 'Take it off the list' : `Offer it for sale, about ${money(usedPriceOf(u))}`}
          </Button>
        )}
        {ours && <KeepApart id={u.id} />}
        {ours && <DeployTo key={`${u.id}${u.location}`} id={u.id} />}
        </div></Section>}
        {ours && domain === 'land' && (
          <Section id="unit.combat" title="Combat" picture="war">
            <UnitWarControls u={u} />
          </Section>
        )}
        {ours && isActive(u) && <Section id="unit.training" picture="p_school" title="Skills and exercises"><UnitTraining key={u.id} unit={u} /></Section>}
        {ours && (
          <Section id="unit.command" picture="prestige" title="Name, commander, insignia">
            <Named key={u.id} u={u} />
            <CommanderBadge unitId={u.id} />
            <select aria-label="Insignia" value={insignia?.name ?? ''} className="mt-1 min-h-9 w-full rounded-th border border-th-hair bg-th-panel px-1 text-th-row"
              onChange={(e) => { if (e.target.value === '__make') useUIStore.getState().setFrontOverlay({ flagMakerOpen: true }); else useFlagStore.getState().assign(u.id, e.target.value || null); }}>
              <option value="">No insignia</option>
              {badges.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
              <option value="__make">Design new…</option>
            </select>
          </Section>
        )}
      </div>
    </CardFrame>
  );
}

/** Its own name, and the medals it has earned. */
function Named({ u }: { u: Unit }) {
  const [draft, setDraft] = useState(u.customName ?? '');
  const st = useUnitStore.getState(), save = () => { if (draft !== (u.customName ?? '')) st.rename(u.id, draft); };
  return (
    <div className="mb-1 space-y-1">
      <input aria-label="Name of the unit" value={draft} placeholder={unitName(u)} maxLength={40} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') save(); }} className="min-h-9 w-full rounded-th border border-th-hair bg-th-panel px-2 text-th-row" />
      {u.awards.length > 0 && <p className="text-th-label">Medals: {u.awards.map((a) => AWARDS[a].label).join(', ')}</p>}
      {earnedAwards(u).map((a) => <Button key={a} className="w-full" onClick={() => { const r = st.confer(u.id, a); tell(r.ok ? 'Medal given' : r.reason ?? 'Not possible', AWARDS[a].label, r.ok ? 'INFO' : 'HIGH'); }}>Give the {AWARDS[a].label}</Button>)}
    </div>
  );
}
