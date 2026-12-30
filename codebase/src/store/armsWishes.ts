/** What others look for on the arms market (docs/SPEC_DOMINATION.md 12.6): their wishes, their purse, who they fear, and what of ours would suit them. A design of ours that is new is known to the
 *  world unless we keep it to ourselves: whoever could use it asks within a few turns. The deal desk (store/dealDesk) has the last word on every price. */
import { ARMS_TRADE, DESIGNS, unitOf } from '@/config/armsDictionary';
import { modelByCode } from '@/config/models';
import type { Tech } from '@/config/research';
import type { UnitType } from '@/config/units';
import { gameDate } from '@/lib/format';
import { isRival } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { aiMoney } from '@/store/aiTreasury';
import { designTier, fairPrice, hasUseFor, lotOf, plantsFor, saleWhyNot, type ArmsAsk } from '@/store/armsOrders';
import { closeTo, foesOf, hours, me, nm, TURN_H } from '@/store/dealCase';
import { armyOf, gdpOf } from '@/store/dealItems';
import { dealsNow, setDeals } from '@/store/dealState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { mayMake } from '@/store/plants';
import { wanted } from '@/store/recruit';
import { madeKnown } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';

const D = () => useDiplomacyStore.getState();
const all = (): string[] => [...useWorldStore.getState().nations.keys()].filter((n) => n !== me() && isSovereign(n)).sort();

/** Who a country arms against: whom it fights, then the rival or the ill-wisher it thinks worst of. */
export function threatsOf(n: string): string[] {
  const foes = foesOf(n); if (foes.length) return [...new Set(foes)].slice(0, 4);
  return [...useWorldStore.getState().nations.keys()].filter((x) => x !== n && isSovereign(x) && isRival(n, x) && D().opinionOf(n, x) < 0).sort((a, b) => D().opinionOf(n, a) - D().opinionOf(n, b) || (a < b ? -1 : 1)).slice(0, 3);
}
/** Those who cannot wait for the next round of the market: they are at war. */
export const inAHurry = (): Set<string> => new Set(Object.values(D().wars).flatMap((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies]).filter((n) => n !== me()));

export interface Wish { buyer: string; /** What it would spend on one order. */ purse: number; wants: UnitType[]; threats: string[]; /** What of ours it has a use for and could pay: what it is short of first, then the strongest. */ ours: string[]; hurry: boolean; /** As close to us as the best of them takes. */ close: boolean }
/** Designs we could build for somebody: we know how, and a factory of ours can take it. */
export const weCanBuild = (): string[] => { const us = me(); return Object.keys(DESIGNS).filter((d) => mayMake(us, d) && plantsFor(us, d).length && !dealsNow().secret?.includes(d)); };
let kept: { key: string; list: Wish[] } | null = null;
/** Everybody who is looking for something, whoever we could serve first, then by the money they have. Worked out once a turn. */
export function wishes(): Wish[] {
  const st = dealsNow(), key = `${me()}|${Math.floor(hours() / TURN_H)}|${st.arms.length}|${st.secret?.join() ?? ''}|${D().rev}`; if (kept?.key === key) return kept.list;
  const us = me(), can = weCanBuild(), list: Wish[] = [];
  for (const buyer of all()) {
    const purse = Math.min(aiMoney(buyer) * ARMS_TRADE.purse, gdpOf(buyer) * ARMS_TRADE.share); if (purse <= 0) continue;
    const units = armyOf(buyer).units, wants = wanted(buyer, units).filter((t) => t !== 'INFANTRY'), rank = (d: string): number => { const i = (wants as UnitType[]).indexOf(modelByCode.get(d)?.type as UnitType); return i < 0 ? 99 : i; }; // what it misses most comes first
    const ours = can.filter((d) => fairPrice(us, buyer, d) * lotOf(d) <= purse && !saleWhyNot(us, buyer, d) && hasUseFor(buyer, d, lotOf(d), units)).sort((a, b) => rank(a) - rank(b) || (modelByCode.get(b)?.power ?? 0) - (modelByCode.get(a)?.power ?? 0) || (a < b ? -1 : 1));
    if (!wants.length && !ours.length) continue;
    const tier = closeTo(buyer).arms.tier;
    list.push({ buyer, purse, wants, threats: threatsOf(buyer), ours, hurry: foesOf(buyer).length > 0, close: ours.some((d) => tier >= designTier(d)) });
  }
  list.sort((a, b) => Number(b.close) - Number(a.close) || Number(b.ours.length > 0) - Number(a.ours.length > 0) || b.purse - a.purse || (a.buyer < b.buyer ? -1 : 1));
  kept = { key, list }; return list;
}

/* ---- a new design --------------------------------------------------------------------------------------------------------- */

/** What of ours this opens: whole units and weapons, not the plain knowledge behind them. */
const opens = (x: Tech): string[] => Object.keys(DESIGNS).filter((d) => DESIGNS[d].tech === x.id || modelByCode.get(d)?.tech === x.id);
export const keptSecret = (design: string): boolean => dealsNow().secret?.includes(design) ?? false;
/** Tell the world of it, or keep it to ourselves: then nobody asks for it, it cannot be sold, and agents do not find it. */
export function keepSecret(design: string, on: boolean): void {
  const st = dealsNow(), secret = (st.secret ?? []).filter((d) => d !== design);
  setDeals({ secret: on ? [...secret, design] : secret, shown: on ? (st.shown ?? []).filter((s) => s.design !== design) : [...(st.shown ?? []).filter((s) => s.design !== design), { design, at: hours(), asked: [] }] });
}
madeKnown.hidden = (n, id) => n === me() && Object.keys(DESIGNS).some((d) => keptSecret(d) && (DESIGNS[d].tech === id || modelByCode.get(d)?.tech === id));
export const NEW_NOTICE = 'new-design:';
madeKnown.tell = (n, x) => {
  const us = me(), list = opens(x).filter((d) => mayMake(n, d)); if (!us || !list.length) return;
  if (n === us) { setDeals({ shown: [...(dealsNow().shown ?? []).filter((s) => !list.includes(s.design)), ...list.map((design) => ({ design, at: hours(), asked: [] }))] });
    useNotificationStore.getState().push({ id: `${NEW_NOTICE}${list[0]}:${us}`, gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', kind: 'works', severity: 'LOW', headline: `The world hears that we can build the ${DESIGNS[list[0]].name.toLowerCase()}`, detail: 'Whoever could use it may ask for some. We can also keep it to ourselves: then nobody asks, and spies do not find it.' });
    return;
  }
  // of what others find out we hear when it is something we cannot build and they might sell it to us
  const news = list.find((d) => unitOf(d) && !ARMS_TRADE.kept.includes(d) && !mayMake(us, d) && closeTo(n).arms.tier >= designTier(d)); if (!news) return;
  useNotificationStore.getState().push({ id: `${NEW_NOTICE}${news}:${n}`, gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', kind: 'works', severity: 'LOW', headline: `${nm(n)} can now build the ${DESIGNS[news].name.toLowerCase()}`, detail: 'They think well enough of us to sell it.' });
};
/** Who comes to ask for what we have just learnt to build: one a turn, the richest first, as long as it is new. */
export function askForNew(h: number): ArmsAsk[] {
  const st = dealsNow(), shown = (st.shown ?? []).filter((s) => h - s.at < ARMS_TRADE.fresh.turns * TURN_H && s.asked.length < ARMS_TRADE.fresh.most), us = me();
  if (shown.length !== (st.shown?.length ?? 0)) setDeals({ shown });
  if (!us || !shown.length || h - shown[0].at < TURN_H) return [];
  for (const s of shown) {
    if (!plantsFor(us, s.design).length) continue;
    const w = wishes().find((x) => x.ours.includes(s.design) && !s.asked.includes(x.buyer) && closeTo(x.buyer).arms.tier >= designTier(s.design) && !st.arms.some((o) => o.buyer === x.buyer) && !st.offers.some((o) => o.partner === x.buyer));
    if (!w) continue;
    setDeals({ shown: shown.map((x) => (x === s ? { ...x, asked: [...x.asked, w.buyer] } : x)) });
    return [{ buyer: w.buyer, design: s.design, count: lotOf(s.design), price: fairPrice(us, w.buyer, s.design) }];
  }
  return [];
}
