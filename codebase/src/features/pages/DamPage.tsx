/** Before a dam is begun (docs/SPEC_DOMINATION.md 8.5): the lake on the map, what it gives and what goes under, and new homes for everybody who lives there. */
import { useMemo, useState } from 'react';
import { DAM, type HomeKind } from '@/config/dams';
import { resourceById } from '@/config/resources';
import { STOCK_IDS, type Bag } from '@/config/stockpiles';
import { zoneProvince } from '@/config/zones';
import { BagChips } from '@/features/hud/BagChips';
import { Shot, shotOfBuilding } from '@/features/living/Shot';
import { compact, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { damAtWall, damPlaces } from '@/sim/dams';
import { zoneById } from '@/sim/zones';
import { build, freeZone, priceOfBuild, startBlock, zoneChoices } from '@/store/buildings';
import { damName, drowned, fillTurns, freePlaces, homeChoices, homesCost, homesNeeded, homeWord, settleHomes } from '@/store/dams';
import { playerActor } from '@/store/diplomacyStore';
import { closePage, openPage } from '@/store/pages';
import { stockOf } from '@/store/stockpiles';
import { order } from '@/store/undo';
import { controllerOf } from '@/store/unitStore';
import { afterSays, priceEach } from '@/store/works';
import { useWorldStore } from '@/store/worldStore';
import { ProvinceSketch } from './ProvinceSketch';
import { Sheet } from './PageHost';

const low = (s: string) => s.toLowerCase();
/** "cotton (3)" for what is there more than once. */
const counted = (l: string[]) => [...new Set(l)].map((x) => { const n = l.filter((y) => y === x).length; return n > 1 ? `${x} (${n})` : x; });
export function DamPage({ pid, zone, after }: { pid: number; zone?: number; after?: (r: { ok: boolean; reason?: string }) => void }) {
  const me = playerActor() ?? '', p = useWorldStore((s) => s.provinces.get(pid)), wall = zone ?? freeZone('Dam', pid, true).zone?.id ?? damPlaces().find((d) => zoneProvince(d.wall) === pid)?.wall, place = wall === undefined ? undefined : damAtWall(wall);
  const facts = useMemo(() => { if (!place) return null; const under = drowned(place), choices = homeChoices(place, me), need = homesNeeded(under.people, choices.length); return { under, choices, need, near: [...new Set([...place.basin.map(zoneProvince), ...choices.slice(0, 12).map((z) => z.p).filter((q) => place.basin.some((b) => zoneProvince(b) === q) || q === pid)])] }; }, [place, me, pid]);
  const [homes, setHomes] = useState<number[]>([]), [kind, setKind] = useState<HomeKind>('good'), [msg, setMsg] = useState('');
  if (!p || !place || !facts) return <Sheet title="Dam" sub={p?.name}><p>No dam can stand in {p?.name ?? 'this province'}. It needs a river between high ground, and a valley above it to fill.</p></Sheet>;
  const { under, choices, need, near } = facts, base = priceOfBuild(DAM.code, pid, place.wall), more = homesCost(under.people, kind), price = base && priceEach(base.cost + more, base.whole, base.turns * 7), goods = Object.fromEntries(STOCK_IDS.map((k) => [k, stockOf(me, k)])) as Bag;
  const why = zoneChoices(DAM.code, pid).find((c) => c.zone.id === place.wall)?.reason ?? startBlock(DAM.code, pid, me), left = need - homes.length, each = need ? under.people / need : 0, names = counted(under.lost.map((r) => low(resourceById.get(r)?.name ?? r))), kept = under.kept.map((r) => low(resourceById.get(r)?.name ?? r));
  const pick = (z: number) => { setMsg(''); setHomes((l) => (l.includes(z) ? l.filter((x) => x !== z) : [...l, z].slice(-need))); };
  const go = () => { settleHomes(place.wall, homes, kind); const r = order(`Build the ${damName(place)}`, () => build(DAM.code, pid, undefined, place.wall)); if (!r.ok) return setMsg(r.reason ?? 'Not possible'); closePage(); after?.(r); };
  const others = freePlaces(me).filter((d) => d.id !== place.id).sort((a, b) => b.gw - a.gw), next = () => { const all = freePlaces(me).sort((a, b) => b.gw - a.gw), i = all.findIndex((d) => d.id === place.id), d = all[(i + 1) % all.length]; openPage({ kind: 'build', code: DAM.code, pid: zoneProvince(d.wall), zone: d.wall, after }); };
  return (
    <Sheet title={damName(place)} sub={`${p.name}${place.river ? `, on the ${place.river}` : ''}. ${place.basin.length === 1 ? 'One zone goes' : `${place.basin.length} zones go`} under water`}
      foot={<><p role="status" className={msg || why ? 'text-th-war' : ''}>{msg || why || (left > 0 ? `Pick ${left === need ? '' : 'another '}${left} ${left === 1 ? 'zone' : 'zones'} on the map for the people of the valley.` : price ? afterSays(price) : '')}</p><span className="flex gap-4"><button data-plain type="button" className="page-two" onClick={closePage}>Not now</button><button data-plain type="button" className="page-go" data-testid="build-yes" disabled={!!why || left > 0} onClick={go}>Build it</button></span></>}>
      <div className="raise">
        <section className="raise-left">
          <Shot src={shotOfBuilding(DAM.code)} className="raise-shot" />
          <p className="raise-says">The wall closes the valley. When it stands and everybody has left, the lake rises zone by zone and is full {turnsText(fillTurns(place))} later.</p>
          {under.people >= 500 && <div className="raise-own"><b>New homes for {compact(under.people)} people</b><div role="radiogroup" aria-label="What kind of homes" className="raise-gifts">{(Object.keys(DAM.homes) as HomeKind[]).map((k) => <button key={k} data-plain type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}><b>{DAM.homes[k].label}, {money(homesCost(under.people, k))}</b><small>{DAM.homes[k].says}</small></button>)}</div></div>}
        </section>
        <section className="raise-mid">
          <h2>What it gives</h2>
          <ul className="raise-list">
            <li><span>Power, when the lake is full</span><b className="text-th-good">+{place.gw} GW</b></li><li className="is-duty">It burns nothing: no Energy, no oil, no uranium</li><li className="is-duty">Far fewer floods in {p.name}, and boats can fish on the lake</li>
            {kept.length > 0 && <li className="is-duty">The {kept.join(' and ')} under it can still be reached by an offshore rig</li>}
            {Object.keys(under.back).length > 0 && <li><span>Taken down and used again</span><BagChips bag={under.back} have={under.back} /></li>}
          </ul>
          <h2>What it takes</h2>
          <ul className="raise-list">
            {price && <li><span>{turnsText(price.turns)}, {money(price.money)} a turn</span><b>{money(price.cost)}</b></li>}
            {base && <li><span>Goods, spread over the turns</span><BagChips bag={base.whole} have={goods} /></li>}
            <li><span>People who must leave the valley</span><b className="text-th-war">{compact(under.people)}</b></li>
            {under.buildings.length > 0 && <li><span>Lost under water</span><b className="text-th-war">{counted(under.buildings.map(low)).join(', ')}</b></li>}
            {names.length > 0 && <li><span>Ground that can no longer be worked</span><b className="text-th-war">{names.join(', ')}</b></li>}
            {under.units.length > 0 && <li><span>Must move out before the water rises</span><b className="text-th-war">{under.units.join(', ')}</b></li>}
            <li className="raise-note">If it is ever broken, the flood runs down the {place.river || 'river'} over the zones below.</li>
          </ul>
        </section>
        <section className="raise-right">
          <ProvinceSketch pid={pid} also={near} zone={place.wall} add="p_dam" wet={new Set(place.basin)} picks={need ? { can: new Set(choices.map((z) => z.id)), on: homes, pick } : undefined} label={need ? `With the lake. Pick ${need} ${need === 1 ? 'zone' : 'zones'} for new homes` : 'With the lake'} w={300} h={290} />
          {homes.length > 0 && <p className="raise-says">{homes.map((z) => homeWord(zoneById(z)!, each)).join(', ').replace(/^./, (c) => c.toUpperCase())}, about {compact(each)} people {homes.length > 1 ? 'each' : ''}.</p>}
          {others.length > 0 && controllerOf(pid) === me && <button data-plain type="button" className="page-two" onClick={next}>Another place ({others.length + 1})</button>}
        </section>
      </div>
    </Sheet>
  );
}
