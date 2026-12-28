/** Power over the border (docs/SPEC_CLEAR_PLAY.md 4): so many gigawatts, for so much a turn. It ends with its term, or at once when the border shuts, a war begins, the treaty goes, the money is missing or whoever sells it is short himself. */
import { HONOUR } from '@/config/dealsDictionary';
import { TURN_DAYS } from '@/config/stockpiles';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import { gridOf, gridWork } from '@/sim/powerChannel';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { dealsNow, nextId, setDeals, type PowerLine } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { gwText } from '@/store/grid';
import { wireWhyNot } from '@/store/gridWays';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';

const TURN_H = TURN_DAYS * 24, now = () => useSimStore.getState().gameHours, nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
export const powerLines = (): PowerLine[] => dealsNow().power ?? [];
export const lineTurns = (l: PowerLine): number => Math.max(0, Math.ceil((l.until - now()) / TURN_H - 1e-6));
/** Signed: it runs from this moment, and the first turn of it is paid with the next. */
export function openLine(seller: string, buyer: string, gw: number, pay: number, turns: number): void {
  setDeals({ power: [...powerLines(), { id: nextId('W'), seller, buyer, gw, pay, until: now() + turns * TURN_H }] }); gridWork.again();
}
/** We end one before its time: they think less of us for it. */
export function endLine(id: string): { ok: boolean; reason?: string } {
  const l = powerLines().find((x) => x.id === id), me = playerActor(); if (!l || !me) return { ok: false, reason: 'It has ended already' };
  setDeals({ power: powerLines().filter((x) => x.id !== id) }); useDiplomacyStore.getState().applyDelta(l.seller === me ? l.buyer : l.seller, me, HONOUR.endPower); gridWork.again(); return { ok: true };
}
/** Once a turn: each is paid, or ends. */
export function powerTurn(h: number): void {
  const all = powerLines(), me = playerActor(); if (!all.length) return;
  const keep = all.filter((l) => {
    const them = l.seller === me ? l.buyer : l.seller, buys = l.buyer === me;
    const why = wireWhyNot(l.seller, l.buyer) ?? (l.seller !== me && gridOf(l.seller).can < gridOf(l.seller).asked - 1e-6 ? `${nm(l.seller)} is short of Power itself` : null) ?? (buys && useSimStore.getState().treasury < l.pay ? 'We could not pay for it' : null) ?? (l.buyer !== me && !aiPay(l.buyer, l.pay) ? `${nm(l.buyer)} could not pay for it` : null);
    if (!why) { if (buys) { spendTreasury(l.pay, 'power'); aiReceive(l.seller, l.pay); } else if (l.seller === me) spendTreasury(-l.pay, 'power'); if (h < l.until) return true; }
    if (l.seller === me || buys) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'ECONOMIC', kind: 'power', severity: buys && why ? 'HIGH' : 'MEDIUM', headline: `The Power ${buys ? 'from' : 'for'} ${nm(them)} has ended`, detail: `${gwText(l.gw)} GW, ${money(l.pay)} a turn. ${why ? `${why}.` : 'Its time was up: sit down with them for more.'}` });
    return false;
  });
  if (keep.length !== all.length) { setDeals({ power: keep }); gridWork.again(); }
}
/** What next turn adds or takes for it. */
export const nextPowerMoney = (): number => { const me = playerActor(); return powerLines().reduce((n, l) => n + (l.seller === me ? l.pay : l.buyer === me ? -l.pay : 0), 0); };
