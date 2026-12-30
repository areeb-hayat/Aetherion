/**
 * A fallen capital (docs/SPEC_DOMINATION.md 15): the government moves to the next largest town it still holds, and support, money and Influence take a heavy blow. The same for every
 * country. When the old capital is ours again, the government goes home.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SEAT } from '@/config/victories';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate, money } from '@/lib/format';
import { seatWork } from '@/sim/seats';
import { capitalProvinceOf, firstSeatOf } from '@/sim/territory';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiMoney, aiPay } from '@/store/aiTreasury';
import { playerActor } from '@/store/diplomacyStore';
import { pushUnrest } from '@/store/emblemStore';
import { deed } from '@/store/home';
import { influenceOf, payInfluence } from '@/store/influence';
import { useNotificationStore } from '@/store/notificationStore';
import { losePrestige } from '@/store/prestige';
import { peopleOf } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { nameInWorld, useVictories } from '@/store/victories';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface State { /** Where each government sits that had to leave. */ moved: Record<string, number>; /** When its capital last fell: the blow comes once in a while, however often the town changes hands. */ fell: Record<string, number> }
const fresh = (): State => ({ moved: {}, fell: {} });
export const useSeats = create<State>()(persist(fresh, { name: 'aetherion-seats', version: 1, storage: deferredStorage<State>() }));
export const resetSeats = (): void => useSeats.setState(fresh(), true);
seatWork.of = (n) => useSeats.getState().moved[n];

const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
/** Whatever is reckoned from the capitals is reckoned anew. */
const changed = () => useWorldStore.setState((s) => ({ sovereigntyRev: s.sovereigntyRev + 1 }));
const say = (h: number, severity: 'CRITICAL' | 'HIGH' | 'INFO', headline: string, detail: string, pid: number, about: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', kind: 'war', severity, headline, detail, pid, about: [about] });

/** The next largest town `n` still holds. */
export function nextSeat(n: string, lost: number): number | null {
  return provincesOf(n).filter((p) => p !== lost && controllerOf(p) === n).sort((a, b) => peopleOf(b) - peopleOf(a) || a - b)[0] ?? null;
}
function falls(n: string, pid: number, to: string, h: number): void {
  const us = n === playerActor(), next = nextSeat(n, pid), again = h - (useSeats.getState().fell[n] ?? -Infinity) < SEAT.restTurns * 168; if (next === null) return;
  useSeats.setState((s) => ({ moved: { ...s.moved, [n]: next }, fell: again ? s.fell : { ...s.fell, [n]: h } })); changed();
  if (again) { if (us) say(h, 'CRITICAL', `${place(pid)} has fallen`, `The government moves on to ${place(next)}.`, next, to); return; }
  const cash = Math.max(0, us ? useSimStore.getState().treasury : aiMoney(n)) * SEAT.money, voice = influenceOf(n) * SEAT.influence;
  if (us) { spendTreasury(cash, 'seized'); deed(-SEAT.support, `${place(pid)}, our capital, fell`); losePrestige(SEAT.prestige, 'Our capital fell'); }
  else { aiPay(n, cash); useVictories.setState((s) => ({ fame: { ...s.fame, [n]: Math.max(0, nameInWorld(n) - SEAT.prestige) } })); }
  payInfluence(n, voice, us ? { why: 'Our capital fell', at: h } : undefined); pushUnrest(n, SEAT.unrest);
  if (us) say(h, 'CRITICAL', `Our capital has fallen: ${place(pid)}`, `${nm(to)} holds it. The government moves to ${place(next)}. We lose ${money(cash)}, half of our Influence and much support.`, next, to);
  else say(h, to === playerActor() ? 'HIGH' : 'INFO', `The capital of ${nm(n)} has fallen`, `${to === playerActor() ? 'We hold' : `${nm(to)} holds`} ${place(pid)}. The government flees to ${place(next)}.`, pid, n);
}
/** Once a day, after the battles. */
export function seatsDay(h: number): void {
  const control = useUnitStore.getState().control, all = useWorldStore.getState().provinces;
  for (const [k, holder] of Object.entries(control)) { const pid = Number(k), n = all.get(pid)?.nationId; if (n && holder !== n && capitalProvinceOf(n) === pid) falls(n, pid, holder, h); }
  for (const [n, at] of Object.entries(useSeats.getState().moved)) {
    const home = firstSeatOf(n), theirs = home !== null && controllerOf(home) === n;
    // home again; or the land was signed away, and what is left has its own largest town
    if (!theirs && all.get(at)?.nationId === n) continue;
    useSeats.setState((s) => { const { [n]: _, ...moved } = s.moved; return { moved }; }); changed();
    if (theirs && n === playerActor()) { deed(SEAT.home, `The government is back in ${place(home)}`); say(h, 'HIGH', `${place(home)} is our capital again`, 'The government goes home. The streets are full.', home, n); }
  }
}
