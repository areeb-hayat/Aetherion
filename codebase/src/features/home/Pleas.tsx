/** What places ask of us (docs/SPEC_DOMINATION.md 14.1): each with its reason, our three answers, and, once promised, how far it has come. */
import { useState } from 'react';
import { HOME } from '@/config/home';
import { LACKS, NOES, type NoId } from '@/config/placeNeeds';
import { compact, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { showPlace } from '@/store/askOrder';
import { priceOfBuild, useBuildingStore } from '@/store/buildings';
import { useHome } from '@/store/home';
import { beginPlea, noHolds, pleaBlocked, pleaViews, promisePlea, refusePlea, type PleaView } from '@/store/placeNeeds';
import { usePleas } from '@/store/pleaState';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { order } from '@/store/undo';
import { Button } from '@/ui/kit';
import { Painted } from '@/ui/icons/Painted';
import { Shot, shotOfBuilding } from '@/features/living/Shot';
import './pleas.css';

type Did = { ok: boolean; reason?: string; says?: string };
function Plea({ p }: { p: PleaView }) {
  const [msg, setMsg] = useState<string | null>(null), [no, setNo] = useState(false), blocked = pleaBlocked(), L = LACKS[p.lack], src = shotOfBuilding(p.less || L.codes.length ? p.code : '');
  const does = (label: string, f: () => Did) => { let r: Did = { ok: false }; order(label, () => { r = f(); return r; }); setMsg(r.ok ? r.says ?? null : r.reason ?? null); };
  const cost = L.codes.length ? priceOfBuild(p.code, p.pid)?.cost : undefined;
  return (
    <article data-testid="plea" className={`plea ${p.promised ? 'given' : ''}`}>
      {src ? <Shot src={src} className="shot" /> : <span className="shot"><Painted name={L.icon} size={48} /></span>}
      <div className="body">
        <h3>{p.promised ? `${p.place}: ${p.short.toLowerCase()}` : `${p.says}.`}</h3>
        {p.promised
          ? <p className={p.turnsLeft <= 6 && !p.started ? 'late' : ''}><b>We gave our word.</b> {p.ready !== null ? `Being built, ready in ${turnsText(p.ready)}.` : p.started ? 'It stands.' : 'Nothing has been begun.'} It is due in {turnsText(p.turnsLeft)}.</p>
          : <p>{p.why} <span className="who">{p.who} {p.who === 'Business' ? 'stands' : 'stand'} behind it. They wait {turnsText(p.turnsLeft)}.</span></p>}
        <div className="acts">
          {!p.promised && !no && <>
            <Button kind="primary" disabled={!!blocked} title={blocked ?? `It must stand within ${turnsText(p.term)}. Keep it, and ${p.place} stands by us for years. Break it, and the places around it hear of it too.`} onClick={() => does(`Promise ${p.place}: ${p.short.toLowerCase()}`, () => promisePlea(p.id))}>Promise it</Button>
            {p.instead && <Button disabled={!!blocked} title={blocked ?? 'It helps a little too, and is worth a little less to them.'} onClick={() => does(`Promise ${p.place}: ${p.instead!.label.toLowerCase()}`, () => promisePlea(p.id, true))}>Offer {p.instead.label.toLowerCase()}</Button>}
            <Button data-noorder onClick={() => setNo(true)}>Say no</Button>
          </>}
          {p.promised && !p.started && <Button kind="primary" onClick={() => does(`${p.short} in ${p.place}`, () => beginPlea(p.id))}>{L.codes.length ? `Build it${cost ? `, ${money(cost)}` : ''}` : p.lack === 'road' ? 'Lay the road' : p.lack === 'repair' ? 'Repair it' : 'Grant it'}</Button>}
          <Button data-noorder onClick={() => showPlace(p.pid)}>Show me</Button>
        </div>
        {no && <div className="noes" data-testid="plea-no">
          <p>What do we tell {compact(p.people)} people?</p>
          {(Object.keys(NOES) as NoId[]).map((k) => { const holds = noHolds(p.id, k); return <button key={k} type="button" data-plain onClick={() => does(`No to ${p.place}`, () => refusePlea(p.id, k))}><b>{NOES[k].label}</b><span className={holds ? '' : 'bad'}>{holds ? NOES[k].yes : NOES[k].no}</span></button>; })}
          <button type="button" data-plain data-noorder onClick={() => setNo(false)}><b>Think about it</b></button>
        </div>}
        {msg && <p className="msg">{msg}</p>}
      </div>
    </article>
  );
}
/** Nothing when nobody asks, unless `always`. */
export function Pleas({ always }: { always?: boolean }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); usePleas(); useBuildingStore((s) => s.sites); useHome((s) => s.wishes);
  const list = pleaViews(), given = list.filter((p) => p.promised).length + useHome.getState().wishes.filter((w) => w.promised).length, on = useUIStore((s) => s.activeOverlay === 'lacks');
  if (!list.length && !always) return null;
  return (
    <section className="pleas" data-testid="pleas">
      <header><h2>What places ask for</h2><span>{given} of {HOME.promises} promises given</span><button type="button" data-plain data-noorder className="view" aria-pressed={on} onClick={() => useUIStore.getState().setOverlay(on ? 'sovereignty' : 'lacks')}>What places lack, on the map</button></header>
      {list.map((p) => <Plea key={p.id} p={p} />)}
      {!list.length && <p className="none">No place asks for anything now.</p>}
    </section>
  );
}
