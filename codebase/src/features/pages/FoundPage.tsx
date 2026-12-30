/** A new town on free ground or on ruins (docs/SPEC_DOMINATION.md 14B.5): where, who moves there, how many, and its name. */
import { useMemo, useState } from 'react';
import { RAZE } from '@/config/outrage';
import { compact, money } from '@/lib/format';
import { cityWord } from '@/store/raze';
import { faithName, peopleName } from '@/sim/peoples';
import { playerActor } from '@/store/diplomacyStore';
import { priceOfBuild } from '@/store/buildings';
import { CITY_NAME_LENGTH } from '@/store/ownNames';
import { closePage } from '@/store/pages';
import { topOf } from '@/store/peoples';
import { peopleOf } from '@/store/provinceLife';
import { found, foundOf, freeToSettle, isRazed, namesFor } from '@/store/raze';
import { turnsText } from '@/lib/turnText';
import { order } from '@/store/undo';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { Slider } from '@/ui/kit';
import { MindsSum } from './RazePage';
import { ProvinceSketch } from './ProvinceSketch';
import { Sheet } from './PageHost';

export function FoundPage({ pid, zone }: { pid: number; zone?: number }) {
  const me = playerActor() ?? '', p = useWorldStore.getState().provinces.get(pid), free = useMemo(() => freeToSettle(pid, me), [pid, me]), can = useMemo(() => new Set(free.map((z) => z.id)), [free]);
  const from = useMemo(() => { const at = p?.centroid ?? [0, 0]; return provincesOf(me).filter((q) => q !== pid && peopleOf(q) * RAZE.found.share >= RAZE.found.least).map((q) => { const o = useWorldStore.getState().provinces.get(q)!; return { q, name: o.name, far: Math.hypot(o.centroid[0] - at[0], o.centroid[1] - at[1]) }; }).sort((a, b) => a.far - b.far).slice(0, 6); }, [me, p, pid]);
  const [at, setAt] = useState(zone !== undefined && can.has(zone) ? zone : [...free].sort((a, b) => Number(isRazed(b.id)) - Number(isRazed(a.id)))[0]?.id ?? -1), [src, setSrc] = useState(from[0]?.q ?? -1), [n, setN] = useState(20_000), names = useMemo(() => namesFor(me, at), [me, at]), [name, setName] = useState<string | null>(null), [said, setSaid] = useState('');
  if (!p) return null; const f = foundOf(at, src, n, me), called = name ?? names[0] ?? '', most = Math.max(RAZE.found.least, f.most), price = priceOfBuild(f.code, pid, at), top = src >= 0 ? topOf(src) : null, why = !free.length ? 'There is no free ground here' : src < 0 ? 'No province of ours can spare the people' : !called.trim() ? 'It needs a name' : f.reason;
  const go = () => { const r = order(`Found ${called}`, () => found(at, src, n, called)); setSaid(r.ok ? `${called} is being built. The people come when it stands.` : r.reason ?? 'Not possible'); };
  return (
    <Sheet title="Found a new town" sub={p.name} foot={said ? <><p role="status">{said}</p><button data-plain type="button" className="page-two" onClick={closePage}>Close</button></>
      : <><p role="status" className={why ? 'text-th-war' : ''}>{why ?? `${money((price?.whole ? price.cost : 0) + f.cost)}, stands in ${turnsText(price?.turns ?? 1)}`}</p><button data-plain type="button" className="page-two" onClick={closePage}>Not now</button><button data-plain type="button" className="page-go" data-testid="found-go" disabled={!!why} onClick={go}>Found it</button></>}>
      <div className="deed">
        <div className="deed-fates"><h2>Where</h2><ProvinceSketch pid={pid} zone={at} label={free.length ? (isRazed(at) ? 'On the ruins of the old town' : 'Click the zone it shall stand on') : 'No free zone'} w={340} h={300} picks={{ can, on: at >= 0 ? [at] : [], pick: setAt }} /></div>
        <div className="flex flex-col gap-4">
          <section><h2>Who moves there</h2><div className="deed-from" role="radiogroup" aria-label="Who moves there">{from.map((x) => { const t = topOf(x.q); return <button key={x.q} data-plain data-noorder type="button" role="radio" aria-checked={x.q === src} onClick={() => setSrc(x.q)}><b>{x.name}</b><small>{compact(peopleOf(x.q))} people{t ? `, most ${peopleName(t.c)}` : ''}</small></button>; })}</div></section>
          <section><h2>How many</h2><Slider min={RAZE.found.least} max={most} step={1000} value={Math.min(n, most)} onChange={setN} show={(v) => compact(v)} /><p className="raise-says mt-3">It will be {cityWord(Math.min(n, most))}.{top ? ` They bring their ways along: ${peopleName(top.c)}, ${faithName(top.f)}.` : ''} {src >= 0 ? `${useWorldStore.getState().provinces.get(src)?.name} loses as many.` : ''}</p></section>
        </div>
        <div className="flex flex-col gap-4">
          <section><h2>Its name</h2><div className="deed-names">{names.map((x) => <button key={x} data-plain data-noorder type="button" aria-pressed={x === called} onClick={() => setName(x)}>{x}</button>)}</div><input className="deed-name" aria-label="Its name" maxLength={CITY_NAME_LENGTH} value={called} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></section>
          {f.violation && <><MindsSum minds={f.minds} /><p className="raise-says text-th-war">This land was taken from another country. To settle our own people on it breaks the laws of war.</p></>}
        </div>
      </div>
    </Sheet>
  );
}
