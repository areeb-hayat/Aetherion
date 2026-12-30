/** Before a town is razed or a people driven out (docs/SPEC_DOMINATION.md 14B.4): what becomes of the people, how many, what the world would do. It asks twice; nothing happens until then. */
import { Place } from '@/ui/Place';
import { useMemo, useState } from 'react';
import { CAMP } from '@/config/camps';
import { OUTRAGE, type Fate } from '@/config/outrage';
import { compact, pct } from '@/lib/format';
import { zoneById } from '@/sim/zones';
import { peopleName, faithName } from '@/sim/peoples';
import type { Mind } from '@/store/outrage';
import { closePage, openPage } from '@/store/pages';
import { raze, razeOf } from '@/store/raze';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { FlagRow } from '@/ui/Country';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { zoneWords } from '@/store/zoneStrike';
import { ProvinceSketch } from './ProvinceSketch';
import { Sheet } from './PageHost';

const FATES: { id: Fate; label: string; says: string; icon: PaintedName }[] = [
  { id: 'move', label: 'Move them within the country', says: 'They lose their homes, and go to the provinces round about.', icon: 'people' },
  { id: 'abroad', label: 'Drive them over the border', says: 'They go to a country that will have them. It is a crime in the eyes of the world.', icon: 'refugees' },
  { id: 'kill', label: 'Kill them', says: 'A massacre. The world will not forget it for many years.', icon: 'riot' },
];
/** What the governments of the world would do about it, the hardest first. */
export function MindsSum({ minds }: { minds: readonly Mind[] }) {
  const of = (x: Mind['does']) => minds.filter((m) => m.does === x).map((m) => m.who), rows = ([['embargo', 'Would stop all trade with us'], ['sanctions', 'Would put sanctions on us'], ['words', 'Would condemn it']] as const).filter(([k]) => of(k).length);
  return <section data-testid="minds"><h2>What the world would do</h2>{rows.length ? rows.map(([k, says]) => <div key={k} className="minds-row"><b className={k === 'words' ? '' : 'text-th-war'}>{of(k).length}</b><div><span>{says}</span><FlagRow ids={of(k)} most={9} /></div></div>) : <p className="raise-says">Hardly anybody would say a word.</p>}</section>;
}

export function RazePage({ pid, target }: { pid: number; target?: string }) {
  const [fate, setFate] = useState<Fate>('move'), [sure, setSure] = useState(false), [said, setSaid] = useState(''), r = useMemo(() => razeOf(pid, fate, target ?? null), [pid, fate, target]), p = useWorldStore.getState().provinces.get(pid), z = zoneById(r.zone); if (!p) return null;
  const who = target ? (target.startsWith('f:') ? faithName(target.slice(2)) : `${peopleName(target)} people`) : '', title = target ? `Drive out: ${who}` : `Raze ${z ? zoneWords(z) : p.name}`, place = (q: number) => useWorldStore.getState().provinces.get(q), act = fate === 'kill' ? 'Kill them' : fate === 'abroad' ? 'Drive them out' : 'Move them';
  const go = () => { if (!sure) { setSure(true); return; } const d = order(title, () => raze(pid, fate, target ?? null)); setSaid(d.ok ? `${d.town ? 'The town lies in ruins. ' : ''}${d.gone >= 1 ? `${compact(d.gone)} people have gone. ` : ''}${d.dead >= 1 ? `${compact(d.dead)} are dead.` : ''}` : d.reason ?? 'Not possible'); };
  return (
    <Sheet title={title} sub={`${p.name}, ${compact(r.people)} people`} foot={said ? <><p role="status">{said}</p>{r.town && !r.on && <button data-plain data-noorder type="button" className="page-two" onClick={() => openPage({ kind: 'found', pid })}>Found a new town</button>}<button data-plain type="button" className="page-two" onClick={closePage}>Close</button></>
      : <><p role="status" className={r.ok && !sure ? '' : 'text-th-war'}>{!r.ok ? r.reason : sure ? `Are you sure? It strikes ${compact(r.people)} people and cannot be undone by any later order.` : 'Nothing happens until it is confirmed twice'}</p><button data-plain type="button" className="page-two" onClick={closePage}>Leave them in peace</button><button data-plain type="button" className="page-go" data-testid="raze-go" disabled={!r.ok} onClick={go}>{sure ? `Yes. ${act}` : act}</button></>}>
      <div className="deed">
        <div className="deed-fates" role="radiogroup" aria-label="What becomes of the people"><h2>What becomes of the people</h2>
          {FATES.map((f) => <button key={f.id} data-plain data-noorder type="button" role="radio" aria-checked={f.id === fate} data-fate={f.id} className="deed-fate" onClick={() => { setFate(f.id); setSure(false); }}><Painted name={f.icon} size={32} /><span><b>{f.label}</b><small>{f.says}</small></span></button>)}
          {!target && <ProvinceSketch pid={pid} zone={r.zone} label={z ? zoneWords(z) : p.name} w={340} h={200} />}
        </div>
        <div className="flex flex-col gap-4">
          <section><h2>What it does</h2><ul className="raise-list">
            <li><span>People who lose their homes</span><b className="text-th-war">{compact(r.people)}</b></li>
            <li><span>People who die</span><b className={r.dead ? 'text-th-war' : ''}>{r.dead ? `About ${compact(r.dead)}` : 'None'}</b></li>
            {r.to.map((x) => <li key={x.pid}><span>To <Place pid={x.pid} />{place(x.pid)?.nationId !== p.nationId ? `, ${useWorldStore.getState().nations.get(place(x.pid)?.nationId ?? '')?.name}` : ''}</span><b>{compact(r.gone * x.share)}</b></li>)}
            {r.on ? <li><span>Resistance there</span><b className="text-th-war">+{r.anger}</b></li> : <li><span>Unrest there</span><b className="text-th-war">+{Math.round(r.anger * 0.6)}</b></li>}
            {r.unrest > 0 && <li><span>Unrest in the whole country</span><b className="text-th-war">+{r.unrest}</b></li>}
            {r.support > 0 && <li><span>Support at home</span><b className="text-th-war">−{r.support}</b></li>}
            <li><span>Our standing</span><b className="text-th-war">−{r.prestige}</b></li>
          </ul></section>
          {fate === 'move' && r.ok && <p className="raise-says">They arrive without a roof: camps are needed for them there within {CAMP.due.usual} turns.</p>}
          {r.buildings.length > 0 && <section><h2>What goes with the town</h2><p className="raise-says">{r.buildings.length === 1 ? r.buildings[0] : `${r.buildings.length} buildings: ${[...new Set(r.buildings)].slice(0, 6).join(', ')}`}</p></section>}
        </div>
        <div className="flex flex-col gap-4"><MindsSum minds={r.minds} />
          {r.minds[0] && <section><h2>Who minds most</h2>{r.minds.slice(0, 3).map((m) => <div key={m.who} className="minds-one"><FlagRow ids={[m.who]} /><div><b>{useWorldStore.getState().nations.get(m.who)?.name}</b><small>{m.parts.slice(0, 3).map((x) => `${x.label} ${x.points > 0 ? '+' : '−'}${Math.abs(x.points).toFixed(0)}`).join(' · ')}</small></div></div>)}</section>}
          <p className="raise-says">They act in waves: words first, then those who mind most, then those who follow them.{r.on ? ` ${pct(1 - OUTRAGE.mend.back)} of the anger goes once the land is given back.` : ''} Paying those who suffered eases it too.</p></div>
      </div>
    </Sheet>
  );
}
