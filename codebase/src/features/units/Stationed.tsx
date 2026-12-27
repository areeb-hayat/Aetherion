/** The units at one of our bases: go through them, see how far each strikes, what it is for and whether it can today, and take one (or all of a kind) to a target. And the base's own health. */
import { useState } from 'react';
import { Button, Meter, Section } from '@/ui/kit';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { STRIKES } from '@/config/strikes';
import { specOf } from '@/config/unitSpecs';
import { bestAgainst, purposeOf } from '@/config/purpose';
import { baseState, repairBase } from '@/store/baseHealth';
import { provincesReached } from '@/store/shields';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { strikerOf, strikerWhyNot, zoneReach } from '@/store/zoneStrike';
import { domainOfType, unitName, type Unit } from '@/sim/units';
import { money } from '@/lib/format';
import { seaTargets } from '@/store/seaStrike';
import { turnWord } from '@/lib/turnText';

const PLACE: Record<InstallationKind, (u: Unit) => boolean> = {
  ACADEMY: (u) => domainOfType(u.type) === 'land',
  AIR_BASE: (u) => !['land', 'naval'].includes(domainOfType(u.type)),
  NAVAL_YARD: (u) => domainOfType(u.type) === 'naval',
};
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
/** How far it strikes: the places around it that it can reach. */
const farOf = (u: Unit): string => { const km = zoneReach(u).km; return km > 0 ? `${provincesReached(u.location, km).toLocaleString('en-US')} places in reach` : 'Shells the coast it lies off'; };
/** How far it strikes and whether it can now, in a few words. */
export function StrikeLine({ u }: { u: Unit }) {
  const k = strikerOf(u);
  if (!k) return null;
  const why = strikerWhyNot(u), best = bestAgainst(specOf(u)?.code ?? ''), afloat = seaTargets([u.id]).length;
  return (
    <p className="text-th-label" data-testid="strike-line">
      {farOf(u)}{best.length ? `, best against ${list(best)}` : ''}. {STRIKES[k].others < 0.3 ? 'It hits one unit hard.' : STRIKES[k].others === 1 ? 'It hits everything on the zone.' : ''}{' '}
      <b className={why ? 'text-th-war' : ''}>{why ?? 'Ready: click a gold zone'}</b>{afloat > 0 && <b data-testid="ships-in-reach"> Enemy ships in reach: click them at sea.</b>}
    </p>
  );
}

export function Stationed({ pid, kind }: { pid: number; kind: InstallationKind }) {
  useUnitStore((s) => s.rev);
  const me = playerActor(), list = useUnitStore.getState().units.filter((u) => u.nation === me && u.location === pid && u.strength > 0 && !u.carrier && PLACE[kind](u));
  if (!list.length) return null;
  const pick = (ids: string[]) => { const m = useUnitMarkerStore.getState(); if (ids.length > 1) m.setGroup(ids); else { m.setStack(list.map((u) => u.id)); m.selectUnit(ids[0]); } };
  const ready = list.filter((u) => strikerOf(u) && !strikerWhyNot(u));
  return (
    <Section id="base.units" title={kind === 'NAVAL_YARD' ? 'Ships in port' : 'Stationed here'} picture="soldiers" summary={ready.length ? `${ready.length} of ${list.length} ready to strike` : String(list.length)} defaultOpen>
      <div data-testid="stationed">
        {list.map((u) => (
          <button key={u.id} onClick={() => pick([u.id])} className="block w-full border-b border-th-hair py-2 text-left last:border-b-0 hover:bg-th-header">
            <span className="flex justify-between gap-2 text-th-row"><b className="min-w-0 truncate">{unitName(u)}</b><span className="text-th-label text-th-muted">{Math.round(u.strength * 100)}%</span></span>
            <span className="block text-th-label text-th-muted">{purposeOf(specOf(u)?.code ?? '')}</span>
            {strikerOf(u) && <span className="block text-th-label">{farOf(u)}. {strikerWhyNot(u) ?? 'Ready to strike'}</span>}
          </button>
        ))}
        {ready.length > 1 && kind === 'AIR_BASE' && <Button className="mt-1 w-full" onClick={() => pick(ready.map((u) => u.id))}>Strike with all {ready.length} together</Button>}
      </div>
    </Section>
  );
}

/** How a base of ours stands, and the repair. */
export function BaseHealth({ pid, kind }: { pid: number; kind: InstallationKind }) {
  const [msg, setMsg] = useState('');
  useUnitStore((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24));
  const s = baseState(pid, kind);
  if (s.health >= 1) return null;
  const nothing = kind === 'AIR_BASE' ? 'No aircraft fly from here' : kind === 'NAVAL_YARD' ? 'No ship is built or served here' : 'Nobody is trained here';
  return (
    <div className="mb-2 space-y-1" data-testid="base-health">
      <Meter label={`${INSTALLATION_LABEL[kind]}, health`} value={s.health} tone={s.out ? 'war' : 'info'} />
      {s.out && <p className="text-th-label text-th-war">Out of work. {nothing} until it is repaired.</p>}
      {s.turns !== null ? <p className="text-th-label">Being repaired: {turnWord(s.turns * 7)} left.</p>
        : controllerOf(pid) === playerActor() && <Button className="w-full" onClick={() => { const r = repairBase(pid, kind); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>Repair it: {money(s.cost)}, {turnWord(s.days)}</Button>}
      {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
