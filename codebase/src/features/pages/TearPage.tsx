/** Before something of ours is torn down (docs/SPEC_DOMINATION.md 14B.4): what comes back and what it costs. Nothing happens until the button is pressed. */
import { compact } from '@/lib/format';
import { useState } from 'react';
import { Shot, shotOfBase, shotOfBuilding, shotOfNamed } from '@/features/living/Shot';
import { closePage } from '@/store/pages';
import { usePoliticsStore } from '@/store/politicsStore';
import { bagText } from '@/store/stockpiles';
import { tearDown, tearOf } from '@/store/tearDown';
import { useUIStore } from '@/store/uiStore';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Sheet } from './PageHost';

export function TearPage({ id }: { id: string }) {
  const [t] = useState(() => tearOf(id)), [said, setSaid] = useState(''), p = t && useWorldStore.getState().provinces.get(t.pid); if (!t || !p) return null;
  const goods = Object.keys(t.goods).length ? bagText(t.goods) : '', calm = Math.round(usePoliticsStore.getState().unrestOf(p)), what = t.name.toLowerCase();
  const go = () => { const r = order(`Tear down the ${what} in ${p.name}`, () => tearDown(id)); if (r.ok) useUIStore.setState({ thing: null }); setSaid(r.ok ? `It is gone.${goods ? ` ${goods} went into our stores.` : ''}` : r.reason ?? 'Not possible'); };
  return (
    <Sheet title={`Tear down the ${what}`} sub={p.name} foot={said ? <><p role="status">{said}</p><button data-plain type="button" className="page-two" onClick={closePage}>Close</button></>
      : <><p role="status" className={t.ok ? '' : 'text-th-war'}>{t.ok ? 'It would have to be built again from nothing' : t.reason}</p><button data-plain type="button" className="page-two" onClick={closePage}>Leave it standing</button><button data-plain type="button" className="page-go" data-testid="tear-go" disabled={!t.ok} onClick={go}>Tear it down</button></>}>
      <div className="place-two">
        <Shot src={t.base ? shotOfBase(t.base) : t.code ? shotOfBuilding(t.code) : shotOfNamed(t.name)} className="w-full" />
        <div className="flex flex-col gap-4">
          <section><h2>What comes back</h2><p className="raise-says">{goods || 'Nothing that can be used again'}</p></section>
          <section><h2>What it costs</h2><ul className="raise-list">
            <li><span>Jobs there</span><b className={t.jobs ? 'text-th-war' : ''}>{t.jobs ? `−${t.jobs.toLocaleString('en-US')}` : 'None'}</b></li>
            {!!t.driven && <li><span>People it leaves without a roof</span><b className="text-th-war">{compact(t.driven)}</b></li>}
            <li><span>Unrest in {p.name}</span><b className="text-th-war">{calm} to {Math.min(100, calm + t.anger)}, then slowly down</b></li>
            <li><span>Its zone</span><b>Free to build on</b></li>
          </ul></section>
        </div>
      </div>
    </Sheet>
  );
}
