/** Recruiting at one of our bases takes the card on the right until something else is picked. */
import { create } from 'zustand';
import type { InstallationKind } from '@/config/installations';
import { useUIStore } from '@/store/uiStore';
import { playerActor } from '@/store/diplomacyStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useFactory } from '@/store/factoryOpen';

export const useBasePanel = create<{ pid: number | null; kind: InstallationKind | null; /** Whose it is, when it is not ours. */ of: string | null }>(() => ({ pid: null, kind: null, of: null }));

/** Recruiting at our base here; `kind` = only what that base raises. */
export function openBase(pid: number, kind: InstallationKind | null = null, of: string | null = null) {
  useUnitMarkerStore.setState({ selectedUnit: null, group: [] });
  useUIStore.setState({ selectedProvinceId: null, topic: null, thing: null, subject: null, pick: null, confirm: null });
  useBasePanel.setState({ pid, kind, of: of === playerActor() ? null : of });
}
// picking anything else takes the card back
const shut = () => { if (useBasePanel.getState().pid !== null) useBasePanel.setState({ pid: null }); };
useUnitMarkerStore.subscribe((s) => { if (s.selectedUnit || s.group.length > 1) shut(); });
useUIStore.subscribe((s, p) => { if ((s.selectedProvinceId !== null && s.selectedProvinceId !== p.selectedProvinceId) || (s.lens !== p.lens && !s.topic) || (s.thing && s.thing !== p.thing) || (s.subject && s.subject !== p.subject)) shut(); });

/** One step back: the order waiting, the question on the map, the card. Says whether there was anything to put away. */
export function stepBack(): boolean {
  const ui = useUIStore.getState(), m = useUnitMarkerStore.getState();
  if (ui.confirm) ui.setConfirm(null);
  else if (ui.pick) ui.setPick(null);
  else if (ui.topic) ui.openTopic(null);
  else if (ui.subject) ui.openSubject(null);
  else if (ui.thing) { if (ui.thing.kind === 'works') useUIStore.setState({ thing: null }); else ui.openThing(null); }
  else if (useFactory.getState().ready) useFactory.setState({ ready: false });
  else if (useBasePanel.getState().pid !== null) shut();
  else if (m.group.length > 1) m.setGroup([]);
  else if (m.selectedUnit) m.selectUnit(null);
  else if (ui.selectedProvinceId !== null) useUIStore.setState({ selectedProvinceId: null });
  else return false;
  return true;
}
