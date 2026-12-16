/**
 * What we can see of a foreign power (GDD Ch.19) — shown under the diplomacy
 * card for any province that answers to someone else. Three disciplines, the
 * warning each side would get of the other's attack, and whether our agents
 * are deep enough to open a backchannel.
 */
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { Bar } from '@/ui/Bar';
import { tc } from '@/config/tokens';
import { DISCIPLINES, DISCIPLINE_LABEL, DISCIPLINE_ABOUT, INTEL } from '@/config/intelligence';
import { intelReport } from '@/sim/intelView';
import { CovertOps } from '@/features/intel/CovertOps';
import { useState } from 'react';
import { useNuclearStore } from '@/store/nuclearStore';
import { playerActor } from '@/store/diplomacyStore';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { STAGES } from '@/config/nuclear';

const tone = (v: number) => (v >= 0.66 ? tc.good : v >= 0.33 ? tc.actionText : tc.war);

function Line({ label, value, title }: { label: string; value: number; title: string }) {
  return (
    <div className="py-[3px]" title={title}>
      <div className="flex items-baseline justify-between">
        <span className="font-sans text-[10px] text-th-muted">{label}</span>
        <span className="font-mono text-[10.5px] tabular-nums" style={{ color: tone(value) }}>
          {Math.round(value * 100)}%
        </span>
      </div>
      <Bar value={value} color={tone(value)} height={3} className="mt-0.5" />
    </div>
  );
}

/** Their weapons programme, as far as OUR services know it (GDD Ch.17). A
 *  programme we have not detected does not appear — which is the point. */
function NuclearLine({ targetNationId }: { targetNationId: string }) {
  useNuclearStore((s) => s.rev);
  const me = playerActor();
  const them = effectiveForeignPolicyNation(targetNationId);
  const p = useNuclearStore.getState().programmes[them];
  const [msg, setMsg] = useState<string | null>(null);
  if (!me || !p) return null;
  const known = useNuclearStore.getState().responded[`${me}>${them}`] ?? 0;
  if (known < 1) return null;
  const stage = STAGES[Math.min(5, known) as 1 | 2 | 3 | 4 | 5];
  const can = useNuclearStore.getState().canDemand(them);
  return (
    <div className="mt-1.5 rounded-sm border border-th-war bg-th-chipWarBg px-2 py-1 font-sans text-[10px] leading-snug text-th-ink" title={stage.about}>
      <span className="font-mono text-[9px] uppercase tracking-wider text-th-war">Weapons programme</span>{' '}
      — as far as we know, {stage.label.toLowerCase()} (stage {known} of 5){p.halted ? ', frozen' : ''}.
      {known < 4 && (
        <div className="mt-1 flex items-center gap-1.5">
          <button
            disabled={!can.ok}
            title={can.ok ? 'They weigh our power, what they buy from us and who stands with us against what it costs them. Comply and it is dismantled; negotiate and it is frozen; defy and we have grounds for war.' : can.reason}
            onClick={() => {
              const r = useNuclearStore.getState().demandHalt(them);
              setMsg(!r.ok ? (r.reason ?? 'Unavailable') : r.outcome === 'comply' ? 'They comply.' : r.outcome === 'negotiate' ? 'They freeze it — and keep what they built.' : 'They refuse. We have grounds for war.');
            }}
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider transition-colors ${
              can.ok ? 'border-th-war text-th-war hover:bg-th-chipWarBg' : 'border-th-hair text-th-muted'
            }`}
          >
            Demand they dismantle it
          </button>
          {msg && <span className="text-[9.5px] text-th-muted">{msg}</span>}
        </div>
      )}
    </div>
  );
}

export function IntelCard({ targetNationId }: { targetNationId: string }) {
  // Re-read on the diplomacy revision and the campaign year — the only two
  // things that move the picture.
  useDiplomacyStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / (24 * 360)));
  const r = intelReport(targetNationId);
  if (!r) return null;

  return (
    <div className="mt-3 border-t border-th-hair pt-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-sans text-[10px] uppercase tracking-[0.14em] text-th-muted">What we can see</span>
        <span
          className="font-mono text-[9px] text-th-muted"
          title="Our own services, plus what allies pass on."
        >
          intelligence
        </span>
      </div>
      {DISCIPLINES.map((d) => (
        <Line key={d} label={DISCIPLINE_LABEL[d]} value={r.coverage[d]} title={DISCIPLINE_ABOUT[d]} />
      ))}
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <div
          className="rounded-sm bg-th-header px-2 py-1"
          title="How much warning we would get if they attacked us. Without it, our forces fight the first weeks before they are dug in."
        >
          <div className="font-sans text-[9px] uppercase tracking-[0.12em] text-th-muted">Warning of their attack</div>
          <div className="font-mono text-[12px] tabular-nums" style={{ color: tone(r.warning) }}>
            {Math.round(r.warning * 100)}%
          </div>
        </div>
        <div
          className="rounded-sm bg-th-header px-2 py-1"
          title="How much warning THEY would get if we attacked them."
        >
          <div className="font-sans text-[9px] uppercase tracking-[0.12em] text-th-muted">Their warning of ours</div>
          <div className="font-mono text-[12px] tabular-nums text-th-ink">{Math.round(r.theirWarning * 100)}%</div>
        </div>
      </div>
      <p className="mt-1.5 font-sans text-[10px] leading-snug text-th-muted">
        {r.backchannel
          ? 'Our agents reach their leadership. In a war, we can open talks with them privately.'
          : `Our agents are not close enough to their leadership to carry a private message (${Math.round(r.depth)} of ${INTEL.backchannelDepth} needed).`}
      </p>
      <NuclearLine targetNationId={targetNationId} />
      <CovertOps targetNationId={targetNationId} />
    </div>
  );
}
