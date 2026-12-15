/** Statistics page: whole-game charts (economy, forces, rivals). Hand-rolled SVG.
 *  War section (tallies, front over time, battle lab) lands with darth's stats store, P-006. */
import { useMemo, useState } from 'react';
import { Modal, Tabs } from '@/ui/kit';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { forcesOf } from '@/sim/military';
import { useHistory } from './history';
import { SERIES, ChartCard, Legend, LineChart, BarList, Donut, Radar, Empty, compact } from './charts';

type Tab = 'economy' | 'forces' | 'rivals';
const money = (v: number) => `$${compact(v)}`;

export function StatsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('economy');
  return (
    <Modal title="Statistics" onClose={onClose} width="46rem">
      <div className="mb-2">
        <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'economy', label: 'Economy' }, { id: 'forces', label: 'Forces' }, { id: 'rivals', label: 'Rivals' }]} />
      </div>
      {tab === 'economy' && <Economy />}
      {tab === 'forces' && <Forces />}
      {tab === 'rivals' && <Rivals />}
    </Modal>
  );
}

function Economy() {
  const h = useHistory();
  const ledger = useEconomyStore((s) => s.ledger);
  const xs = h.map((s) => s.year);
  const sp = ledger?.spending;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <ChartCard title="Economy" note="$ per year">
        <LineChart xs={xs} fmt={money} series={[
          { label: 'GDP', color: SERIES[0], values: h.map((s) => s.gdp) },
          { label: 'Revenue', color: SERIES[2], values: h.map((s) => s.revenue) },
          { label: 'Spending', color: SERIES[3], values: h.map((s) => s.spending) },
        ]} />
        <Legend items={[{ label: 'GDP', color: SERIES[0] }, { label: 'Revenue', color: SERIES[2] }, { label: 'Spending', color: SERIES[3] }]} />
      </ChartCard>
      <ChartCard title="Treasury" note="$ in reserve">
        <LineChart xs={xs} fmt={money} series={[{ label: 'Treasury', color: SERIES[1], values: h.map((s) => s.treasury) }]} />
      </ChartCard>
      <ChartCard title="Where the money goes" note="spending today">
        {sp ? (
          <Donut parts={[
            { label: 'Administration', value: sp.admin, color: SERIES[0] },
            { label: 'Military', value: sp.military, color: SERIES[3] },
            { label: 'Welfare', value: sp.social, color: SERIES[2] },
            { label: 'Infrastructure', value: sp.infrastructure, color: SERIES[1] },
            { label: 'Debt interest', value: sp.debtInterest, color: SERIES[4] },
          ]} />
        ) : <Empty>No ledger yet</Empty>}
      </ChartCard>
      <ChartCard title="Debt" note="share of GDP">
        <LineChart xs={xs} fmt={(v) => `${Math.round(v * 100)}%`} series={[{ label: 'Debt', color: SERIES[3], values: h.map((s) => s.debtToGdp) }]} />
      </ChartCard>
    </div>
  );
}

function Forces() {
  const h = useHistory();
  const xs = h.map((s) => s.year);
  return (
    <div className="grid gap-2">
      <ChartCard title="Military power" note="land, air and naval, stacked">
        <LineChart stacked xs={xs} series={[
          { label: 'Land', color: SERIES[2], values: h.map((s) => s.land) },
          { label: 'Air', color: SERIES[0], values: h.map((s) => s.air) },
          { label: 'Naval', color: SERIES[1], values: h.map((s) => s.naval) },
        ]} />
        <Legend items={[{ label: 'Land', color: SERIES[2] }, { label: 'Air', color: SERIES[0] }, { label: 'Naval', color: SERIES[1] }]} />
      </ChartCard>
      <div className="border-2 border-dashed border-th-hair p-2 text-th-row text-th-muted">
        War records, front lines over time and the battle lab arrive with the war statistics store.
      </div>
    </div>
  );
}

function Rivals() {
  const me = useSessionStore((s) => s.playerNation);
  const nations = useWorldStore((s) => s.nations);
  const ranked = useMemo(
    () => [...nations.values()].map((n) => ({ n, f: forcesOf(n.id) })).sort((a, b) => b.f.total - a.f.total),
    [nations],
  );
  if (!me) return <Empty>Start a game first</Empty>;
  const top = ranked.slice(0, 8);
  const mineRow = ranked.find((r) => r.n.id === me);
  const rows = top.some((r) => r.n.id === me) || !mineRow ? top : [...top.slice(0, 7), mineRow];
  const rival = ranked.find((r) => r.n.id !== me);
  const mine = forcesOf(me);
  const maxOf = (k: 'land' | 'air' | 'naval' | 'personnel') => Math.max(...ranked.slice(0, 20).map((r) => r.f[k]), mine[k], 1e-9);
  const norm = (f: typeof mine) => [f.land / maxOf('land'), f.air / maxOf('air'), f.naval / maxOf('naval'), f.personnel / maxOf('personnel')];
  const myName = nations.get(me)?.name ?? me;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <ChartCard title="Leading powers" note="combat power">
        <BarList rows={rows.map((r) => ({ label: r.n.name, value: r.f.total, hot: r.n.id === me }))} />
      </ChartCard>
      <ChartCard title="Us against the strongest rival" note={rival ? rival.n.name : ''}>
        {rival ? (
          <>
            <Radar axes={['Land', 'Air', 'Naval', 'Personnel']} series={[{ label: myName, color: SERIES[1], values: norm(mine) }, { label: rival.n.name, color: SERIES[3], values: norm(rival.f) }]} />
            <Legend items={[{ label: myName, color: SERIES[1] }, { label: rival.n.name, color: SERIES[3] }]} />
          </>
        ) : <Empty>No rivals</Empty>}
      </ChartCard>
      <div className="text-th-label text-th-muted sm:col-span-2">Radar is scaled against the 20 strongest militaries.</div>
    </div>
  );
}
