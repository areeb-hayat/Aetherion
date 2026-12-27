/** "How to get it": every weapon there is, by kind, with how far we are from it. A click opens its way (PathCard). */
import { useState } from 'react';
import { showPath } from '@/store/askOrder';
import { useDeals } from '@/store/dealState';
import { followed } from '@/store/pathFollow';
import { usePlants } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { PATH_GROUPS, PATH_IDS, pathOf, pathPage, type PathGroup } from '@/store/weaponPath';
import { Shot } from '@/features/living/Shot';
import { pathShot } from './PathCard';

const RANK = { ready: 0, going: 1, steps: 2, buy: 3 } as const;
const TONE = { ready: 'text-th-good font-semibold', going: 'font-semibold', steps: 'text-th-muted', buy: 'text-th-muted' } as const;

function Row({ id }: { id: string }) {
  const p = pathOf(id);
  return (
    <button data-noorder data-path={id} onClick={() => showPath(id)} className="flex min-h-16 w-full items-center gap-3 border-b border-th-hair bg-transparent py-2 text-left last:border-b-0 hover:bg-th-header">
      <Shot src={pathShot(id)} className="h-12 w-16 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2 text-th-row"><b className="min-w-0 truncate">{p.name}</b><span className="shrink-0 text-th-label">{p.have ? `we have ${p.have.toLocaleString('en-US')}` : p.coming ? `${p.coming} on the way` : ''}</span></span>
        <span className={`block text-th-label ${TONE[p.stands]}`}>{p.stands === 'buy' ? 'Not by ourselves: see who sells it' : p.line}</span>
      </span>
    </button>
  );
}

export function PathList() {
  const [group, setGroup] = useState<PathGroup>(pathPage.group);
  useSimStore((s) => Math.floor(s.gameHours / 24)); usePlants((s) => s.lines); usePlants((s) => s.made); useStockpiles((s) => s.rev); useUnitStore((s) => s.rev); useDeals((s) => s.arms);
  const ids = PATH_IDS[group].map((id) => ({ id, r: RANK[pathOf(id).stands] })).sort((a, b) => a.r - b.r).map((x) => x.id), mine = followed();
  return (
    <div data-testid="path-list">
      <p className="text-th-row">Every weapon there is, and what stands between us and it. Pick one to see its steps, and who would sell it.</p>
      {mine.length > 0 && <><h3 className="mt-3 text-th-row font-semibold">We follow</h3>{mine.map((id) => <Row key={id} id={id} />)}</>}
      <div role="group" aria-label="Kind of weapon" className="mt-3 flex flex-wrap gap-1">
        {(Object.keys(PATH_GROUPS) as PathGroup[]).map((g) => <button key={g} aria-pressed={g === group} onClick={() => { pathPage.group = g; setGroup(g); }} className={`min-h-8 border-th border-th-line px-2 text-th-label ${g === group ? 'bg-th-action font-semibold text-th-onAction' : 'bg-th-panel hover:bg-th-header'}`}>{PATH_GROUPS[g]}</button>)}
      </div>
      <div className="mt-2 border-t border-th-hair">{ids.map((id) => <Row key={id} id={id} />)}</div>
    </div>
  );
}
