/** The paper tag of what is being built, made or studied: its sign, its name, a bar and the turns left (docs/SPEC_CLEAR_PLAY.md 9c). From farther off one for a province: how many, and the bar of what is done next. */
import type { ReactNode } from 'react';
import { openTopic, showPlace, showUnit, showWorks } from '@/store/askOrder';
import { openBase } from '@/store/basePanel';
import { openFactory } from '@/store/factoryOpen';
import { mapControl } from '@/map/mapControl';
import type { InstallationKind } from '@/config/installations';
import type { WorkMark } from '@/store/warMap';
import { leftSays, type WorkTag as Tag } from '@/store/workTags';
import { useWorldStore } from '@/store/worldStore';
import { Painted, Studied } from '@/ui/icons/Painted';
import './work.css';

/** The card behind a tag. */
export function openTag(x: Tag): void {
  if (!x.own || x.opens === 'place') return showPlace(x.pid);
  if (x.opens === 'factory') return openFactory(x.ref, x.kind === 'study' ? 'research' : 'build');
  if (x.opens === 'works') return showWorks(x.pid, x.ref);
  if (x.opens === 'base') return openBase(x.pid, x.ref as InstallationKind);
  if (x.opens === 'unit') return showUnit(x.ref);
  openTopic('build.research');
}
export const TagSign = ({ x, size }: { x: Pick<Tag, 'sign' | 'kind'>; size: 16 | 20 | 24 }) => (x.kind === 'study' ? <Studied name={x.sign} size={size} /> : <Painted name={x.sign} size={size} />);
const Bar = ({ x }: { x: Tag }) => <span className="work-bar" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={x.part}><i className={x.stop ? 'work-off' : ''} style={{ width: `${Math.round(Math.max(0.04, x.part) * 100)}%` }} /></span>;

export function WorkTag({ m, children }: { m: WorkMark; children: (face: ReactNode, go: () => void) => ReactNode }) {
  const x = m.first, more = m.count > 1, edge = x.own ? undefined : { borderLeft: `5px solid ${useWorldStore.getState().nations.get(x.nation)?.color}` };
  const go = () => (m.near && !more ? openTag(x) : mapControl.focus(m.at[0], m.at[1], 'close'));
  return <>{children(m.near ? (
    <span className={`work-tag ${x.stop ? 'work-stop' : ''}`} style={edge}>
      <TagSign x={x} size={24} /><span className="work-mid"><b>{x.name}</b><Bar x={x} /></span><em>{leftSays(x)}</em>
      {more && <i className="work-more">+{m.count - 1}</i>}
    </span>
  ) : (
    <span className={`work-tag work-small ${m.stopped ? 'work-stop' : ''}`} style={edge}>
      {more ? <b>{m.count}</b> : <TagSign x={x} size={16} />}<Bar x={x} />
      {m.stopped > 0 && <i className="work-more work-halt">!</i>}
    </span>
  ), go)}</>;
}
