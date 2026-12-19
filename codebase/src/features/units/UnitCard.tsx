/** The picked unit, on the right: what it is doing, where it lives, and its
 *  orders. An order that needs a place asks the map for it (uiStore pick). */
import { useState } from 'react';
import { Button, Meter, Section } from '@/ui/kit';
import { Panel } from '@/ui/Panel';
import { useUnitStore, usableBases } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { unitName, domainOfType, type Unit } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { MISSION_LABEL } from '@/config/air';
import { RAISED_AT } from '@/config/installations';
import { UnitWarControls } from '@/features/war/UnitWarControls';
import { CommanderBadge } from '@/features/theatre/CommanderBadge';
import { useFlagStore, isInsignia, useInsignia } from '@/features/flags/flagStore';
import { askPlace, span } from './orderMove';
import { UnitIcon } from '@/ui/kit/UnitIcon';
import { MODELS } from '@/config/models';

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';

export function UnitCard({ unit: u }: { unit: Unit }) {
  const [msg, setMsg] = useState('');
  const stack = useUnitMarkerStore((s) => s.stack);
  const gameHours = useSimStore((s) => s.gameHours);
  const insignia = useInsignia(u.id);
  const badges = useFlagStore((s) => s.designs).filter(isInsignia);
  const store = useUnitStore.getState();
  const domain = domainOfType(u.type);
  const name = unitName(u);
  const ours = u.nation === playerActor();
  const base = RAISED_AT[domain];
  const bases = usableBases(u.nation, base); // ours and captured; a lost one is not on the list
  const home = domain === 'land' ? undefined : domain === 'naval' ? (bases.some((b) => b.province === u.home) ? u.home : bases[0]?.province) : u.location;
  const order = u.order;
  const days = order && 'arrive' in order ? Math.max(0, (order.arrive - gameHours) / 24) : 0;
  const doing = order?.kind === 'MOVE' ? `Marching to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'SAIL' ? `Sailing to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'LANDING' ? `At sea, bound for ${provinceName(order.dest)}`
    : order?.kind === 'MISSION' ? `${MISSION_LABEL[order.mission]} over ${provinceName(order.target)}`
    : order?.kind === 'RAID' ? 'Raiding' : order?.kind === 'FIRE' ? 'Shelling'
    : `In ${provinceName(u.location)}`;

  const ask = (label: string, run: (pid: number) => { ok: boolean; reason?: string; days?: number }, done: (pid: number) => string) => { setMsg(''); askPlace(label, run, done); };


  return (
    <Panel title="Unit" from="right" accent="gold" className="w-64">
      <div className="mb-1 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-serif text-lg font-semibold leading-tight">{name}</div>
          <div className="text-th-label text-th-muted">{UNIT_TYPES[u.type].label}{u.model && MODELS.find((m) => m.code === u.model) ? ` · ${MODELS.find((m) => m.code === u.model)!.name} (${u.model})` : ''}</div>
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
        {stack.length > 1 && (
          <div className="border-th border-th-ink bg-th-header p-1" data-testid="unit-stack">
            <div className="mb-0.5 text-th-label font-semibold text-th-muted">{stack.length} units here</div>
            <div className="hud-scroll flex max-h-32 flex-col gap-0.5 overflow-y-auto">
              {stack.map((id) => { const x = store.units.find((q) => q.id === id); return x && (
                <button key={id} aria-pressed={id === u.id} onClick={() => useUnitMarkerStore.getState().selectUnit(id)}
                  className={`flex items-center gap-1.5 border-th border-th-ink px-1.5 py-0.5 text-left text-th-row ${id === u.id ? 'bg-th-action text-th-onAction' : 'bg-th-panel'}`}>
                  <UnitIcon glyph={UNIT_TYPES[x.type].icon} size={14} /><span className="min-w-0 flex-1 truncate">{unitName(x)}</span><span className="font-mono text-th-micro">{Math.round(x.strength * 100)}%</span>
                </button>); })}
            </div>
          </div>
        )}
        {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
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
