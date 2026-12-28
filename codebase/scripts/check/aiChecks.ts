/** Slice E1: the AI's books. Registered from run.ts with its own `run`, `ok`, `freshCampaign` and `playCampaign`. */
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useAiTreasury, aiIncome, aiMoney, aiPay } from '@/store/aiTreasury';
import { build, priceOfBuild, buildOptions, useBuildingStore, tickBuildings } from '@/store/buildings';
import { aiRecruitMonth } from '@/store/recruit';
import { buildingCost } from '@/sim/buildings';
import { BUILDING_BY_CODE, DAMAGE } from '@/config/buildings';
import { AI_TREASURY } from '@/config/aiTreasury';
import { openingLedger, nationLedger } from '@/sim/nationLedger';
import { isSovereign } from '@/sim/sovereignty';

interface Harness {
  run: (name: string, fn: () => void) => void;
  ok: (cond: boolean, what: string) => void;
  freshCampaign: (id: string) => void;
  playCampaign: (years: number) => unknown;
}

const landOf = (nation: string) => [...useWorldStore.getState().provinces.values()].filter((p) => p.nationId === nation && !p.isSea);
/** Put a nation's money at `m`, settled up to the start of this month. */
const setMoney = (n: string, m: number) => {
  const h = useSimStore.getState().gameHours;
  useAiTreasury.setState((s) => ({ money: { ...s.money, [n]: { m, at: h - (h % AI_TREASURY.monthHours) } } }));
};
const ID_WORDS = /[a-z][A-Z]|_|\b(undefined|NaN)\b|\[object|[A-Z]{3}-\d\d/;

export function aiEconomyChecks({ run, ok, freshCampaign, playCampaign }: Harness) {
  run('ai economy: an AI nation opens with the ledger reserves, pays for what it builds and raises, and a short treasury is refused in plain words', () => {
    freshCampaign('IND');
    const n = 'FRA';
    const open = openingLedger(n)?.treasury ?? -1;
    ok(Math.abs(aiMoney(n) - open) < 1, `it opens with the same reserves the ledger gives anyone ($${(aiMoney(n) / 1e9).toFixed(1)}bn)`);
    ok(!aiPay(n, aiMoney(n) + 1) && aiPay(n, 1) && Math.abs(aiMoney(n) - (open - 1)) < 1e-3, 'a payment above the treasury is refused and nothing is taken; one within it is paid');
    const code = 'CIV-01', def = BUILDING_BY_CODE.get(code)!;
    const p = landOf(n).sort((a, b) => b.data.population - a.data.population).find((q) => buildOptions(q.id, n).find((o) => o.code === code)?.ok)!;
    setMoney(n, 0);
    const refused = build(code, p.id, n);
    ok(!refused.ok && /treasury is short/.test(refused.reason ?? '') && !ID_WORDS.test(refused.reason ?? ''), `with no money it cannot build: "${refused.reason}"`);
    const cost = buildingCost(def, p);
    setMoney(n, cost * 3);
    const done = build(code, p.id, n);
    const first = priceOfBuild(code, p.id)!.money; ok(done.ok && Math.abs(aiMoney(n) - cost * 3 + first) < cost * 1e-6, `with money it builds and pays the first turn's share ($${(first / 1e6).toFixed(0)}M of ${(cost / 1e6).toFixed(0)}M)`);
    // repair is paid for too: a pillaged work of a nation with no money waits, and is put right once it can pay
    const t = useSimStore.getState().gameHours + 24 * 400;
    useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [done.id!]: { state: 'pillaged', since: t - DAMAGE.aiWaitDays * 24, cause: 'strike', cost: cost, days: 10 } } }));
    useSimStore.setState({ gameHours: t }); setMoney(n, 0);
    tickBuildings(t);
    ok(!!useBuildingStore.getState().hurt[done.id!], 'with no money a pillaged work of the AI is not put right');
    setMoney(n, cost * 5); useSimStore.setState({ gameHours: t + 168 }); tickBuildings(t + 168);
    const h = useBuildingStore.getState().hurt[done.id!]; ok(h?.state === 'repairing' && aiMoney(n) < cost * 5 && aiMoney(n) > cost * 4, 'once it can pay, the repair begins, and it pays the first turn of it');
    useSimStore.setState({ gameHours: h!.until! }); tickBuildings(h!.until!); ok(!useBuildingStore.getState().hurt[done.id!], 'and in its time the work stands whole');
    useSimStore.setState({ gameHours: 0 });
    const armed = [...new Set(useUnitStore.getState().units.map((u) => u.nation))].filter((x) => x !== 'IND' && isSovereign(x));
    // a war has cost every army half its brigades: each is short and wants replacing
    useUnitStore.setState((s) => ({ units: s.units.filter((u, i) => u.nation === 'IND' || i % 2 === 0), rev: s.rev + 1 }));
    const before = useUnitStore.getState().units.length;
    for (const x of armed) setMoney(x, 0);
    aiRecruitMonth(useSimStore.getState().gameHours, 'IND');
    ok(useUnitStore.getState().units.length === before, 'with no money nobody raises anything');
    // ...and over two years of play, with money, they do raise: every unit raised carries the upkeep the books charge a month
    freshCampaign('IND'); playCampaign(2);
    const raised = useUnitStore.getState().units.filter((u) => u.nation !== 'IND' && u.upkeep !== undefined);
    ok(raised.length > 5 && raised.every((u) => u.upkeep! > 0), `over two years the AI raised ${raised.length} units, each paid for with an upkeep`);
  });

  run('ai economy: reserves settle by the month from the ledger, stay inside zero and the cap, and are the same on a replay and a reload', () => {
    freshCampaign('IND');
    const n = 'DEU', l = nationLedger(n)!;
    useSimStore.setState({ gameHours: AI_TREASURY.monthHours * 12 });
    setMoney(n, 0);
    useSimStore.setState({ gameHours: AI_TREASURY.monthHours * 24 });
    const m = aiMoney(n);
    const hand = Math.min(AI_TREASURY.capYears * l.revenue.total, Math.max(0, l.balance) + AI_TREASURY.setAsideShare * l.revenue.total);
    ok(m > 0 && m <= AI_TREASURY.capYears * l.revenue.total && Math.abs(m - hand) / Math.max(1, hand) < 0.25, `a year on, ${n} holds $${(m / 1e9).toFixed(1)}bn (a year of its surplus and set-aside is about $${(hand / 1e9).toFixed(1)}bn)`);
    const snap = () => JSON.stringify(Object.entries(useAiTreasury.getState().money).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, e]) => [k, Math.round(e.m), e.at]));
    freshCampaign('IND'); playCampaign(2); const a = snap();
    freshCampaign('IND'); playCampaign(2); const b = snap();
    ok(a === b && a.length > 4, 'two replays of the same campaign leave every AI treasury the same');
    const saved = JSON.stringify(useAiTreasury.getState().money);
    useAiTreasury.setState({ money: {} });
    useAiTreasury.setState({ money: JSON.parse(saved) });
    ok(snap() === b, 'and a save and reload keeps them');
  });

  run('ai economy: after years of play no AI treasury is negative or over the cap, and the AI neither goes broke nor hoards', () => {
    freshCampaign('IND');
    playCampaign(5);
    // money that came in this month, or income that fell in it, is trimmed at the month's end: the books are looked at just after one
    useSimStore.setState((s) => ({ gameHours: s.gameHours + AI_TREASURY.monthHours }));
    const rows = Object.entries(useAiTreasury.getState().money).filter(([n]) => isSovereign(n) && n !== 'IND');
    let neg = 0, over = 0, broke = 0, rich = 0;
    for (const [n] of rows) {
      const m = aiMoney(n), rev = aiIncome(n).revenue;
      if (m < 0) neg++;
      if (m > AI_TREASURY.capYears * rev * 1.0001) { over++; }
      if (m < 0.001 * rev) broke++;
      if (m > 0.9 * AI_TREASURY.capYears * rev) rich++;
    }
    console.log('AIMONEY', JSON.stringify({ nations: rows.length, neg, over, broke, rich }));
    ok(rows.length >= 50, `${rows.length} AI nations have settled books`);
    ok(neg === 0 && over === 0, 'none is below nothing or above its cap');
    ok(broke <= rows.length * 0.5, `at most half the AI nations are out of money (${broke} of ${rows.length})`);
    ok(rich <= rows.length * 0.5, `at most half sit at the cap (${rich} of ${rows.length})`);
  });
}
