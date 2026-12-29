/** Power (docs/SPEC_CLEAR_PLAY.md 4): made and used in the same turn; it adds up in every country, nobody starts in the dark, and whatever is cut is what was chosen. */
import { GRID, makesGw, POWER_GROUPS, REAL_GRID } from '@/config/grid';
import { publishDamage } from '@/sim/damageChannel';
import { inOurBooks, pricePower, quoteDeal, sendDeal } from '@/store/dealDesk';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { sellersOfPower, wireWhyNot } from '@/store/gridWays';
import { nextTurnMoney } from '@/store/nextTurn';
import { powerLines, powerTurn } from '@/store/powerLines';
import { useTradeState } from '@/store/tradeState';
import { useUnitStore } from '@/store/unitStore';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { STOCK_AT } from '@/sim/stockpiles';
import { isSovereign } from '@/sim/sovereignty';
import { allGrids, gridOf, gridWork, poweredShare, powerMult, powerSays, shareOut } from '@/sim/powerChannel';
import { gridNext, reckon, setCut } from '@/store/grid';
import { siteOutput, useBuildingStore } from '@/store/buildings';
import { flowsNow, tickStockpiles } from '@/store/stockpiles';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => unknown };
export function gridChecks({ run, ok, freshCampaign, play }: Kit) {
  const all = () => [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n)), hours = () => useSimStore.getState().gameHours, near = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a));
  /** Something of ours that stands and has stood long enough. */
  const put = (code: string, n: number, nation = 'PAK') => { const at = provincesOf(nation).filter((p) => (useWorldStore.getState().provinces.get(p)?.data.population ?? 0) > 1e6); useBuildingStore.setState((s) => { const sites = { ...s.sites }; for (let i = 0; i < n; i++) { const pid = at[i % at.length]; sites[pid] = [...(sites[pid] ?? []), { id: `${pid}:${code}#t${i}`, code, pid, nation, since: hours() - 9999, doneAt: hours() - 5000, cost: 1e9, days: 1 }]; } return { sites }; }); gridWork.again(); };

  run('power: 1. the grid adds up in every country, and nobody starts in the dark', () => {
    freshCampaign('PAK'); let off = '', dark = '', n = 0, tight = 9, who = '', loose = 0;
    for (const id of all()) {
      const g = gridOf(id); if (!g.asked) continue; n++;
      if (!near(g.asked, POWER_GROUPS.reduce((s, k) => s + g.need[k], 0)) || !near(g.can, g.from.old + g.from.atom + g.from.clean + g.from.gas + g.from.coal + g.from.oil + g.bought - g.sold) || !near(g.used, Math.min(g.asked, g.can)) || !near(POWER_GROUPS.reduce((s, k) => s + g.need[k] * g.fed[k], 0), g.used)) off += ` ${id}`;
      if (g.can < g.asked - 1e-9 || POWER_GROUPS.some((k) => g.fed[k] < 1)) dark += ` ${id}`;
      const m = g.can / g.asked; if (m < tight) { tight = m; who = id; } loose = Math.max(loose, m);
      if (!near(g.burn.POWER, g.fires.old.used * g.fires.old.per) || g.burn.OIL) off += ` ${id} burns ${g.burn.POWER}`;
    }
    ok(n > 150 && !off, `${n} countries, off: ${off || 'none'}`); ok(!dark, `in the dark: ${dark || 'nobody'}`);
    const pk = gridOf('PAK'), us = gridOf('USA'), world = [...allGrids().values()].reduce((s, g) => s + g.asked, 0);
    ok(Math.abs(pk.asked - REAL_GRID.get('PAK')!.gw) < 1.5 && us.asked > 470 && us.asked < 500 && world > 3000 && world < 3800, `Pakistan ${pk.asked.toFixed(1)} of ${pk.can.toFixed(1)} GW, the USA ${us.asked.toFixed(0)} of ${us.can.toFixed(0)}, the world ${world.toFixed(0)}; tightest ${who} ${tight.toFixed(3)}, loosest ${loose.toFixed(2)}`);
  });

  run('power: 2. each cut hits what was chosen, in proportion, and nothing else until that is all dark', () => {
    freshCampaign('PAK'); put('NXT-06', 6); put('IND-01', 2); put('IND-08', 2); const g0 = gridOf('PAK'), lack = g0.asked - g0.can; ok(lack > 0.5, `we need ${g0.asked.toFixed(2)} GW and make ${g0.can.toFixed(2)}`);
    for (const cut of POWER_GROUPS) {
      setCut(cut); const g = gridOf('PAK'), want = Math.max(0, 1 - lack / g.need[cut]); ok(near(g.fed[cut], want) && (want === 0 || POWER_GROUPS.every((k) => k === cut || g.fed[k] === 1)), `cut ${cut}: ${POWER_GROUPS.map((k) => `${k} ${(g.fed[k] * 100).toFixed(0)}%`).join(', ')}`);
      ok(near(poweredShare('PAK', 'IND-01'), g.fed.civil) && near(poweredShare('PAK', 'IND-08'), g.fed.arms) && near(poweredShare('PAK', 'SOC-04'), g.fed.towns) && poweredShare('PAK', 'RES-04') === 1, 'works, arms works and towns each get their own share, and a wheat farm needs none');
    }
    setCut('civil'); const s = Object.values(useBuildingStore.getState().sites).flat().find((x) => x.id.endsWith('IND-01#t0'))!; ok(near(siteOutput(s), gridOf('PAK').fed.civil) && /speed: short of Power/.test(powerSays('PAK', 'IND-01') ?? ''), `its card says "${powerSays('PAK', 'IND-01')}"`); ok(powerMult('PAK') < 1, `and the country earns ${((1 - powerMult('PAK')) * 100).toFixed(1)}% less`);
    ok(shareOut({ towns: 6, civil: 3, arms: 1 }, 2, 'arms').towns > 0.3 && shareOut({ towns: 6, civil: 3, arms: 1 }, 2, 'arms').civil === 0, 'once the first is all dark the works go next, and the towns last');
  });

  run('power: 3. a station adds what its card says, burns only what is used of it, and stands still without fuel', () => {
    freshCampaign('PAK'); const g0 = gridOf('PAK');
    for (const code of ['PWR-01', 'PWR-07', 'PWR-08', 'PWR-02', 'PWR-03', 'PWR-04', 'PWR-05', 'SEA-02']) { freshCampaign('PAK'); put(code, 1); const g = gridOf('PAK'), gw = BUILDING_BY_CODE.get(code)!.eff.power!; ok(near(g.can - g0.can, gw) && g.burn.POWER <= g0.burn.POWER + 1e-9, `${code}: ${gw} GW more; Energy ${g.burn.POWER.toFixed(1)} a turn`); }
    // clean Power that we do not need saves the coal of the old stations
    freshCampaign('PAK'); put('PWR-04', 5); { const spared = g0.burn.POWER - gridOf('PAK').burn.POWER; ok(Math.abs(spared - 1.5 * g0.fires.old.per) < 0.01, `five wind farms spare us ${spared.toFixed(0)}K t of Energy a turn`); }
    // a coal station that is needed burns what its card says
    freshCampaign('PAK'); put('NXT-06', 6); const a = gridOf('PAK').burn.POWER; put('PWR-01', 1); const b = gridOf('PAK').burn.POWER; ok(Math.abs(b - a - (GRID.fires['PWR-01'].per - g0.fires.old.per)) < 0.01 || Math.abs(b - a - GRID.fires['PWR-01'].per) < 0.01, `a coal station burns ${(b - a).toFixed(0)}K t a turn when all of it is used`);
    // no Energy: the coal stations stand still, the dams go on
    const g = gridOf('PAK'), dry = reckon({ at: hours(), only: 'PAK', energy: 0 }).get('PAK')!; ok(dry.from.gas + dry.from.coal === 0 && dry.from.old === 0 && near(dry.from.clean, g.from.clean) && dry.still > 1, `without Energy we make ${dry.can.toFixed(1)} GW instead of ${g.can.toFixed(1)}`);
  });

  run('power: 4. we are told a turn before it runs short, and what we were told is what comes', () => {
    freshCampaign('PAK'); put('NXT-06', 1); const g = gridOf('PAK'), more = Math.ceil((g.can - g.asked) / 0.5) + 1, t = hours();
    // data centres that open within the week
    const at = provincesOf('PAK')[0]; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [at]: [...(s.sites[at] ?? []), ...Array.from({ length: more }, (_, i) => ({ id: `${at}:NXT-06#n${i}`, code: 'NXT-06', pid: at, nation: 'PAK', since: t - 1000, doneAt: t + 200, cost: 1, days: 9 }))] } }));
    useSimStore.setState({ gameHours: t + 168 }); tickStockpiles(t + 168); const said = useNotificationStore.getState().log.find((n) => /Next turn we need/.test(n.headline)), next = gridNext('PAK'); ok(!!said, said?.headline ?? 'nobody told us');
    useSimStore.setState({ gameHours: t + 336 }); tickStockpiles(t + 336); const now = gridOf('PAK'); ok(Math.abs(now.asked - next.asked) < 0.02 && Math.abs(now.can - next.can) < 0.02, `we were told ${next.asked.toFixed(2)} of ${next.can.toFixed(2)}, and it is ${now.asked.toFixed(2)} of ${now.can.toFixed(2)}`);
    ok(useNotificationStore.getState().log.some((n) => /^We need .* GW and make/.test(n.headline)), 'and a word when it is there'); 
  });

  run('power: 5. a neighbour with a trade treaty sells us Power, it is paid by the turn, and a war or a closed border ends it', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 5e10 }); put('NXT-06', 4); const D = useDiplomacyStore, like = (n: string) => D.setState((d) => ({ deltas: { ...d.deltas, [`${n}>PAK`]: 60 }, rev: d.rev + 1 }));
    ok(/lands do not touch/.test(wireWhyNot('PAK', 'SAU') ?? ''), 'no line reaches Saudi Arabia');
    const ways = sellersOfPower('PAK'), them = 'CHN'; ok(ways.some((w) => w.nation === them), `${ways.map((w) => `${w.nation} ${w.gw}`).join(', ')}`); like(them);
    if (wireWhyNot('PAK', them)) { ok(/trade treaty/.test(wireWhyNot('PAK', them)!), 'without a trade treaty no Power'); D.setState((d) => ({ treaties: { ...d.treaties, 'CHN|PAK': [...(d.treaties['CHN|PAK'] ?? []), 'TRADE'] }, rev: d.rev + 1 })); }
    ok(wireWhyNot('PAK', them) === null, wireWhyNot('PAK', them) ?? 'China can reach us'); const before = gridOf('PAK');
    const item = pricePower(them, { kind: 'power', gw: 1, pay: 0, turns: 20 }, 'them'), deal = { partner: them, turns: 1, give: [], get: [item] }, a = quoteDeal(deal); ok(a.ok && item.pay > 0, `1 GW for ${(item.pay / 1e6).toFixed(1)}M a turn: ${a.says}`);
    ok(!quoteDeal({ ...deal, get: [{ ...item, pay: item.pay * 0.5 }] }).ok, 'half the price is not enough');
    { const books = inOurBooks(deal)!; ok(books.gain < 0 || Math.abs(books.gain - books.cost) < item.pay * 20, `in our books: ${(books.gain / 1e6).toFixed(0)}M`); const cool = pricePower(them, { kind: 'power', gw: 0.5, pay: 0, turns: 52 }, 'them'); ok(quoteDeal({ ...deal, get: [cool] }).ok, 'and the price named for a year is one they sign'); }
    const header = nextTurnMoney().total; ok(sendDeal(deal).ok, 'signed'); const g = gridOf('PAK'); ok(near(g.can - before.can, 1) && near(g.bought, 1) && gridOf(them).sold === 1, 'the Power is there at once'); ok(Math.abs(header - nextTurnMoney().total - item.pay) < 1, 'and next turn counts what it costs');
    const cash = useSimStore.getState().treasury; powerTurn(hours() + 168); ok(near(cash - useSimStore.getState().treasury, item.pay), 'it is paid once a turn');
    ok(!quoteDeal({ ...deal, get: [{ ...item, gw: 50, pay: item.pay * 60 }] }).ok, 'not fifty of them');
    useTradeState.setState((s) => ({ borders: { ...s.borders, 'CHN>PAK': true } })); powerTurn(hours() + 336); ok(!powerLines().length && gridOf('PAK').bought === 0, 'the border shuts, and it ends');
  });

  run('power: 6. a struck grid and a lost province take their stations along', () => {
    freshCampaign('PAK'); const big = [...provincesOf('PAK')].sort((a, b) => (useWorldStore.getState().provinces.get(b)?.data.population ?? 0) - (useWorldStore.getState().provinces.get(a)?.data.population ?? 0))[0], g0 = gridOf('PAK');
    publishDamage(new Map([[big, new Set(['POWER'] as const)]])); gridWork.again(); const g1 = gridOf('PAK'); ok(g1.can < g0.can - 0.2 && near(g1.asked, g0.asked), `struck: ${g0.can.toFixed(2)} GW to ${g1.can.toFixed(2)}`); publishDamage(new Map());
    useUnitStore.setState((s) => ({ control: { ...s.control, [big]: 'IND' } })); gridWork.again(); const g2 = gridOf('PAK'); ok(g2.can < g0.can - 0.2 && g2.asked < g0.asked - 0.2 && gridOf('IND').asked > 200, 'taken: its people and its stations are not ours to count');
  });

  run('power: 7. three years on, whoever needs a station has built one, and the world is not dark', () => {
    freshCampaign('PAK'); const start = new Map([...allGrids()].map(([n, g]) => [n, g.can / Math.max(1e-9, g.asked)])); play(3); const dark = [...allGrids()].filter(([n, g]) => n !== 'PAK' && g.asked >= 1 && g.can < g.asked * 0.9).map(([n, g]) => `${n} ${(g.can / g.asked).toFixed(2)}`), built = Object.values(useBuildingStore.getState().sites).flat().filter((x) => !x.seed && makesGw(x.code) > 0);
    const big = [...allGrids()].filter(([, g]) => g.asked >= 1).length; ok(dark.length <= big * 0.08, `${dark.length} of ${big} short by a tenth: ${dark.join(', ')}; ${built.length} stations built by ${new Set(built.map((x) => x.nation)).size} countries`); ok(built.length > 3, 'stations go up'); void start;
  });
}
