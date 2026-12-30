/** Before a zone is pillaged (docs/SPEC_DOMINATION.md 5.3): what it brings, who dies, and what it does to our name. Nothing happens until the button is pressed. */
import { useState } from 'react';
import { compact, money } from '@/lib/format';
import { zoneById, zoneProvince } from '@/sim/zones';
import { order } from '@/store/undo';
import { closePage } from '@/store/pages';
import { lootOf, pillageZone } from '@/store/pillage';
import { bagText } from '@/store/stockpiles';
import { useOccupation } from '@/store/occupation';
import { zoneWords } from '@/store/zoneStrike';
import { ProvinceSketch } from './ProvinceSketch';
import { Sheet } from './PageHost';

export function PillagePage({ zone }: { zone: number }) {
  const [said, setSaid] = useState(''), l = lootOf(zone), z = zoneById(zone), pid = zoneProvince(zone), now = Math.round(useOccupation.getState().land[pid]?.anger ?? 0), goods = Object.keys(l.bag).length ? bagText(l.bag) : '';
  if (!z) return null;
  const go = () => { const r = order(`Pillage ${zoneWords(z)}`, () => pillageZone(zone)); setSaid(r.ok ? `${money(r.money)}${goods ? ` and ${goods}` : ''} are ours. ${r.dead.toLocaleString('en-US')} people are dead.` : r.reason ?? 'Not possible'); };
  return (
    <Sheet title={`Pillage ${zoneWords(z)}`} sub={l.what.join(', ')} foot={said ? <><p role="status">{said}</p><button data-plain type="button" className="page-two" onClick={closePage}>Close</button></>
      : <><p role="status" className={l.ok ? '' : 'text-th-war'}>{l.ok ? 'Once done, it cannot be taken back' : l.reason}</p><button data-plain type="button" className="page-two" onClick={closePage}>Leave it standing</button><button data-plain type="button" className="page-go" data-testid="pillage-go" disabled={!l.ok} onClick={go}>Pillage it</button></>}>
      <div className="place-two">
        <ProvinceSketch pid={pid} zone={zone} label={zoneWords(z)} w={520} h={340} />
        {!said && <div className="flex flex-col gap-4">
          <section><h2>We take, now</h2><p className="loss-take">{money(l.money)}</p>{goods && <p className="raise-says">{goods}</p>}</section>
          <section><h2>What it costs</h2><ul className="raise-list">
            <li><span>People who die</span><b className="text-th-war">About {compact(l.dead)}</b></li>
            <li><span>Resistance in the province</span><b className="text-th-war">{now} to {Math.min(100, now + l.anger)}</b></li>
            <li><span>Our standing</span><b className="text-th-war">−{l.prestige}</b></li>
            <li><span>{l.town ? 'The town’s works' : 'The works'}</span><b className="text-th-war">Stand still until repaired</b></li>
          </ul></section>
          <p className="raise-says">The world hears of it, and their friends will think worse of us.</p>
        </div>}
      </div>
    </Sheet>
  );
}
