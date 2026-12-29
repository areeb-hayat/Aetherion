/** The picked unit, on the right: what it is doing, where it lives, and its
 *  orders. An order that needs a place asks the map for it (uiStore pick). */
import { freeTitle, listFor, titlesIn } from '@/config/unitNames';
import { NameField } from './NameField';
import { seen, useHurt } from '@/store/hurt';
import { KeepApart } from '@/features/drawers/govern';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Meter, Section } from '@/ui/kit';
import { CardFrame } from '@/features/hud/CardFrame';
import { UnitVerbs, unitDoing } from './UnitVerbs';
import { StrikeLine } from './Stationed';
import { useUnitStore, usableBases, movesFor } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useDesk } from '@/store/desk';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { unitName, domainOfType, earnedAwards, isActive, type Unit } from '@/sim/units';
import { AWARDS, UNIT_TYPES } from '@/config/units';
import { RAISED_AT } from '@/config/installations';
import { UnitTraining } from './Training';
import { UnitWarControls } from '@/features/war/UnitWarControls';
import { CommanderBadge } from '@/features/theatre/CommanderBadge';
import { drawFlag, giveUnitFlag, useFlagStore, useUnitFlag } from '@/features/flags/flagStore';
import { FlagSvg } from '@/features/flags/FlagSvg';
import { Flag } from '@/ui/Flag';
import { askPlace, span, tell } from './orderMove';
import { ArmsMix } from './ArmsMix';
import { AskBases } from '@/features/war/Allies';
import { MODELS } from '@/config/models';
import { ModelCard, modelOfUnit } from '@/features/paper/paper';
import { Abilities } from './Abilities';
import { KITS } from '@/config/armsDictionary';
import { giveKit, kitsFor, usePlants } from '@/store/plants';
import { ageView, refit, upgrade } from '@/store/aging';
import { UNIT_STATE } from '@/config/combatDictionary';
import { openPage } from '@/store/pages';
import { gameYear, money } from '@/lib/format';
import { MissilePicker } from './MissilePicker';
import { shotsOf } from '@/sim/airFight';
import { shotsUsed } from '@/store/warfare';
import { TURN_DAYS } from '@/config/stockpiles';
import { HULL_WORDS } from '@/config/seaways';
import { hullOf } from '@/sim/seaways';
import { weeksOut } from '@/store/ways';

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
      {open && domainOfType(u.type) !== 'land' && <AskBases kind={domainOfType(u.type) === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE'} />}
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

/** How long a ship has been out of reach of a friendly port, how long it can bear, and which waters it is too big for. */
function AtSea({ u }: { u: Unit }) {
  const { out, most } = weeksOut(u), worn = out >= most;
  return (
    <div className="text-th-label" data-testid="unit-at-sea">
      {out > 0 && <p className={worn ? 'text-th-war' : ''}>{worn ? `${Math.floor(out)} weeks far from any friendly port: it wears down each week. Bring it to a port.` : `${Math.max(1, Math.floor(out))} of ${most} weeks it can bear far from any friendly port`}</p>}
      <p className="text-th-muted">{HULL_WORDS[hullOf(u)]}</p>
    </div>
  );
}

export function UnitCard({ unit: u }: { unit: Unit }) {
  const [msg, setMsg] = useState('');
  const stack = useUnitMarkerStore((s) => s.stack);
  const gameHours = useSimStore((s) => s.gameHours);
  const own = useUnitFlag([u.id], u.nation);
  const store = useUnitStore.getState();
  const domain = domainOfType(u.type);
  const name = unitName(u);
  const ours = u.nation === playerActor();
  usePlants((s) => s.made);
  const base = RAISED_AT[domain];
  const bases = usableBases(u.nation, base); // ours and captured; a lost one is not on the list
  const home = domain === 'land' ? undefined : domain === 'naval' ? (bases.some((b) => b.province === u.home) ? u.home : bases[0]?.province) : u.location;
  const doing = unitDoing(u);
  const ask = (label: string, run: (pid: number) => { ok: boolean; reason?: string; days?: number }, done: (pid: number) => string) => { setMsg(''); askPlace(label, run, done); };


  useHurt((s) => s.n);
  const age = isActive(u) && u.born !== undefined ? ageView(u) : null;
  const act = (r: { ok: boolean; reason?: string }, said: string) => setMsg(r.ok ? said : r.reason ?? 'Not possible');
  return (
    <CardFrame title={name} icon={<><Flag iso2={useWorldStore.getState().nations.get(u.nation)?.flag ?? null} className="h-4 shrink-0" />{own && <FlagSvg design={own} className="h-5 shrink-0" />}</>} onClose={() => useDesk.setState({ full: false })}>
      {stack.length > 1 && (() => {
        const i = Math.max(0, stack.indexOf(u.id)), go = (d: number) => useUnitMarkerStore.getState().selectUnit(stack[(i + d + stack.length) % stack.length]);
        return (
          <div className="mb-2 flex items-center gap-1" data-testid="unit-stack">
            <button aria-label="Previous unit" title="Previous unit" className="grid h-9 w-9 place-items-center border border-th-hair bg-th-header" onClick={() => go(-1)}>◀</button>
            <span className="flex-1 text-center text-th-row">{i + 1} of {stack.length} here</span>
            <button aria-label="Next unit" title="Next unit" className="grid h-9 w-9 place-items-center border border-th-hair bg-th-header" onClick={() => go(1)}>▶</button>
          </div>
        );
      })()}
      <p className="mb-2 text-th-label text-th-muted">{UNIT_TYPES[u.type].label}{u.model && MODELS.find((m) => m.code === u.model) ? `, ${MODELS.find((m) => m.code === u.model)!.name}` : ''}{ours ? '' : `, of ${useWorldStore.getState().nations.get(u.nation)?.name ?? ''}`}</p>
      <div className="space-y-2" data-testid="unit-card">
        {modelOfUnit(u) && <div className="flex justify-center" data-testid="unit-art"><ModelCard code={modelOfUnit(u)!} width={168} height={88} /></div>}
        <p role="status" className="bg-th-header px-2 py-1 text-th-row font-semibold">{doing}</p>
        <Meter label="Strength" value={seen(u)} tone="good" />
        {ours && <StrikeLine u={u} />}
        {ours && <UnitVerbs unit={u} />}
        {ours && shotsOf(u.type) > 0 && <p className="text-th-label" data-testid="unit-shots">Shots at missiles left this turn: <b>{Math.max(0, shotsOf(u.type) - shotsUsed(u.id, Math.floor(gameHours / (TURN_DAYS * 24))))}</b> of {shotsOf(u.type)}</p>}
        {u.supply !== undefined && u.supply < 1 && <Meter label={u.supply <= 0 ? `Cut off ${turnWord(u.cutDays ?? 0)}` : 'Supply'} value={u.supply} tone={u.supply > 0.8 ? 'good' : u.supply > 0.5 ? 'info' : 'war'} />}
        {domain === 'naval' && ours && <AtSea u={u} />}
        {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
        {ours && <MissilePicker u={u} />}
        {ours && domain === 'land' && <ArmsMix units={store.units.filter((x) => x.nation === u.nation && x.location === u.location && isActive(x))} />}
        {u.type === 'CARRIER' && ours && <Button className="w-full" onClick={() => openPage({ kind: 'carrier', id: u.id })}>Open its deck</Button>}
        <Section id="unit.about" picture="aim" title="What it can do" defaultOpen><div className="space-y-2">
        <Abilities u={u} />
        {!!u.kit?.length && <p className="text-th-label" data-testid="unit-kit">Carries {u.kit.map((k) => KITS[k]?.name.toLowerCase()).join(', ')}</p>}
        {ours && kitsFor(u).map((k) => <Button key={k} className="w-full" onClick={() => { const r = giveKit(k, u.id); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>Give it {KITS[k].name.toLowerCase()}</Button>)}
        </div></Section>
        {(ours || home !== undefined || age) && <Section id="unit.care" picture="base" title={ours ? 'Base, sell or disband' : 'Base and age'} summary={age ? age.says : undefined}><div className="space-y-2">
        {home !== undefined && (
          <div className="flex items-center gap-2 text-th-row">
            <span className="min-w-0 flex-1 truncate">Home {domain === 'naval' ? 'port' : 'base'}: <b>{provinceName(home)}</b></span>
            {ours && domain === 'naval' && <Button onClick={() => ask('Click one of our naval bases', (pid) => store.setHome(u.id, pid), (pid) => `${name} now based at ${provinceName(pid)}`)}>Change</Button>}
          </div>
        )}
        {age && <p className="text-th-label" data-testid="unit-age">{age.says}: {age.years} of about {age.life} years{age.fights < 0.995 ? `. It fights at ${Math.round(age.fights * 100)}%` : ''}</p>}
        {ours && age && age.wear >= UNIT_STATE.sound && (
          <div className="flex flex-wrap gap-1" data-testid="unit-old">
            {age.next && <Button disabled={!!age.upgradeWhy} title={age.upgradeWhy ?? 'Out of what we made'} onClick={() => act(upgrade(u.id), 'It gets its new weapons')}>New: {age.next.name.toLowerCase()}</Button>}
            <Button disabled={!!age.refitWhy} title={age.refitWhy ?? 'Overhauled in the workshops'} onClick={() => act(refit(u.id), 'Off to the workshops')}>Refurbish{Number.isFinite(age.refitCost) ? ` ${money(age.refitCost)}` : ''}</Button>
          </div>
        )}
        {u.once && <p className="text-th-label" data-testid="unit-once">{u.once.nation === playerActor() && !ours ? 'Once ours' : `Once of ${useWorldStore.getState().nations.get(u.once.nation)?.name}`}: {u.once.name}, sold in {gameYear(u.once.at)}.</p>}
        {ours && isActive(u) && <Button className="w-full" onClick={() => openPage({ kind: 'letgo', ids: [u.id] })}>Sell, scrap or keep in reserve</Button>}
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
          <Section id="unit.command" picture="prestige" title="Name, commander, flag">
            <Named key={u.id} u={u} />
            <CommanderBadge unitId={u.id} />
            <OwnFlag u={u} />
          </Section>
        )}
      </div>
    </CardFrame>
  );
}

/** A flag of its own, flown beside the country's on the map and on this card. */
function OwnFlag({ u }: { u: Unit }) {
  const own = useUnitFlag([u.id], u.nation), saved = useFlagStore((s) => s.designs), what = domainOfType(u.type) === 'naval' ? 'ship' : 'unit';
  return (
    <div className="mt-2 space-y-1" data-testid="unit-flag">
      <div className="flex items-center gap-2">
        {own && <FlagSvg design={own} className="h-10 shrink-0" />}
        <Button className="flex-1" onClick={() => drawFlag({ start: own, square: !own, label: `Give it to this ${what}`, note: `A flag or badge for ${unitName(u)}.`, use: (d) => giveUnitFlag([u.id], d) })}>{own ? 'Change its flag' : `A flag for this ${what}`}</Button>
        {own && <Button onClick={() => giveUnitFlag([u.id], null)}>Take it down</Button>}
      </div>
      {saved.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Flags we drew before">
          {saved.slice(-8).map((d) => <button key={d.name} title={d.name} aria-label={`Fly ${d.name}`} aria-pressed={own?.name === d.name} onClick={() => giveUnitFlag([u.id], d)} className={`grid h-10 w-12 place-items-center border ${own?.name === d.name ? 'border-th-ink bg-th-header' : 'border-th-hair hover:bg-th-header'}`}><FlagSvg design={d} className="h-7" /></button>)}
        </div>
      )}
    </div>
  );
}

/** Its own name, and the medals it has earned. */
function Named({ u }: { u: Unit }) {
  const [turn, setTurn] = useState(1), st = useUnitStore.getState(), listed = listFor(u.type) !== null;
  const shuffle = () => { const next = freeTitle(u.nation, u.type, titlesIn(u.nation, useUnitStore.getState().units), turn); setTurn(turn + 1); if (next) st.retitle(u.id, next); };
  return (
    <div className="mb-1 space-y-1">
      <NameField value={unitName(u)} shuffle={listed ? shuffle : () => undefined} set={(v) => { const r = st.rename(u.id, v); return r.ok ? undefined : r.reason; }} note={u.once ? `Once ${u.once.name}, ${useWorldStore.getState().nations.get(u.once.nation)?.name ?? ''}` : undefined} />
      {u.awards.length > 0 && <p className="text-th-label">Medals: {u.awards.map((a) => AWARDS[a].label).join(', ')}</p>}
      {earnedAwards(u).map((a) => <Button key={a} className="w-full" onClick={() => { const r = st.confer(u.id, a); tell(r.ok ? 'Medal given' : r.reason ?? 'Not possible', AWARDS[a].label, r.ok ? 'INFO' : 'HIGH'); }}>Give the {AWARDS[a].label}</Button>)}
    </div>
  );
}
