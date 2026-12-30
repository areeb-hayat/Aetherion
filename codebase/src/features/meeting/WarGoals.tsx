/** What the war we are about to begin is for (docs/SPEC_DOMINATION.md 12.1): five ways, and the land chosen on the map itself. */
import { GOAL, GOALS, GOAL_ORDER, type GoalId } from '@/config/warGoals';
import { compact } from '@/lib/format';
import { neighbours } from '@/sim/graph';
import { useMeeting } from '@/store/meeting';
import { startPick } from '@/store/pickLand';
import { peopleOf } from '@/store/provinceLife';
import { besideUs, goalWhyNot, kinLand, landFor, planFor, planGoal, takenBy, usePlan } from '@/store/warGoals';
import { useWorldStore } from '@/store/worldStore';
import { Place } from '@/ui/Place';
import { Painted } from '@/ui/icons/Painted';

const sum = (l: readonly number[]) => l.reduce((n, p) => n + peopleOf(p), 0);
function pick(us: string, them: string, id: GoalId, had: readonly number[]): void {
  const back = () => useMeeting.setState({ them, page: 'acts', group: 'war', act: 'declare_war' }), near = besideUs(us, them).slice(0, GOAL.most), kin = kinLand(us, them).slice(0, GOAL.most), lost = takenBy(us, them).slice(0, GOAL.most);
  useMeeting.setState({ them: null });
  startPick({
    title: GOALS[id].label, says: `Click up to ${GOAL.most} provinces. What we ask for by name costs less at the peace table.`, had, can: new Set(landFor(them)),
    why: (l) => goalWhyNot(them, { id, pids: [...l] }),
    facts: (l) => [{ label: 'Provinces', value: `${l.length} of ${GOAL.most}`, bad: l.length > GOAL.most }, { label: 'People', value: compact(sum(l)) }, { label: 'Beside our land', value: String(l.filter((p) => neighbours(p).some((q) => useWorldStore.getState().provinces.get(q)?.nationId === us)).length) }],
    groups: [...(lost.length ? [{ label: 'What they took from us', pids: lost }] : []), ...(kin.length ? [{ label: 'Where our people live', pids: kin }] : []), ...(near.length ? [{ label: 'The best along the border', pids: near }] : [])],
    done: (l) => { planGoal(them, id, l); back(); }, cancel: back,
  });
}

export function WarGoals({ us, them }: { us: string; them: string }) {
  usePlan(); const g = planFor(us, them), why = goalWhyNot(them, g);
  return (
    <div className="war-goals" data-testid="war-goals"><h3>What is the war for?</h3>
      <div role="radiogroup" aria-label="What is the war for?">{GOAL_ORDER.map((id) => <button key={id} type="button" role="radio" aria-checked={g.id === id} data-goal={id} data-plain data-noorder onClick={() => planGoal(them, id, GOALS[id].picks ? (GOALS[g.id].picks ? g.pids : planFor(us, them).pids) : undefined)}><Painted name={GOALS[id].icon} size={32} /><span><b>{GOALS[id].label}</b>{GOALS[id].says}</span></button>)}</div>
      {GOALS[g.id].picks ? <p>{g.pids?.length ? <>{g.pids.map((p, i) => <span key={p}>{i ? ', ' : ''}<Place pid={p} /></span>)}. </> : null}{why && <b className="text-th-war">{why}. </b>}<button type="button" data-testid="goal-map" data-plain data-noorder className="page-link" onClick={() => pick(us, them, g.id, g.pids ?? [])}>Choose on the map</button></p> : null}
      <p className="text-th-muted">Reached when: {GOALS[g.id].how.toLowerCase()}. {GOALS[g.id].outrage > 1 ? 'The world takes this worse than a war for land.' : GOALS[g.id].outrage < 1 ? 'The world takes this better than a war for land.' : ''}</p>
    </div>
  );
}
