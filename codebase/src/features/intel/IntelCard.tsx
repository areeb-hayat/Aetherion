/**
 * What we can see of a foreign power (GDD Ch.19) — shown under the diplomacy
 * card for any province that answers to someone else. Three disciplines, the
 * warning each side would get of the other's attack, and whether our agents
 * are deep enough to open a backchannel.
 */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { planSeen } from '@/store/aiPlans';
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

const SEEN_BY: Record<string, PaintedName> = { SIGINT: 'hacking', GEOINT: 'camera', HUMINT: 'spy' };
function Line({ icon, label, value, title }: { icon: PaintedName; label: string; value: number; title: string }) {
  return (
    <div className="py-1" title={title}>
      <div className="flex items-baseline justify-between">
        <span className="flex items-center gap-2 text-th-label text-th-muted"><Painted name={icon} size={20} />{label}</span>
        <span className="text-th-row tabular-nums" style={{ color: tone(value) }}>
          {Math.round(value * 100)}%
        </span>
      </div>
      <Bar value={value} color={tone(value)} height={3} className="mt-1" />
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
    <div className="mt-2 border border-th-war bg-th-chipWarBg px-2 py-1 text-th-row text-th-ink" title={stage.about}>
      <span className="text-th-row text-th-war">Weapons programme</span>{' '}
      , as far as we know: {stage.label.toLowerCase()} (stage {known} of 5){p.halted ? ', frozen' : ''}.
      {known < 4 && (
        <div className="mt-1 flex items-center gap-2">
          <button
            disabled={!can.ok}
            title={can.ok ? 'They may take it apart, freeze it, or refuse. If they refuse we have grounds for war.' : can.reason}
            onClick={() => {
              const r = useNuclearStore.getState().demandHalt(them);
              setMsg(!r.ok ? (r.reason ?? 'Not possible now') : r.outcome === 'comply' ? 'They will take it apart.' : r.outcome === 'negotiate' ? 'They freeze it, and keep what they built.' : 'They refuse. We have grounds for war.');
            }}
            className={`btn text-th-row ${
              can.ok ? 'bg-th-header text-th-war hover:bg-th-panel' : 'bg-th-header text-th-muted'
            }`}
          >
            Demand they give it up
          </button>
          {msg && <span className="text-th-micro text-th-muted">{msg}</span>}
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
        <span className=" text-th-micro text-th-muted">What we can see</span>
        <span
          className="text-th-micro text-th-muted"
          title="Our own spies, and what allies tell us."
        >
          intelligence
        </span>
      </div>
      <p className="mb-2 text-th-row font-semibold" data-testid="their-plan">{planSeen(targetNationId).says}</p>
      {DISCIPLINES.map((d) => (
        <Line key={d} icon={SEEN_BY[d]} label={DISCIPLINE_LABEL[d]} value={r.coverage[d]} title={DISCIPLINE_ABOUT[d]} />
      ))}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div
          className="bg-th-header px-2 py-1"
          title="How much warning we would get if they attacked us. Without it our troops are caught off guard."
        >
          <div className=" text-th-micro text-th-muted">Warning of their attack</div>
          <div className="text-th-label tabular-nums" style={{ color: tone(r.warning) }}>
            {Math.round(r.warning * 100)}%
          </div>
        </div>
        <div
          className="bg-th-header px-2 py-1"
          title="How much warning they would get if we attacked them."
        >
          <div className=" text-th-micro text-th-muted">Their warning of ours</div>
          <div className="text-th-label tabular-nums text-th-ink">{Math.round(r.theirWarning * 100)}%</div>
        </div>
      </div>
      <p className="mt-2 text-th-micro leading-snug text-th-muted">
        {r.backchannel
          ? 'Our agents reach their leadership. In a war, we can open talks with them privately.'
          : `Our agents are not close enough to their leadership to carry a private message (${Math.round(r.depth)} of ${INTEL.backchannelDepth} needed).`}
      </p>
      <NuclearLine targetNationId={targetNationId} />
      <CovertOps targetNationId={targetNationId} />
    </div>
  );
}
