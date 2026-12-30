/** The whole of a province on one paper (docs/SPEC_REALISM.md 14.1): its people, what it makes and why it grows, what it brings us, what it costs, what else it gives. Every figure is the one the
 *  treasury books (store/provinceBooks); a line opens what it speaks of. */
import { openPage } from '@/store/pages';
import { PeoplesHere } from '@/features/pages/PeoplesPage';
import { contentOf, supportOf, type Cause } from '@/store/peoples';
import { LACKS } from '@/config/placeNeeds';
import { lacksAt, mindOf, mindSays } from '@/store/placeNeeds';
import type { ReactNode } from 'react';
import { showPlace } from '@/store/askOrder';
import { deadIn } from '@/store/census';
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
import { growthOfProvince, movingOf, peopleOf, shareOf } from '@/store/provinceLife';
import { incomeOf, outputOfProvince } from '@/store/townLife';
import { controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { takenShare } from '@/store/zoneHold';
import { openPlace } from '@/store/desk';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

const WEEKS = 52;
const turn = (v: number): string => `${v < 0 ? '−' : '+'}${money(Math.abs(v) / WEEKS)}`;
const pts = (v: number, d = 1): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}`;

const PART: Record<EngineId, () => void> = { work: () => openPlace('buildings'), trade: () => openPlace('buildings'), people: () => openPlace('buildings'), calm: () => openPlace('people'), visitors: () => openPlace('overview'), room: () => openPlace('overview') };

function Block({ icon, title, value, children }: { icon: PaintedName; title: string; value?: ReactNode; children: ReactNode }) {
  return <section className="border-t-th border-th-line pt-1"><h3 className="flex min-h-8 items-center gap-2 text-th-row font-semibold"><Painted name={icon} size={20} /><span className="flex-1">{title}</span>{value}</h3>{children}</section>;
}
function Line({ says, value, tone, go }: { says: ReactNode; value: ReactNode; tone?: 'good' | 'war'; go?: () => void }) {
  const inside = <><span className="min-w-0 flex-1 text-th-muted">{says}</span><b className={`shrink-0 tabular-nums ${tone === 'war' ? 'text-th-war' : tone === 'good' ? 'text-th-good' : ''}`}>{value}</b></>;
  return go ? <button data-noorder data-plain onClick={go} className="flex min-h-8 w-full items-center gap-2 border-t border-th-hair bg-transparent py-1 text-left text-th-row hover:bg-th-header">{inside}</button> : <div className="flex min-h-8 items-center gap-2 border-t border-th-hair py-1 text-th-row">{inside}</div>;
}
const topic = (id: TopicId) => () => openTopic(id);

/** Who moves here or away in a turn, where to, and what would keep them. */
function Movers({ pid }: { pid: number }) {
  const m = movingOf(pid), n = Math.abs(m.net), w = useWorldStore.getState().provinces, away = m.net < 0; if (n < 1) return <Line says="Nobody moves here or away" value="0" />;
  return (
    <div data-testid="movers">
      <Line says={away ? 'People leave, a turn' : 'People come, a turn'} value={`${away ? '−' : '+'}${compact(Math.round(n))}`} tone={away ? 'war' : 'good'} />
      {m.with.map((x) => <Line key={x.pid} says={<span className="pl-4">{away ? 'to' : 'from'} {w.get(x.pid)?.name}</span>} value={compact(Math.round(x.n))} go={() => showPlace(x.pid)} />)}
      {m.keep.length > 0 && <p className="border-t border-th-hair py-1 text-th-label" data-testid="movers-keep">What would keep them: {m.keep.slice(0, 3).map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join('; ')}.</p>}
    </div>
  );
}

const supportParts = (pid: number): Cause[] => { const l: Cause[] = []; supportOf(pid, l); return l; };
/** People, economy: what anyone can see of a place. */
function Seen({ pid, ours, part }: { pid: number; ours: boolean; part: Part }) {
  const p = useWorldStore.getState().provinces.get(pid)!, g = growthOfProvince(pid), people = peopleOf(pid), d = provinceDev(pid), unrest = usePoliticsStore.getState().unrestOf(p), made = ours ? bookOf(pid).output : outputOfProvince(pid);
  const more = people * (g.people / 100);
  return (
    <>
      {part === 'people' && <Block icon="people" title="People" value={<b className="tabular-nums">{compact(people)}</b>}>
        <Line says="Grows a year" value={`${pts(g.people)}%, ${more < 0 ? '−' : '+'}${compact(Math.abs(more))}`} tone={more < 0 ? 'war' : 'good'} />
        <Line says="Births less deaths" value={`${pts(g.births)}%`} tone={g.births < 0 ? 'war' : undefined} />
        {g.birthWhy.map((x) => <Line key={x.says} says={<span className="pl-4">{x.says}</span>} value={pts(x.points)} tone={x.points < 0 ? 'war' : 'good'} />)}
        <Movers pid={pid} />
        {deadIn(pid) >= 1 && <Line says="Killed so far" value={compact(deadIn(pid))} tone="war" />}
        {ours && <Line says="Out of work" value={compact(d.unemployed)} />}
        <Line says="Mood" value={{ calm: 'Calm', uneasy: 'Uneasy', volatile: 'Close to trouble', critical: 'About to revolt' }[unrestBand(unrest)]} tone={unrest >= 50 ? 'war' : undefined} go={() => openPlace('people')} />
      </Block>}
      {part === 'people' && controllerOf(pid) === playerActor() && <div className="deed-here" data-testid="place-deeds">{ours && <button data-plain data-noorder type="button" className="page-two" onClick={() => openPage({ kind: 'found', pid })}>Found a new town…</button>}<button data-plain data-noorder type="button" className="page-two" onClick={() => openPage({ kind: 'raze', pid })}>Raze the town…</button></div>}
      {part === 'people' && ours && <Lacking pid={pid} />}
      {part === 'people' && <Block icon="faith" title="Peoples and faiths"><PeoplesHere pid={pid} ours={ours} /><Line says="How content they are" value={`${Math.round(contentOf(pid))} of 100`} tone={contentOf(pid) < 40 ? 'war' : undefined} /><Line says={ours ? 'Behind our government' : 'Behind their government'} value={`${Math.round(supportOf(pid))} of 100`} tone={supportOf(pid) < 35 ? 'war' : undefined} />{ours && supportParts(pid).slice(0, 4).map((x) => <Line key={x.label} says={<span className="pl-4">{x.label}</span>} value={pts(x.points, 0)} tone={x.points < 0 ? 'war' : 'good'} />)}</Block>}
      {part === 'economy' && <Block icon="growth" title="Economy" value={<b className="tabular-nums">{money(made)} a year</b>}>
        <Line says="Made for each person" value={`$${Math.round(ours && people > 0 ? made / people : incomeOf(pid)).toLocaleString('en-US')}`} />
        <Line says={`Grows a year (the country ${pts(g.country)}%)`} value={`${pts(g.rate)}%`} tone={g.rate < 0 ? 'war' : 'good'} />
        {g.built > 0.05 && <Line says="Of that, what was built here" value={pts(g.built)} go={() => openPlace('buildings')} />}
        {g.pushes.filter((x) => Math.abs(x.points) >= 0.05).slice(0, 3).map((x) => <Line key={x.says} says={x.says} value={pts(x.points)} tone={x.points < 0 ? 'war' : 'good'} go={PART[x.engine]} />)}
        <p className="border-t border-th-hair py-1 text-th-label text-th-muted" title={g.pushes.map((x) => `${ENGINES[x.engine].label}: ${x.says} ${pts(x.points)}`).join('\n')}>What pushes it most, in points a year. {g.own >= 0.05 ? 'It pulls ahead of the rest of the country.' : g.own <= -0.05 ? 'It falls behind the rest of the country.' : 'It keeps up with the country.'}</p>
      </Block>}
    </>
  );
}

/** What it misses, the worst first; a tap opens the building that ends it. */
function Lacking({ pid }: { pid: number }) {
  const l = lacksAt(pid).filter((x) => x.size >= 0.25).slice(0, 5), says = mindSays(pid), mind = mindOf(pid); if (!l.length && !says) return null;
  return (
    <Block icon="build" title="What it lacks">
      {says && <Line says={says} value={mind > 0 ? 'They stand by us' : 'They hold it against us'} tone={mind > 0 ? 'good' : 'war'} />}
      {l.map((x) => <Line key={x.id} says={<><b>{LACKS[x.id].short}</b><span className="block text-th-label text-th-muted">{x.says}</span></>} value={x.size >= 0.75 ? 'Badly' : x.size >= 0.5 ? 'Much' : 'Some'} tone={x.size >= 0.75 ? 'war' : undefined} go={LACKS[x.id].codes.length ? () => openPage({ kind: 'build', pid, code: x.code }) : undefined} />)}
    </Block>
  );
}
export type Part = 'people' | 'economy';
export function ProvincePaper({ pid, part }: { pid: number; part: Part }) {
  useNow();
  const p = useWorldStore.getState().provinces.get(pid), me = playerActor() ?? '', holder = controllerOf(pid);
  if (!p?.nationId || p.isSea || !(p.data.population > 0)) return null;
  if (holder !== me) {
    const w = wouldEarn(pid), raw = Object.entries(p.data.resources ?? {}).filter(([, n]) => n > 0).map(([id]) => (resourceById.get(id)?.name ?? id).toLowerCase());
    return (
      <div data-testid="province-paper">
        <Seen pid={pid} ours={false} part={part} />
        {part === 'economy' && p.nationId !== me && w.ours > 0 && <Block icon="money" title="If it were ours">
          <Line says="Taken in a war, its people angry" value={`${turn(w.taken)} a turn`} />
          <Line says="As a province like any other" value={`${turn(w.ours)} a turn`} />
          {raw.length > 0 && <Line says="In its ground" value={raw.slice(0, 4).join(', ')} />}
        </Block>}
      </div>
    );
  }
  const b = bookOf(pid), gives = placeParts(me).get(pid), lift = placeLift(me), taken = p.nationId !== me, share = takenShare(pid, me), men = poolOf(me).cap * shareOf(pid).people, d = provinceDev(pid), standing = developmentsAt(pid).length;
  const research = (gives?.research ?? 0) * lift.research, power = gives?.power ?? 0;
  if (part === 'people') return (
    <div data-testid="province-paper">
      <Seen pid={pid} ours part="people" />
      <Line says="People of service age" value={compact(men)} go={topic('army.people')} />
      {d.jobs >= 1 && <Line says="Jobs in what is built here" value={compact(d.jobs)} />}
      {d.unrest <= -0.5 && <Line says="Calm, from what is built here" value={`−${Math.abs(d.unrest).toFixed(0)} unrest`} go={() => openPlace('buildings')} />}
    </div>
  );
  return (
    <div data-testid="province-paper" className="contents">
      <Seen pid={pid} ours part="economy" />
      <Block icon="money" title="Brings us a turn" value={<b className="tabular-nums text-th-good">{turn(b.earns)}</b>}>
        <Line says="Taxes" value={turn(b.tax)} go={topic('nation.budget')} />
        {b.resources / WEEKS >= 1000 && <Line says="What the state takes of its raw goods" value={turn(b.resources)} go={topic('stocks')} />}
        <Line says={isCoastal(p) ? 'Trade and its port' : 'Trade'} value={turn(b.trade)} go={topic('trade')} />
        {b.visitors > 0 && <Line says="Visitors to its sights" value={turn(b.visitors)} go={PART.visitors} />}
        {taken && <p className="border-t border-th-hair py-1 text-th-label" data-testid="taken-share">We get {Math.round(share * 100)}% of what it would give as our own. Its people do not work for a foreign army: police, soldiers and time calm them, and more of it comes in.</p>}
      </Block>
      <Block icon="trade" title="Costs us a turn" value={<b className="tabular-nums text-th-war">{turn(-(b.works + b.police + b.soldiers))}</b>}>
        <Line says={standing ? 'Keeping up its works and roads' : 'Keeping up its roads'} value={turn(-b.works)} go={() => openPlace('buildings')} />
        {b.police > 0 && <Line says="Police on its streets" value={turn(-b.police)} go={topic('army.ground')} />}
        {b.soldiers > 0 && <Line says="Pay of the new units standing here" value={turn(-b.soldiers)} go={topic('army.forces')} />}
        <Line says={<b className="text-th-ink">Left for the country</b>} value={turn(b.left)} tone={b.left < 0 ? 'war' : 'good'} go={topic('nation.budget')} />
      </Block>
      {(research > 0 || Math.abs(power) >= 0.005) && <Block icon="research" title="Also gives us">
        {research > 0 && <Line says="Research points a year" value={`+${Math.round(research)}`} go={topic('build.research')} />}
        {Math.abs(power) >= 0.005 && <Line says={power > 0 ? 'Power' : 'Power it uses'} value={`${Math.abs(power).toFixed(2)} GW`} go={topic('nation.industry')} />}
      </Block>}
    </div>
  );
}
