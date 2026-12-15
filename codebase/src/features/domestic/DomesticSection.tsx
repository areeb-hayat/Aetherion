/**
 * THE DOMESTIC DESK (GDD Ch.13 / Ch.21). Where the player governs the country
 * rather than the world: five policy dials, the next election as it would be
 * counted today, and what the streets are about to do.
 *
 * Everything here reads the same functions the AI governments run on — the
 * dials are `usePolicyStore.apply`, the forecast is `sim/election.forecast`,
 * the unrest is `sim/pops`. The panel adds no rules of its own; it is a window.
 */
import { useMemo, useState } from 'react';
import { Bar } from '@/ui/Bar';
import { color } from '@/config/tokens';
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
    <div className="mb-1 mt-3 flex items-center justify-between border-t border-steel/30 pt-2">
      <span className="font-display text-[9.5px] uppercase tracking-[0.2em] text-gold-light/80">{children}</span>
      {right}
    </div>
  );
}

function Step({ label, onClick, disabled, title }: { label: string; onClick: () => void; disabled: boolean; title: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`h-5 w-5 rounded-sm border font-mono text-[12px] leading-none transition-colors ${
        disabled
          ? 'border-steel/30 bg-ink/30 text-slate/40'
          : 'border-steel/50 bg-ink/40 text-off-white/80 hover:border-gold/50 hover:text-gold-light'
      }`}
    >
      {label}
    </button>
  );
}

function Dial({ id, nation, now, onMsg }: { id: PolicyId; nation: string; now: number; onMsg: (m: string | null) => void }) {
  const store = usePolicyStore.getState();
  const level = store.levelsOf(nation)[id];
  const d = DIALS[id];
  const wait = store.cooldownLeft(nation, id, now);
  const { buys, costs } = describeDial(id);
  const span = d.max - d.min;
  const move = (to: number) => {
    const res = usePolicyStore.getState().setLevel(id, to);
    onMsg(res.ok ? null : (res.reason ?? 'Unavailable'));
  };
  const why = (to: number) =>
    to < d.min || to > d.max ? `${d.label} does not go further.` : wait > 0 ? `Moves again in ${wait} days.` : `Set ${d.label} to ${levelName(id, to)}`;
  return (
    <div title={d.about}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans text-[10.5px] text-slate">{d.label}</span>
        <div className="flex items-center gap-1">
          <Step label="−" onClick={() => move(level - 1)} disabled={level <= d.min || wait > 0} title={why(level - 1)} />
          <span
            className="w-[78px] text-center font-mono text-[10px]"
            style={{ color: level === 0 ? color.offWhite : color.gold }}
          >
            {levelName(id, level)}
          </span>
          <Step label="+" onClick={() => move(level + 1)} disabled={level >= d.max || wait > 0} title={why(level + 1)} />
        </div>
      </div>
      <Bar value={(level - d.min) / span} color={level === 0 ? color.slate : color.gold} height={2} className="mt-0.5" />
      <div className="mt-0.5 font-sans text-[9px] leading-snug text-slate/80">
        {wait > 0 ? <span className="text-gold-light/80">Holds for {wait} more days · </span> : null}
        {buys && <span>Buys: {buys}. </span>}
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
  const tone = fc.margin >= 8 ? color.ally : fc.margin >= 0 ? color.gold : color.high;
  const yrs = nextAt == null ? null : Math.max(0, (nextAt - gameHours) / YEAR_HOURS);

  return (
    <>
      <Title right={<span className="font-mono text-[9px] text-slate">hold {POLICY.cooldownDays} days</span>}>Policy</Title>
      <div className="space-y-1.5">
        {POLICY_IDS.map((id) => (
          <Dial key={id} id={id} nation={playerNation} now={gameHours} onMsg={setMsg} />
        ))}
      </div>
      {msg && <p className="mt-1 font-sans text-[10px] text-high">{msg}</p>}
      <p className="mt-1 font-sans text-[9px] leading-snug text-slate/70">
        "Customary" is how this country already governs. Every move is felt by the classes below, and by the next count.
      </p>

      <Title
        right={
          <span className="font-mono text-[10px] text-slate">
            {yrs == null ? 'no vote' : `vote in ${yrs.toFixed(1)} yr`}
          </span>
        }
      >
        The Ballot
      </Title>
      {!fc.votes ? (
        <p className="font-sans text-[10.5px] leading-snug text-slate">
          This government does not face its voters. Its only exit is the barracks — see coup pressure below.
        </p>
      ) : (
        <>
          <div className="flex items-baseline justify-between">
            <span
              className="font-sans text-[10.5px] text-slate"
              title="If the vote were held today. Legitimacy, less what the classes that vote are angry about, against the line a government of this kind is judged on."
            >
              Forecast if held today
            </span>
            <span className="font-mono text-[11px]" style={{ color: tone }}>
              {fc.held ? 'Returned' : 'Defeated'} · {fc.margin >= 0 ? '+' : ''}
              {fc.margin.toFixed(0)}
              {fc.rigged ? ' · rigged' : ''}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10px] text-slate">Standing / line to hold</span>
            <span className="font-mono text-[10px] text-off-white/80">
              {legit} / {Math.round(bar)}
            </span>
          </div>
          <div className="mt-1 space-y-0.5">
            {fc.blocs.slice(0, 4).map((b) => (
              <div key={b.cls} title={`${POP_LABEL[b.cls]} carry ${pct(b.weight, 0)} of the count under this constitution.`}>
                <div className="flex items-baseline justify-between">
                  <span className="font-sans text-[10px] text-slate">
                    {POP_LABEL[b.cls]} <span className="font-mono text-[9px] text-slate/70">{pct(b.weight, 0)} of the vote</span>
                  </span>
                  <span className="font-mono text-[10px]" style={{ color: b.support >= 60 ? color.ally : b.support >= 40 ? color.gold : color.high }}>
                    {Math.round(b.support)}% back you
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-1 font-sans text-[9.5px] leading-snug text-slate/80">
            Hardest to win: {fc.hardest ? POP_LABEL[fc.hardest].toLowerCase() : 'none'}. Lose and the winners shift the
            dials toward whoever put them in.
          </p>
        </>
      )}

      <Title>Unrest</Title>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-sans text-[10.5px] text-slate">
        <span>Angriest</span>
        <span className="text-right font-mono" style={{ color: worst.militancy >= POPS.ladder.protest ? color.high : color.offWhite }}>
          {POP_LABEL[worst.cls]} {Math.round(worst.militancy)}
        </span>
        <span>Strikes cost</span>
        <span className="text-right font-mono" style={{ color: strike > 0 ? color.high : color.offWhite }}>
          {strike > 0 ? pct(strike, 0) : 'nothing'}
        </span>
        <span>Provinces in revolt</span>
        <span className="text-right font-mono" style={{ color: insurgencies > 0 ? color.crimson : color.offWhite }}>
          {insurgencies}
        </span>
        <span>Coup pressure</span>
        <span
          className="text-right font-mono"
          style={{ color: coup >= REGIME.coup.plotThreshold * 0.6 ? color.high : color.offWhite }}
        >
          {Math.round(coup * 100)}%
        </span>
      </div>
      <p className="mt-0.5 font-sans text-[9px] leading-snug text-slate/70">
        {family === 'CLOSED' ? 'The army and the elites decide here.' : 'Voters, and those who can stop the factories, decide here.'}
      </p>

      {history.length > 0 && (
        <>
          <Title>Recent moves</Title>
          <ul className="space-y-0.5 font-sans text-[10px] text-slate">
            {history.map((m) => (
              <li key={`${m.dial}:${m.at}`}>
                <span className="font-mono text-[9px] text-slate/70">{m.date}</span> {DIALS[m.dial].label}{' '}
                {levelName(m.dial, m.from)} → {levelName(m.dial, m.to)}
                <span className="text-slate/70"> · {m.why}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
