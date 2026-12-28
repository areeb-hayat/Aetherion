/** What an embargo ends between two countries (docs/SPEC_CLEAR_PLAY.md 9b). `atStake` lists it before anything is pressed, and `embargoFalls` ends exactly that list; the letter to whoever is hit reads it too. */
import { bindsToFight, TREATY_LABEL } from '@/config/diplomacy';
import { priceOf } from '@/config/influence';
import { EMBARGO } from '@/config/quarrel';
import { amountGoods } from '@/lib/amount';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { spendTreasury } from '@/engine/engineSingleton';
import { gridWork } from '@/sim/powerChannel';
import { isSovereign } from '@/sim/sovereignty';
import { pieces } from '@/config/armsDictionary';
import { pactsOf } from '@/sim/pairIndex';
import { aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { dropOrder } from '@/store/armsOrders';
import { dealsNow, setDeals } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { canPay } from '@/store/influence';
import { baseTitle } from '@/store/leases';
import { breakLoan } from '@/store/loans';
import { useNotificationStore } from '@/store/notificationStore';
import { setBases, useOverseasStore } from '@/store/overseas';
import { tradeAtStake } from '@/store/quarrel';
import { embargoHook, useQuarrels } from '@/store/quarrelState';
import { useSimStore } from '@/store/simStore';
import { bagList, deals } from '@/store/stockTrade';
import { endTreatyIn } from '@/store/statecraft';
import { useWorldStore } from '@/store/worldStore';

const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
const TURN_H = 168, nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
export interface Stake { id: string; says: string; when: string; /** Whether it is something we have from them (and so lose). */ ours: boolean }
/** Everything that runs between us and them, and what an embargo does to it. */
export function atStake(them: string): Stake[] {
  const us = me(), out: Stake[] = [], add = (id: string, says: string, when = 'ends at once', ours = true) => out.push({ id, says, when, ours }), t = D().pairMods(us, them).treaties, O = useOverseasStore.getState(), L = dealsNow();
  if (t.includes('TRADE')) add('treaty', TREATY_LABEL.TRADE);
  for (const d of deals()) if (d.partner === them) {
    const goods = (o: typeof d.give) => bagList(o.bag).map((r) => amountGoods(r, o.bag![r]!)).join(' and ');
    const got = goods(d.get), gave = goods(d.give);
    add(`deal:${d.id}`, got ? `${got} from them each turn` : gave ? `We sell them ${gave} each turn${d.get.money ? `, for ${money(d.get.money)}` : ''}` : `${money(d.get.money ?? 0)} a turn from them`);
  }
  for (const l of L.power ?? []) if ((l.seller === us && l.buyer === them) || (l.seller === them && l.buyer === us)) add(`power:${l.id}`, l.seller === them ? `${l.gw} GW of Power from them` : `${l.gw} GW of Power to them, for ${money(l.pay)} a turn`);
  for (const o of L.arms) if ((o.seller === us && o.buyer === them) || (o.seller === them && o.buyer === us)) add(`arms:${o.id}`, `${o.seller === us ? 'Their order with us' : 'Our order with them'}: ${pieces(o.left, o.design)}`);
  for (const o of L.orders) if (o.seller === them) add(`unit:${o.id}`, `${o.left} units on order from them`);
  for (const l of useEconomyStore.getState().finance.loans) if (l.kind === 'bilateral' && l.lender === them) add(`loan:${l.id}`, `We owe them ${money(l.outstanding)}`, `they may call it back: due in ${turnsText(EMBARGO.recall)}`);
  for (const l of L.lent) if (l.borrower === them) add(`lent:${l.id}`, `They owe us ${money(l.owed)}`, `we call it back: due in ${turnsText(EMBARGO.recall)}`);
  for (const s of O.stakes) if ((s.investor === us && s.host === them) || (s.investor === them && s.host === us)) add(`stake:${s.id}`, s.investor === us ? `${money(s.amount)} we have invested there` : `${money(s.amount)} they have invested here`, 'frozen until it is lifted', s.investor === us);
  for (const b of O.bases) if ((b.owner === us && b.host === them) || (b.owner === them && b.host === us)) add(`base:${b.id}`, b.owner === us ? `Our ${baseTitle(b)}` : `Their ${baseTitle(b)}`, b.owner === us ? `we must leave in ${turnsText(EMBARGO.leave)}` : `ends in ${turnsText(EMBARGO.leave)}`, b.owner === us);
  if (t.includes('TRANSIT')) add('transit', TREATY_LABEL.TRANSIT, `ends in ${turnsText(EMBARGO.leave)}`);
  return out;
}
/** The friends of `by` who would join: sworn to it, warm to it, no friend of the other, and with little to lose. */
export const joiners = (by: string, on: string): string[] => pactsOf(D().treaties, by).filter(([n, l]) => n !== on && n !== me() && isSovereign(n) && bindsToFight(l) && !(D().sanctions[`${n}>${on}`] ?? []).includes('EMBARGO') && !D().pairMods(n, on).atWar && !bindsToFight(D().pairMods(n, on).treaties)
  && D().opinionOf(n, by) >= EMBARGO.joins.regard && D().opinionOf(n, on) < 10 && tradeAtStake(n, on) <= EMBARGO.joins.loses && canPay(n, priceOf('embargo'))).map(([n]) => n).sort();
/** The friends of `on` who think less of `by` for it. */
export const angered = (by: string, on: string): string[] => pactsOf(D().treaties, on).filter(([n, l]) => n !== by && isSovereign(n) && bindsToFight(l)).map(([n]) => n).sort();
export const ANGER = -8;
export const EMBARGO_NOTICE = 'embargo:';

let joining = false;
/** The embargo is on: everything above ends. (Goods stop with it: the market opens no way between the two.) `was`: what stood at the moment before. */
export function embargoFalls(by: string, on: string, was: readonly Stake[]): void {
  const h = hours(), us = me(), pair = (a: string, b: string) => (a === by && b === on) || (a === on && b === by), L = dealsNow(), O = useOverseasStore.getState();
  for (const o of L.arms) if (pair(o.seller, o.buyer)) dropOrder(o.id, o.seller === by ? 'seller' : 'buyer');
  setDeals({ power: (dealsNow().power ?? []).filter((l) => !pair(l.seller, l.buyer)), orders: dealsNow().orders.filter((o) => !pair(o.seller, us)) }); gridWork.again();
  // loans: whoever lent calls the money back
  const due = h + EMBARGO.recall * TURN_H, recalls = { ...useQuarrels.getState().recalls };
  if (by === us || on === us) { const them = by === us ? on : by; for (const l of useEconomyStore.getState().finance.loans) if (l.kind === 'bilateral' && l.lender === them) recalls[l.id] = due; for (const l of L.lent) if (l.borrower === them) recalls[l.id] = due; useQuarrels.setState({ recalls }); }
  if (O.stakes.some((s) => pair(s.investor, s.host))) useOverseasStore.setState({ stakes: O.stakes.map((s) => (pair(s.investor, s.host) ? { ...s, frozen: true } : s)) });
  setBases((l) => l.map((b) => (pair(b.owner, b.host) && (b.leaveBy === undefined || b.leaveBy > h + EMBARGO.leave * TURN_H) ? { ...b, leaveBy: h + EMBARGO.leave * TURN_H } : b)));
  if (D().pairMods(by, on).treaties.includes('TRANSIT')) endTreatyIn(by, on, 'TRANSIT', EMBARGO.leave);
  // friends on both sides
  let with_: string[] = [];
  if (!joining) {
    D().applyDeltas(angered(by, on), by, ANGER);
    joining = true; try { with_ = joiners(by, on); for (const n of with_) D().aiAct(n, on, 'embargo', `standing by ${nm(by)}`); } finally { joining = false; }
  }
  if (on !== us && by !== us) return;
  const say = (id: string, headline: string, detail: string) => useNotificationStore.getState().push({ id, gameDate: gameDate(h), category: 'ECONOMIC', severity: on === us ? 'CRITICAL' : 'HIGH', headline, detail });
  const list = was.length ? was.map((x) => `${x.says}: ${x.when}`).join('. ') : 'Nothing ran between us', friends = with_.length ? ` ${with_.map(nm).join(' and ')} ${with_.length === 1 ? 'joins' : 'join'} ${by === us ? 'us' : 'it'}.` : '';
  if (on === us) { if (!joining) say(`${EMBARGO_NOTICE}${by}:${h}`, `${nm(by)} stops all trade with us`, `${list}.${friends}`); }
  else if (was.length || friends) say(`${EMBARGO_NOTICE}we:${on}:${h}`, `Our embargo on ${nm(on)} begins`, `${list}.${friends}`);
}
/** Once a turn: what was called back falls due. */
export function recallTurn(h: number): void {
  const all = useQuarrels.getState().recalls, ids = Object.keys(all); if (!ids.length) return;
  const left = { ...all };
  for (const id of ids) {
    const l = useEconomyStore.getState().finance.loans.find((x) => x.id === id), lent = dealsNow().lent.find((x) => x.id === id);
    if (!l && !lent) { delete left[id]; continue; }
    if (h < all[id]) continue;
    delete left[id];
    if (l) {
      if (useSimStore.getState().treasury >= l.outstanding) { spendTreasury(l.outstanding, 'loans'); aiReceive(l.lender, l.outstanding); useEconomyStore.getState().dropLoan(id); useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'ECONOMIC', severity: 'MEDIUM', headline: `We pay ${nm(l.lender)} back`, detail: `${money(l.outstanding)}, the whole of what it called back.` }); }
      else breakLoan(id);
    } else if (lent) {
      const sum = Math.min(lent.owed, aiMoney(lent.borrower)); if (sum > 0 && aiPay(lent.borrower, sum)) spendTreasury(-sum, 'loans');
      const owed = lent.owed - sum;
      setDeals({ lent: owed > 1 ? dealsNow().lent.map((x) => (x.id === id ? { ...x, owed, stopped: true as const } : x)) : dealsNow().lent.filter((x) => x.id !== id) });
    }
  }
  useQuarrels.setState({ recalls: left });
}
/** Turns until a debt that was called back is due, or null. */
export const recalledIn = (loan: string): number | null => { const at = useQuarrels.getState().recalls[loan]; return at === undefined ? null : Math.max(0, Math.ceil((at - hours()) / TURN_H)); };
embargoHook.before = (by, on) => (by === me() ? atStake(on) : on === me() ? atStake(by) : []);
embargoHook.falls = (by, on, was) => embargoFalls(by, on, was as Stake[]);
