/** Crises and stories on the screen (docs/SPEC_SHIP.md 9): the one that runs, with the answers we gave, and those that are over. */
import { STORIES } from '@/config/stories';
import { gameDate } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { showPlace } from '@/store/askOrder';
import { stepOf, storyNow, useStories } from '@/store/stories';
import { useSimStore } from '@/store/simStore';
import { Painted } from '@/ui/icons/Painted';
import { Section } from '@/ui/kit';

/** The head of a question that belongs to a story: its picture, its name, and what we answered before. */
export function StoryHead({ tpl }: { tpl: string }) {
  const at = stepOf(tpl), live = useStories((s) => s.live);
  if (!at) return null;
  const S = STORIES[at.id];
  return (
    <div className="mb-2 flex items-center gap-3" data-testid="story-head">
      <Painted name={S.icon} size={48} />
      <div className="min-w-0 flex-1 leading-tight"><p className="text-th-label font-semibold text-th-muted">{S.label}</p>{live?.id === at.id && live.path.length > 0 && <p className="text-th-label text-th-muted">{live.path.join(', then ')}</p>}</div>
    </div>
  );
}
/** Between two questions: the story goes on. */
export function StoryRuns() {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useStories((s) => s.live);
  const now = storyNow();
  if (!now || now.turns === null) return null;
  return (
    <button data-noorder data-plain data-testid="story-runs" onClick={() => showPlace(now.pid)} title="Show it on the map" className="mb-3 flex w-full items-center gap-3 rounded-th bg-th-header p-3 text-left">
      <Painted name={now.icon} size={32} />
      <span className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{now.label}</b><span className="block text-th-label text-th-muted">{now.path.join(', then ')}</span></span>
      <span className="shrink-0 text-th-label text-th-muted">goes on in {turnsText(now.turns)}</span>
    </button>
  );
}
const TONE = { good: 'text-th-good', mixed: 'text-th-muted', bad: 'text-th-war' } as const, WORD = { good: 'Well ended', mixed: 'It passed', bad: 'It went badly' } as const;
/** What people still tell. */
export function StoriesTold() {
  const past = useStories((s) => s.past);
  if (!past.length) return null;
  return (
    <Section id="stories.told" title="What people still tell" summary={String(past.length)} defaultOpen>
      <ul data-testid="stories-told">{past.map((p) => (
        <li key={`${p.id}${p.at}`} className="flex gap-3 border-b border-th-hair py-2 last:border-b-0">
          <Painted name={STORIES[p.id].icon} size={32} />
          <div className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{p.title}</b><span className="block text-th-label">{p.says}</span><span className={`block text-th-label ${TONE[p.end]}`}>{WORD[p.end]}, {gameDate(p.at)}</span></div>
        </li>))}</ul>
    </Section>
  );
}
