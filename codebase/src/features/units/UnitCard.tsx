/** The picked unit, on the right: what it is doing, where it lives, and its
 *  orders. An order that needs a place asks the map for it (uiStore pick). */
import { useState } from 'react';
import { Button, Meter, Section } from '@/ui/kit';
import { Panel } from '@/ui/Panel';
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { forecastStrike } from '@/store/airWar';
import { unitName, domainOfType, type Unit } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { RADIUS_KM, MISSILE_RANGE_KM, MISSION_LABEL, TARGET_LABEL, type StrikeTarget } from '@/config/air';
import { RAISED_AT, INSTALLATION_LABEL } from '@/config/installations';
import { gameDate } from '@/lib/format';
import { UnitWarControls } from '@/features/war/UnitWarControls';
import { CommanderBadge } from '@/features/theatre/CommanderBadge';
import { useFlagStore, isInsignia, useInsignia } from '@/features/flags/flagStore';
import { useZoneSelect } from '@/features/units3d/zoneSelect';

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
const span = (days: number) => (days < 1 ? `${Math.max(1, Math.round(days * 24))} hours` : `${Math.ceil(days)} day${Math.ceil(days) === 1 ? '' : 's'}`);
/** Says what was just ordered, how long it takes, or why not. */
function tell(headline: string, detail: string, severity: 'INFO' | 'HIGH' = 'INFO') {
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity, headline, detail });
}

export function UnitCard({ unit: u }: { unit: Unit }) {
  const [msg, setMsg] = useState('');
  const [target, setTarget] = useState<StrikeTarget>('UNITS');
  const gameHours = useSimStore((s) => s.gameHours);
  const insignia = useInsignia(u.id);
  const badges = useFlagStore((s) => s.designs).filter(isInsignia);
  const store = useUnitStore.getState();
  const domain = domainOfType(u.type);
  const name = unitName(u);
  const ours = u.nation === playerActor();
  const base = RAISED_AT[domain];
  const bases = store.installations.filter((i) => i.nation === u.nation && i.kind === base);
  const home = domain === 'land' ? undefined : domain === 'naval' ? (u.home ?? bases[0]?.province) : u.location;
  const order = u.order;
  const flies = RADIUS_KM[u.type] !== undefined;
  const beside = store.units.filter((x) => x.location === u.location && x.nation === u.nation && x.id !== u.id);
  const days = order && 'arrive' in order ? Math.max(0, (order.arrive - gameHours) / 24) : 0;
  const doing = order?.kind === 'MOVE' ? `Marching to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'SAIL' ? `Sailing to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'LANDING' ? `At sea, bound for ${provinceName(order.dest)}`
    : order?.kind === 'MISSION' ? `${MISSION_LABEL[order.mission]} over ${provinceName(order.target)}`
    : order?.kind === 'RAID' ? 'Raiding' : order?.kind === 'FIRE' ? 'Shelling'
    : `In ${provinceName(u.location)}`;

  /** Ask the map for a place, then run the order there. */
  const ask = (label: string, run: (pid: number) => { ok: boolean; reason?: string; days?: number }, done: (pid: number) => string) => {
    setMsg('');
    useUIStore.getState().setPick({ label, go: (pid) => {
      const r = run(pid);
      if (!r.ok) return setMsg(r.reason ?? 'Not possible');
      useUIStore.getState().setPick(null);
      tell(done(pid), r.days ? `Arrives in ${span(r.days)}, about ${gameDate(useSimStore.getState().gameHours + r.days * 24)}.` : 'Done.');
    } });
  };
  const say = (r: { ok: boolean; reason?: string }, ok: string) => (r.ok ? (setMsg(''), tell(ok, '')) : setMsg(r.reason ?? 'Not possible'));

  const move = () => {
    if (domain === 'land') return ask(`Click where ${name} should go: a province, or a zone of its own`, (pid) => {
      const zone = useZoneSelect.getState().zone;
      if (pid === u.location) return zone !== null ? store.placeOnZone(u.id, zone) : { ok: false, reason: 'It is already there. Zoom in to pick a zone.' };
      return store.move(u.id, pid);
    }, (pid) => `${name} ordered to ${provinceName(pid)}`);
    if (domain === 'naval') return ask(`Click the water or naval yard ${name} should sail to`, (pid) => store.sail(u.id, pid), (pid) => `${name} sailing to ${provinceName(pid)}`);
    return ask(`Click an ${INSTALLATION_LABEL[base].toLowerCase()} to move ${name} to`, (pid) => store.rebase(u.id, pid), (pid) => `${name} moved to ${provinceName(pid)}`);
  };

  return (
    <Panel title="Unit" from="right" accent="gold" className="w-72">
      <div className="mb-1 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-serif text-lg font-semibold leading-tight">{name}</div>
          <div className="text-th-label text-th-muted">{UNIT_TYPES[u.type].label}</div>
        </div>
        <button aria-label="Close" title="Close (Esc)" className="grid h-9 w-9 place-items-center" onClick={() => useUnitMarkerStore.getState().selectUnit(null)}>✕</button>
      </div>
      <div className="hud-scroll max-h-[calc(100vh-14rem)] space-y-1.5 overflow-x-hidden">
        <p role="status" className="rounded-th bg-th-header px-2 py-1 text-th-row font-semibold">{doing}</p>
        <Meter label="Strength" value={u.strength} tone="good" />
        {u.supply !== undefined && u.supply < 1 && <Meter label={u.supply <= 0 ? `Cut off ${u.cutDays ?? 0} days` : 'Supply'} value={u.supply} tone="war" />}
        {home !== undefined && (
          <div className="flex items-center gap-1.5 text-th-row">
            <span className="min-w-0 flex-1 truncate">Home {domain === 'naval' ? 'port' : 'base'}: <b>{provinceName(home)}</b></span>
            {ours && domain === 'naval' && <Button onClick={() => ask('Click one of our naval yards', (pid) => store.setHome(u.id, pid), (pid) => `${name} now based at ${provinceName(pid)}`)}>Change</Button>}
          </div>
        )}
        {ours && (
          <>
            <div className="grid grid-cols-2 gap-1">
              <Button kind="primary" className="col-span-2 min-h-11" onClick={move}>Move</Button>
              {order?.kind === 'MOVE' && <Button className="col-span-2" onClick={() => { store.halt(u.id); tell(`${name} halted`, ''); }}>Halt</Button>}
              {domain === 'naval' && home !== undefined && home !== u.location && <Button className="col-span-2" onClick={() => say(store.sail(u.id, home), `${name} returning to port`)}>Return to port</Button>}
              {domain === 'land' && u.zone !== undefined && !order && <Button className="col-span-2" onClick={() => say(store.placeOnZone(u.id, null), `${name} left its zone`)}>Leave zone</Button>}
              {domain === 'land' && !order && <Button className="col-span-2" onClick={() => ask('Click the enemy or partner coast to land on', (pid) => store.land(u.id, pid), (pid) => `${name} embarked for ${provinceName(pid)}`)}>Land from the sea</Button>}
              {flies && <Button onClick={() => ask('Click the province to patrol', (pid) => store.fly(u.id, 'PATROL', pid), (pid) => `${name} patrolling ${provinceName(pid)}`)}>Patrol</Button>}
              {flies && <Button onClick={() => ask('Click where the strikes to escort go', (pid) => store.fly(u.id, 'ESCORT', pid), (pid) => `${name} escorting over ${provinceName(pid)}`)}>Escort</Button>}
              {order?.kind === 'MISSION' && <Button className="col-span-2" onClick={() => { store.ground(u.id); tell(`${name} called off`, ''); }}>Call off mission</Button>}
            </div>
            {(flies || MISSILE_RANGE_KM[u.type] !== undefined) && (
              <div className="flex gap-1">
                <select aria-label="Strike target" value={target} onChange={(e) => setTarget(e.target.value as StrikeTarget)} className="min-h-9 min-w-0 flex-1 rounded-th border-th border-th-ink bg-th-panel px-1 text-th-row">
                  {(['UNITS', 'AIRBASE', 'AIR_DEFENCE', 'SHIPS', 'POWER', 'RAIL', 'PORT'] as StrikeTarget[]).map((k) => <option key={k} value={k}>{TARGET_LABEL[k]}</option>)}
                </select>
                <Button kind="danger" onClick={() => ask(`Click the province to strike (${TARGET_LABEL[target]})`, (pid) => {
                  const r = store.fly(u.id, 'STRIKE', pid, target);
                  const f = r.ok ? forecastStrike([u.id], [], pid, target) : null;
                  if (f) tell(`Strike forecast: ${Math.round(f.targetLoss * 100)}% hit`, `About ${f.lostAircraft.toFixed(1)} aircraft lost; ${f.interceptors} interceptors and ${f.sams} SAM batteries in range.`);
                  return r;
                }, (pid) => `${name} striking ${provinceName(pid)}`)}>Strike</Button>
              </div>
            )}
          </>
        )}
        {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
        {beside.length > 0 && (
          <Section id="unit.beside" title="Also here" summary={String(beside.length)}>
            {beside.map((x) => <Button key={x.id} className="mb-1 w-full" onClick={() => useUnitMarkerStore.getState().selectUnit(x.id)}>{unitName(x)}</Button>)}
          </Section>
        )}
        {ours && domain === 'land' && (
          <Section id="unit.combat" title="Combat" icon="war">
            <UnitWarControls u={u} />
          </Section>
        )}
        {ours && (
          <Section id="unit.command" title="Commander and insignia">
            <CommanderBadge unitId={u.id} />
            <select aria-label="Insignia" value={insignia?.name ?? ''} className="mt-1 min-h-9 w-full rounded-th border-th border-th-ink bg-th-panel px-1 text-th-row"
              onChange={(e) => { if (e.target.value === '__make') useUIStore.getState().setFrontOverlay({ flagMakerOpen: true }); else useFlagStore.getState().assign(u.id, e.target.value || null); }}>
              <option value="">No insignia</option>
              {badges.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
              <option value="__make">Design new…</option>
            </select>
          </Section>
        )}
      </div>
    </Panel>
  );
}
