/**
 * ============================================================================
 *  AETHERION — PEOPLE  (pin P-021: personalities in every nation)
 * ============================================================================
 *  Fourteen offices in every sovereign nation (head, five ministers, four
 *  generals, two opposition figures, a party boss, a spy chief), each held by a
 *  person generated from the world seed (sim/people). Only CHANGES are saved:
 *  which generation holds an office, who has died or left, and the feed of
 *  events. Once a month every holder may die (age and health), retire, and the
 *  office is filled at once, with a plain-words reason by regime.
 *  Views for the screens: store/peopleViews.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { PEOPLE, ROLES, ROLE_BY_SLOT, type SlotId } from '@/config/people';
import { DEPENDENCIES } from '@/config/autonomy';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { personAt, vitalsOf, monthlyDeath, unit, YEAR_H, personId, parseId, SLOT_ORDER, type Person } from '@/sim/people';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';

export interface SlotRec { gen: number; salt: number; since: number; fam?: string }
export type PersonEventKind = 'appointed' | 'died' | 'retired' | 'dismissed' | 'assassinated' | 'coup' | 'scandal' | 'promoted';
export interface PersonEvent {
  id: number;
  at: number;
  nation: string;
  kind: PersonEventKind;
  personId: string;
  name: string;
  slot: SlotId;
  roleLabel: string;
  /** Plain words, one or two sentences. */
  text: string;
  successorId?: string;
}
export interface Gone { at: number; why: PersonEventKind; since: number; fam?: string }

interface State {
  epoch: number;
  lastMonth: number;
  slots: Record<string, SlotRec>;
  gone: Record<string, Gone>;
  events: PersonEvent[];
  seq: number;
  tick: (gameHours: number) => void;
  vacate: (nation: string, slot: SlotId, why: PersonEventKind, gameHours: number, text?: string, successorSalt?: number) => PersonEvent | null;
  reset: () => void;
}

const MONTH_H = 30 * 24;
const KEEP_GONE = 800;
/** Remember the newest people who left (enough to rebuild their cards); oldest forgotten. */
function trimGone(g: Record<string, Gone>): Record<string, Gone> {
  const ids = Object.keys(g);
  if (ids.length <= KEEP_GONE) return g;
  return Object.fromEntries(ids.sort((a, b) => g[b].at - g[a].at).slice(0, KEEP_GONE).map((i) => [i, g[i]]));
}
const key = (nation: string, slot: SlotId) => `${nation}|${slot}`;

let nationsMemo: { n: number; ids: string[] } | null = null;
/** Sovereign nations that get people: three-letter ids that are not dependencies. */
export function personNations(): string[] {
  const w = useWorldStore.getState();
  if (nationsMemo && nationsMemo.n === w.nations.size) return nationsMemo.ids;
  const ids = [...w.nations.keys()].filter((id) => /^[A-Z]{3}$/.test(id) && !DEPENDENCIES[id] && (w.nations.get(id)?.data.population ?? 1) > 0).sort();
  nationsMemo = { n: w.nations.size, ids };
  return ids;
}

/** Salts that make the starting people of one nation distinct (two ministers never share a name). Memoised: it is a pure function of the nation. */
const gen0 = new Map<string, Record<SlotId, number>>();
function startingSalts(nation: string, epoch: number): Record<SlotId, number> {
  const hit = gen0.get(nation);
  if (hit) return hit;
  const used = new Set<string>();
  const out = {} as Record<SlotId, number>;
  for (const slot of SLOT_ORDER) {
    let salt = 0;
    for (; salt < 40; salt++) if (!used.has(personAt(nation, slot, 0, salt, epoch, epoch).name)) break;
    out[slot] = salt;
    used.add(personAt(nation, slot, 0, salt, epoch, epoch).name);
  }
  gen0.set(nation, out);
  return out;
}

export function slotOf(nation: string, slot: SlotId): SlotRec {
  const s = usePeopleStore.getState();
  return s.slots[key(nation, slot)] ?? { gen: 0, salt: startingSalts(nation, s.epoch)[slot], since: s.epoch };
}

export function holderOf(nation: string, slot: SlotId): Person {
  const s = usePeopleStore.getState();
  const r = slotOf(nation, slot);
  return personAt(nation, slot, r.gen, r.salt, s.epoch, r.since, r.fam);
}

/** Person by id, current or past (people are functions of their id). */
export function personById(id: string): Person | null {
  const p = parseId(id);
  if (!p) return null;
  const s = usePeopleStore.getState();
  let since = s.epoch;
  let fam: string | undefined;
  if (p.gen > 0) {
    const past = s.gone[id];
    const rec = s.slots[key(p.nation, p.slot)];
    if (past) { since = past.since; fam = past.fam; }
    else if (rec && rec.gen === p.gen) { since = rec.since; fam = rec.fam; }
  }
  return personAt(p.nation, p.slot, p.gen, p.salt, s.epoch, since, fam);
}

export function successionText(nation: string, slot: SlotId, why: PersonEventKind, who: string, heir: string): string {
  const gov = governmentFor(nation);
  const fam = familyOf(gov);
  const role = ROLE_BY_SLOT[slot].label;
  const verb = why === 'died' ? 'dies in office' : why === 'retired' ? 'steps down' : why === 'dismissed' ? 'is dismissed' : why === 'assassinated' ? 'is assassinated' : 'is removed';
  if (slot === 'head') {
    const how = /Monarch/i.test(gov) ? 'The crown passes to' : fam === 'ELECTORAL' ? 'The constitution puts in place, until the next vote,' : fam === 'CLOSED' ? 'The inner circle names' : 'The ruling coalition settles on';
    return `${who}, ${role.toLowerCase()}, ${verb}. ${how} ${heir}.`;
  }
  return `${who}, ${role}, ${verb}. ${heir} takes the office.`;
}

export const usePeopleStore = create<State>()(
  persist(
    (set, get) => ({
      epoch: 0,
      lastMonth: 0,
      slots: {},
      gone: {},
      events: [],
      seq: 0,

      vacate: (nation, slot, why, gameHours, text, successorSalt) => {
        const s = get();
        const cur = holderOf(nation, slot);
        const rec = slotOf(nation, slot);
        const fam = familyOf(governmentFor(nation));
        // The next holder: a new face, distinct from everyone now in office in that nation.
        const names = new Set(SLOT_ORDER.map((sl) => holderOf(nation, sl).name));
        let salt = successorSalt ?? 0;
        let next = personAt(nation, slot, rec.gen + 1, salt, s.epoch, gameHours, fam);
        if (successorSalt === undefined) {
          for (salt = 0; salt < 40; salt++) {
            next = personAt(nation, slot, rec.gen + 1, salt, s.epoch, gameHours, fam);
            if (!names.has(next.name)) break;
          }
        }
        const ev: PersonEvent = {
          id: s.seq + 1, at: gameHours, nation, kind: why, personId: cur.id, name: cur.name, slot, roleLabel: ROLE_BY_SLOT[slot].label,
          text: text ?? successionText(nation, slot, why, cur.name, next.name), successorId: next.id,
        };
        set({
          seq: ev.id,
          slots: { ...s.slots, [key(nation, slot)]: { gen: rec.gen + 1, salt, since: gameHours, fam } },
          gone: trimGone({ ...s.gone, [cur.id]: { at: gameHours, why, since: rec.since, fam: rec.fam } }),
          events: [...s.events, ev].slice(-PEOPLE.keepEvents),
        });
        const me = playerActor();
        if (nation === me || slot === 'head') {
          useNotificationStore.getState().push({
            id: crypto.randomUUID(), gameDate: gameDate(gameHours), category: 'GLOBAL',
            severity: slot === 'head' ? 'MEDIUM' : 'INFO', headline: `${useWorldStore.getState().nations.get(nation)?.name ?? nation}: ${ROLE_BY_SLOT[slot].label} ${why === 'died' ? 'has died' : why === 'assassinated' ? 'assassinated' : 'replaced'}`, detail: ev.text,
          });
        }
        return ev;
      },

      tick: (gameHours) => {
        const s = get();
        if (s.epoch === 0 && Object.keys(s.slots).length === 0 && s.lastMonth === 0) set({ epoch: gameHours, lastMonth: Math.floor(gameHours / MONTH_H) });
        const now = Math.floor(gameHours / MONTH_H);
        const from = Math.max(get().lastMonth + 1, now - PEOPLE.maxCatchupMonths + 1);
        if (now <= get().lastMonth) return;
        for (let m = from; m <= now; m++) {
          const at = m * MONTH_H;
          for (const nation of personNations()) {
            for (const slot of SLOT_ORDER) {
              const rec = slotOf(nation, slot);
              const v = vitalsOf(nation, slot, rec.gen, rec.salt, get().epoch, rec.since);
              const age = (at - v.born) / YEAR_H;
              const id = v.key;
              if (unit(id, 'death', m) < monthlyDeath(age, v.health)) get().vacate(nation, slot, 'died', at);
              else if (age > PEOPLE.retireAge && unit(id, 'retire', m) < 1 - Math.pow(1 - PEOPLE.retirePerYear, 1 / 12)) get().vacate(nation, slot, 'retired', at);
            }
          }
        }
        set({ lastMonth: now });
      },

      reset: () => {
        nationsMemo = null;
        gen0.clear();
        set({ epoch: useSimStore.getState().gameHours, lastMonth: Math.floor(useSimStore.getState().gameHours / MONTH_H), slots: {}, gone: {}, events: [], seq: 0 });
      },
    }),
    {
      name: 'aetherion-people',
      version: 1,
      storage: deferredStorage(),
      partialize: (s) => ({ epoch: s.epoch, lastMonth: s.lastMonth, slots: s.slots, gone: s.gone, events: s.events, seq: s.seq }),
    },
  ),
);

export { ROLES, personId };
