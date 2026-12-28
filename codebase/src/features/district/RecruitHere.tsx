/** Recruiting happens at a base: brigades at an army base (academy), squadrons,
 *  missiles, drones and satellites at an air base, ships at a naval base. */
import { Cure } from '@/ui/Cure';
import { purposeOf } from '@/config/purpose';
import { landPlaces } from '@/store/recruit';
import { showPath } from '@/store/askOrder';
import { Bar } from '@/ui/Bar';
import { useState } from 'react';
import { Button, Section, Tile } from '@/ui/kit';
import { UnitArt } from '@/features/paper/paper';
import { UNIT_TYPES } from '@/config/units';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { recruitOptions } from '@/store/recruit';
import { RAISED_AT, INSTALLATION_LABEL } from '@/config/installations';
import type { Domain as UnitDomain } from '@/config/units';
import { money } from '@/lib/format';
import { recruitPrice, stockView } from '@/store/stockpiles';
import { turnsOf } from '@/store/turns';
import { BagChips } from '@/features/hud/BagChips';
import { BasesBlock } from './BasesBlock';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import type { Bag } from '@/config/stockpiles';
import type { InstallationKind } from '@/config/installations';

export function RecruitHere({ pid, only }: { pid: number; only?: InstallationKind | null }) {
  useUnitStore((s) => s.rev);
  const zoneAt = useZoneSelect((s) => (s.pid === pid ? s.zone : null));
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const store = useUnitStore.getState();
  const me = playerActor();
  if (!me) return null;
  const mine = store.installations.filter((i) => i.nation === me && i.province === pid);
  const bases = mine.filter((i) => !only || i.kind === only);
  const all = recruitOptions(me);
  const have: Bag = Object.fromEntries(stockView(me).map((r) => [r.id, r.stock]));
  return (
    <div className="space-y-2">
      {bases.map((b) => {
        const options = all.filter((o) => RAISED_AT[o.domain as UnitDomain] === b.kind).sort((x, y) => Number(y.ok) - Number(x.ok));
        const forming = store.units.filter((u) => u.nation === me && u.location === pid && u.order?.kind === 'FORMING' && options.some((o) => o.type === u.type));
        return (
          <div key={b.id}>
            <p className="text-th-row"><b>{INSTALLATION_LABEL[b.kind]}</b> <span className="text-th-muted">{b.kind === 'ACADEMY' ? `training ${store.occupancy(b)} of ${store.capacity(b)} at once. All our army bases: ${landPlaces(me).used} of ${landPlaces(me).all} places used` : `${store.occupancy(b)} of ${store.capacity(b)} places used`}</span></p>
            {b.kind !== 'ACADEMY' && store.occupancy(b) >= store.capacity(b) && <p className="text-th-label text-th-war">Full. {b.kind === 'AIR_BASE' ? 'Move a squadron to another air base' : 'Send a ship to sea'}, or build another base.</p>}
            {forming.length > 0 && <p className="text-th-label text-th-muted">Forming now: {forming.length}. See Economy, Being built.</p>}
            <p className="text-th-label text-th-muted">Click a locked one to see how to get it.</p>
            <div className="grid grid-cols-2 gap-1">
              {options.map((o) => {
                const q = recruitPrice(me, o.type, o.code);
                const price = o.made ? { money: o.cost, bag: o.bag, turns: o.turns } : q.money ? q : { money: o.cost, bag: q.bag, turns: turnsOf(o.months * 30) };
                return (
                  <Tile key={o.code} name={o.name} art={<UnitArt glyph={UNIT_TYPES[o.type].icon} model={o.code} width="100%" height={44} />}
                    meta={<span className="flex flex-col items-center"><span className="mb-1 text-th-label leading-tight text-th-ink">{purposeOf(o.code)}</span><span>{o.made ? o.made.held < o.made.size ? `${o.made.held} of ${o.made.size} made` : `${o.made.held} ready${o.cost > 0 ? `, ${money(o.cost)}` : ''}` : money(price.money)} · {price.turns} turn{price.turns === 1 ? '' : 's'}</span><BagChips bag={price.bag} have={have} /></span>} locked={b.kind !== 'ACADEMY' && store.occupancy(b) >= store.capacity(b) ? 'The base is full' : o.ok ? undefined : o.reason}
                    onClick={() => { const r = store.raise(o.type, pid, o.code); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }} onLocked={() => showPath(o.code)} />
                );
              })}
            </div>
          </div>
        );
      })}
      {msg && <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-th-label text-th-war">{msg}</p><Cure why={msg} at={{ pid }} onSaid={setMsg} /></div>}
      {!only && mine.length < 3 && (
        <>
          <p className="text-th-label">{bases.length ? 'Other units need their own base.' : 'No base here. Land units need an army base, aircraft an air base, ships a naval base.'} Build one:</p>
          <BasesBlock pid={pid} at={zoneAt ?? undefined} />
        </>
      )}
    </div>
  );
}

/** Every base of ours, one click from recruiting at it. */
const BASE_ICON = { ACADEMY: 'recruit', AIR_BASE: 'jet', NAVAL_YARD: 'port' } as const;
export function BaseList({ onOpen }: { onOpen: (pid: number) => void }) {
  const [every, setEvery] = useState<string | null>(null);
  useUnitStore((s) => s.rev);
  const store = useUnitStore.getState();
  const me = playerActor();
  const provinces = useWorldStore.getState().provinces;
  const bases = store.installations.filter((i) => i.nation === me && controllerOf(i.province) === me); // recruiting is at home only
  return (
    <>
      <p className="text-th-label text-th-muted">Units are recruited at bases. The bar shows how full each is.</p>
      {(['ACADEMY', 'AIR_BASE', 'NAVAL_YARD'] as const).map((kind) => {
        const of = bases.filter((b) => b.kind === kind).map((b) => ({ b, all: store.capacity(b), used: store.occupancy(b) })).sort((x, y) => (y.all - y.used) - (x.all - x.used)), free = of.reduce((n, x) => n + Math.max(0, x.all - x.used), 0), shown = every === kind ? of : of.slice(0, 5);
        return of.length > 0 && (
          <Section key={kind} id={`recruit.${kind}`} picture={BASE_ICON[kind]} title={`${INSTALLATION_LABEL[kind]}s`} summary={`room for ${free}`} defaultOpen={kind === 'ACADEMY'}>
            {shown.map(({ b, all, used }) => (
              <button key={b.id} className="flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row last:border-b-0 hover:bg-th-header" onClick={() => onOpen(b.province)}>
                <span className="min-w-0 flex-1 truncate">{provinces.get(b.province)?.name}</span>
                <Bar value={used / Math.max(1, all)} color={all > used ? 'var(--th-action)' : 'var(--th-war)'} height={6} className="max-w-24" />
                <span className="w-14 text-right text-th-label text-th-muted">{all > used ? `${all - used} free` : 'full'}</span>
              </button>
            ))}
            {of.length > 5 && <Button className="mt-1 w-full" onClick={() => setEvery(every === kind ? null : kind)}>{every === kind ? 'Show the 5 with most room' : `Show all ${of.length}`}</Button>}
          </Section>
        );
      })}
    </>
  );
}
