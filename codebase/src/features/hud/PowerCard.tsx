/** The sheet of Power (docs/SPEC_CLEAR_PLAY.md 4): where it comes from, who needs it, what goes without first when it is short, and what can be done about it. */
import { amountOf } from '@/lib/amount';
import { FIRE_CODE, FIRE_NAME, POWER_GROUPS, type PowerGroup } from '@/config/grid';
import { money } from '@/lib/format';
import { mapControl } from '@/map/mapControl';
import { gridOf } from '@/sim/powerChannel';
import { playerActor } from '@/store/diplomacyStore';
import { fireSooner, gridNext, gwText, pairText, setCut, useGrid } from '@/store/grid';
import { sellersOfPower, stationWays, type StationWay } from '@/store/gridWays';
import { openTable } from '@/store/meeting';
import { endLine, lineTurns, powerLines } from '@/store/powerLines';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { afterSays, priceSays } from '@/store/works';
import { build, priceOfBuild } from '@/store/buildings';
import { useWorldStore } from '@/store/worldStore';
import { useDeals } from '@/store/dealState';
import { pricePower } from '@/store/dealDesk';
import { Choice } from '@/features/trade/common';
import { shotOfBuilding, Shot } from '@/features/living/Shot';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { CardFrame } from './CardFrame';
import { BarRow } from './SubjectCard';

const ICON: Record<PowerGroup, PaintedName> = { towns: 'people', civil: 'build', arms: 'forces' }, LABEL: Record<PowerGroup, string> = { towns: 'The towns', civil: 'Works and mines', arms: 'Arms works, bases, radar' };
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id, place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const Head = ({ children }: { children: string }) => <h3 className="mb-1 mt-4 border-t border-th-hair pt-3 text-th-row font-semibold">{children}</h3>;

/** Asks before it is begun, like every building. */
function begin(w: StationWay): void {
  const at = useWorldStore.getState().provinces.get(w.pid)?.centroid, p = priceOfBuild(w.code, w.pid); if (at) mapControl.focus(at[0], at[1]);
  useUIStore.getState().setConfirm({ title: `${w.name} in ${place(w.pid)}`, detail: `${p ? `${priceSays(p)} ${afterSays(p)}` : money(w.cost)} Then ${gwText(w.gw)} GW more.`, code: w.code, go: () => { build(w.code, w.pid); } });
}

export function PowerCard({ onClose }: { onClose: () => void }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useDeals((s) => s.power);
  const me = playerActor() ?? '', cut = useGrid((s) => s.cut), g = gridOf(me), next = gridNext(me), [need, can] = pairText(g.asked, g.can), [n1, n2] = pairText(next.asked, next.can);
  const top = Math.max(g.from.clean, g.from.atom, g.need.towns, 0.1), short = g.can < g.asked * 0.9999, soon = next.can < next.asked * 0.9999, lines = powerLines().filter((l) => l.buyer === me || l.seller === me), sellers = sellersOfPower(me).filter((x) => !lines.some((l) => l.seller === x.nation));
  const from: [string, PaintedName, number][] = [['Rivers, wind and sun', 'p_dam', g.from.clean], ['The atom', 'URANIUM', g.from.atom], ['From abroad', 'trade', g.bought]], order = useGrid((s) => s.order).filter((f) => g.fires[f].cap > 0.005);
  return (
    <CardFrame title="Power" icon={<Painted name="volt" size={32} />} onClose={onClose}>
      <p className="text-th-row"><b className={`text-th-title ${short ? 'text-th-war' : ''}`}>{need} of {can} GW</b> used</p>
      <p data-testid="power-next" className={`mb-2 text-th-label ${soon ? 'font-semibold text-th-war' : 'text-th-muted'}`}>Next turn we need {n1} GW and make {n2}.</p>
      {from.filter(([, , v]) => v >= 0.005).map(([label, icon, v]) => <BarRow key={label} icon={icon} label={label} value={v} of={top} text={gwText(v)} tone="good" />)}
      {order.length > 0 && <div data-testid="fires" className="mt-1 border-t border-th-hair pt-2">
        {order.length > 1 && <p className="mb-1 text-th-label text-th-muted">What burns something: the first runs first, the last rests first.</p>}
        {order.map((f, i) => { const x = g.fires[f], at = x.id === 'OIL' ? g.oil : g.energy, shot = FIRE_CODE[f]; return (
          <div key={f} data-fire={f} className="flex items-center gap-3 border-b border-th-hair py-2 last:border-b-0">
            <Shot src={shotOfBuilding(shot ?? 'PWR-01')} className="h-10 w-14 shrink-0 object-cover" />
            <span className="min-w-0 flex-1 text-th-row"><b className="block">{FIRE_NAME[f]}</b><small className="block text-th-label text-th-muted">{gwText(Math.min(x.used, x.cap * at))} of {gwText(x.cap)} GW run. They burn <b className="text-th-ink">{amountOf(x.id, x.used * x.per)}</b> of {x.id === 'OIL' ? 'oil' : 'Energy'}{x.used < x.cap - 0.01 ? `, ${amountOf(x.id, x.cap * x.per)} at full work` : ''}</small>{at < 0.985 && <small className="block font-semibold text-th-war">Short of {x.id === 'OIL' ? 'oil' : 'Energy'}: {Math.round(at * 100)}% of full work</small>}</span>
            {i > 0 && <button data-noorder title="Run these sooner" aria-label={`Run ${FIRE_NAME[f].toLowerCase()} sooner`} onClick={() => fireSooner(f)} className="h-9 w-9 shrink-0 border border-th-line bg-th-panel text-th-row font-semibold hover:bg-th-header">↑</button>}
          </div>); })}
      </div>}
      {g.sold > 0 && <BarRow icon="money" label="Sold abroad" value={g.sold} of={top} text={`−${gwText(g.sold)}`} tone="muted" />}
      {g.still > 0.01 && <p className="border-l-4 border-th-war pl-3 text-th-row">{gwText(g.still)} GW stand still: no fuel for them.</p>}
      <Head>Who needs it</Head>
      {POWER_GROUPS.map((k) => <BarRow key={k} icon={ICON[k]} label={g.fed[k] < 0.985 ? `${LABEL[k]}: ${Math.round(g.fed[k] * 100)}% of what they need` : LABEL[k]} value={g.need[k]} of={top} text={gwText(g.need[k])} tone={g.fed[k] < 0.985 ? 'war' : 'muted'} />)}
      <Head>When it is short, who goes without first?</Head>
      <Choice label="Who goes without first" value={cut} onChange={(v) => setCut(v)} options={[{ v: 'towns' as const, text: 'Towns' }, { v: 'civil' as const, text: 'Works' }, { v: 'arms' as const, text: 'Arms works' }]} />
      <p className="mt-1 text-th-label text-th-muted">{cut === 'towns' ? 'Dark towns grow angry and earn less.' : cut === 'civil' ? 'Works and mines slow down, and earn less.' : 'Arms works slow down; radar and shields go blind.'}</p>
      {lines.length > 0 && <Head>Over the border</Head>}
      {lines.map((l) => <div key={l.id} className="flex min-h-11 items-center justify-between gap-2 border-b border-th-hair text-th-row"><span className="min-w-0">{gwText(l.gw)} GW {l.buyer === me ? `from ${nameOf(l.seller)}` : `to ${nameOf(l.buyer)}`}<small className="block text-th-micro text-th-muted">{money(l.pay)} a turn, {lineTurns(l)} turns more</small></span><button className="border-th border-th-line px-3 text-th-label" title="They will think less of us" onClick={() => endLine(l.id)}>End it</button></div>)}
      <Head>Make more</Head>
      {stationWays(me).map((w) => (
        <button key={w.code} data-noorder data-plain data-testid={`station-${w.code}`} onClick={() => begin(w)} className="flex w-full items-center gap-3 border-b border-th-hair py-2 text-left text-th-row hover:bg-th-header hover:text-th-ink">
          <Shot src={shotOfBuilding(w.code)} className="h-12 w-16 shrink-0 object-cover" />
          <span className="min-w-0 flex-1"><b className="block">{w.name}</b><small className="block text-th-micro text-th-muted">{money(w.cost)}, {w.turns} turns{w.burns ? `, burns ${w.burns} of ${w.code === 'PWR-08' ? 'oil' : 'Energy'} a turn` : w.code === 'PWR-02' ? ', burns a little uranium' : ', burns nothing'}</small></span>
          <b className="shrink-0">+{gwText(w.gw)} GW</b>
        </button>
      ))}
      {sellers.length > 0 && <Head>Buy from a neighbour</Head>}
      {sellers.slice(0, 5).map((x) => (
        <button key={x.nation} data-noorder data-plain disabled={!!x.why} title={x.why ?? undefined} onClick={() => openTable(x.nation, { partner: x.nation, turns: 1, give: [], get: [pricePower(x.nation, { kind: 'power', gw: Math.max(0.1, Math.min(x.gw, Math.max(0.5, Math.round((next.asked - next.can) * 11) / 10))), pay: 0, turns: 52 }, 'them')] })} className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header hover:text-th-ink disabled:text-th-muted">
          <span>{nameOf(x.nation)}<small className="block text-th-micro text-th-muted">{x.why ?? 'Sit down with them'}</small></span><b>{gwText(x.gw)} GW to spare</b>
        </button>
      ))}
    </CardFrame>
  );
}
