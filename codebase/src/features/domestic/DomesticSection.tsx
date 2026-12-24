/**
 * THE DOMESTIC DESK (GDD Ch.13 / Ch.21). Where the player governs the country
 * rather than the world: five policy dials, the next election as it would be
 * counted today, and what the streets are about to do.
 *
 * Everything here reads the same functions the AI governments run on — the
 * dials are `usePolicyStore.apply`, the forecast is `sim/election.forecast`,
 * the unrest is `sim/pops`. The panel adds no rules of its own; it is a window.
 */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { turnWord } from '@/lib/turnText';
import { useMemo, useState } from 'react';
import { Row, Chip, Meter, Slider } from '@/ui/kit';
import { useSimStore } from '@/store/simStore';
import { useRegimeStore } from '@/store/regimeStore';
import { usePolicyStore } from '@/store/policyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { popsFor } from '@/sim/popsView';
import { coupPressure, familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { homePolitics } from '@/sim/homeChannel';
import { useWorldStore } from '@/store/worldStore';
import { angriest, strikeLoss } from '@/sim/pops';
import { describeDial, levelName } from '@/sim/policy';
import { DIALS, POLICY, POLICY_IDS, type PolicyId } from '@/config/policy';
import { POPS, POP_LABEL } from '@/config/pops';
import { REGIME } from '@/config/regime';
import { pct } from '@/lib/format';

function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-1 mt-3 flex items-center justify-between border-t border-th-hair pt-2 text-th-label text-th-muted">
      <span>{children}</span>
      {right}
    </div>
  );
}

const DIAL_ICON: Record<PolicyId, PaintedName> = { TAX: 'pay', SUBSIDIES: 'p_health', RATIONING: 'FOOD', CONSCRIPTION: 'recruit', LIBERTIES: 'support' };
function Dial({ id, nation, now, onMsg }: { id: PolicyId; nation: string; now: number; onMsg: (m: string | null) => void }) {
  const store = usePolicyStore.getState();
  const level = store.levelsOf(nation)[id];
  const d = DIALS[id];
  const lock = homePolitics().lock(nation, id), wait = lock ? 0 : store.cooldownLeft(nation, id, now);
  const { buys, costs } = describeDial(id);
  return (
    <div title={lock ?? d.about} className="py-1">
      <div className="flex items-center gap-2 text-th-row font-semibold"><Painted name={DIAL_ICON[id]} size={24} />{d.label}</div>
      <Slider
        disabled={!!lock}
        value={level}
        min={d.min}
        max={d.max}
        step={1}
        show={(v) => (v > 0 ? `+${v}` : String(v))}
        onChange={(to) => {
          const res = usePolicyStore.getState().setLevel(id, to);
          onMsg(res.ok ? null : (res.reason ?? 'Not possible now'));
        }}
      />
      <div className="mt-1 text-th-label text-th-muted">
        <Chip tone={level === 0 ? "neutral" : "info"}>{levelName(id, level)}</Chip> {wait > 0 && <Chip tone="info">holds {turnWord(wait)}</Chip>}{lock && <Chip tone="war">not ours to change</Chip>} {buys && <span className="block"><b>For:</b> {buys}.</span>}
        {costs && <span className="block"><b>Against:</b> {costs}.</span>}
      </div>
    </div>
  );
}

export function DomesticSection({ playerNation }: { playerNation: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  const rev = usePolicyStore((s) => s.rev);
  const regimeRev = useRegimeStore((s) => s.rev);
  const [msg, setMsg] = useState<string | null>(null);

  const day = Math.floor(gameHours / 24);
  const view = useMemo(() => {
    const facts = useRegimeStore.getState().factsFor(playerNation, gameHours);
    const pops = popsFor(playerNation, gameHours);
    const family = familyOf(governmentFor(playerNation));
    return { facts, pops, family };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerNation, day, rev, regimeRev]);

  const { facts, pops, family } = view;
  const history = usePolicyStore((s) => s.history).filter((m) => m.id === playerNation).slice(0, 4);
  const insurgencies = Object.keys(usePoliticsStore((s) => s.breakaways)).filter((p) => useWorldStore.getState().provinces.get(Number(p))?.nationId === playerNation).length;
  const worst = angriest(pops);
  const strike = strikeLoss(pops);
  const coup = coupPressure(facts);

  return (
    <>
      <Title right={<span>A change stands at least {turnWord(POLICY.cooldownDays)}</span>}>Laws</Title>
      {POLICY_IDS.map((id) => (
        <Dial key={id} id={id} nation={playerNation} now={gameHours} onMsg={setMsg} />
      ))}
      {msg && <p className="mt-1 text-th-label text-th-war">{msg}</p>}
      <p className="mt-1 text-th-label text-th-muted">
        "Customary" is how things are done now. Every change pleases some and angers others.
      </p>

      <Title>Unrest</Title>
      <Meter
        label="Angriest"
        value={worst.militancy / 100}
        tone={worst.militancy >= POPS.ladder.protest ? 'war' : 'good'}
      />
      <Row name={`${POP_LABEL[worst.cls]} are the angriest class`} value={Math.round(worst.militancy)} />
      <Meter label="Danger of a coup" value={coup} tone={coup >= REGIME.coup.plotThreshold * 0.6 ? 'war' : 'good'} />
      <Row name="Strikes cost" value={strike > 0.005 ? pct(strike, 0) : strike > 0 ? 'very little' : 'nothing'} chip={strike > 0 ? <Chip tone="war">striking</Chip> : undefined} />
      <Row name="Provinces in revolt" value={insurgencies} chip={insurgencies > 0 ? <Chip tone="war">revolt</Chip> : undefined} />
      <p className="mt-1 text-th-label text-th-muted">
        {family === 'CLOSED' ? 'The army and the elites decide here.' : 'Voters, and those who can stop the factories, decide here.'}
      </p>

      {history.length > 0 && (
        <>
          <Title>Recent moves</Title>
          {history.map((m) => (
            <Row
              key={`${m.dial}:${m.at}`}
              name={`${DIALS[m.dial].label}: ${levelName(m.dial, m.from)} → ${levelName(m.dial, m.to)} · ${m.why}`}
              value={m.date}
            />
          ))}
        </>
      )}
    </>
  );
}
