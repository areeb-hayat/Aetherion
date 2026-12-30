/** A disaster (docs/SPEC_DOMINATION.md 14C.2): what is hit, how many, and what can be done about it, each with its price. */
import { Place } from '@/ui/Place';
import { useState } from 'react';
import { DISASTERS } from '@/config/disasters';
import { compact } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { zoneById } from '@/sim/zones';
import { showPlace } from '@/store/askOrder';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { disasterById, landsOf, useDisasters } from '@/store/disasterState';
import { answer, answersTo, titleOf } from '@/store/disasters';
import { playerActor } from '@/store/diplomacyStore';
import { closePage } from '@/store/pages';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { ProvinceSketch } from './ProvinceSketch';
import { Sheet } from './PageHost';

const SIGN: Record<string, PaintedName> = { leave: 'refugees', army: 'soldiers', food: 'FOOD', ask: 'askHelp', rebuild: 'build', send: 'aid' };
const TINT: Record<string, string> = { flood: '#5f8fa3', storm: '#8fa3ad', drought: '#d0a452', wildfire: '#b2532e', blizzard: '#e8edee', quake: '#a5705a', slide: '#7d6248', volcano: '#8a4a3a', fever: '#9aa05a' };
export function DisasterPage({ id }: { id: string }) {
  useDisasters((s) => s.list); useUnitStore((s) => s.rev); const h = useSimStore((s) => s.gameHours), [said, setSaid] = useState(''), d = disasterById(id), p = d && useWorldStore.getState().provinces.get(d.pid); if (!d || !p) return null;
  const x = DISASTERS[d.kind], us = d.nation === playerActor(), all = answersTo(d), left = Math.max(1, Math.ceil(((d.struck ? d.until : d.from) - h) / 168)), hit = d.hit.map((b) => BUILDING_BY_CODE.get(b.split(':')[1].split('#')[0])?.name ?? 'A building');
  const others = d.reach.map((q) => useWorldStore.getState().provinces.get(q)?.name).filter(Boolean), go = (a: (typeof all)[number]) => { const r = order(`${a.label}: ${p.name}`, () => answer(id, a.id)); setSaid(r.ok ? `${a.label}: it is on its way.` : r.reason ?? 'Not possible'); };
  return (
    <Sheet title={titleOf(d)} sub={d.over ? 'It is over' : d.struck ? `${turnsText(left)} more` : `It comes in ${turnsText(left)}`} foot={<><p role="status">{said || (us && !d.over && d.struck && !all.some((a) => a.done) ? 'If nothing is done, the people there will not forget it' : '')}</p>
      <button data-plain data-noorder type="button" className="page-two" onClick={() => { closePage(); showPlace(d.pid); }}>Show it on the map</button><button data-plain data-noorder type="button" className="page-two" onClick={closePage}>Close</button></>}>
      <div className="deed" data-testid="disaster" data-kind={d.kind}>
        <div className="flex flex-col gap-4"><p className="calamity-says"><Painted name={x.icon} size={48} />{x.says}</p>
          <ProvinceSketch pid={d.pid} label={p.name} w={340} h={220} tint={new Map(d.zones.filter((z) => zoneById(z)).map((z) => [z, TINT[d.kind]]))} />
          {others.length > 0 && <p className="raise-says">It reaches {d.reach.slice(0, 4).map((q, i) => <span key={q}>{i ? ', ' : ''}<Place pid={q} /></span>)}{d.reach.length > 4 ? ` and ${d.reach.length - 4} more` : ''} as well.</p>}
        </div>
        <section><h2>{d.struck ? 'What it has done' : 'What it may do'}</h2><ul className="raise-list">
          {d.struck ? <><li><span>People in its way</span><b>{compact(d.people)}</b></li>
            <li><span>Died</span><b className={d.dead >= 1 ? 'text-th-war' : ''}>{d.dead >= 1 ? compact(d.dead) : 'Nobody'}</b></li>
            {d.rest >= 1 && <li><span>May still die</span><b className="text-th-war">{compact(d.rest)}</b></li>}
            <li><span>Without a home</span><b className={d.homeless ? 'text-th-war' : ''}>{d.homeless ? compact(d.homeless) : 'Nobody'}</b></li>
            <li><span>What the province makes in a year</span><b className="text-th-war">−{Math.max(0.1, Math.round(d.out * 1000) / 10)}%</b></li></> : <li><span>Provinces in its way</span><b>{landsOf(d).length}</b></li>}
          {x.crops[d.big] > 0 && !d.over && <li><span>Fields that give nothing</span><b className="text-th-war">{Math.round(x.crops[d.big] * 100)}%</b></li>}
          {x.march > 1 && !d.over && <li><span>Marching through takes</span><b>{x.march} times as long</b></li>}
        </ul>
          {hit.length > 0 && <><h2 className="mt-6">Damaged</h2><p className="raise-says">{[...new Set(hit)].map((n) => { const k = hit.filter((m) => m === n).length; return k > 1 ? `${k} times ${n}` : n; }).slice(0, 8).join(', ')}</p></>}
        </section>
        <section><h2>What we can do</h2><div className="calamity-acts">{all.map((a) => <button key={a.id} data-plain type="button" data-answer={a.id} className={`deed-fate ${a.done ? 'is-done' : ''}`} disabled={a.done || !!a.why} onClick={() => go(a)}>
          <Painted name={SIGN[a.id]} size={32} /><span><b>{a.label}</b><small>{a.says}</small><small className={a.why ? 'text-th-war' : ''}>{a.done ? 'Done' : a.why ?? a.price}</small></span></button>)}{d.over && !all.length && <p className="raise-says">It is over.</p>}</div></section>
      </div>
    </Sheet>
  );
}
