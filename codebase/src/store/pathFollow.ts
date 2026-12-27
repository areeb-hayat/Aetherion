/** Weapons the player follows (docs/SPEC_WORKFLOWS.md 1): up to three; when the next step of one waits for our word, a notice says which, and its button opens the way. Kept with the factories (store/plants). */
import { gameDate } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePlants } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import '@/store/nuclearPath';
import { pathName, pathOf, type WeaponPath } from '@/store/weaponPath';

export const MOST_FOLLOWED = 3;
export const PATH_NOTICE = 'path:';
export const followed = (): string[] => Object.keys(usePlants.getState().follow ?? {});
/** What was told last: the step that waits, and how many there were. */
const mark = (p: WeaponPath): string => `${p.next ? `${p.next.id}/${p.next.tech ?? ''}` : ''}|${p.have}`;
const set = (id: string, m: string | null): void => usePlants.setState((s) => { const f = { ...s.follow }; if (m === null) delete f[id]; else f[id] = m; return { follow: f }; });
export function followPath(id: string, on: boolean): void {
  if (!on) set(id, null);
  else if (followed().length < MOST_FOLLOWED) set(id, mark(pathOf(id)));
}
/** At the end of a turn: which of them has come to a step that waits for us, and which is done. */
export function tellPaths(): void {
  if (!playerActor()) return;
  const say = (id: string, headline: string, detail: string) => useNotificationStore.getState().push({ id: `${PATH_NOTICE}${id}`, gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', kind: 'works', severity: 'MEDIUM', headline, detail, about: [playerActor()!] });
  for (const id of followed()) {
    const p = pathOf(id), m = mark(p), was = usePlants.getState().follow![id], had = Number(was.split('|')[1]);
    if (m === was) continue;
    if (p.have > had && !p.steps.some((s) => s.state === 'going')) { say(id, `${pathName(id)}: we have ${p.have === 1 ? 'our first' : p.have.toLocaleString('en-US')}`, 'The way is walked to its end. We follow it no longer.'); set(id, null); continue; }
    set(id, m);
    if (p.next && (p.next.act || p.next.lacks) && was.split('|')[0] !== m.split('|')[0]) say(id, `${pathName(id)}: ${p.next.title[0].toLowerCase()}${p.next.title.slice(1)}`, `The next step waits for our word. ${p.next.says}`);
  }
}
