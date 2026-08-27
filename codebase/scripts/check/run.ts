import './env'; // MUST be first — the stores read localStorage while loading

import { readFileSync } from 'node:fs';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { aiTick, initAiScheduler } from '@/sim/aiScheduler';
import { growthSelfCheck, growthRate } from '@/sim/growth';
import { marketSelfCheck } from '@/sim/market';
import { foreignPolicySelfCheck, ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { militarySelfCheck, forcesOf, powerRanking, powerRatio } from '@/sim/military';
import { geographySelfCheck, coastalNations } from '@/sim/geography';
import { openingLedger, nationLedger, marketPosition } from '@/sim/nationLedger';
import { nationStatsMap } from '@/features/menu/nationStats';
import { YEAR_HOURS, RATING_ORDER } from '@/config/economy';
import { SIM } from '@/config/gameConfig';
import { MARKET } from '@/config/market';

/* ---- the smallest harness that can fail usefully -------------------------- */

let failures = 0;
let checks = 0;
let section = '';

function ok(cond: boolean, what: string) {
  checks++;
  if (cond) return;
  failures++;
  console.log(`  FAIL  ${section}: ${what}`);
}

/** Assert once for a whole sweep, naming the first offender rather than
 *  printing 56,000 lines. */
function every<T>(items: Iterable<T>, what: string, pred: (x: T) => boolean, describe: (x: T) => string) {
  let bad: T | null = null;
  let count = 0;
  for (const x of items) {
    if (pred(x)) continue;
    count++;
    if (bad === null) bad = x;
  }
  ok(count === 0, count === 0 ? what : `${what} — ${count} failed, e.g. ${describe(bad as T)}`);
}

const finite = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
const money = (v: number) => `$${(v / 1e9).toFixed(1)}B`;

function run(name: string, fn: () => void) {
  section = name;
  const t0 = performance.now();
  const before = failures;
  try {
    fn();
  } catch (e) {
    failures++;
    console.log(`  FAIL  ${name}: threw — ${(e as Error).message}`);
  }
  const ms = (performance.now() - t0).toFixed(0);
  console.log(`${failures === before ? '  ok  ' : ' FAIL '} ${name}  (${ms}ms)`);
}

/* ---- world loading -------------------------------------------------------- */

function loadWorld() {
  const world = JSON.parse(readFileSync('public/data/world.json', 'utf8'));
  useWorldStore.getState().setWorld(world, []);
}

/** Put every store back to a fresh campaign for `nationId`. */
function freshCampaign(nationId: string) {
  useEconomyStore.getState().reset();
  usePoliticsStore.getState().reset();
  useDiplomacyStore.getState().reset();
  useNotificationStore.setState({ toasts: [], log: [] });
  useSimStore.setState({ gameHours: 0 });
  useSessionStore.getState().beginCampaign(nationId, useSessionStore.getState().options);
  useSimStore.setState({ gameHours: 0, treasury: useSessionStore.getState().sim.treasury });
  initAiScheduler(0);
  useEconomyStore.getState().recompute();
}

/** Drive `years` of campaign time through the REAL tick path, one game-day at
 *  a time, standing in for the worker's treasury accrual. Returns per-year
 *  observations plus anything that went wrong mid-flight. */
function playCampaign(years: number, onDay?: (day: number) => void) {
  const days = Math.round(years * 360);
  const cost: number[] = [];
  for (let day = 1; day <= days; day++) {
    const hours = day * 24;
    useSimStore.setState({ gameHours: hours });
    const t0 = performance.now();
    aiTick(hours);
    cost.push(performance.now() - t0);
    // The engine worker accrues the treasury between snapshots; headless, the
    // financing summary is the same rate it is given.
    const drift = useEconomyStore.getState().financing?.treasuryDriftPerYear ?? 0;
    const sim = useSimStore.getState();
    sim.setSnapshot(hours, sim.treasury + (drift * 24) / YEAR_HOURS);
    onDay?.(day);
  }
  // The first game-day of a campaign builds the province indexes, so it is
  // reported separately rather than smuggled into a percentile.
  const warm = [...cost.slice(1)].sort((a, b) => a - b);
  return {
    firstDayMs: cost[0] ?? 0,
    meanMs: warm.reduce((a, b) => a + b, 0) / Math.max(1, warm.length),
    p95Ms: warm[Math.floor(warm.length * 0.95)] ?? 0,
    worstMs: warm[warm.length - 1] ?? 0,
  };
}

/** A stable fingerprint of everything a campaign can change. Notification ids
 *  are UUIDs, so the digest reads their headlines instead. */
function digest(): string {
  const d = useDiplomacyStore.getState();
  const p = usePoliticsStore.getState();
  const e = useEconomyStore.getState();
  const round = (o: Record<string, number>) =>
    Object.keys(o)
      .sort()
      .map((k) => `${k}=${o[k].toFixed(3)}`)
      .join(',');
  const lists = (o: Record<string, string[]>) =>
    Object.keys(o)
      .sort()
      .map((k) => `${k}=${[...o[k]].sort().join('+')}`)
      .join(',');
  return [
    `deltas:${round(d.deltas)}`,
    `treaties:${lists(d.treaties)}`,
    `sanctions:${lists(d.sanctions)}`,
    `wars:${Object.keys(d.wars).sort().join(',')}`,
    `breakaways:${Object.keys(p.breakaways).sort().join(',')}`,
    `scar:${e.growth.scar.toFixed(6)}`,
    `gdp:${(e.ledger?.gdp ?? 0).toFixed(0)}`,
    `treasury:${useSimStore.getState().treasury.toFixed(0)}`,
    `news:${useNotificationStore
      .getState()
      .log.map((n) => n.headline)
      .join('|')}`,
  ].join('\n');
}

/** Compare two digests and, when they differ, say exactly WHERE — a check that
 *  can only report "they differ" over a whole world of state is not a check. */
function sameDigest(a: string, b: string, what: string) {
  if (a !== b) {
    const [la, lb] = [a.split('\n'), b.split('\n')];
    const i = la.findIndex((l, n) => l !== lb[n]);
    console.log(`        expected: ${la[i]?.slice(0, 200)}`);
    console.log(`        actual:   ${lb[i]?.slice(0, 200)}`);
  }
  ok(a === b, what);
}

/* ============================================================================
 *  THE SUITE
 * ==========================================================================*/

/** One frame at 60fps. The daily pass runs on the main thread inside the
 *  engine's snapshot callback, so a game-day that outgrows a frame drops one.
 *  Not a taste: the frame is the budget. */
const FRAME_MS = 1000 / 60;

/** Game-days of world work per real second at the fastest sim speed — what the
 *  SUSTAINED cost has to be measured against. */
const DAYS_PER_SECOND = Math.max(...SIM.hoursPerSecond) / 24;

/** `--deep` plays decades instead of years. The default has to be fast enough
 *  that it actually gets run; the deep pass is for before a release. */
const DEEP = process.argv.includes('--deep');
const YEARS = DEEP ? 40 : 8;

export async function runChecks(): Promise<boolean> {
  const t0 = performance.now();
  loadWorld();
  console.log(`\nAetherion — headless checks${DEEP ? ' (deep)' : ''}\n`);

  /* -- 1. The world data itself ------------------------------------------- */
  run('world data', () => {
    const w = useWorldStore.getState();
    ok(w.loaded, 'world.json loaded');
    ok(w.provinces.size > 50000, `provinces loaded (${w.provinces.size})`);
    ok(w.nations.size > 200, `nations loaded (${w.nations.size})`);

    const nations = [...w.nations.values()];
    // A nation displayed as its own ISO code is the XKX/SSD/ESH class of bug:
    // the ETL fell through its naming chain and nobody noticed for a release.
    every(
      nations,
      'every nation has a real name, not its ISO code',
      (n) => n.name.length > 0 && n.name !== n.id,
      (n) => `${n.id} is named "${n.name}"`,
    );
    every([...w.provinces.values()], 'every land province belongs to a known nation',
      (p) => p.isSea || !p.nationId || w.nations.has(p.nationId),
      (p) => `province ${p.id} claims "${p.nationId}"`,
    );
    every([...w.provinces.values()], 'every province has finite population and output',
      (p) => finite(p.data.population) && p.data.population >= 0 && finite(p.data.economy.resourceOutput),
      (p) => `province ${p.id} population=${p.data.population}`,
    );
  });

  /* -- 2. The budget the scheduler promises -------------------------------
   * Deliberately the FIRST campaign this process plays: measured after half a
   * dozen others the figure is really the garbage collector's, not the
   * simulation's, and a budget you cannot trust is worse than none. */
  run('performance: a game-day of world simulation fits in a frame', () => {
    freshCampaign('CHN'); // the world's largest nation by province count
    const { firstDayMs, meanMs, p95Ms, worstMs } = playCampaign(2);
    ok(p95Ms < FRAME_MS, `95% of game-days fit in a frame (${p95Ms.toFixed(1)}ms of ${FRAME_MS.toFixed(1)})`);
    ok(worstMs < 20 * FRAME_MS, `worst running game-day ${worstMs.toFixed(1)}ms`);
    ok(firstDayMs < 200, `campaign start ${firstDayMs.toFixed(0)}ms`);
    // And the sustained load at the fastest sim speed, which is the figure the
    // player actually feels: a small share of each real second.
    const load = meanMs * DAYS_PER_SECOND;
    ok(load < 50, `world simulation takes ${load.toFixed(1)}ms of each real second at top speed`);
    ok(ACTING_POWERS.length > 50, `${ACTING_POWERS.length} powers conduct their own foreign policy`);
  });

  /* -- 3. The models prove their own invariants --------------------------- */
  run('model self-checks', () => {
    ok(growthSelfCheck(), 'growth');
    ok(marketSelfCheck(), 'commodity market');
    ok(foreignPolicySelfCheck(), 'AI foreign policy');
    ok(geographySelfCheck(), 'geography — who reaches the sea');
    ok(militarySelfCheck(), 'the Hardware Registry');
  });

  /* -- 3b. Every nation's armed forces ------------------------------------ */
  run('armed forces (all nations)', () => {
    const ranking = powerRanking(0);
    ok(ranking.length > 180, `every sovereign nation fields something (${ranking.length})`);
    every(ranking, 'every force is a finite, non-negative figure',
      ({ forces: f }) =>
        [f.budget, f.stock, f.personnel, f.land, f.air, f.naval, f.total, f.deterrence].every(finite) &&
        f.total >= 0 && f.budget >= 0 && f.deterrence >= 0,
      ({ id, forces: f }) => `${id} total=${f.total} budget=${f.budget}`,
    );
    every(ranking, 'every force is on the generation scale',
      ({ forces: f }) => f.generation >= 2 && f.generation <= 5,
      ({ id, forces: f }) => `${id} gen ${f.generation}`,
    );
    every(ranking, 'land power is equipment plus mass, never more than the whole',
      ({ forces: f }) => f.massShare >= 0 && f.massShare <= 1 && Math.abs(f.land + f.air + f.naval - f.total) < 1e-6,
      ({ id, forces: f }) => `${id} massShare=${f.massShare}`,
    );
    // A landlocked nation has no navy, and everyone with a coast that spends
    // anything at all has one.
    const coasts = coastalNations();
    every(ranking, 'only nations with a coast have a navy',
      ({ id, forces: f }) => (f.naval > 0) === (coasts.has(id) && f.budget > 0),
      ({ id, forces: f }) => `${id} naval=${f.naval.toFixed(1)} coastal=${coasts.has(id)}`,
    );
    // Defence must be an affordable line, not a fantasy: nobody spends more on
    // its army than its whole state budget.
    every(ranking, 'no state spends more on defence than it spends in total',
      ({ id, forces: f }) => {
        const l = openingLedger(id);
        return !l || l.spending.total <= 0 || f.budget <= l.spending.total;
      },
      ({ id, forces: f }) => `${id} ${money(f.budget)} of ${money(openingLedger(id)?.spending.total ?? 0)}`,
    );
    // The ranking is the one a reader would recognise, and it holds over time.
    for (const years of [0, 25, 100]) {
      const top = powerRanking(years).slice(0, 3).map((x) => x.id);
      ok(top[0] === 'USA' && top[1] === 'CHN', `the first rank is unsurprising at y${years} (${top.join(' ')})`);
      ok(powerRatio('USA', 'CHN', years) > 1, `and it is a lead, not a tie (y${years})`);
    }
    // Deterrence is separate from combat power, everywhere and always.
    every(ranking, 'nuclear weapons never enter combat power',
      ({ forces: f }) => f.warheads >= 0 && (f.warheads === 0 ? f.deterrence === 0 : f.deterrence > 0),
      ({ id, forces: f }) => `${id} warheads=${f.warheads} deterrence=${f.deterrence}`,
    );
  });

  /* -- 3. Every nation's books, at four dates ----------------------------- */
  run('national accounts (all nations, y0/y10/y50/y100)', () => {
    const stats = [...nationStatsMap().values()];
    ok(stats.length > 200, `stats built for every nation (${stats.length})`);

    for (const years of [0, 10, 50, 100]) {
      useSimStore.setState({ gameHours: years * YEAR_HOURS });
      const ledgers = stats.map((s) => ({ s, l: nationLedger(s.id)! }));
      every(ledgers, `y${years}: every ledger is finite`,
        ({ l }) =>
          !!l &&
          [l.gdp, l.balance, l.treasury, l.debt, l.debtToGdp, l.revenue.total, l.spending.total].every(finite),
        ({ s }) => s.id,
      );
      every(ledgers, `y${years}: nobody's economy is negative`,
        ({ l }) => l.gdp >= 0 && l.revenue.total >= 0 && l.spending.total >= 0 && l.treasury >= 0,
        ({ s, l }) => `${s.id} gdp=${money(l.gdp)} treasury=${money(l.treasury)}`,
      );
      every(ledgers, `y${years}: every credit rating is on the scale`,
        ({ l }) => RATING_ORDER.includes(l.creditRating),
        ({ s, l }) => `${s.id} rated "${l.creditRating}"`,
      );
      every(ledgers, `y${years}: the resource share stays a share`,
        ({ l }) => l.resourceShare >= 0 && l.resourceShare <= 1,
        ({ s, l }) => `${s.id} resourceShare=${l.resourceShare}`,
      );
      // Terms of trade are capped by construction; if this fails the cap leaks.
      const positions = stats.map((s) => ({ s, p: marketPosition(s.id)! }));
      every(positions, `y${years}: the terms of trade stay inside their cap`,
        ({ p }) => Math.abs(p.termsOfTrade - 1) <= MARKET.exposureCap + 1e-9,
        ({ s, p }) => `${s.id} tot=${p.termsOfTrade.toFixed(3)}`,
      );
    }

    // A century of compounding must not produce a fantasy. The real ceiling is
    // structural and proved in growthSelfCheck — convergence can carry a nation
    // to the top of the development scale and no further. This is the smoke
    // alarm over EVERY nation, including those with no macro seed at all.
    useSimStore.setState({ gameHours: 0 });
    const opening = new Map(stats.map((s) => [s.id, nationLedger(s.id)!.gdp]));
    useSimStore.setState({ gameHours: 100 * YEAR_HOURS });
    every(stats, 'a century of growth stays inside a plausible band',
      (s) => {
        const mult = nationLedger(s.id)!.gdp / (opening.get(s.id) || 1);
        return opening.get(s.id) === 0 || (mult > 1 && mult < 60);
      },
      (s) => `${s.id} x${(nationLedger(s.id)!.gdp / (opening.get(s.id) || 1)).toFixed(1)} over 100 years`,
    );
    every(stats, 'every trend rate is a believable annual figure',
      (s) => {
        const r = growthRate(s.id, 20);
        return finite(r) && r > -0.15 && r < 0.15;
      },
      (s) => `${s.id} rate=${growthRate(s.id, 20).toFixed(4)}`,
    );
    useSimStore.setState({ gameHours: 0 });
  });

  /* -- 4. The dossier is dateless ----------------------------------------- */
  run('opening dossier ignores a suspended campaign clock', () => {
    useSimStore.setState({ gameHours: 0 });
    const atZero = new Map([...nationStatsMap().keys()].map((id) => [id, openingLedger(id)!.gdp]));
    // Quitting to the menu suspends rather than ends a campaign, so the clock
    // is still standing when the New Game screen prices the next one.
    useSimStore.setState({ gameHours: 30 * YEAR_HOURS });
    every([...atZero.keys()], 'the dossier reads year zero whatever the clock says',
      (id) => Math.abs(openingLedger(id)!.gdp - atZero.get(id)!) < 1,
      (id) => `${id} ${money(openingLedger(id)!.gdp)} vs ${money(atZero.get(id)!)}`,
    );
    useSimStore.setState({ gameHours: 0 });
  });

  /* -- 5. Play three very different nations for 20 years ------------------- */
  const PLAYERS = ['USA', 'IND', 'NGA', 'SAU', 'EST'];
  for (const pid of PLAYERS) {
    run(`campaign: ${pid}, ${YEARS} years`, () => {
      freshCampaign(pid);
      const start = useEconomyStore.getState().ledger!;
      ok(finite(start.gdp) && start.gdp > 0, 'the campaign opens with a real economy');
      ok(useSimStore.getState().treasury > 0, 'the campaign opens with reserves');

      let broken = '';
      const { firstDayMs, p95Ms, worstMs } = playCampaign(YEARS, () => {
        if (broken) return;
        const l = useEconomyStore.getState().ledger;
        const t = useSimStore.getState().treasury;
        const g = useEconomyStore.getState().growth;
        if (!l) broken = 'the ledger vanished mid-campaign';
        else if (![l.gdp, l.balance, l.debt, t, g.scar].every(finite)) broken = 'a figure went non-finite';
        else if (l.gdp <= 0) broken = `GDP collapsed to ${l.gdp}`;
        else if (g.scar <= 0 || g.scar > 1) broken = `the war scar left its range (${g.scar})`;
      });
      ok(!broken, broken || 'every day of the campaign held its invariants');

      const end = useEconomyStore.getState().ledger!;
      ok(
        finite(end.gdp) && end.gdp > 0,
        `the economy survived ${YEARS} years (${money(start.gdp)} → ${money(end.gdp)})`,
      );
      // The budget is about the day the player is living through, so the 95th
      // percentile is the honest figure; the first day of a campaign builds the
      // province index and is allowed to cost more than the rest.
      ok(p95Ms < FRAME_MS, `95% of game-days fit in a frame (p95 ${p95Ms.toFixed(1)}ms)`);
      ok(worstMs < 20 * FRAME_MS, `no game-day stalled the campaign (worst ${worstMs.toFixed(1)}ms)`);
      ok(firstDayMs < 200, `the campaign's first day builds its indexes promptly (${firstDayMs.toFixed(0)}ms)`);

      const d = useDiplomacyStore.getState();
      // Opinion is clamped by construction; a leak here means some path writes
      // the raw sum. Sample the pairs the AI actually touched.
      const pairs = Object.keys(d.deltas).map((k) => k.split('>'));
      every(pairs, 'every opinion the world moved stayed on the scale',
        ([a, b]) => {
          const v = d.opinionOf(a, b);
          return finite(v) && v >= -100 && v <= 100;
        },
        ([a, b]) => `${a}->${b} = ${d.opinionOf(a, b)}`,
      );
      const treaties = Object.values(d.treaties).reduce((n, l) => n + l.length, 0);
      ok(
        treaties < 60 * YEARS,
        `the world signed a believable number of treaties in ${YEARS} years (${treaties})`,
      );
      every(Object.entries(d.treaties), 'no pair signed the same treaty twice',
        ([, list]) => new Set(list).size === list.length,
        ([k, list]) => `${k} holds ${list.join('+')}`,
      );
      every(Object.entries(d.sanctions), 'no pair stacked a duplicate sanction',
        ([, list]) => new Set(list).size === list.length,
        ([k, list]) => `${k} holds ${list.join('+')}`,
      );
      ok(
        Object.keys(usePoliticsStore.getState().breakaways).length < 4000,
        `insurgencies did not consume the world (${Object.keys(usePoliticsStore.getState().breakaways).length})`,
      );
    });
  }

  /* -- 6. The same campaign twice is the same campaign --------------------- */
  run('determinism: replaying a campaign reproduces it exactly', () => {
    const years = DEEP ? 10 : 4;
    freshCampaign('BRA');
    playCampaign(years);
    const first = digest();
    freshCampaign('BRA');
    playCampaign(years);
    const second = digest();
    sameDigest(first, second, `${years} years of world history replays byte-identically`);
  });

  /* -- 7. A campaign survives being saved and reloaded --------------------- */
  run('save/load: a reloaded campaign is the campaign you left', () => {
    freshCampaign('TUR');
    playCampaign(3);
    const before = digest();
    const snapshot = {
      economy: JSON.parse(JSON.stringify(useEconomyStore.getState())),
      politics: JSON.parse(JSON.stringify(usePoliticsStore.getState())),
      diplomacy: JSON.parse(JSON.stringify(useDiplomacyStore.getState())),
      sim: { ...useSimStore.getState() },
      news: { toasts: [...useNotificationStore.getState().toasts], log: [...useNotificationStore.getState().log] },
    };
    // Wipe as a reload would, then rehydrate in the order boot does: the CLOCK
    // FIRST, because the ledger is derived from the campaign date and every
    // store that mutates diplomacy reprices it against whatever the clock then
    // says. Then recompute once, exactly as the boot path does — which makes
    // this the stronger claim: the ledger is a pure function of the persisted
    // state and the date, not a value that has to survive the trip itself.
    freshCampaign('TUR');
    useSimStore.setState(snapshot.sim);
    usePoliticsStore.setState(snapshot.politics);
    useDiplomacyStore.setState(snapshot.diplomacy);
    useEconomyStore.setState(snapshot.economy);
    useNotificationStore.setState(snapshot.news);
    useEconomyStore.getState().recompute();
    sameDigest(before, digest(), 'the reloaded campaign matches the one that was saved');

    // And it must keep running from there rather than lurching.
    const gdpBefore = useEconomyStore.getState().ledger!.gdp;
    initAiScheduler(useSimStore.getState().gameHours);
    playCampaign(0.5);
    const gdpAfter = useEconomyStore.getState().ledger!.gdp;
    ok(
      finite(gdpAfter) && Math.abs(gdpAfter / gdpBefore - 1) < 0.2,
      `the economy continues smoothly after a reload (${money(gdpBefore)} → ${money(gdpAfter)})`,
    );
  });

  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  console.log(
    `\n${failures === 0 ? 'PASS' : 'FAIL'} — ${checks - failures}/${checks} checks in ${secs}s\n`,
  );
  return failures === 0;
}
