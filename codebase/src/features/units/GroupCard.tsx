/** Several units picked by a box: a click on a lit place sends them together (the bar at the bottom says the odds and asks). Here: what they are, a raid, the guns, and a name to keep them under. */
import { useState } from 'react';
import { whenWord } from '@/lib/turnText';
import { Button, Meter, Section } from '@/ui/kit';
import { CardFrame, Stat, Verbs } from '@/features/hud/CardFrame';
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useDesk } from '@/store/desk';
import { useWorldStore } from '@/store/worldStore';
import { unitName } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { specOf } from '@/config/unitSpecs';
import { allSpent, strikersPicked } from '@/store/clickStrike';
import { raidGroup, type GroupResult } from '@/store/groupOrders';
import { dropGroup, keepGroup, useStanding } from '@/store/standing';
import { order } from '@/store/undo';
import { tell } from './orderMove';
import { ArmsMix } from './ArmsMix';
import { openPage } from '@/store/pages';

export function GroupCard({ ids }: { ids: string[] }) {
  const [name, setName] = useState('');
  useUnitStore((s) => s.rev);
  const groups = useStanding((s) => s.groups), kept = groups.find((g) => g.ids.length === ids.length && g.ids.every((id) => ids.includes(id)));
  const units = useUnitStore.getState().units.filter((u) => ids.includes(u.id)), n = units.length;
  const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
  const strikers = strikersPicked().length > 0, spent = allSpent(ids);
  const slowest = [...units].sort((a, b) => (specOf(a)?.speed ?? 0) - (specOf(b)?.speed ?? 0))[0];
  const ask = (label: string, run: (pid: number) => GroupResult, said: (pid: number, r: GroupResult) => string) =>
    useUIStore.getState().setPick({ label, go: (pid) => order(`${label.replace('Click the province to ', '').replace(/^./, (c) => c.toUpperCase())} ${place(pid)}`, () => {
      const r = run(pid);
      if (!r.ok) return tell(r.reason ?? 'Not possible', '', 'HIGH');
      useUIStore.getState().setPick(null);
      tell(said(pid, r), r.failed ? `${r.failed} could not.` : r.days ? `The last is there ${whenWord(r.days)}.` : 'Done.');
    }) });
  const keep = () => { const as = name.trim() || `Group ${groups.length + 1}`; keepGroup(as, ids); setName(''); };
  return (
    <CardFrame title={kept?.name ?? `${n} units together`} onClose={() => useDesk.setState({ full: false })}>
      <div className="space-y-2" data-testid="group-card">
        <p className="text-th-label">{strikers ? 'Click a gold zone: all that reach it strike together. A red outline means something of theirs stands there.' : spent ? 'They have struck this turn. They can again next turn.' : "Click a lit place to send them: ours to march, the enemy's to attack."}</p>
        <Meter label="Strength" value={units.reduce((s, u) => s + u.strength, 0) / Math.max(1, n)} tone="good" />
        {!strikers && !spent && slowest && <Stat label="The slowest of them" value={UNIT_TYPES[slowest.type].label.toLowerCase()} why="Each goes at its own pace: the fast ones are there first" />}
        {!strikers && !spent && <Verbs list={[
          { icon: 'attack', label: 'Raid', sub: 'Hit depots and guns, then come home', run: () => ask('Click the province to raid', (pid) => raidGroup(ids, pid), (pid, r) => `${r.done} brigades raid ${place(pid)}`) },
          { icon: 'gun', label: 'Shell', sub: 'Then click a gold zone', why: units.some((u) => u.type === 'ARTILLERY') ? null : 'No guns in this group', run: () => { const guns = units.filter((u) => u.type === 'ARTILLERY').map((u) => u.id), m = useUnitMarkerStore.getState(); if (guns.length > 1) m.setGroup(guns); else m.selectUnit(guns[0]); } },
        ]} />}
        <ArmsMix units={units} />
        {kept ? <Button className="w-full" onClick={() => dropGroup(kept.name)}>Forget this group</Button> : (
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') keep(); }} maxLength={28} placeholder="Name the group" aria-label="Name the group" className="min-h-10 min-w-0 flex-1 border border-th-hair bg-th-panel px-2 text-th-row" />
            <Button title="Find it again under Military, My forces" onClick={keep}>Keep it</Button>
          </div>
        )}
        <Button className="w-full" onClick={() => openPage({ kind: 'letgo', ids: units.map((u) => u.id) })}>Sell, scrap or keep in reserve</Button>
        <Section id="group.list" picture="soldiers" title="Units" summary={String(n)} defaultOpen>
          {units.map((u) => <button key={u.id} className="flex min-h-9 w-full items-center justify-between gap-2 border-b border-th-hair text-left text-th-row last:border-b-0 hover:bg-th-header" onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)}><span className="min-w-0 truncate">{unitName(u)}</span><span className="shrink-0 text-th-label text-th-muted">{Math.round(u.strength * 100)}% strong</span></button>)}
        </Section>
      </div>
    </CardFrame>
  );
}
