/** Several brigades picked by a box: send them together at an enemy district. The odds are shown before anything is launched. */
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Section } from '@/ui/kit';
import { Panel } from '@/ui/Panel';
import { assaultPlan, launchAssault, type AssaultPlan } from '@/store/assault';
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { unitName } from '@/sim/units';
import { moveGroup, shellGroup, raidGroup, type GroupResult } from '@/store/groupOrders';
import { ODDS_CLASS, ODDS_WORD } from './AttackSection';
import { helpLevel } from '@/config/difficulty';
import { tell } from './orderMove';
import { ArmsMix } from './ArmsMix';

export function GroupCard({ ids }: { ids: string[] }) {
  const [plan, setPlan] = useState<AssaultPlan | null>(null);
  const [msg, setMsg] = useState('');
  useUnitStore((s) => s.rev);
  const units = useUnitStore.getState().units.filter((u) => ids.includes(u.id));
  const name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
  const ask = () => {
    setMsg(''); setPlan(null);
    useUIStore.getState().setPick({ label: `Click the enemy district ${units.length} brigades should take`, go: (pid) => {
      const p = assaultPlan(ids, pid);
      if (!p.ok) return tell(p.reason ?? 'Not possible', '', 'HIGH');
      useUIStore.getState().setPick(null); setPlan(p);
    } });
  };
  const order = (label: string, run: (pid: number) => GroupResult, said: (pid: number, r: GroupResult) => string) => {
    setMsg(''); setPlan(null);
    useUIStore.getState().setPick({ label, go: (pid) => {
      const r = run(pid);
      if (!r.ok) return tell(r.reason ?? 'Not possible', '', 'HIGH');
      useUIStore.getState().setPick(null);
      tell(said(pid, r), r.failed ? `${r.failed} could not.` : r.days ? `The last arrives in ${turnWord(r.days)}.` : 'Done.');
    } });
  };
  const go = () => {
    if (!plan) return;
    const r = launchAssault(ids, plan.target);
    if (!r.ok) return setMsg(r.reason ?? 'Not possible');
    tell(`${plan.brigades} brigades assault ${name(plan.target)}`, `${plan.says} They arrive together${plan.etaDays ? ` in ${turnWord(plan.etaDays)}` : ''}.`);
    useUnitMarkerStore.getState().setGroup([]);
  };
  return (
    <Panel title="Group" from="right" accent="gold" className="w-72">
      <div className="mb-1 flex items-start gap-2">
        <div className="min-w-0 flex-1"><div className="font-serif text-lg font-semibold leading-tight">{units.length} brigades</div><div className="text-th-label text-th-muted">Picked with a box (Shift + drag)</div></div>
        <button aria-label="Close" title="Close" className="grid h-9 w-9 place-items-center" onClick={() => useUnitMarkerStore.getState().setGroup([])}>✕</button>
      </div>
      <div className="space-y-1.5">
        <Button kind="danger" className="w-full min-h-11" onClick={ask}>Assault an enemy district…</Button>
        <div className="grid grid-cols-2 gap-1">
          <Button className="col-span-2" title="Brigades that can raid hit depots and guns, then come home" onClick={() => order('Click the enemy district to raid', (pid) => raidGroup(ids, pid), (pid, r) => `${r.done} brigades raiding ${name(pid)}`)}>Raid…</Button>
          <Button onClick={() => order(`Click where ${units.length} brigades should go`, (pid) => moveGroup(ids, pid), (pid, r) => `${r.done} brigades ordered to ${name(pid)}`)}>Move together</Button>
          <Button disabled={!units.some((u) => u.type === 'ARTILLERY')} title="Guns in the group shell a district" onClick={() => order('Click the enemy district to shell', (pid) => shellGroup(ids, pid), (pid, r) => `${r.done} guns shelling ${name(pid)}`)}>Shell…</Button>
        </div>
        {plan && (
          <div className="border border-th-ink bg-th-header p-1.5 text-th-row" data-testid="group-plan">
            <p><b>{name(plan.target)}</b>{helpLevel() !== 'thin' && <>: <span className={ODDS_CLASS[plan.verdict]}>{ODDS_WORD[plan.verdict]}</span></>}</p>
            <p className="text-th-label">{plan.brigades} brigades ({plan.ours.toFixed(1)}) against {plan.theirs.toFixed(1)}. {plan.says}</p>
            <div className="mt-1 flex gap-1"><Button kind="danger" onClick={go}>Confirm</Button><Button onClick={() => setPlan(null)}>Cancel</Button></div>
          </div>
        )}
        {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
        <ArmsMix units={units} />
        <Section id="group.list" title="Brigades" summary={String(units.length)}>
          {units.map((u) => <Button key={u.id} className="mb-1 w-full" onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)}>{unitName(u)}</Button>)}
        </Section>
      </div>
    </Panel>
  );
}
