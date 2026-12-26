/** What we built ourselves joins the landmarks of the world here (config/landmarks), and leaves them again with the campaign. Knows only the runs it is given. */
import { create } from 'zustand';
import { setOurs, type Landmark } from '@/config/landmarks';
import { WONDER_FORMS } from '@/config/ourWonder';
import type { OwnWonder, Run } from '@/store/projects';

/** Goes up whenever one is begun, rises, stands or is given up: what stands on the ground listens to it. */
export const useOurWonders = create<{ rev: number }>()(() => ({ rev: 0 }));
let was = '';
export function syncWonders({ runs, wonders }: { runs: Run[]; wonders: OwnWonder[] }): void {
  const going = runs.filter((r) => r.own && r.stage > 0), word = wonders.length || going.length ? JSON.stringify([wonders, going.map((r) => [r.id, r.stage])]) : '';
  if (word === was) return;
  was = word;
  setOurs(wonders.map((w): Landmark => ({ piece: w.piece, pid: w.pid, city: w.city, name: w.name, kind: WONDER_FORMS[w.form].kind, says: w.says })),
    going.map((r): Landmark => ({ piece: r.stage > 1 ? 'ourRising' : 'ourWorks', pid: r.pid, city: r.own!.city, name: r.own!.name, kind: WONDER_FORMS[r.own!.form].kind, says: 'It is being built.' })));
  useOurWonders.setState((s) => ({ rev: s.rev + 1 }));
}
