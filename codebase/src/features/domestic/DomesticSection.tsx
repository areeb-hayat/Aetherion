/**
 * THE DOMESTIC DESK (GDD Ch.13 / Ch.21). Where the player governs the country
 * rather than the world: five policy dials, the next election as it would be
 * counted today, and what the streets are about to do.
 *
 * Everything here reads the same functions the AI governments run on — the
 * dials are `usePolicyStore.apply`, the forecast is `sim/election.forecast`,
 * the unrest is `sim/pops`. The panel adds no rules of its own; it is a window.
 */
import { turnWord } from '@/lib/turnText';
import { useMemo, useState } from 'react';
import { Row, Chip, Meter, Slider, type Tone } from '@/ui/kit';
import { useSimStore } from '@/store/simStore';
import { useRegimeStore } from '@/store/regimeStore';
import { usePolicyStore } from '@/store/policyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { popsFor } from '@/sim/popsView';
import { forecast, electionBar } from '@/sim/election';
import { coupPressure, familyOf, legitimacyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { angriest, strikeLoss } from '@/sim/pops';
import { describeDial, levelName } from '@/sim/policy';
import { DIALS, POLICY, POLICY_IDS, type PolicyId } from '@/config/policy';
import { POPS, POP_LABEL } from '@/config/pops';
import { REGIME } from '@/config/regime';
import { YEAR_HOURS } from '@/config/economy';
import { pct } from '@/lib/format';

function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-1 mt-3 flex items-center justify-between border-t border-th-hair pt-2 text-th-label uppercase tracking-wide text-th-muted">
      <span>{children}</span>
      {right}
    </div>
  );
}

function Dial({ id, nation, now, onMsg }: { id: PolicyId; nation: string; now: number; onMsg: (m: string | null) => void }) {
  const store = usePolicyStore.getState();
  const level = store.levelsOf(nation)[id];
  const d = DIALS[id];
  const wait = store.cooldownLeft(nation, id, now);
  const { buys, costs } = describeDial(id);
  return (
    <div title={d.about} className="py-1">
      <div className="text-th-row">{d.label}</div>
      <Slider
        value={level}
        min={d.min}
        max={d.max}
        step={1}
        show={(v) => (v > 0 ? `+${v}` : String(v))}
        onChange={(to) => {
          const res = usePolicyStore.getState().setLevel(id, to);
          onMsg(res.ok ? null : (res.reason ?? 'Unavailable'));
        }}
      />
      <div className="mt-0.5 text-th-label text-th-muted">
        <Chip tone={level === 0 ? "neutral" : "info"}>{levelName(id, level)}</Chip> {wait > 0 && <Chip tone="info">holds {turnWord(wait)}</Chip>} {buys && <span>Buys: {buys}. </span>}
        {costs && <span>Costs: {costs}.</span>}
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
    const reg = useRegimeStore.getState();
    const facts = reg.factsFor(playerNation, gameHours);
    const pops = popsFor(playerNation, gameHours);
    const family = familyOf(governmentFor(playerNation));
    return { facts, pops, family, fc: forecast(facts, pops, family), nextAt: reg.nextElection(playerNation) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerNation, day, rev, regimeRev]);

  const { facts, pops, family, fc, nextAt } = view;
  const history = usePolicyStore((s) => s.history).filter((m) => m.id === playerNation).slice(0, 4);
  const insurgencies = Object.keys(usePoliticsStore((s) => s.breakaways)).length;
  const bar = electionBar(facts.government, facts.dev);
  const legit = legitimacyOf(facts);
  const worst = angriest(pops);
  const strike = strikeLoss(pops);
  const coup = coupPressure(facts);
  const yrs = nextAt == null ? null : Math.max(0, (nextAt - gameHours) / YEAR_HOURS);
  const forecastTone: Tone = fc.margin >= 8 ? 'good' : fc.margin >= 0 ? 'neutral' : 'war';

  return (
    <>
      <Title right={<span>hold {turnWord(POLICY.cooldownDays)}</span>}>Policy</Title>
      {POLICY_IDS.map((id) => (
        <Dial key={id} id={id} nation={playerNation} now={gameHours} onMsg={setMsg} />
      ))}
      {msg && <p className="mt-1 text-th-label text-th-war">{msg}</p>}
      <p className="mt-1 text-th-label text-th-muted">
        "Customary" is how this country already governs. Every move is felt by the classes below, and by the next count.
      </p>

      <Title right={<span>{yrs == null ? 'no vote' : `vote in ${yrs.toFixed(1)} yr`}</span>}>The ballot</Title>
      {!fc.votes ? (
        <p className="text-th-row text-th-muted">
          This government does not face its voters. Its only exit is the barracks — see coup pressure below.
        </p>
      ) : (
        <>
          <Row
            name="Forecast if held today"
            chip={<Chip tone={forecastTone}>{fc.held ? 'Returned' : 'Defeated'}{fc.rigged ? ' · rigged' : ''}</Chip>}
            value={`${fc.margin >= 0 ? '+' : ''}${fc.margin.toFixed(0)}`}
          />
          <Row name="Standing / line to hold" value={`${legit} / ${Math.round(bar)}`} />
          {fc.blocs.slice(0, 4).map((b) => (
            <Row
              key={b.cls}
              name={`${POP_LABEL[b.cls]} · ${pct(b.weight, 0)} of the vote`}
              chip={<Chip tone={b.support >= 60 ? 'good' : b.support >= 40 ? 'neutral' : 'war'}>{Math.round(b.support)}% back you</Chip>}
            />
          ))}
          <p className="mt-1 text-th-label text-th-muted">
            Hardest to win: {fc.hardest ? POP_LABEL[fc.hardest].toLowerCase() : 'none'}. Lose and the winners shift the
            dials toward whoever put them in.
          </p>
        </>
      )}

      <Title>Unrest</Title>
      <Meter
        label="Angriest"
        value={worst.militancy / 100}
        tone={worst.militancy >= POPS.ladder.protest ? 'war' : 'good'}
      />
      <Row name={`${POP_LABEL[worst.cls]} are the angriest class`} value={Math.round(worst.militancy)} />
      <Meter label="Coup pressure" value={coup} tone={coup >= REGIME.coup.plotThreshold * 0.6 ? 'war' : 'good'} />
      <Row name="Strikes cost" value={strike > 0 ? pct(strike, 0) : 'nothing'} chip={strike > 0 ? <Chip tone="war">striking</Chip> : undefined} />
      <Row name="Provinces in revolt" value={insurgencies} chip={insurgencies > 0 ? <Chip tone="war">revolt</Chip> : undefined} />
      <p className="mt-0.5 text-th-label text-th-muted">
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
