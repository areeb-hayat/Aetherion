/**
 * Our agents in a foreign country, in the meeting: what they tell (features/meeting/Agents), the warning each
 * side would get of the other's attack, whether they reach the leadership, and the secret operations.
 */
import { AgentsPanel } from '@/features/meeting/Agents';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { tc } from '@/config/tokens';
import { intelReport } from '@/sim/intelView';
import { CovertOps } from '@/features/intel/CovertOps';
import { useNuclearStore } from '@/store/nuclearStore';
import { playerActor } from '@/store/diplomacyStore';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { STAGES } from '@/config/nuclear';

const tone = (v: number) => (v >= 0.66 ? tc.good : v >= 0.33 ? tc.actionText : tc.war);

/** Their weapons programme, as far as OUR services know it (GDD Ch.17). A
 *  programme we have not detected does not appear — which is the point. */
function NuclearLine({ targetNationId }: { targetNationId: string }) {
  useNuclearStore((s) => s.rev);
  const me = playerActor();
  const them = effectiveForeignPolicyNation(targetNationId);
  const p = useNuclearStore.getState().programmes[them];
  if (!me || !p) return null;
  const known = useNuclearStore.getState().responded[`${me}>${them}`] ?? 0;
  if (known < 1) return null;
  const stage = STAGES[Math.min(5, known) as 1 | 2 | 3 | 4 | 5];
  return (
    <div className="mt-2 border border-th-war bg-th-chipWarBg px-2 py-1 text-th-row text-th-ink" title={stage.about}>
      <span className="text-th-row text-th-war">Weapons programme</span>, as far as we know: {stage.label.toLowerCase()} (stage {known} of 5){p.halted ? ', frozen' : ''}.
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
    <div className="pt-1">
      <AgentsPanel them={effectiveForeignPolicyNation(targetNationId)} />
      <p className="meet-fact text-th-row" title="Without a warning our troops are caught off guard."><span>We would see their attack coming</span><b style={{ color: tone(r.warning) }}>{Math.round(r.warning * 100)}%</b></p>
      <p className="meet-fact text-th-row"><span>They would see ours coming</span><b>{Math.round(r.theirWarning * 100)}%</b></p>
      <p className="meet-fact text-th-row" title="In a war we can then open talks with them privately."><span>A private word with their leader</span><b>{r.backchannel ? 'possible' : 'needs level 3'}</b></p>
      <NuclearLine targetNationId={targetNationId} />
      <CovertOps targetNationId={targetNationId} />
    </div>
  );
}
