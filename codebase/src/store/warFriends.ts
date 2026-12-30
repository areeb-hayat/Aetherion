/** Friends in a war (docs/SPEC_DOMINATION.md 12.4b): whoever likes one side well turns cold, week by week, towards the other: regard falls (and with it the sale of arms), trade shrinks and stops, passage and bases are closed.
 *  The closer the friend, and the more the other side is to blame, the further it goes. When the war is over it fades. */
import { gameDate } from '@/lib/format';
import { COLD, coldOf } from '@/sim/coldChannel';
import { addOpinionTerm } from '@/sim/fearChannel';
import { pactPartnersOf } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import type { War } from '@/sim/war';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { endLease } from '@/store/leases';
import { useNotificationStore } from '@/store/notificationStore';
import { useOverseasStore } from '@/store/overseas';
import { useSimStore } from '@/store/simStore';
import { putCold as put, useWarFriends } from '@/store/warCold';
import { useWorldStore } from '@/store/worldStore';

addOpinionTerm((a, b) => -COLD.regard * coldOf(a, b), 'They are at war with a friend');

const D = () => useDiplomacyStore.getState(), nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
/** How close a friend it is: its regard without what this war already did to it. */
const close = (a: string, x: string, sworn: ReadonlySet<string>): number => !D().opinionAbove(a, x, COLD.from - COLD.regard * coldOf(a, x)) ? 0 : Math.max(0, Math.min(1, (D().opinionOf(a, x) + COLD.regard * coldOf(a, x) - COLD.from) / (COLD.full - COLD.from))) * (sworn.has(a) ? 1.3 : 1);
/** How far `a`, a friend of `x`, would go against `y`. `blame`: how much of it is y's doing. */
function goal(a: string, x: string, y: string, blame: number, sworn: ReadonlySet<string>): number {
  const c = close(a, x, sworn); if (c <= 0) return 0;
  return Math.max(0, Math.min(1, c * (0.4 + 0.8 * blame) - Math.max(0, D().opinionOf(a, y) + COLD.regard * coldOf(a, y)) / 160));
}
/** The aggressor carries the blame, the less the better its reason was. */
const blames = (cause: number): { attacker: number; defender: number } => ({ attacker: 1 - 0.6 * cause, defender: 0.5 * cause });
const outside = (w: Pick<War, 'attacker' | 'defender' | 'attackerAllies' | 'defenderAllies'>): string[] => { const wd = useWorldStore.getState().nations, inIt = new Set([w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies]); return [...wd.keys()].filter((n) => !inIt.has(n) && isSovereign(n)); };

export interface Friend { who: string; cold: number; does: 'shuts out' | 'cools' }
const rank = (l: { who: string; cold: number }[]): Friend[] => l.filter((f) => f.cold >= 0.1).sort((a, b) => b.cold - a.cold).map((f) => ({ ...f, does: f.cold >= COLD.trade ? 'shuts out' : 'cools' }));
/** Before a war is declared: whose friends would do what. */
export function friendsIf(by: string, on: string): { ours: Friend[]; theirs: Friend[] } {
  const b = blames(D().hasCasusBelli(by, on) ? 0.7 : 0), who = outside({ attacker: by, defender: on, attackerAllies: [], defenderAllies: [] }), us = new Set(pactPartnersOf(by)), them = new Set(pactPartnersOf(on));
  return { ours: rank(who.map((a) => ({ who: a, cold: goal(a, by, on, b.defender, us) }))), theirs: rank(who.map((a) => ({ who: a, cold: goal(a, on, by, b.attacker, them) }))) };
}

export function warFriendsWeek(): void {
  const was = useWarFriends.getState().cold, want: Record<string, number> = {}, why: Record<string, string> = {}, me = playerActor();
  for (const w of Object.values(D().wars)) {
    const b = blames(w.cause ?? (w.unprovoked ? 0 : 0.5)), out = outside(w), at = new Set(pactPartnersOf(w.attacker)), df = new Set(pactPartnersOf(w.defender));
    for (const a of out) {
      const x = goal(a, w.defender, w.attacker, b.attacker, df), y = goal(a, w.attacker, w.defender, b.defender, at);
      // a friend of both keeps out of it
      const [foe, friend, v] = x >= y ? [w.attacker, w.defender, x - y] : [w.defender, w.attacker, y - x], k = `${a}>${foe}`;
      if (v > (want[k] ?? 0)) { want[k] = v; why[k] = friend; }
    }
  }
  const cold: Record<string, number> = {}; let trade = false;
  for (const k of new Set([...Object.keys(was), ...Object.keys(want)])) {
    const v0 = was[k] ?? 0, to = want[k] ?? 0, v = to > v0 ? Math.min(to, v0 + COLD.grow) : Math.max(to, v0 - COLD.fade); if (v > 0.01) cold[k] = Math.round(v * 1000) / 1000;
    if (Math.floor(v0 * 8) !== Math.floor(v * 8)) trade = true;
    const [a, foe] = k.split('>'), over = (t: number) => v0 < t && v >= t, note = me && why[k] && (foe === me || why[k] === me);
    if (note && over(COLD.trade)) news(foe === me ? 'HIGH' : 'MEDIUM', foe === me ? `${nm(a)} stops trading with us` : `${nm(a)} stops trading with ${nm(foe)}`, foe === me ? `It stands by its friend ${nm(why[k])} in this war.` : 'It stands by us in this war.');
    else if (note && over(COLD.passage)) news('MEDIUM', foe === me ? `${nm(a)} turns against us` : `${nm(a)} turns against ${nm(foe)}`, `${foe === me ? `It is a friend of ${nm(why[k])}. ` : 'It is our friend. '}Less trade, no weapons, no way through its land.`);
    if (over(COLD.passage)) for (const l of useOverseasStore.getState().bases.filter((q) => q.owner === foe && q.host === a)) { endLease(l, 'peace'); if (note) news('HIGH', `${nm(a)} closes a base of ${foe === me ? 'ours' : nm(foe)}`, 'What stood there has gone home.'); }
  }
  put(cold); if (trade) D().refreshTrade();
}
const news = (severity: 'HIGH' | 'MEDIUM', headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'DIPLOMATIC', severity, headline, detail });
