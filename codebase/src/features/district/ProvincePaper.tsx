/** The whole of a province on one paper (docs/SPEC_REALISM.md 14.1): its people, what it makes and why it grows, what it brings us, what it costs, what else it gives. Every figure is the one the
 *  treasury books (store/provinceBooks); a line opens what it speaks of. */
import type { ReactNode } from 'react';
import { ENGINES, type EngineId } from '@/config/provinceGrowth';
import type { TopicId } from '@/config/hud';
import { resourceById } from '@/config/resources';
import { compact, money } from '@/lib/format';
import { isCoastal } from '@/sim/infrastructure';
import { unrestBand } from '@/sim/unrest';
import { useNow } from '@/features/hud/useNow';
import { openTopic } from '@/store/askOrder';
import { developmentsAt, placeLift, placeParts, provinceDev } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { poolOf } from '@/store/manpower';
import { usePoliticsStore } from '@/store/politicsStore';
import { bookOf, wouldEarn } from '@/store/provinceBooks';
import { growthOfProvince, peopleOf, shareOf } from '@/store/provinceLife';
import { incomeOf, outputOfProvince } from '@/store/townLife';
import { controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { takenShare } from '@/store/zoneHold';
import { StepsHere } from './NextSteps';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { useSections } from '@/ui/kit';

const WEEKS = 52;
const turn = (v: number): string => `${v < 0 ? '−' : '+'}${money(Math.abs(v) / WEEKS)}`;
const pts = (v: number, d = 1): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}`;

/** Bring a part of this card into view, opened. */
export function toPart(section: string): void {
  useSections.setState((s) => ({ open: { ...s.open, [section]: true } }));
  requestAnimationFrame(() => document.querySelector(`[data-section="${section}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}
const PART: Record<EngineId, () => void> = { work: () => toPart('card.development'), trade: () => toPart('card.development'), people: () => toPart('card.development'), calm: () => toPart('card.stability'), visitors: () => document.querySelector('[data-testid="landmark-card"]')?.scrollIntoView({ behavior: 'smooth' }), room: () => toPart('card.ground') };

function Block({ icon, title, value, children }: { icon: PaintedName; title: string; value?: ReactNode; children: ReactNode }) {
  return <section className="border-t-th border-th-line pt-1"><h3 className="flex min-h-8 items-center gap-2 text-th-row font-semibold"><Painted name={icon} size={20} /><span className="flex-1">{title}</span>{value}</h3>{children}</section>;
}
function Line({ says, value, tone, go }: { says: ReactNode; value: ReactNode; tone?: 'good' | 'war'; go?: () => void }) {
  const inside = <><span className="min-w-0 flex-1 text-th-muted">{says}</span><b className={`shrink-0 tabular-nums ${tone === 'war' ? 'text-th-war' : tone === 'good' ? 'text-th-good' : ''}`}>{value}</b></>;
  return go ? <button data-noorder data-plain onClick={go} className="flex min-h-8 w-full items-center gap-2 border-t border-th-hair bg-transparent py-1 text-left text-th-row hover:bg-th-header">{inside}</button> : <div className="flex min-h-8 items-center gap-2 border-t border-th-hair py-1 text-th-row">{inside}</div>;
}
const topic = (id: TopicId) => () => openTopic(id);

/** People, economy: what anyone can see of a place. */
function Seen({ pid, ours }: { pid: number; ours: boolean }) {
  const p = useWorldStore.getState().provinces.get(pid)!, g = growthOfProvince(pid), people = peopleOf(pid), d = provinceDev(pid), unrest = usePoliticsStore.getState().unrestOf(p), made = ours ? bookOf(pid).output : outputOfProvince(pid);
  const more = people * (g.people / 100);
  return (
    <>
      <Block icon="people" title="People" value={<b className="tabular-nums">{compact(people)}</b>}>
        <Line says="In a year, if it goes on so" value={`${more < 0 ? '−' : '+'}${compact(Math.abs(more))}`} tone={more < 0 ? 'war' : undefined} />
        {ours && <Line says="Out of work" value={compact(d.unemployed)} />}
        <Line says="Mood" value={{ calm: 'Calm', uneasy: 'Uneasy', volatile: 'Close to trouble', critical: 'About to revolt' }[unrestBand(unrest)]} tone={unrest >= 50 ? 'war' : undefined} go={() => toPart('card.stability')} />
      </Block>
      <Block icon="growth" title="Economy" value={<b className="tabular-nums">{money(made)} a year</b>}>
        <Line says="Made for each person" value={`$${Math.round(ours && people > 0 ? made / people : incomeOf(pid)).toLocaleString('en-US')}`} />
        <Line says={`Grows a year (the country ${pts(g.country)}%)`} value={`${pts(g.rate)}%`} tone={g.rate < 0 ? 'war' : 'good'} />
        {g.built > 0.05 && <Line says="Of that, what was built here" value={pts(g.built)} go={() => toPart('card.development')} />}
        {g.pushes.filter((x) => Math.abs(x.points) >= 0.05).slice(0, 3).map((x) => <Line key={x.says} says={x.says} value={pts(x.points)} tone={x.points < 0 ? 'war' : 'good'} go={PART[x.engine]} />)}
        <p className="border-t border-th-hair py-1 text-th-label text-th-muted" title={g.pushes.map((x) => `${ENGINES[x.engine].label}: ${x.says} ${pts(x.points)}`).join('\n')}>What pushes it most, in points a year. {g.own >= 0.05 ? 'It pulls ahead of the rest of the country.' : g.own <= -0.05 ? 'It falls behind the rest of the country.' : 'It keeps up with the country.'}</p>
      </Block>
    </>
  );
}

export function ProvincePaper({ pid }: { pid: number }) {
  useNow();
  const p = useWorldStore.getState().provinces.get(pid), me = playerActor() ?? '', holder = controllerOf(pid);
  if (!p?.nationId || p.isSea || !(p.data.population > 0)) return null;
  if (holder !== me) {
    const w = wouldEarn(pid), raw = Object.entries(p.data.resources ?? {}).filter(([, n]) => n > 0).map(([id]) => (resourceById.get(id)?.name ?? id).toLowerCase());
    return (
      <div data-testid="province-paper" className="mb-2">
        <Seen pid={pid} ours={false} />
        {p.nationId !== me && w.ours > 0 && <Block icon="money" title="If it were ours">
          <Line says="Taken in a war, its people angry" value={`${turn(w.taken)} a turn`} />
          <Line says="As a province like any other" value={`${turn(w.ours)} a turn`} />
          {raw.length > 0 && <Line says="In its ground" value={raw.slice(0, 4).join(', ')} />}
        </Block>}
      </div>
    );
  }
  const b = bookOf(pid), part = placeParts(me).get(pid), lift = placeLift(me), taken = p.nationId !== me, share = takenShare(pid, me), men = poolOf(me).cap * shareOf(pid).people, d = provinceDev(pid), standing = developmentsAt(pid).length;
  const research = (part?.research ?? 0) * lift.research, power = part?.power ?? 0;
  return (
    <div data-testid="province-paper" className="mb-2">
      <StepsHere pid={pid} />
      <Seen pid={pid} ours />
      <Block icon="money" title="Brings us a turn" value={<b className="tabular-nums text-th-good">{turn(b.earns)}</b>}>
        <Line says="Taxes" value={turn(b.tax)} go={topic('nation.budget')} />
        {b.resources / WEEKS >= 1000 && <Line says="What the state takes of its raw goods" value={turn(b.resources)} go={topic('stocks')} />}
        <Line says={isCoastal(p) ? 'Trade and its port' : 'Trade'} value={turn(b.trade)} go={topic('trade')} />
        {b.visitors > 0 && <Line says="Visitors to its sights" value={turn(b.visitors)} go={PART.visitors} />}
        {taken && <p className="border-t border-th-hair py-1 text-th-label" data-testid="taken-share">We get {Math.round(share * 100)}% of what it would give as our own. Its people do not work for a foreign army: police, soldiers and time calm them, and more of it comes in.</p>}
      </Block>
      <Block icon="trade" title="Costs us a turn" value={<b className="tabular-nums text-th-war">{turn(-(b.works + b.police + b.soldiers))}</b>}>
        <Line says={standing ? 'Keeping up its works and roads' : 'Keeping up its roads'} value={turn(-b.works)} go={() => toPart('card.development')} />
        {b.police > 0 && <Line says="Police on its streets" value={turn(-b.police)} go={topic('army.ground')} />}
        {b.soldiers > 0 && <Line says="Pay of the new units standing here" value={turn(-b.soldiers)} go={topic('army.forces')} />}
        <Line says={<b className="text-th-ink">Left for the country</b>} value={turn(b.left)} tone={b.left < 0 ? 'war' : 'good'} go={topic('nation.budget')} />
      </Block>
      <Block icon="soldiers" title="Also gives us">
        <Line says="People of service age" value={compact(men)} go={topic('army.people')} />
        {research > 0 && <Line says="Research points a year" value={`+${Math.round(research)}`} go={topic('build.research')} />}
        {Math.abs(power) >= 0.005 && <Line says={power > 0 ? 'Power' : 'Power it uses'} value={`${Math.abs(power).toFixed(2)} GW`} go={topic('nation.industry')} />}
        {d.unrest <= -0.5 && <Line says="Calm, from what is built here" value={`−${Math.abs(d.unrest).toFixed(0)} unrest`} go={() => toPart('card.stability')} />}
        {d.jobs >= 1 && <Line says="Jobs in what is built here" value={compact(d.jobs)} />}
      </Block>
    </div>
  );
}
