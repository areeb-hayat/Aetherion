/** Who makes the most of what (docs/SPEC_DOMINATION.md 8.6): for every resource our works, our step, our place in the world, and the ten who make the most. The first may squeeze the market. */
import { useState } from 'react';
import { GROWS, ORES, RANK, STEPS, stepOf, stepSays } from '@/config/ores';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { oresOf } from '@/sim/oreChannel';
import { stockFed } from '@/sim/stockpiles';
import { nameOf, FlagOf } from '@/features/winning/Winning';
import { showNation } from '@/store/askOrder';
import { useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { maySqueeze, oreName, ranking, squeeze, squeezed, useSqueeze } from '@/store/producers';
import { useSimStore } from '@/store/simStore';
import { RawIcon } from '@/features/paper/RawIcon';

const TH = ['1st', '2nd', '3rd'], place = (n: number) => (n > 0 ? TH[n - 1] ?? `${n}th` : 'None'), pct = (x: number) => `${x >= 0.1 ? Math.round(x * 100) : (x * 100).toFixed(1)}%`;
export function Producers() {
  useSimStore((s) => Math.floor(s.gameHours / 168)); useBuildingStore((s) => s.sites); useSqueeze();
  const me = playerActor() ?? '', world = ranking(), works = oresOf(me);
  const list = Object.keys(ORES).map((res) => { const l = world.get(res) ?? [], i = l.findIndex((x) => x.nation === me); return { res, l, at: i + 1, mine: l[i], n: works[res] ?? 0 }; }).filter((x) => x.mine || x.n).sort((a, b) => b.n - a.n || a.at - b.at);
  const [open, setOpen] = useState<string | null>(null), at = list.find((x) => x.res === open) ?? list[0]; if (!at) return <p className="text-th-row text-th-muted">Nothing raw lies under our land.</p>;
  const step = stepOf(at.n), next = STEPS[step], good = stockFed(at.res) as StockId | undefined, holder = good ? squeezed(good) : null;
  return (
    <div data-testid="producers" className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="grid max-h-[26rem] grid-cols-2 content-start gap-2 overflow-y-auto pr-1">
        {list.map((x) => { const s = stepOf(x.n), to = STEPS[s]; return (
          <button key={x.res} data-noorder data-plain data-res={x.res} aria-pressed={at.res === x.res} onClick={() => setOpen(x.res)} className={`flex items-center gap-2 border-th border-th-line p-2 text-left ${at.res === x.res ? 'bg-th-accent-soft' : 'bg-th-panel hover:bg-th-header'}`}>
            <RawIcon res={x.res} size={28} />
            <span className="min-w-0 flex-1"><b className="block truncate text-th-row">{oreName(x.res)}</b>
              <span className="flex gap-0.5" aria-hidden>{Array.from({ length: 10 }, (_, i) => <i key={i} className={`h-2 flex-1 border border-th-line ${i < x.n ? 'bg-th-good' : ''} ${STEPS.some((k) => k.at === i + 1) ? 'mr-1' : ''}`} />)}</span>
              <small className="block text-th-label text-th-muted">{Math.round(x.n)} works{to ? `, ${Math.max(1, Math.ceil(to.at - x.n))} more to the next step` : ''}</small></span>
            <b className={`text-th-label ${x.at >= 1 && x.at <= 3 ? 'text-th-good' : 'text-th-muted'}`}>{place(x.at)}</b>
          </button>); })}
      </div>
      <div className="min-w-0 border-th border-th-line bg-th-panel p-3">
        <p className="flex items-center gap-2 text-th-title font-semibold"><RawIcon res={at.res} size={32} />{oreName(at.res)}{step > 0 && <span className="border border-th-line bg-th-accent-soft px-1 text-th-label">{STEPS[step - 1].name}</span>}</p>
        {GROWS[at.res] && <ul className="my-2 space-y-1 text-th-row">{STEPS.map((s, i) => <li key={s.at} className={i < step ? 'text-th-good' : i === step ? '' : 'text-th-muted'}><b>{s.at} works, {s.name.toLowerCase()}:</b> {stepSays(at.res, i + 1)}</li>)}</ul>}
        {next && <p className="text-th-label text-th-muted">{Math.max(1, Math.ceil(next.at - at.n))} more works to be called {next.name.toLowerCase()}.</p>}
        <p className="mt-3 border-t border-th-hair pt-2 text-th-row font-semibold">Who makes the most in the world</p>
        {at.l.slice(0, 10).map((x, i) => (
          <button key={x.nation} data-noorder data-plain onClick={() => x.nation !== me && showNation(x.nation)} className={`flex w-full items-center gap-2 border-b border-th-hair py-1 text-left text-th-row ${x.nation === me ? 'bg-th-accent-soft font-semibold' : ''}`}>
            <span className="w-6 text-th-muted">{i + 1}</span><FlagOf n={x.nation} /><span className="min-w-0 flex-1 truncate">{x.nation === me ? 'We' : nameOf(x.nation)}</span>
            <span className="relative h-2 w-20 border border-th-line"><i className="absolute inset-y-0 left-0 bg-th-accent" style={{ width: `${Math.min(100, (x.share / at.l[0].share) * 100)}%` }} /></span><b className="w-12 text-right tabular-nums">{pct(x.share)}</b>
          </button>))}
        {at.at > 10 && at.mine && <p className="py-1 text-th-row font-semibold">We are {place(at.at)}, with {pct(at.mine.share)}</p>}
        <p className="mt-2 text-th-label text-th-muted">The first three sell {RANK.price.map((p) => `${Math.round(p * 100)}%`).join(', ')} dearer and gain Influence every turn.</p>
        {good && holder && holder !== me && <p className="mt-2 text-th-row text-th-war">{nameOf(holder)} holds back its {STOCKS[good].label.toLowerCase()}: the price is {Math.round(RANK.squeeze.price * 100)}% higher.</p>}
        {good && (holder === me || (!holder && maySqueeze(me, good))) && <div className="mt-2"><button data-testid="squeeze" onClick={() => squeeze(me, good, holder !== me)} className="border-th border-th-line bg-th-panel px-3 py-1 text-th-row font-semibold hover:bg-th-header">{holder === me ? 'Sell freely again' : `Hold back our ${STOCKS[good].label.toLowerCase()}`}</button>
          <p className="mt-1 text-th-label text-th-muted">{holder === me ? 'Whoever has to buy it likes us less every turn.' : `The price of ${STOCKS[good].label.toLowerCase()} rises ${Math.round(RANK.squeeze.price * 100)}% for everybody. We can sell only half of what we hold, and whoever has to buy it likes us less every turn.`}</p></div>}
      </div>
    </div>
  );
}
