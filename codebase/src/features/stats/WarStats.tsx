/** The War tab of the statistics page: front and exhaustion over time, districts held,
 *  casualties by kind of unit, the tally table, and the battle lab. Reads useStatsStore
 *  (P-006); the lab plays fightOut() (sim/skirmish) forward with the sliders. */
import { turnWord } from '@/lib/turnText';
import { useMemo, useState } from 'react';
import { Slider, Table, type Col } from '@/ui/kit';
import { useStatsStore } from '@/store/statsStore';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { TALLY_LABEL, type WarTally } from '@/config/stats';
import { POSTURES, POSTURE_ORDER, type Posture } from '@/config/hardWar';
import type { TerrainClass } from '@/config/combat';
import { fightOut, type Force } from '@/sim/skirmish';
import { SERIES, ChartCard, Legend, LineChart, Donut, Empty } from './charts';
import { useHistory } from './history';

const TERRAIN: { id: TerrainClass; label: string }[] = [
  { id: 'OPEN', label: 'Open ground' }, { id: 'MOUNTAIN', label: 'Mountains' }, { id: 'JUNGLE', label: 'Jungle' },
  { id: 'DESERT', label: 'Desert' }, { id: 'URBAN', label: 'Built-up' },
];
const FORT = ['None', 'Field works', 'Strongpoint', 'Fortress'];
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function War() {
  const h = useHistory();
  const xs = h.map((s) => s.year);
  const tally = useStatsStore((s) => s.tally);
  const lost = useStatsStore((s) => s.lostByType);
  const me = useSessionStore((s) => s.playerNation);
  const nations = useWorldStore((s) => s.nations);
  const parts = Object.entries(lost).filter(([, v]) => v > 0.01).sort((a, b) => b[1] - a[1])
    .map(([t, v], i) => ({ label: UNIT_TYPES[t as UnitType]?.label ?? t, value: v, color: SERIES[i % SERIES.length] }));
  const rows = Object.entries(tally).map(([id, t]) => ({ id, name: nations.get(id)?.name ?? id, t }))
    .sort((a, b) => b.t.battles - a.t.battles).slice(0, 12);
  const num = (k: keyof WarTally) => (r: (typeof rows)[number]) => (r.t[k] % 1 ? r.t[k].toFixed(1) : String(r.t[k]));
  const cols: Col<(typeof rows)[number]>[] = [
    { key: 'n', head: 'Nation', cell: (r) => <span className={r.id === me ? 'font-semibold' : ''}>{r.name}</span>, sort: (a, b) => a.name.localeCompare(b.name) },
    ...(['battles', 'lost', 'inflicted', 'provincesTaken', 'provincesLost', 'raids'] as (keyof WarTally)[]).map((k) => ({
      key: k, head: TALLY_LABEL[k], num: true, cell: num(k), sort: (a: (typeof rows)[number], b: (typeof rows)[number]) => a.t[k] - b.t[k],
    })),
  ];
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <ChartCard title="The front" note="100 = winning, -100 = losing">
        <LineChart xs={xs} lo={-100} hi={100} fmt={(v) => `${Math.round(v)}`} series={[{ label: 'Front', color: SERIES[2], values: h.map((s) => s.front) }]} />
      </ChartCard>
      <ChartCard title="Tired of war" note="worst of our wars">
        <LineChart xs={xs} lo={0} hi={1} fmt={pct} series={[{ label: 'Worn out', color: SERIES[3], values: h.map((s) => s.exhaustion) }]} />
      </ChartCard>
      <ChartCard title="Provinces" note="held, occupying, lost">
        <LineChart xs={xs} series={[
          { label: 'Held', color: SERIES[0], values: h.map((s) => s.held) },
          { label: 'Occupying', color: SERIES[2], values: h.map((s) => s.occupying) },
          { label: 'Occupied by others', color: SERIES[3], values: h.map((s) => s.occupied) },
        ]} />
        <Legend items={[{ label: 'Held', color: SERIES[0] }, { label: 'Occupying', color: SERIES[2] }, { label: 'Occupied by others', color: SERIES[3] }]} />
      </ChartCard>
      <ChartCard title="What we have lost" note="strength, by kind of unit">
        {parts.length ? <Donut parts={parts} /> : <Empty>No losses yet</Empty>}
      </ChartCard>
      <div className="sm:col-span-2">
        <ChartCard title="War record" note="whole campaign">
          {rows.length ? <Table cols={cols} rows={rows} rowKey={(r) => r.id} /> : <Empty>No fighting yet</Empty>}
        </ChartCard>
      </div>
      <div className="sm:col-span-2"><BattleLab /></div>
    </div>
  );
}

function BattleLab() {
  const [att, setAtt] = useState(6);
  const [def, setDef] = useState(3);
  const [terrain, setTerrain] = useState<TerrainClass>('OPEN');
  const [fort, setFort] = useState(0);
  const [mines, setMines] = useState(0);
  const [dug, setDug] = useState(0);
  const [posture, setPosture] = useState<Posture>('HOLD');
  const [attArmour, setAttArmour] = useState(0.3);
  const [defArmour, setDefArmour] = useState(0.3);
  const [guns, setGuns] = useState(0);
  const out = useMemo(() => {
    const wave = (n: number, armour: number, tag: string, p?: Posture, stood?: number): Force[] =>
      Array.from({ length: n }, (_, i) => ({ id: `${tag}${i}`, type: (i < Math.round(n * armour) ? 'ARMOURED' : 'INFANTRY') as UnitType, power: 1, posture: p, stood }));
    return fightOut({
      attackers: wave(att, attArmour, 'a'), defenders: wave(def, defArmour, 'd', posture, dug),
      attackerGuns: Array.from({ length: guns }, (_, i) => ({ id: `g${i}`, type: 'ARTILLERY' as UnitType, power: 1 })),
      terrain, fortTier: fort, mines, maxDays: 120,
    });
  }, [att, def, terrain, fort, mines, dug, posture, attArmour, defArmour, guns]);
  const curve = [{ attacker: 1, defender: 1 }, ...out.curve];
  const verdict = out.winner === 'attacker' ? 'The attackers carry it' : out.winner === 'defender' ? 'The defenders hold' : 'Neither side breaks it';
  const count = (v: number) => String(v);
  return (
    <ChartCard title="Battle lab" note="one province, fought out to the end">
      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        <Slider label="Attacking brigades" min={1} max={20} step={1} value={att} onChange={setAtt} show={count} />
        <Slider label="Defending brigades" min={1} max={20} step={1} value={def} onChange={setDef} show={count} />
        <Slider label="Attacker armour" value={attArmour} onChange={setAttArmour} show={pct} />
        <Slider label="Defender armour" value={defArmour} onChange={setDefArmour} show={pct} />
        <Slider label="Attacker guns" min={0} max={8} step={1} value={guns} onChange={setGuns} show={count} />
        <Slider label="Fort level" min={0} max={3} step={1} value={fort} onChange={setFort} show={(v) => FORT[v]?.slice(0, 5) ?? ''} />
        <Slider label="Obstacles" min={0} max={3} step={1} value={mines} onChange={setMines} show={count} />
        <Slider label="Turns dug in" min={0} max={63} step={7} value={dug} onChange={setDug} show={(v) => String(v / 7)} />
        <label className="flex items-center gap-2 text-th-row">
          <span className="w-24 shrink-0 text-th-muted">Ground</span>
          <select value={terrain} onChange={(e) => setTerrain(e.target.value as TerrainClass)} className="flex-1 rounded-th border border-th-hair bg-th-panel px-1 text-th-ink">
            {TERRAIN.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-th-row">
          <span className="w-24 shrink-0 text-th-muted">Defender stance</span>
          <select value={posture} onChange={(e) => setPosture(e.target.value as Posture)} title={POSTURES[posture].reason} className="flex-1 rounded-th border border-th-hair bg-th-panel px-1 text-th-ink">
            {POSTURE_ORDER.map((p) => <option key={p} value={p}>{POSTURES[p].label}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-2">
        <LineChart xs={curve.map((_, i) => i)} lo={0} hi={1} fmt={pct} xfmt={(v) => `turn ${Math.floor(v / 7) + 1}`} series={[
          { label: 'Attackers', color: SERIES[3], values: curve.map((c) => c.attacker) },
          { label: 'Defenders', color: SERIES[0], values: curve.map((c) => c.defender) },
        ]} />
        <Legend items={[{ label: 'Attackers', color: SERIES[3] }, { label: 'Defenders', color: SERIES[0] }]} />
      </div>
      <p className="mt-1 text-th-row">
        <b>{verdict}</b> after {turnWord(out.days)}. Attackers keep {pct(out.attackerLeft)} of their strength, defenders {pct(out.defenderLeft)}.
      </p>
    </ChartCard>
  );
}
