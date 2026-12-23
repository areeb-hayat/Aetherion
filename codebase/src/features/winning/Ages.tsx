/** The three ages (docs/SPEC_SHIP.md 10): where we stand in the campaign, what each opens, and the great events. */
import { AGES, EVENTS, PROJECT_AGE, STORY_AGE, techAge, type AgeId } from '@/config/ages';
import { PROJECTS, type ProjectId } from '@/config/projects';
import { TECHS } from '@/config/research';
import { STORIES, type StoryId } from '@/config/stories';
import { gameDate } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { ageAt, ageStart, turnsUntil } from '@/store/age';
import { openTopic } from '@/store/askOrder';
import { paceNow } from '@/store/pace';
import { useSimStore } from '@/store/simStore';
import { useTurns } from '@/store/turns';
import { running, useWorldEvents, wordsOf } from '@/store/worldEvents';
import { Painted } from '@/ui/icons/Painted';
import { Button, Modal } from '@/ui/kit';

/** What an age opens, by kind. */
export function opensIn(i: AgeId): { projects: string[]; weapons: string[]; crises: string[] } {
  const of = <T extends string>(x: Partial<Record<T, AgeId>>) => (Object.keys(x) as T[]).filter((k) => x[k] === i);
  return {
    projects: of<ProjectId>(PROJECT_AGE).map((k) => PROJECTS[k].label),
    weapons: TECHS.filter((t) => techAge(t.year) === i && i > 0 && (t.branch === 'Arms' || t.branch === 'Security')).sort((a, b) => b.cost - a.cost).slice(0, 5).map((t) => t.name),
    crises: of<StoryId>(STORY_AGE).map((k) => STORIES[k].label),
  };
}
export function AgeStrip() {
  const h = useSimStore((s) => Math.floor(s.gameHours / 24) * 24); useWorldEvents((s) => s.past);
  const now = ageAt(h), turns = paceNow().turns, turn = h / 168, next = now < 2 ? ((now + 1) as AgeId) : null;
  return (
    <div data-testid="ages" className="mb-3 rounded-th bg-th-header p-3">
      <div className="flex gap-1">
        {AGES.map((a, i) => { const from = ageStart(i), to = i < 2 ? ageStart(i + 1) : turns; return (
          <div key={a.label} style={{ flexGrow: to - from, flexBasis: 0 }} className="min-w-0">
            <span className={`flex items-center gap-1 text-th-label ${i === now ? 'font-semibold' : 'text-th-muted'}`}><Painted name={a.icon} size={16} />{a.short}</span>
            <span className="mt-1 block h-2 rounded-full bg-th-hair"><span className="block h-full rounded-full bg-th-action" style={{ width: `${Math.max(0, Math.min(1, (turn - from) / (to - from))) * 100}%` }} /></span>
          </div>); })}
      </div>
      <p className="mt-2 text-th-label text-th-muted">{next ? `${AGES[next].label} begins in ${turnsText(turnsUntil(next, h))}` : AGES[2].says}</p>
      {running(h).map((e) => (
        <button key={e.id} data-noorder data-plain onClick={() => useWorldEvents.setState({ card: { event: e.id } })} className="mt-2 flex w-full items-center gap-2 border-t border-th-hair pt-2 text-left">
          <Painted name={EVENTS[e.id].icon} size={24} /><b className="min-w-0 flex-1 text-th-row">{EVENTS[e.id].label}</b><span className="text-th-label text-th-muted">{turnsText(Math.max(1, Math.ceil((e.until - h) / 168)))} more</span>
        </button>))}
    </div>
  );
}
function Opens({ title, list }: { title: string; list: string[] }) {
  return list.length ? <div className="min-w-0 flex-1"><p className="text-th-label font-semibold text-th-muted">{title}</p><ul className="mt-1 space-y-1">{list.map((x) => <li key={x} className="text-th-row">{x}</li>)}</ul></div> : null;
}
/** The card that tells of a new age or a great event: once, at the start of our turn. */
export function AgeCard() {
  const card = useWorldEvents((s) => s.card), past = useWorldEvents((s) => s.past), busy = useTurns((s) => s.running);
  if (!card || busy) return null;
  const close = () => useWorldEvents.setState({ card: null });
  if ('age' in card) {
    const a = AGES[card.age], o = opensIn(card.age);
    return (
      <Modal esc title={a.label} onClose={close} width="44rem">
        <div data-testid="age-card" className="space-y-4">
          <div className="flex items-center gap-4"><Painted name={a.icon} size={48} /><p className="font-title text-th-title">{a.says}</p></div>
          <div className="flex gap-6 border-t border-th-hair pt-3"><Opens title="New projects" list={o.projects} /><Opens title="New weapons to study" list={o.weapons} /><Opens title="New dangers" list={o.crises} /></div>
          <div className="flex justify-end gap-2"><Button data-noorder onClick={() => { close(); openTopic('build.projects'); }}>See the projects</Button><Button data-noorder kind="primary" onClick={close}>Go on</Button></div>
        </div>
      </Modal>
    );
  }
  const D = EVENTS[card.event], e = [...past].reverse().find((x) => x.id === card.event);
  if (!e) return null;
  return (
    <Modal esc title={D.label} onClose={close} width="40rem">
      <div data-testid="event-card" className="space-y-4">
        <div className="flex items-center gap-4"><Painted name={D.icon} size={48} /><p className="font-title text-th-title">{wordsOf(e, D.says)}</p></div>
        <ul className="space-y-1 border-t border-th-hair pt-3">{D.does.map((x) => <li key={x} className="text-th-row font-semibold">{wordsOf(e, x)}</li>)}</ul>
        <p className="text-th-row">{D.advice}</p>
        <div className="flex items-center justify-between"><span className="text-th-label text-th-muted">Until {gameDate(e.until)}</span><Button data-noorder kind="primary" onClick={close}>Go on</Button></div>
      </div>
    </Modal>
  );
}
