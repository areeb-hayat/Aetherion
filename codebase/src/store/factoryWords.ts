/** What a factory is called and what it is at, in words. Apart from store/factoryBoard, whose buttons lead all over the interface: the deal desk needs the words alone. */
import { DESIGNS, PLANTS } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { TECHS } from '@/config/research';
import { plantView, type Line } from '@/store/plants';
import { useWorldStore } from '@/store/worldStore';

const techBy = new Map(TECHS.map((t) => [t.id, t]));
/** The factory's own name: "Lahore aircraft factory". */
export function factoryName(id: string): string { const v = plantView(id); return v ? `${useWorldStore.getState().provinces.get(v.pid)?.name ?? 'Our'} ${BUILDING_BY_CODE.get(PLANTS[v.kind].code)!.name.toLowerCase()}` : 'Factory'; }
/** The top line: what it does now, in two words and a name. */
export function doing(id: string, /** What it goes back to after somebody else's order. */ own?: Pick<Line, 'design' | 'order' | 'study' | 'bomb'>): { word: string; what: string } {
  if (own) return own.study ? { word: 'Researching', what: techBy.get(own.study)?.name.toLowerCase() ?? '' } : own.bomb ? { word: 'Working on', what: 'nuclear warheads' } : own.order && own.order.done >= own.order.n ? { word: 'It rests', what: '' } : { word: 'Building', what: DESIGNS[own.design].name.toLowerCase() };
  const v = plantView(id); if (!v) return { word: 'Not at work', what: '' };
  if (v.level === 0) return { word: v.growing ? 'Growing into a weapons factory' : 'Makes ammunition only', what: '' };
  if (v.study) return { word: 'Researching', what: v.study.name.toLowerCase() };
  if (v.bomb?.on) return { word: v.bomb.made ? 'Building' : 'Working on', what: 'nuclear warheads' };
  return v.bar && v.rest !== 'order' ? { word: v.rest === 'paused' || v.rest === 'hurt' || v.rest === 'siege' || v.rest === 'held' ? 'Waiting' : v.rest === 'setting' ? 'Setting up for' : 'Building', what: v.name.toLowerCase() } : v.rest === 'setting' ? { word: 'Setting up for', what: v.name.toLowerCase() } : { word: 'It rests', what: '' };
}
