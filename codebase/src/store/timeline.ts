/**
 * THE CHRONICLE (queue H1/H2): a persistent, versioned timeline of everything
 * that happened, with unique names, and full records for battles, wars and
 * treaties. Fed by `watch` (a daily diff of wars, treaties, regime changes,
 * people events) and `recordBattle` (landWar). Read through `timeline(...)`.
 *
 * Names are place + kind + ordinal ("Second Battle of Sikasso"), unique by a
 * registry that survives save/load. Everything is derived from game state, no
 * randomness, so a reload replays the same names.
 */
import { pairKey } from '@/sim/diplomacy';
import { soldiersLost } from '@/store/manpower';
import { create } from 'zustand';
import { turnWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { TIMELINE as T } from '@/config/timeline';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useRegimeStore } from '@/store/regimeStore';
import { usePeopleStore } from '@/store/peopleStore';
import { capitalProvinceOf } from '@/sim/territory';
import { TREATY_LABEL } from '@/config/diplomacy';
import { REPORT } from '@/config/notices';
import type { ReportSection } from '@/types';
import { gameDate } from '@/lib/format';

/** How many died, as a newspaper writes it. */
export const lives = (n: number): string => (n < 1 ? 'no' : n < 100 ? 'fewer than 100' : `about ${(n < 10_000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000).toLocaleString('en-US')}`);

export type TimelineCategory = 'war' | 'diplomacy' | 'politics' | 'economy' | 'people' | 'disaster' | 'tech';
export interface BattleRecord { kind: 'battle'; pid: number; attacker: string; defender: string; attackers: number; defenders: number; commanders: { attacker?: string; defender?: string }; days: number; casualties: { attackerMilitary: number; defenderMilitary: number; civilian: number }; resolution: string; districtChanged: boolean; war?: string; /** Fought between ships: nobody counts the crews. */ sea?: true; /** The full report, for our own latest battles (S10). */ report?: ReportSection[] }
export interface WarRecord { kind: 'war'; attacker: string; defender: string; attackerAllies: string[]; defenderAllies: string[]; since: number; until?: number; days?: number; battles: string[]; casualties: { military: number; civilian: number }; districtsChanged: number; resolution?: string; front: number }
export interface TreatyRecord { kind: 'treaty'; parties: string[]; treaty: string; terms: string[]; signed: number; expiry?: number; breaches: string[]; endedBy?: string; ended?: number }
export type Record_ = BattleRecord | WarRecord | TreatyRecord;
export interface TimelineEntry {
  id: string; at: number; date: string; name: string; category: TimelineCategory; nations: string[]; pid?: number;
  importance: 1 | 2 | 3; summary: string; detail: string; links: string[]; record?: Record_;
}

interface State {
  entries: TimelineEntry[];
  names: Record<string, number>;
  seq: number;
  /** Diff memory. */
  wars: Record<string, { id: string; front: number; attacker: string; defender: string }>;
  treaties: Record<string, string>; // "pair|TYPE" -> entry id
  lastRegime: number; lastPeople: number;
  record: (e: Omit<TimelineEntry, 'id' | 'date'>) => TimelineEntry;
  watch: (gameHours: number) => void;
  patch: (id: string, f: (e: TimelineEntry) => TimelineEntry) => void;
  reset: () => void;
}

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const placeOf = (nation: string) => { const c = capitalProvinceOf(nation); return (c !== null && useWorldStore.getState().provinces.get(c)?.name) || nm(nation); };
const pName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'the front';
const ord = (n: number) => T.ordinals[n] ?? `${n}th`;
const year = (h: number) => Math.floor(h / 8766);
import { SIM } from '@/config/gameConfig';

/** "Battle of X" the first time, "Second Battle of X" after. */
function unique(s: State, base: string, pre: string): [string, Record<string, number>] {
  const n = (s.names[base] ?? 0) + 1;
  return [n === 1 ? `${pre}${base}` : `${ord(n)} ${pre}${base}`.replace(/^(\w+) (The |the )/, '$1 '), { ...s.names, [base]: n }];
}

const initial = () => ({ entries: [] as TimelineEntry[], names: {} as Record<string, number>, seq: 0, wars: {}, treaties: {}, lastRegime: 0, lastPeople: 0 });

export const useTimeline = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),
      reset: () => set(initial()),
      record: (e) => {
        const s = get();
        const entry: TimelineEntry = { ...e, id: `T${s.seq + 1}`, date: gameDate(e.at) };
        let entries = [...s.entries, entry];
        const minors = entries.filter((x) => x.importance === 1);
        if (minors.length > T.keepMinor) { const drop = new Set(minors.slice(0, minors.length - T.keepMinor).map((x) => x.id)); entries = entries.filter((x) => !drop.has(x.id)); }
        set({ entries, seq: s.seq + 1 });
        return entry;
      },
      patch: (id, f) => set((s) => ({ entries: s.entries.map((x) => (x.id === id ? f(x) : x)) })),

      watch: (gameHours) => {
        const s = get();
        const d = useDiplomacyStore.getState();
        // -- wars start and end
        const wars = { ...s.wars };
        let changed = false;
        for (const [pk, w] of Object.entries(d.wars)) {
          if (!wars[pk]) {
            const place = placeOf(w.defender);
            const cur = get();
            const base = `${nm(w.attacker)}–${nm(w.defender)} War`;
            const [name, names] = unique(cur, base, '');
            set({ names });
            const e = get().record({ at: gameHours, name, category: 'war', nations: [w.attacker, w.defender], importance: 3,
              summary: `${nm(w.attacker)} goes to war with ${nm(w.defender)}.`, detail: `${nm(w.attacker)} attacked ${nm(w.defender)}${d.casusBelli[`${w.attacker}>${w.defender}`] ? '' : ' without a reason for war'}. Allies: ${[...w.attackerAllies, ...w.defenderAllies].map(nm).join(', ') || 'none yet'}. The first target is near ${place}.`, links: [],
              record: { kind: 'war', attacker: w.attacker, defender: w.defender, attackerAllies: [...w.attackerAllies], defenderAllies: [...w.defenderAllies], since: gameHours, battles: [], casualties: { military: 0, civilian: 0 }, districtsChanged: 0, front: 0 } });
            wars[pk] = { id: e.id, front: 0, attacker: w.attacker, defender: w.defender };
            changed = true;
          } else if (wars[pk].front !== w.front) { wars[pk] = { ...wars[pk], front: w.front }; changed = true; }
        }
        for (const [pk, rec] of Object.entries(wars)) {
          if (d.wars[pk]) continue;
          const f = rec.front;
          const win = f >= 0 ? rec.attacker : rec.defender, lose = f >= 0 ? rec.defender : rec.attacker;
          const a = Math.abs(f);
          const resolution = a >= T.decisiveFront ? `decisive victory for ${nm(win)}` : a >= T.marginalFront ? `marginal victory for ${nm(win)}` : 'stalemate ended by armistice';
          get().patch(rec.id, (e) => {
            const r = e.record as WarRecord;
            return { ...e, summary: `${e.name}: ${resolution}.`, detail: `${e.detail} It ended after ${turnWord(Math.round((gameHours - r.since) / 24))} in ${resolution}${a >= T.marginalFront ? `; ${nm(lose)} lost` : ''}. ${r.battles.length} battles, ${lives(r.casualties.military)} soldiers and ${lives(r.casualties.civilian)} civilians dead.`, record: { ...r, until: gameHours, days: Math.round((gameHours - r.since) / 24), resolution, front: f } };
          });
          delete wars[pk]; changed = true;
        }
        if (changed) set({ wars });
        // -- treaties signed and ended
        const tre = { ...get().treaties };
        let tchanged = false;
        const seen = new Set<string>();
        for (const [pk, list] of Object.entries(d.treaties)) {
          for (const t of list) {
            const k = `${pk}|${t}`; seen.add(k);
            if (tre[k]) continue;
            const [a, b] = pk.split('|');
            const [name, names] = unique(get(), `${TREATY_LABEL[t]} of ${nm(a)} and ${nm(b)}`, ''); // each kind is counted by itself
            set({ names });
            const e = get().record({ at: gameHours, name, category: 'diplomacy', nations: [a, b], importance: T.loud.includes(t as never) ? 3 : 2,
              summary: `${nm(a)} and ${nm(b)} sign ${/^[aeiou]/i.test(TREATY_LABEL[t]) ? 'an' : 'a'} ${TREATY_LABEL[t].toLowerCase()}.`, detail: `${TREATY_LABEL[t]} between ${nm(a)} and ${nm(b)}. It holds until either side breaks it or goes to war with the other.`, links: [],
              record: { kind: 'treaty', parties: [a, b], treaty: TREATY_LABEL[t], terms: [TREATY_LABEL[t]], signed: gameHours, breaches: [] } });
            tre[k] = e.id; tchanged = true;
          }
        }
        for (const [k, id] of Object.entries(tre)) {
          if (seen.has(k)) continue;
          const [pk] = k.split('|' + k.split('|')[2]);
          const war = !!d.wars[pk];
          get().patch(id, (e) => { const r = e.record as TreatyRecord; return { ...e, summary: `${e.summary} It ${war ? 'was broken by war' : 'lapsed'}.`, record: { ...r, ended: gameHours, endedBy: war ? 'war' : 'lapsed or cancelled', breaches: war ? [...r.breaches, `War broke out in ${year(gameHours) + 1}`] : r.breaches } }; });
          delete tre[k]; tchanged = true;
        }
        if (tchanged) set({ treaties: tre });
        // -- government changes
        const rh = useRegimeStore.getState().history;
        const fresh = rh.filter((c) => c.at > get().lastRegime).reverse();
        for (const c of fresh) {
          const coup = c.came === 'coup' || /coup/i.test(c.why);
          const nat = c.id.split(':')[0];
          const [name, names] = unique(get(), `${coup ? 'Coup' : c.came === 'election' ? 'Election' : c.came === 'struggle' ? 'Struggle for power' : 'Revolution'} of ${year(c.at) + SIM.epoch.year} in ${nm(nat)}`, 'The ');
          set({ names });
          get().record({ at: c.at, name, category: 'politics', nations: [nat], importance: 3, summary: c.why, detail: `${nm(nat)} moves from ${c.from} to ${c.to}. ${c.why}`, links: [] });
        }
        if (fresh.length) set({ lastRegime: Math.max(...fresh.map((c) => c.at)) });
        // -- people
        const pe = usePeopleStore.getState().events;
        const newer = pe.filter((e) => e.id > get().lastPeople).reverse();
        for (const e of newer) get().record({ at: e.at, name: e.name, category: 'people', nations: [e.nation], importance: e.slot === 'head' ? 2 : 1, summary: e.text, detail: e.text, links: [e.personId] });
        if (newer.length) set({ lastPeople: Math.max(...newer.map((e) => e.id)) });
      },
    }),
    { name: 'aetherion-timeline', version: 1, storage: deferredStorage(), partialize: (s) => ({ entries: s.entries, names: s.names, seq: s.seq, wars: s.wars, treaties: s.treaties, lastRegime: s.lastRegime, lastPeople: s.lastPeople }) as never },
  ),
);

/** A battle that has ended (called by landWar). Also feeds the war's own record. */
export function recordBattle(b: Omit<BattleRecord, 'kind'> & { at: number }): TimelineEntry {
  soldiersLost(b.attacker, b.casualties.attackerMilitary, pairKey(b.attacker, b.defender));
  soldiersLost(b.defender, b.casualties.defenderMilitary, pairKey(b.attacker, b.defender));
  const st = useTimeline.getState();
  const [name, names] = unique(st, pName(b.pid), 'Battle of ');
  useTimeline.setState({ names });
  const { at, ...rec } = b;
  const warEntry = Object.values(st.wars).find((w) => (w.attacker === b.attacker && w.defender === b.defender) || (w.attacker === b.defender && w.defender === b.attacker));
  const dead = lives(rec.casualties.attackerMilitary + rec.casualties.defenderMilitary);
  const e = st.record({ at, name, category: 'war', nations: [b.attacker, b.defender], pid: b.pid, importance: rec.districtChanged ? 2 : 1,
    summary: `${name}: ${rec.resolution}.`, detail: `${nm(b.attacker)} attacked ${nm(b.defender)} at ${pName(b.pid)} with ${b.attackers} formations against ${b.defenders}. ${turnWord(rec.days)} of fighting${rec.sea ? ' at sea' : `; ${dead} soldiers and ${lives(rec.casualties.civilian)} civilians dead`}. ${rec.resolution}.`, links: warEntry ? [warEntry.id] : [],
    record: { kind: 'battle', ...rec, war: warEntry?.id } });
  if (rec.report) {
    const told = useTimeline.getState().entries.filter((x) => x.record?.kind === 'battle' && x.record.report), old = new Set(told.slice(0, Math.max(0, told.length - REPORT.keep)).map((x) => x.id));
    if (old.size) useTimeline.setState((s) => ({ entries: s.entries.map((x) => (old.has(x.id) ? { ...x, record: { ...(x.record as BattleRecord), report: undefined } } : x)) }));
  }
  if (warEntry) useTimeline.getState().patch(warEntry.id, (w) => { const r = w.record as WarRecord; return { ...w, links: [...w.links, e.id], record: { ...r, battles: [...r.battles, e.id], casualties: { military: r.casualties.military + rec.casualties.attackerMilitary + rec.casualties.defenderMilitary, civilian: r.casualties.civilian + rec.casualties.civilian }, districtsChanged: r.districtsChanged + (rec.districtChanged ? 1 : 0) } }; });
  return e;
}

export interface TimelineQuery { scope?: 'world' | 'mine'; category?: TimelineCategory; nation?: string; from?: number; to?: number; limit?: number; cursor?: number }
/** Newest first. `next` is the cursor for the next page, or null. */
export function timeline(q: TimelineQuery = {}): { entries: TimelineEntry[]; next: number | null; total: number } {
  const me = playerActor();
  const all = useTimeline.getState().entries;
  const hit: TimelineEntry[] = [];
  for (let i = all.length - 1; i >= 0; i--) {
    const e = all[i];
    if (q.scope === 'mine' && me && !e.nations.includes(me)) continue;
    if (q.category && e.category !== q.category) continue;
    if (q.nation && !e.nations.includes(q.nation)) continue;
    if (q.from !== undefined && e.at < q.from) continue;
    if (q.to !== undefined && e.at > q.to) continue;
    hit.push(e);
  }
  const start = q.cursor ?? 0, limit = q.limit ?? 50;
  return { entries: hit.slice(start, start + limit), next: start + limit < hit.length ? start + limit : null, total: hit.length };
}
export const entryById = (id: string) => useTimeline.getState().entries.find((e) => e.id === id) ?? null;
