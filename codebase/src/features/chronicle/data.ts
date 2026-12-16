/** The chronicle's data: ONE adapter. Today it records what the game already
 *  announces (event log, people news, live wars). When darth's timeline view
 *  lands (BOARD P-032 H1/H2) only this file changes. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useWorldStore } from '@/store/worldStore';

export type Kind = 'war' | 'diplomacy' | 'politics' | 'economy' | 'people' | 'other';
export interface Entry { id: string; at: number; kind: Kind; title: string; detail?: string; mine: boolean; big: boolean }
export interface WarRecord {
  id: string; name: string; attacker: string; defender: string; allies: [string[], string[]];
  since: number; ended?: number; front: number; weariness: [number, number];
}

/** Newest first; ordinary entries are thinned first so the big ones survive. */
const KEEP = 600;

interface State {
  nation: string | null;
  lastAt: number;
  entries: Entry[];
  wars: WarRecord[];
}
export const useChronicle = create<State>()(
  persist(() => ({ nation: null, lastAt: 0, entries: [], wars: [] }) as State, { name: 'aetherion.chronicle.v1' }),
);

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

function kindOf(category: string): Kind {
  const c = category.toUpperCase();
  if (/WAR|MILITARY|NUCLEAR/.test(c)) return 'war';
  if (/DIPLOM|TREATY|UN/.test(c)) return 'diplomacy';
  if (/POLIT|INTERNAL|INTEL/.test(c)) return 'politics';
  if (/ECON/.test(c)) return 'economy';
  return 'other';
}

function ordinal(n: number): string {
  return ['', 'Second ', 'Third ', 'Fourth ', 'Fifth '][n] ?? `${n + 1}th `;
}

export function record(): void {
  const now = useSimStore.getState().gameHours;
  const me = useSessionStore.getState().playerNation;
  if (!me) return;
  let { nation, entries, wars, lastAt } = useChronicle.getState();
  // a different campaign, or an older save loaded: forget what has not happened yet
  if (nation !== me) { entries = []; wars = []; }
  else if (now < lastAt) {
    entries = entries.filter((e) => e.at <= now);
    wars = wars.filter((w) => w.since <= now).map((w) => (w.ended !== undefined && w.ended > now ? { ...w, ended: undefined } : w));
  }

  const seen = new Set(entries.map((e) => e.id));
  const fresh: Entry[] = [];
  const mineName = nationName(me);
  for (const e of useNotificationStore.getState().log) {
    const id = `log:${e.id}:${e.gameDate}:${e.headline}`;
    if (seen.has(id)) continue;
    fresh.push({
      id, at: now, kind: kindOf(e.category), title: e.headline, detail: e.detail,
      mine: `${e.headline} ${e.detail ?? ''}`.includes(mineName),
      big: e.severity === 'CRITICAL' || e.severity === 'HIGH',
    });
  }
  for (const p of usePeopleStore.getState().events) {
    const id = `people:${p.id}:${p.personId}:${p.at}`;
    if (seen.has(id)) continue;
    fresh.push({ id, at: p.at, kind: 'people', title: `${p.name}, ${p.roleLabel}`, detail: p.text, mine: p.nation === me, big: p.kind !== 'appointed' });
  }

  const live = useDiplomacyStore.getState().wars;
  const liveKeys = new Set<string>();
  wars = wars.slice();
  for (const [key, w] of Object.entries(live)) {
    const id = `${key}@${w.since}`;
    liveKeys.add(id);
    const i = wars.findIndex((x) => x.id === id);
    const before = wars.filter((x) => x.id !== id && x.since < w.since && [x.attacker, x.defender].sort().join() === [w.attacker, w.defender].sort().join()).length;
    const rec: WarRecord = {
      id, name: `${ordinal(before)}${nationName(w.attacker)}–${nationName(w.defender)} War`,
      attacker: w.attacker, defender: w.defender, allies: [w.attackerAllies, w.defenderAllies],
      since: w.since, front: w.front, weariness: [w.attackerExhaustion, w.defenderExhaustion],
    };
    if (i < 0) wars.unshift(rec); else wars[i] = rec;
  }
  wars = wars.map((w) => (w.ended === undefined && !liveKeys.has(w.id) ? { ...w, ended: now } : w));

  let all = [...fresh, ...entries].sort((a, b) => b.at - a.at);
  if (all.length > KEEP) {
    let spare = all.length - KEEP;
    for (let i = all.length - 1; i >= 0 && spare > 0; i--) if (!all[i].big && !all[i].mine) { all.splice(i, 1); spare--; }
    all = all.slice(0, KEEP);
  }
  useChronicle.setState({ nation: me, lastAt: now, entries: all, wars });
}

/** Keep the chronicle up to date while a campaign runs. Returns the stopper. */
export function startChronicle(): () => void {
  record();
  const timer = window.setInterval(record, 1500);
  return () => window.clearInterval(timer);
}

export { nationName };
