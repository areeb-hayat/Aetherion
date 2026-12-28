/** Letting old units go, and the second-hand market (docs/SPEC_REALISM.md 6). */
import { USED } from '@/config/usedMarket';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { retire, scrapOf } from '@/store/aging';
import { flushDeferred } from '@/lib/deferredStorage';
import { dealsNow } from '@/store/dealState';
import { foesOf } from '@/store/dealCase';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { poolOf } from '@/store/manpower';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useUnitStore } from '@/store/unitStore';
import { askedFor, buyUsed, buyWhyNot, listUnit, ourPrice, usedTurn, wontSell } from '@/store/usedMarket';
import { useUsed } from '@/store/usedState';
import * as K from '@/store/dealDesk';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }
export function usedChecks({ run, ok, freshCampaign }: Kit): void {
  const U = () => useUnitStore.getState(), T = 168, turn = (n: number, each?: () => void) => { for (let i = 0; i < n; i++) { const h = (Math.floor(useSimStore.getState().gameHours / T) + 1) * T; useSimStore.setState({ gameHours: h }); usedTurn(h); yes(); each?.(); } }, yes = () => { for (const o of K.offers()) if (o.deal.give.some((i) => i.kind === 'lot')) K.answerOffer(o.id, true); }, cash = () => useSimStore.getState().treasury;
  const oldest = (n: string, type: Unit['type'], k: number) => U().units.filter((u) => u.nation === n && u.type === type && isActive(u) && !u.order).sort((a, b) => (a.born ?? 0) - (b.born ?? 0)).slice(0, k);
  run('real: used 1. ten old frigates on the list for a year: some sell, some of them to countries that had no navy', () => {
    freshCampaign('USA'); const ten = oldest('USA', 'FRIGATE', 10); ok(ten.length === 10 && ten.every((u) => listUnit(u.id, true).ok), 'ten on the list'); const m0 = cash(); turn(52);
    const told = useNotificationStore.getState().log.filter((x) => / wants to buy /.test(x.headline)), first = told.filter((x) => /They have none of their own/.test(x.detail ?? '')), sold = ten.filter((u) => !U().units.some((x) => x.id === u.id && x.nation === 'USA')).length;
    ok(sold >= 3 && first.length >= 2 && cash() > m0, `${sold} sold after ${told.length} letters, ${first.length} of them from countries without a frigate: ${told.map((x) => x.headline).join('; ')}`);
    ok(dealsNow().listed.length === 10 - sold, 'what is sold is gone, the rest is still ours');
    const [to, l] = Object.entries(useUsed.getState().books).find(([, x]) => x.some((u) => u.once?.nation === 'USA'))!, u = l.find((x) => x.once?.nation === 'USA')!; U().ensureOrbat(to);
    const there = U().units.find((x) => x.id === u.id); ok(there?.nation === to && there.born === u.born && !!there.once, `the day ${to}'s forces are met, ${u.once!.name} sails with them, as old as it is`);
    ok(Object.values(useUsed.getState().books).flat().some((x) => x.once?.nation !== 'USA'), 'and others sell to each other');
  });
  run('real: used 2. we buy from a list, at the price asked, and it comes as it is; never from or to an enemy', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 5e10 }); turn(20); const can = useUsed.getState().lots.filter((l) => l.unit && !buyWhyNot(l)); ok(can.length >= 2 && new Set(useUsed.getState().lots.map((l) => l.seller)).size >= 5, `${useUsed.getState().lots.length} on the list, ${can.length} for us`);
    const l = can[0], p = askedFor(l), m = cash(), n = U().units.filter((u) => u.nation === 'IND').length; ok(buyUsed(l.id).ok && Math.abs(m - cash() - p) < 1, 'paid what was asked'); ok(!buyUsed(l.id).ok, 'and nobody buys it twice');
    turn(USED.way); const got = U().units.find((u) => u.nation === 'IND' && u.once?.nation === l.seller)!; ok(!!got && U().units.filter((u) => u.nation === 'IND').length === n + 1 && got.born === l.unit!.born, 'it is here in three turns, no younger');
    U().tickUnits(useSimStore.getState().gameHours); const now = U().units.find((u) => u.id === got.id)!; ok(isActive(now) && Math.abs(now.strength - Math.max(0.5, l.unit!.strength)) < 0.01, `and as strong as it was (${Math.round(now.strength * 100)}%)`);
    ok(!!wontSell('PAK', 'IND') && !!wontSell('IND', 'PAK'), 'Pakistan sells us nothing, and we sell it nothing'); useDiplomacyStore.getState().aiAct('CHN', 'IND', 'declare_war', 'x'); ok(/war/.test(wontSell('CHN', 'IND') ?? ''), 'nor does anybody at war with us');
    turn(30, () => { for (const x of useUsed.getState().lots) if (foesOf(x.seller).length) throw new Error(`${x.seller} sells its ships in a war`); });
    flushDeferred(); const kept = JSON.stringify(useUsed.getState().lots); void useUsed.persist.rehydrate(); ok(JSON.stringify(useUsed.getState().lots) === kept, 'the list is in the save');
  });
  run('real: used 3. anything can be disbanded: the scrap is paid, the soldiers can be called again; what we ask is what we said', () => {
    freshCampaign('IND'); const u = oldest('IND', 'INFANTRY', 1)[0], p = poolOf('IND').left, m = cash(), s = scrapOf(u); ok(retire(u.id).ok && !U().units.some((x) => x.id === u.id), 'a brigade is disbanded');
    ok(Math.abs(cash() - m - s) < 1 && poolOf('IND').left > p, `${Math.round(poolOf('IND').left - p)} soldiers back among those who can be called`);
    const f = oldest('IND', 'FRIGATE', 1)[0]; ok(!listUnit(oldest('IND', 'INFANTRY', 1)[0].id, true).ok && listUnit(f.id, true).ok, 'soldiers are not for sale, a frigate is'); const a = ourPrice(f); useSimStore.setState((x) => ({ gameHours: x.gameHours + 20 * T })); const b = ourPrice(f);
    ok(a === b, `asked ${Math.round(a / 1e6)} million, and twenty turns on the same`); ok(domainOfType(f.type) === 'naval', 'a ship');
  });
}
