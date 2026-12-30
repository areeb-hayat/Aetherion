/** Money and goods, turn by turn (docs/SPEC_CLEAR_PLAY.md 5b): the shares add up to the price, what cannot be paid stands still and loses nothing, nothing goes on or is borrowed unless we say so. */
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { useSessionStore } from '@/store/sessionStore';
import { BOND, UNPAID } from '@/config/finance';
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import { WORKS_RULES } from '@/config/works';
import { whole } from '@/sim/bits';
import { moraleOf } from '@/sim/competence';
import { jobKinds } from '@/sim/worksChannel';
import { build, buildOptions, cancelSite, priceOfBuild, useBuildingStore } from '@/store/buildings';
import { useEconomyStore, type Unpaid } from '@/store/economyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { useNotificationStore } from '@/store/notificationStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { headOf } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { stockOf, useStockpiles } from '@/store/stockpiles';
import { unpaidWeek } from '@/store/unpaid';
import { useUnitStore } from '@/store/unitStore';
import { afterSays, BELOW_ZERO, forgetWait, goOn, goOnAll, jobOf, lasts, lookAround, pausedSays, priceEach, priceSays, settle, startWork, useWorks, waitingList, warnMoney, worksTurn } from '@/store/works';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => unknown };
const T = 168, WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object/;

export function worksChecks({ run, ok, freshCampaign, play }: Kit) {
  const cash = () => useSimStore.getState().treasury, hours = () => useSimStore.getState().gameHours, give = (n: number) => useSimStore.setState({ treasury: n });
  const hold = (n: string, v: number, but: Partial<Record<StockId, number>> = {}) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, but[id] ?? v])) as never }, rev: s.rev + 1 }));
  const turn = () => { useSimStore.setState({ gameHours: hours() + T }); whole(worksTurn(1)); };
  const eco = () => useEconomyStore.getState(), notes = () => useNotificationStore.getState().log;
  /** Only what is begun here: the factories and the rest are quiet. */
  const quiet = (n = 'PAK') => { freshCampaign(n); give(1e12); hold(n, 1e6); useBuildingStore.setState((b) => ({ sites: Object.fromEntries(Object.entries(b.sites).map(([p, l]) => [p, l.filter((s) => s.nation !== n)])) })); };
  const ends = new Map<string, number>(); // works of the check's own
  jobKinds.test = { until: (id) => ends.get(id) ?? null, shift: (ids, h) => { for (const id of ids) ends.set(id, ends.get(id)! + h); }, name: (id) => `Work ${id.slice(5)}`, pid: () => undefined };
  const begin = (id: string, cost: number, turns: number, bag = {}, nation = 'PAK') => { ends.set(`test:${id}`, hours() + turns * T); return startWork({ id: `test:${id}`, kind: 'test', nation, cost, bag, days: turns * 7 }); };

  run('works: 1. the shares add up to the price, in money and in goods, and the words say all three figures', () => {
    quiet(); const m0 = cash(), s0 = stockOf('PAK', 'STEEL');
    ok(begin('a', 700, 7, { STEEL: 14 }).ok && m0 - cash() === 100 && Math.abs(s0 - stockOf('PAK', 'STEEL') - 2) < 1e-6, `it starts for one share: ${m0 - cash()} of 700`);
    for (let i = 0; i < 9; i++) turn();
    ok(Math.abs(m0 - cash() - 700) < 1e-6 && Math.abs(s0 - stockOf('PAK', 'STEEL') - 14) < 1e-6 && !jobOf('test:a'), `seven turns later all of it is paid and nothing more: ${m0 - cash()}`);
    const says = priceSays(priceEach(3e9, { STEEL: 77 * 90 }, 77 * 7)); ok(/^\$39\S* and .* of steel a turn, 77 turns, \$3\S* in all\.$/.test(says) && !WORDS.test(says), says);
    // the same with a real building
    const pid = provincesOf('PAK').find((p) => buildOptions(p).some((o) => o.ok && o.code === 'LIF-01'))!, p = priceOfBuild('LIF-01', pid)!; const m1 = cash();
    ok(build('LIF-01', pid).ok && Math.abs(m1 - cash() - p.money) < 1, `a school: ${priceSays(p)}`);
    for (let i = 0; i < p.turns + 2; i++) turn(); ok(Math.abs(m1 - cash() - p.cost) < 1, 'and its turns come to its price');
  });

  run('works: 2. what cannot be paid stands still: no cost, no loss, no end nearer; we press Continue and it is done that much later at the same price', () => {
    quiet(); const m0 = cash(); begin('a', 1000, 10); turn(); turn(); const end = ends.get('test:a')!, paid = m0 - cash();
    give(50); const log = notes().length; turn(); turn(); turn();
    ok(cash() === 50 && ends.get('test:a') === end + 3 * T && jobOf('test:a')!.left === 1000 - paid, 'three turns without money: nothing paid, nothing lost, the end three turns further off');
    ok(/no money/.test(pausedSays('test:a')!) && notes().length === log + 1 && /has paused/.test(notes()[0].headline), `told once: ${notes()[0].headline}. ${notes()[0].detail}`);
    ok(!goOn('test:a').ok && !waitingList()[0].ok, `not yet: ${goOn('test:a').reason}`);
    give(1e6); lookAround(); lookAround(); ok(notes().filter((e) => /We can go on/.test(e.headline)).length === 1, `said once: ${notes()[0].headline}`);
    turn(); turn(); ok(cash() === 1e6 && !!pausedSays('test:a'), 'there is money again, and it still waits for our word');
    const m1 = cash(); ok(goOn('test:a').ok && m1 - cash() === 100 && !pausedSays('test:a'), 'Continue pays the share of this turn'); let n = 0; while (jobOf('test:a') && n++ < 30) turn();
    ok(Math.abs(paid + m1 - cash() - 1000) < 1e-6, `the price stayed what it was: ${paid + m1 - cash()}`);
  });

  run('works: 3. the oldest is paid first, the newest stops first, and a good stops only what needs it', () => {
    quiet(); begin('old', 1000, 10); useSimStore.setState({ gameHours: hours() + 1 }); begin('mid', 1000, 10); useSimStore.setState({ gameHours: hours() + 1 }); begin('new', 1000, 10, { STEEL: 100 });
    give(210); turn(); ok(!pausedSays('test:old') && !pausedSays('test:mid') && /money/.test(pausedSays('test:new')!), 'money for two of three: the newest waits');
    give(1e6); hold('PAK', 1e6, { STEEL: 0 }); forgetWait('test:new'); turn(); ok(/steel/.test(pausedSays('test:new')!) && !pausedSays('test:old'), pausedSays('test:new')!);
    give(-5); turn(); ok(waitingList().length === 3 && cash() === -5, 'below zero nothing is built'); give(1e6); hold('PAK', 1e6); lookAround(); const said = () => useNotificationStore.getState().toasts.flatMap((t) => t.items).filter((x) => x.id === 'go-on' || x.id.startsWith('paused:')).map((x) => x.id); ok(said().includes('go-on') && said().length === 2, `one notice of what stands still and one that it can go on: ${said().join(', ')}`); ok(goOnAll() === 3 && !waitingList().length, 'and one button sets all three going'); lookAround(); ok(!said().length, `then both notices are gone: ${said().join(', ')}`);
    const d = (id: string, since: number, money: number, bag = {}) => ({ id, nation: 'PAK', since, money, bag, cause: 'build' as const, paid: () => {} }), r = settle([d('c', 3, 1), d('a', 1, 60), d('b', 2, 60)], 100, () => 0);
    ok(r.go.map((x) => x.id).join() === 'a' && r.stop.map((x) => x.due.id).join() === 'b,c', 'a small new one does not slip past a large old one');
  });

  run('works: 4. given up, half of what was paid comes back; a start says how long our money lasts, and the warning comes before the end', () => {
    quiet(); const pid = provincesOf('PAK').find((p) => buildOptions(p).some((o) => o.ok && o.code === 'LIF-01'))!, m0 = cash(); build('LIF-01', pid); turn(); const id = Object.values(useBuildingStore.getState().sites).flat().find((s) => s.nation === 'PAK' && s.code === 'LIF-01')!.id, paid = m0 - cash(), m1 = cash();
    ok(cancelSite(id).ok && Math.abs(cash() - m1 - paid * WORKS_RULES.back) <= 1, `paid ${paid}, back ${cash() - m1}`);
    eco().orderBonds(0, 0); give(1e10); const n = lasts(1e9, 1e9), says = afterSays(priceEach(77e9, {}, 77 * 7)); ok(n !== null && n >= 5 && n <= 12 && !WORDS.test(says), `${n}: ${says}`);
    begin('big', 77e9, 77); give(4e9); warnMoney(); warnMoney(); ok(notes().filter((e) => /At this rate the money is gone|gone next turn/.test(e.headline)).length === 1, notes()[0].headline);
  });

  run('works: 5. nobody lends us anything we did not ask for: broke for a year, no loan, no bond, no fund', () => {
    freshCampaign('PAK'); eco().orderBonds(0, 0); give(-5e10); const debt = eco().finance.debt ?? eco().ledger!.debt, loans = eco().finance.loans.length;
    play(0.6);
    ok(cash() < 0, `still below zero: ${Math.round(cash() / 1e6)}M`); ok((eco().finance.debt ?? eco().ledger!.debt) === debt && eco().finance.loans.length === loans && !eco().finance.imf?.active, 'the debt is what it was, and no loan came by itself');
    ok(notes().some((e) => e.id === BELOW_ZERO) && useWorks.getState().hole === true, 'the letter lies there'); ok(eco().ledger!.spending.debtInterest > 0 && nextTurnMoney().bonds === 0, 'and nothing is hidden in the coming turn');
  });

  run('works: 6. bonds are an order of ours: at once, by the turn, and the debt grows by just what came in', () => {
    freshCampaign('IND'); ok(!!eco().finance.order === eco().ledger!.balance < 0 || !eco().financing!.access, 'the real yearly borrowing stands signed on the first day');
    eco().orderBonds(0, 0); const d0 = eco().ledger!.debt, m0 = cash(), sum = eco().ledger!.gdp * BOND.mostAtOnce;
    ok(eco().financing!.bondIssuancePerYear === 0 && !eco().sellBonds(sum * 1.1).ok, eco().sellBonds(sum * 1.1).reason!);
    ok(eco().sellBonds(sum / 2).ok && Math.abs(cash() - m0 - sum / 2) < 1 && Math.abs(eco().finance.debt! - d0 - sum / 2) < 1, 'the money is there and we owe it'); ok(!eco().sellBonds(1).ok, eco().sellBonds(1).reason!);
    const per = 1e8, before = nextTurnMoney().total; ok(eco().orderBonds(per, 3).ok && Math.abs(nextTurnMoney().total - before - per) < per * 0.02, 'so much a turn shows in the coming turn at once');
    const d1 = eco().finance.debt!; play(0.12); ok(Math.abs(eco().finance.debt! - d1 - 3 * per) < per * 0.4 && !eco().finance.order && notes().some((e) => /bond order has run out/.test(e.headline)), `after three turns it ends: ${Math.round((eco().finance.debt! - d1) / 1e6)}M sold`);
  });

  run('works: 7. each cost we stop saves what the switch says, and does what it says', () => {
    freshCampaign('PAK'); eco().orderBonds(0, 0); useUnitStore.getState().ensureOrbat('PAK');
    const need = () => { eco().recompute(); return eco().ledger!.balance; }, due = { ...eco().financing!.due };
    for (const [k, share] of [['pay', 1], ['welfare', 0.5], ['welfare', 1], ['offices', 1], ['interest', 1]] as [Unpaid, number][]) {
      const b = need(), tax = eco().ledger!.revenue.total; eco().stopPaying(k, share); const saved = need() - b - (eco().ledger!.revenue.total - tax), said = due[k] * share;
      ok(Math.abs(saved / said - 1) < 0.06 || k === 'offices' && saved > said * 0.9, `${k} ${share}: said ${Math.round(said / 1e6)}M a year, saves ${Math.round(saved / 1e6)}M`); ok(k === 'interest' ? eco().financing!.due[k] >= due[k] * 0.99 : Math.abs(eco().financing!.due[k] / due[k] - 1) < 0.06, `and the switch goes on telling the whole of it: ${k} ${share}, ${Math.round(eco().financing!.due[k] / 1e6)}M`); eco().stopPaying(k, 0);
    }
    ok(need() === need() && Math.abs(eco().financing!.due.pay - due.pay) < 1, 'paid again, all is as before');
    eco().stopPaying('offices', 1); ok(need() > eco().ledger!.balance - 1 && eco().ledger!.revenue.tax > 0, ''); eco().stopPaying('offices', 0);
    const mine = () => useUnitStore.getState().units.filter((u) => u.nation === 'PAK' && u.order?.kind !== 'FORMING' && u.strength > 0), avg = () => mine().reduce((n, u) => n + moraleOf(u, hours()), 0) / mine().length, men = () => mine().reduce((n, u) => n + u.strength, 0);
    unpaidWeek(hours()); eco().stopPaying('pay', 1); eco().stopPaying('welfare', 1); const h0 = avg(), n0 = men(), w = useWorldStore.getState().provinces, land = provincesOf('PAK').filter((p) => !w.get(p)?.isSea).sort((a, b) => headOf(w.get(a)!) - headOf(w.get(b)!)), r0 = { ...usePoliticsStore.getState().resentment };
    for (let i = 0; i < UNPAID.pay.leaveAfter - 1; i++) { useSimStore.setState({ gameHours: hours() + T }); unpaidWeek(hours()); } ok(avg() < h0 - 10 && Math.abs(men() - n0) < 1e-6, `soldiers lose heart (${Math.round(h0)} to ${Math.round(avg())}) before any leaves`);
    for (let i = 0; i < 4; i++) { useSimStore.setState({ gameHours: hours() + T }); unpaidWeek(hours()); } ok(men() < n0 * 0.97, `then some do: ${(100 - (men() / n0) * 100).toFixed(1)} in 100`);
    const up = (p: number) => (usePoliticsStore.getState().resentment[p] ?? 0) - (r0[p] ?? 0); ok(up(land[0]) > up(land.at(-1)!) * 2 && up(land.at(-1)!) > 0, `the poorest is angrier (${up(land[0]).toFixed(1)}) than the richest (${up(land.at(-1)!).toFixed(1)})`);
  });

  run('works: 8. unpaid interest: the rating falls at once, the debt grows by it, and after its turns we are in default', () => {
    freshCampaign('IND'); eco().orderBonds(0, 0); give(1e12); const d0 = eco().ledger!.debt, a = eco().financing!.due.interest; eco().stopPaying('interest', 1);
    ok(['CC', 'C', 'D'].includes(eco().ledger!.creditRating), `rating ${eco().ledger!.creditRating} at once`); let early = false; play(((UNPAID.interest.defaultAfter + 2) * 7) / 360, (d) => { if (d === (UNPAID.interest.defaultAfter - 1) * 7) early = !!eco().finance.defaultUntil; }); ok(!early && eco().finance.debt! > d0 + a * 0.15, `we owe ${Math.round((eco().finance.debt! - d0) / 1e9)}B more`);
    ok(!!eco().finance.defaultUntil, `after ${((hours() - eco().finance.stopped!.interest!.since) / T).toFixed(1)} turns`); ok( notes().some((e) => /in default/.test(e.headline)), 'and it is a default');
  });

  run('works: 9. every country of the world opens on its feet: no hole in the first year of its books', () => {
    const bad: string[] = [], all = [...useWorldStore.getState().nations.keys()].filter((n) => provincesOf(n).length && effectiveForeignPolicyNation(n) === n); let bonds = 0; // those that can be chosen
    for (const n of all) { useEconomyStore.getState().reset(); freshCampaign(n); const f = eco().financing; if (!f) continue; const year = nextTurnMoney().total * 52; if (f.bondIssuancePerYear > 0) bonds++; if (cash() + year < 0) bad.push(`${n} ${Math.round(cash() / 1e6)}M ${Math.round(year / 1e6)}M`); }
    useSessionStore.getState().setSetupNation('ASM'); ok(useSessionStore.getState().setupNationId === 'USA', 'a land governed from elsewhere is not led by itself: a click on it picks the country that speaks for it'); useSessionStore.getState().setSetupNation(null);
    ok(bad.length === 0, `${all.length} countries, ${bonds} of them with bonds signed; short: ${bad.slice(0, 12).join(', ') || 'none'}`);
  });
}
