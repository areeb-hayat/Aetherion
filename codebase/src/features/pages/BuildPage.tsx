/** Before anything is built (docs/SPEC_DOMINATION.md 9.4): what it gives, what it takes, what is lost and what the province looks like then. It is begun only by the button. */
import { useState } from 'react';
import { DUTIES, MONUMENT, type MonumentGift } from '@/config/buildingWork';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { BASE_CODE, DEV_BY_CODE } from '@/config/developments';
import { INSTALLATION_LABEL, INSTALLATIONS, type InstallationKind } from '@/config/installations';
import { ORE_OF_CODE, onlyOf } from '@/config/ores';
import { WONDER_FORM_IDS, WONDER_FORMS, type WonderForm } from '@/config/ourWonder';
import { resourceById } from '@/config/resources';
import { signOfBase, signOfBuilding } from '@/config/signs';
import { STOCK_IDS, type Bag, type StockId } from '@/config/stockpiles';
import { Shot, shot, shotOfBase, shotOfBuilding } from '@/features/living/Shot';
import { lookOf } from '@/features/living/world/stands';
import { amountGoods } from '@/lib/amount';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { effectLines, stockToBuild } from '@/sim/developments';
import { baseChoices } from '@/features/district/BasesBlock';
import { lostUnder } from '@/store/askOrder';
import { build, freeZone, nameMonument, priceOfBuild, startBlock, townRoom, zoneChoices } from '@/store/buildings';
import { worksFor } from '@/store/deposits';
import { BUILDING_BY_NAME } from '@/config/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { earningsOf, type Earning } from '@/store/earnings';
import { gwText } from '@/store/grid';
import { closePage } from '@/store/pages';
import { stockOf } from '@/store/stockpiles';
import { order } from '@/store/undo';
import { basePrice, useUnitStore } from '@/store/unitStore';
import { afterSays } from '@/store/works';
import { zoneById, zonesOf } from '@/sim/zones';
import { useWorldStore } from '@/store/worldStore';
import { Painted } from '@/ui/icons/Painted';
import { BagChips } from '@/features/hud/BagChips';
import { ProvinceSketch } from './ProvinceSketch';
import { Sheet } from './PageHost';

const BAD = new Set(['Pollution', 'Unrest here']), YEARLY = new Set(['Research']);
const num = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v * 100) / 100));
const good = (l: Earning) => (BAD.has(l.label.split(',')[0]) ? l.value < 0 : l.value > 0);
const amount = (l: Earning) => { const s = l.value > 0 ? '+' : '-', v = Math.abs(l.value); return l.label.startsWith('Power it') ? `${v < 0.05 ? 'under 0.1' : s + gwText(v)}` : l.kind === 'money' ? `${s}${money(v)}` : l.res ? `${s}${amountGoods(l.res, v)}` : `${s}${num(v)}${YEARLY.has(l.label) ? ' a year' : l.unit === 'points a year' ? ' a year' : ''}`; };

export function BuildPage({ pid, code, base, zone, after }: { pid: number; code?: string; base?: InstallationKind; zone?: number; after?: (r: { ok: boolean; reason?: string }) => void }) {
  const me = playerActor() ?? '', p = useWorldStore((s) => s.provinces.get(pid)), [msg, setMsg] = useState(''), [form, setForm] = useState<WonderForm>('monument'), [gift, setGift] = useState<MonumentGift>('support'), [called, setCalled] = useState('');
  const def = code ? BUILDING_BY_CODE.get(code) : undefined, name = def?.name ?? INSTALLATION_LABEL[base!], [at, setAt] = useState(zone ?? (def && !def.atSea ? freeZone(def.name, pid, true).zone?.id : base ? baseChoices(base, pid).find((c) => !c.reason)?.zone.id : undefined));
  if (!p || (!def && !base)) return null;
  const price = code ? priceOfBuild(code, pid) : basePrice(base!, pid), e = code ? earningsOf(code, pid, at) : null, bag: Bag = code ? stockToBuild(code) : price?.whole ?? {}, goods = Object.fromEntries(STOCK_IDS.map((k) => [k, stockOf(me, k)])) as Bag;
  const gives = e?.lines.filter((l) => l.label !== 'Upkeep' && good(l)) ?? [], takes = e?.lines.filter((l) => !good(l)) ?? [], duties = code ? DUTIES[code] ?? [] : [], ore = code && ORE_OF_CODE.has(code) ? onlyOf(ORE_OF_CODE.get(code)!) : '', same = (a = '', b = '') => a.replace(/\.$/, '') === b.replace(/\.$/, '');
  const monument = code === MONUMENT.code, lost = at === undefined ? null : lostUnder(name, pid, at), works = lost && BUILDING_BY_NAME.get(worksFor(lost.res)!), lostGives = lost && works ? earningsOf(works.code, pid, lost.zone) : null;
  const choices = code ? zoneChoices(code, pid) : baseChoices(base!, pid), free = choices.filter((c) => !c.reason), why = (at !== undefined ? choices.find((c) => c.zone.id === at)?.reason : null) ?? (code ? startBlock(code, pid, me) : null), z = at === undefined ? undefined : zoneById(at), room = at === undefined ? null : townRoom(pid, at);
  const sign = code ? signOfBuilding(code) : signOfBase(base!), faith = monument ? lookOf(me, p.centroid).faith : 0, shape = WONDER_FORMS[form].shape(faith), noun = (n: string) => `Zone ${zonesOf(pid).findIndex((x) => x.id === z?.id) + 1}${n ? `, ${n}` : ''}`;
  const go = () => {
    const r = order(`Build ${name.toLowerCase()} (${p.name})`, () => { const x = code ? build(code, pid, undefined, at) : useUnitStore.getState().buildBase(pid, base!, at); if (x.ok && monument && 'id' in x && x.id) nameMonument(String(x.id), { form, gift, name: called.trim() || `${p.name} ${shape.noun}` }); return x; });
    if (!r.ok) return setMsg(r.reason ?? 'Not possible'); closePage(); after?.(r);
  };
  return (
    <Sheet title={name} sub={`${p.name}${z ? `, ${z.g.includes('urban') ? `in the town${room !== null ? ` (${room} ${room === 1 ? 'place' : 'places'} left)` : ''}` : noun(z.t.toLowerCase().replace(/_/g, ' '))}` : ''}`}
      foot={<><p role="status" className={msg || why ? 'text-th-war' : ''}>{msg || why || (price ? afterSays(price) : '')}</p><span className="flex gap-4"><button data-plain type="button" className="page-two" onClick={closePage}>Not now</button><button data-plain type="button" className="page-go" data-testid="build-yes" disabled={!!why} onClick={go}>Build it</button></span></>}>
      <div className="raise">
        <section className="raise-left">
          <Shot src={monument ? shot(`lm-${shape.piece}`) : code ? shotOfBuilding(code) : shotOfBase(base!)} className="raise-shot" />
          <p className="raise-says">{monument ? shape.says : def?.says ?? { ACADEMY: 'Brigades are raised here and stand on its ground.', AIR_BASE: 'Squadrons and batteries are raised here and stand on it.', NAVAL_YARD: 'Ships are launched, mended and supplied here.' }[base!]}</p>
          {monument && <div className="raise-own">
            <label>Its name<input value={called} maxLength={32} placeholder={`${p.name} ${shape.noun}`} onChange={(x) => setCalled(x.target.value)} /></label>
            <div role="radiogroup" aria-label="Its shape">{WONDER_FORM_IDS.map((f) => <button key={f} data-plain type="button" role="radio" aria-checked={form === f} className="meet-chip" onClick={() => setForm(f)}>{WONDER_FORMS[f].label.replace(/^An? /, '').replace(/^./, (c) => c.toUpperCase())}</button>)}</div>
          </div>}
        </section>
        <section className="raise-mid">
          <h2>What it gives</h2>
          <ul className="raise-list">
            {monument && <li><div role="radiogroup" aria-label="What it stands for" className="raise-gifts">{(Object.keys(MONUMENT.gifts) as MonumentGift[]).map((g) => <button key={g} data-plain type="button" role="radio" aria-checked={gift === g} onClick={() => setGift(g)}><b>{MONUMENT.gifts[g].label}</b><small>{MONUMENT.gifts[g].says}. {Math.round(MONUMENT.gifts[g].most / MONUMENT.gifts[g].by)} times as much after {MONUMENT.years} years</small></button>)}</div></li>}
            {duties.map((d) => <li key={d.key} className="is-duty">{d.says}</li>)}
            {ore && !same(ore, def?.says) && <li className="is-duty">{ore}</li>}
            {gives.map((l) => <li key={l.label}><span>{l.label}</span><b className="text-th-good">{amount(l)}</b></li>)}
            {base && <li className="is-duty">Room for {base === 'ACADEMY' ? '3 brigades on its ground, one more with each level' : base === 'AIR_BASE' ? '3 squadrons and 3 batteries' : `${INSTALLATIONS.berths} ships`}</li>}
            {base && effectLines(BASE_CODE[base], p.data.population).map((x) => <li key={x}>{x}</li>)}
          </ul>
          <h2>What it takes</h2>
          <ul className="raise-list">
            {price && <li><span>{turnsText(price.turns)}, {money(price.money)} a turn</span><b>{money(price.cost)}</b></li>}
            {Object.values(bag).some((v) => v) && <li><span>Goods, spread over the turns</span><BagChips bag={bag} have={goods} /></li>}
            {takes.map((l) => <li key={l.label}><span>{l.label}{l.kind === 'effect' ? '' : ' a turn'}</span><b className="text-th-war">{amount(l)}</b></li>)}
            {!!code && DEV_BY_CODE.get(code)?.note && <li className="raise-note">{DEV_BY_CODE.get(code)!.note}</li>}
          </ul>
          {lost && lostGives && works && <div className="raise-lost"><Painted name={signOfBuilding(works.code)!} size={32} /><p><b>{resourceById.get(lost.res)!.name} lies here.</b> {works.name.replace(/^./, (c) => c.toUpperCase())} on it would give {[...lostGives.stock.filter((s) => s.from !== 'saved').map((s) => amountGoods(s.id as StockId, s.perTurn)), lostGives.net > 0 ? money(lostGives.net) : ''].filter(Boolean).join(' and ') || 'little'} a turn. That is lost while this stands.</p></div>}
        </section>
        <section className="raise-right">
          <ProvinceSketch pid={pid} zone={at} label="Now" />
          <ProvinceSketch pid={pid} zone={at} add={sign} label="With it" />
          {free.length > 1 && <button data-plain type="button" className="page-two" onClick={() => { const i = free.findIndex((c) => c.zone.id === at); setAt(free[(i + 1) % free.length].zone.id); setMsg(''); }}>Another zone ({free.length})</button>}
        </section>
      </div>
    </Sheet>
  );
}
