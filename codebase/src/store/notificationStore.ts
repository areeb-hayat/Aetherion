/** What the player is told (TDD Ch.09; S10). The log keeps every event. The cards on screen show only what concerns our own country, one card for each kind of
 *  thing in a turn; questions stand alone on top until they are answered. Rules: config/notices, store/noticeRules. */
import { placeOf } from '@/store/pings';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { NOTICES, type NoticeKind } from '@/config/notices';
import { isOurs, kindOf, struckLine } from '@/store/noticeRules';
import type { GameEvent, Severity } from '@/types';

interface NotificationState {
  /** Places where something happened that nobody has looked at yet: a sign stands there until it is seen. */
  marks: Mark[];
  /** They have been seen. */
  see: (pids: readonly number[]) => void;
  toasts: Notice[]; // waiting to be opened or dismissed, oldest first
  log: GameEvent[]; // rolling history (capped)
  push: (e: GameEvent) => void;
  /** Take a card away, or one report off a card. */
  dismiss: (id: string) => void;
  /** Called as a turn is ended: a card nobody opens lasts the turns of its kind. */
  /** The turn's report holds what only had to be read: that leaves the desk. */
  reported: () => void;
  age: () => void;
  /** Questions that have been answered, or have lapsed, leave the screen: `open` holds the ids still waiting. */
  settle: (open: ReadonlySet<string>) => void;
}

/** A card: its gravest report in front, everything it holds in `items` (newest first), and how many more turns it stays. */
export type Notice = GameEvent & { kind: NoticeKind; items: GameEvent[]; left: number };
export interface Mark { id: string; pid: number; headline: string; kind: NoticeKind; severity: Severity; sign?: string; left: number }
/** Turns a sign stands there if nobody looks, and how many stand at most. */
const MARK = { turns: 6, most: 60 };
/** What is worth a sign on the map: ours, with a place, and more than a line for the book. One for each kind of thing and place. */
function marked(marks: Mark[], e: GameEvent): Mark[] {
  const kind = kindOf(e); if (e.pid === undefined || e.quiet || GRAVE[e.severity] < GRAVE.MEDIUM || kind === 'account' || !isOurs(e)) return marks;
  return [{ id: e.id, pid: e.pid, headline: e.headline, kind, severity: e.severity, sign: e.sign, left: MARK.turns }, ...marks.filter((m) => m.pid !== e.pid || m.kind !== kind)].slice(0, MARK.most);
}
const WAITING_CAP = 40;

const LOG_CAP = 200;
/** Of the log, what goes into a save: the last few turns, so an opened game still has its reports. */
const LOG_KEPT = 80;

/** Reports from the world desk (other nations' moves): one line a day with a count in the log. */
export const WORLD_DESK = 'Reported from the world desk. No answer is needed.';
const desk = new Map<string, { id: string; count: number }>();

const GRAVE: Record<Severity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };
/** Questions whose end is known by name: these leave when the matter is closed. */
const ASKS = /^(offer|decide|plea|trade|made):/;

/** A turn is being played. Between turns every event answers something the player just did, so even a small one is shown. */
let playing = false;
/** Counts turns, so that the reports of one turn share a card. */
let round = 0;
export const setPlaying = (v: boolean) => { playing = v; };

function card(kind: NoticeKind, items: GameEvent[]): Notice {
  const front = items.reduce((a, b) => (GRAVE[b.severity] > GRAVE[a.severity] ? b : a));
  const def = NOTICES[kind];
  return { ...front, id: def.alone ? front.id : `card:${kind}`, headline: items.length > 1 ? (kind === 'strikes' ? struckLine(items) : `${items.length} ${def.many}`) : front.headline, kind, items, left: def.turns };
}
/** The card without one of its reports; nothing if that was the last. */
const without = (t: Notice, gone: (id: string) => boolean): Notice[] => {
  const items = t.items.filter((x) => !gone(x.id));
  return items.length === t.items.length ? [t] : items.length ? [{ ...card(t.kind, items), left: t.left }] : [];
};
/** The round each kind's card was begun in: a new turn's reports replace the old card, unless its kind gathers. */
const begun = new Map<NoticeKind, number>();

function shown(toasts: Notice[], e: GameEvent): Notice[] {
  const kind = kindOf(e), def = NOTICES[kind];
  if (e.quiet || !isOurs(e) || (playing && def.card === 'weighty' && GRAVE[e.severity] < GRAVE.MEDIUM)) return toasts;
  if (def.alone) return [...toasts.filter((t) => t.id !== e.id && (kind !== 'account' || t.kind !== kind)), card(kind, [e])].slice(-WAITING_CAP);
  const old = toasts.find((t) => t.kind === kind), same = old && (def.gathers || begun.get(kind) === round);
  begun.set(kind, round);
  return [...toasts.filter((t) => t.kind !== kind), card(kind, [e, ...(same ? old.items.filter((x) => x.id !== e.id) : [])])].slice(-WAITING_CAP);
}

export const useNotificationStore = create<NotificationState>()(persist((set): NotificationState => ({
  toasts: [],
  marks: [],
  log: [],
  push: (e0) => {
    const e = e0.pid === undefined && e0.detail !== WORLD_DESK ? { ...e0, pid: placeOf(e0.headline, e0.detail) } : e0;
    set((s) => {
      if (e.detail === WORLD_DESK) {
        const own = desk.get(e.gameDate);
        if (own && s.log.some((x) => x.id === own.id)) {
          own.count++;
          const merged: GameEvent = { ...e, id: own.id, headline: `World desk: ${own.count} moves today`, detail: `Latest: ${e.headline}.` };
          return { log: s.log.map((x) => (x.id === own.id ? merged : x)) };
        }
        desk.set(e.gameDate, { id: e.id, count: 1 });
        return { log: [e, ...s.log].slice(0, LOG_CAP) };
      }
      // the same thing at the same place again: one line that counts, on the card and in the log
      const had = e.folds ? s.log.find((x) => x.folds && x.headline === e.headline) : undefined;
      if (had) {
        const times = (had.times ?? 1) + 1, here = e.struck && begun.get('strikes') === round ? s.toasts.find((t) => t.kind === 'strikes')?.items.find((x) => x.id === had.id)?.struck : undefined, again: GameEvent = { ...e, id: had.id, times, ...(e.struck && here ? { struck: { by: e.struck.by, n: (here.n ?? 1) + 1, bases: here.bases + e.struck.bases, works: here.works + e.struck.works, units: here.units + e.struck.units } } : {}), detail: `${(e.detail ?? '').trim()} ${times} times so far.`.trim() };
        return { toasts: shown(s.toasts, again), marks: marked(s.marks, again), log: [again, ...s.log.filter((x) => x.id !== had.id)] };
      }
      // a question asked again when a save is opened is the same question: it keeps its line
      return { toasts: shown(s.toasts, e), marks: marked(s.marks, e), log: s.log.some((x) => x.id === e.id && x.headline === e.headline) ? s.log.map((x) => (x.id === e.id ? e : x)) : [e, ...s.log].slice(0, LOG_CAP) };
    });
  },
  see: (pids) => set((s) => { const marks = s.marks.filter((m) => !pids.includes(m.pid)); return marks.length === s.marks.length ? s : { marks }; }),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.flatMap((t) => (t.id === id ? [] : without(t, (x) => x === id))) })),
  reported: () => set((s) => ({ toasts: s.toasts.flatMap((t) => (['answer', 'offers', 'made'].includes(t.kind) ? [t] : t.items.some((x) => x.id === 'below-zero') ? without(t, (id) => id !== 'below-zero') : [])) })),
  age: () => { round++; set((s) => ({ marks: s.marks.flatMap((m) => (m.left > 1 ? [{ ...m, left: m.left - 1 }] : [])), toasts: s.toasts.flatMap((t) => (t.left > 1 ? [{ ...t, left: t.left - 1 }] : [])) })); },
  settle: (open) => set((s) => {
    const next = s.toasts.flatMap((t) => (t.kind === 'answer' || t.kind === 'offers' || t.kind === 'made' ? without(t, (id) => ASKS.test(id) && !open.has(id)) : [t]));
    return next.length === s.toasts.length && next.every((t, i) => t === s.toasts[i]) ? s : { toasts: next };
  }),
}), { name: 'aetherion-notices', version: 1, storage: deferredStorage<{ log: GameEvent[]; marks: Mark[] }>(), partialize: (s) => ({ log: s.log.slice(0, LOG_KEPT), marks: s.marks }) }));
