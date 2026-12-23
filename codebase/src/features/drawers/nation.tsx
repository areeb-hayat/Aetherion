import { loanOffers, sendDeal } from '@/store/dealDesk';
import { breakLoan } from '@/store/loans';
import { useMemo, useState } from 'react';
import { turnWord } from '@/lib/turnText';
import { tc } from '@/config/tokens';
import { Flag } from '@/ui/Flag';
import { Bar } from '@/ui/Bar';
import { themed as color } from '@/config/themeColor';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { useEconomyStore } from '@/store/economyStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { marketPosition } from '@/sim/nationLedger';
import { marketBoard, currentShock } from '@/sim/market';
import { resourceById } from '@/config/resources';
import { GOODS, GOOD_ORDER } from '@/config/industry';
import { industryNow, makerShare, outputOf } from '@/sim/industry';
import { YEAR_HOURS } from '@/config/economy';
import { IMF, BILATERAL, BOND } from '@/config/finance';
import { imfEligible } from '@/sim/finance';
import { yearsElapsed } from '@/sim/growth';
import { POLITICS, AUTONOMY } from '@/config/autonomy';
import { REGIME } from '@/config/regime';
import { TRADE_MODEL } from '@/config/trade';
import { dutyBlock } from '@/store/tradeActs';
import { tradeOf, tariffRevenue, revenueMaximisingTariff, type TradeProfile } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';

import { legitimacyOf, loyaltyOf, coupPressure, structuralLegitimacy, familyOf } from '@/sim/regime';
import { popsFor } from '@/sim/popsView';
import { strikeLoss, cloutMilitancy } from '@/sim/pops';
import { governmentFor } from '@/sim/economy';
import { POPS, POP_LABEL, POP_ABOUT } from '@/config/pops';
import { isSovereign, isDependency, autonomyTier, sovereignOf } from '@/sim/sovereignty';
import { canCallReferendum } from '@/sim/independence';
import { money, compact, signedMoney, pct } from '@/lib/format';
import type { NationLedger, Loan } from '@/types';
import { growthNow, growthWhy } from '@/store/growthWhy';
import { populationNow } from '@/sim/nationLedger';
import { treatyCountOf } from '@/store/diplomacyViews';
import { objectives, useObjectives } from '@/store/objectives';
import { balanceOf } from '@/store/holdingBack';
import { useBoosts } from '@/store/boosts';
import { balanceColor, Cell, LedgerLine, SectionTitle } from './parts';

/** What is holding the state back and what is carrying it (store/holdingBack): short, plain, biggest first. */
function HoldingBack({ nation }: { nation: string }) {
  useBoosts((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const { holding, carrying } = balanceOf(nation);
  if (!holding.length && !carrying.length) return null;
  const row = (f: { label: string; says: string }, tone: string) => <li key={f.label} title={f.says}><b className={tone}>{f.label}.</b> <span className="text-th-muted">{f.says}</span></li>;
  return (
    <div className="mt-2 text-th-label" data-testid="holding-back">
      {holding.length > 0 && <><SectionTitle>Holding you back</SectionTitle><ul className="space-y-0.5">{holding.map((f) => row(f, 'text-th-war'))}</ul></>}
      {carrying.length > 0 && <><SectionTitle>Carrying you</SectionTitle><ul className="space-y-0.5">{carrying.map((f) => row(f, 'text-th-good'))}</ul></>}
    </div>
  );
}

/** The nation's three current ambitions, with progress and what each pays (store/objectives). */
function Goals({ nation }: { nation: string }) {
  useObjectives((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const { active } = objectives(nation);
  if (!active.length) return null;
  return (
    <>
      <SectionTitle>Objectives</SectionTitle>
      <ul className="space-y-1" data-testid="objectives">
        {active.map((o) => (
          <li key={o.id} className="text-th-row" title={o.says}>
            <div className="flex justify-between"><span>{o.label}</span><span className="text-th-muted">{Math.round(o.progress * 100)}%</span></div>
            <div className="h-1 w-full bg-black/15"><div className="h-1 bg-black" style={{ width: `${Math.round(o.progress * 100)}%` }} /></div>
            <div className="text-th-label text-th-muted">{o.yearsLeft.toFixed(1)} years left · pays {o.reward}</div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Overview({ ledger, treasury }: { ledger: NationLedger; treasury: number }) {
  const perTurn = ledger.balance / 52;
  const playerNation = useSessionStore((s) => s.playerNation);
  const growth = useEconomyStore((s) => s.growth);
  const gameHours = useSimStore((s) => s.gameHours);
  // Before the first daily advance (a fresh, still-paused campaign) the stored
  // rate is not yet meaningful — read the path directly.
  const rate = playerNation ? growthNow(playerNation, gameHours) : growth.rate;
  const why = playerNation ? growthWhy(playerNation) : '';
  useBoosts((s) => s.list);
  const rev = useDiplomacyStore((s) => s.rev);
  const politicsRev = usePoliticsStore((s) => s.rev);

  const standing = useMemo(() => {
    void rev;
    void politicsRev;
    if (!playerNation) return { wars: 0, treaties: 0, insurgencies: 0 };
    const actor = playerActor()!;
    const d = useDiplomacyStore.getState();
    const wars = Object.keys(d.wars).filter((k) => k.split('|').includes(actor)).length;
    const treaties = treatyCountOf(actor);
    const p = usePoliticsStore.getState();
    const world = useWorldStore.getState();
    const insurgencies = Object.keys(p.breakaways).filter(
      (id) => world.provinces.get(Number(id))?.nationId === playerNation,
    ).length;
    return { wars, treaties, insurgencies };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerNation, rev, politicsRev]);

  return (
    <>
      <div className="grid grid-cols-2 gap-1.5">
        <Cell label="Treasury" value={money(treasury)} accent={tc.ink} title="Spendable national reserves" />
        <Cell label="Balance / turn" value={signedMoney(perTurn)} accent={balanceColor(ledger.balance)} title="Net surplus or deficit each turn" />
        <Cell label="GDP / yr" value={money(ledger.gdp)} accent={tc.ink} title="Everything the country produces in a year" />
        <Cell label="GDP / capita" value={money(ledger.gdpPerCapita)} title="Output per person" />
        <Cell label="Population" value={compact(playerNation ? populationNow(playerNation) : ledger.population)} accent={color.codeBlue} title="People living in the country" />
        <Cell label="Credit" value={`${ledger.creditRating} · ${pct(ledger.interestRate, 1)}`} title="Sovereign credit rating and its borrowing rate" />
        <Cell label="Debt / GDP" value={pct(ledger.debtToGdp)} title="What we owe against a year of output" />
        <Cell
          label="Growth / yr"
          value={`${rate >= 0 ? '▲' : '▼'} ${pct(Math.abs(rate), 1)}`}
          accent={balanceColor(rate)}
          title="Real growth this year: the economy's long-run trend and where it sits in its cycle, less the cost of any war, sanctions or separatist control"
        />
      </div>

      {why && <p className="mt-1 text-th-label text-th-muted" data-testid="growth-why">{why}</p>}
      {playerNation && <HoldingBack nation={playerNation} />}

      {playerNation && <Goals nation={playerNation} />}

      <SectionTitle>Standing</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Active Wars" value={String(standing.wars)} accent={standing.wars ? tc.war : undefined} />
        <Cell label="Treaties" value={String(standing.treaties)} title="Agreements we are party to" />
        <Cell
          label="Insurgencies"
          value={String(standing.insurgencies)}
          accent={standing.insurgencies ? tc.war : undefined}
          title="Provinces under separatist control"
        />
      </div>

    </>
  );
}

/** THE GOVERNMENT (GDD Ch.21). Two numbers that are usually the same and
 *  occasionally, fatally, are not: what the COUNTRY thinks of the government
 *  (legitimacy, which decides elections) and what the ARMY thinks (loyalty,
 *  which decides whether there is an election to decide).
 *
 *  The panel's job during a plot is GDD 21.1's warning window. It shows the
 *  clock, it names the price of each answer before it is taken, and it says
 *  plainly what happens if neither is: the same three rules the Diplomatic Post
 *  is built on, for the same reason.
 */
export function RegimeSection({ playerNation }: { playerNation: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  const rev = useRegimeStore((s) => s.rev);
  const [msg, setMsg] = useState<string | null>(null);

  const regime = useRegimeStore.getState();
  const facts = useMemo(
    () => regime.factsFor(playerNation, gameHours),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerNation, Math.floor(gameHours / 24), rev],
  );

  const legitimacy = legitimacyOf(facts);
  const loyalty = loyaltyOf(facts);
  const bar = structuralLegitimacy(facts.government, facts.dev) - REGIME.election.slack;
  // Only a plot our service has FOUND (GDD 26.6) — an unseen one is invisible.
  const plotAt = regime.plotVisible(playerNation) ? regime.plots[playerNation] : undefined;
  const daysLeft =
    plotAt == null ? 0 : Math.max(0, Math.ceil(REGIME.coup.plotDays - (gameHours - plotAt) / 24));
  const nextAt = regime.nextElection(playerNation);
  const payCost = Math.round(
    (useEconomyStore.getState().ledger?.revenue.total ?? 0) * REGIME.coup.payOfficersCost,
  );

  const run = (fn: () => { ok: boolean; reason?: string }) => {
    const res = fn();
    setMsg(res.ok ? null : (res.reason ?? 'Unavailable'));
  };

  const tone = (v: number) => (v >= bar ? tc.good : v >= bar - 12 ? tc.actionText : tc.war);

  return (
    <>
      <SectionTitle right={<span className="font-mono text-[10px] text-th-muted">{facts.government}</span>}>
        The Government
      </SectionTitle>

      <div className="space-y-1.5">
        <div>
          <div className="flex items-baseline justify-between">
            <span
              className="font-sans text-[10.5px] text-th-muted"
              title="What the country thinks of the government. An election is a referendum on the term, so this is measured against what a government of this kind in a country this developed would ordinarily hold."
            >
              Legitimacy
            </span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: tone(legitimacy) }}>
              {legitimacy}
              <span className="text-th-muted"> / {Math.round(bar)} to hold</span>
            </span>
          </div>
          <Bar value={legitimacy / 100} color={tone(legitimacy)} className="mt-0.5" />
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <span
              className="font-sans text-[10.5px] text-th-muted"
              title="What the ARMY thinks. Legitimacy plus whatever the government has paid for — and bought loyalty is rented, not owned."
            >
              Loyalty of the officers
            </span>
            <span
              className="font-mono text-[11px] tabular-nums"
              style={{ color: loyalty >= REGIME.coup.loyaltyFloor ? tc.good : tc.war }}
            >
              {Math.round(loyalty)}
              <span className="text-th-muted"> / {REGIME.coup.loyaltyFloor}</span>
            </span>
          </div>
          <Bar
            value={loyalty / 100}
            color={loyalty >= REGIME.coup.loyaltyFloor ? tc.good : tc.war}
            className="mt-0.5"
          />
        </div>
      </div>

      {plotAt != null ? (
        <div className="mt-1.5 rounded-sm border border-th-war bg-th-chip-war-bg p-1.5">
          <div className="font-mono text-[9px] uppercase tracking-wider text-th-war">
            Coup being planned — {turnWord(daysLeft)}
          </div>
          <p className="mt-0.5 font-sans text-[10.5px] leading-snug text-th-ink">
            Senior officers are meeting without you. Do nothing and they take the capital; you will
            continue to govern, under them, with every debt, war and sanction still yours.
          </p>
          <div className="mt-1.5 flex gap-1.5">
            <FinanceButton
              label={`Pay the officers · ${money(payCost)}`}
              tone="gold"
              onClick={() => run(useRegimeStore.getState().payOfficers)}
              title={`Back pay, allowances and promotions: +${REGIME.coup.payOfficersLoyalty} loyalty, and it drains within a season.`}
            />
            <FinanceButton
              label="Purge the officer corps"
              tone="crimson"
              onClick={() => run(useRegimeStore.getState().purge)}
              title={`+${REGIME.coup.purgeLoyalty} loyalty, costs nothing in money — and raises unrest in every province you hold for ${REGIME.coup.purgeUnrestYears} years, in front of a world that is watching.`}
            />
          </div>
        </div>
      ) : (
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <Cell
            label="Next election"
            value={nextAt == null ? 'None' : `${Math.max(0, (nextAt - gameHours) / YEAR_HOURS).toFixed(1)} yr`}
            title={
              nextAt == null
                ? 'This government does not face its voters. Its only exit is the barracks.'
                : 'Lose it and a new government takes office — inheriting every treaty, debt and war this one signed.'
            }
          />
          <Cell
            label="Coup pressure"
            value={`${Math.round(coupPressure(facts) * 100)}%`}
            accent={coupPressure(facts) >= REGIME.coup.plotThreshold * 0.6 ? tc.war : undefined}
            title="Loyalty deficit × economic stress × how the war is going. Above the line, officers start talking."
          />
        </div>
      )}

      {msg && <p className="mt-1 font-sans text-[10px] text-th-war">{msg}</p>}
    </>
  );
}

/** GDD Ch.13's classes: who lives here, what they expect, and how angry the
 *  gap makes them. Ordered by how much each class counts under THIS kind of
 *  government, because that is who can actually bring it down. */
export const FAMILY_ANSWERS: Record<'ELECTORAL' | 'HYBRID' | 'CLOSED', string> = {
  ELECTORAL: 'answers to voters',
  HYBRID: 'answers to voters and elites',
  CLOSED: 'answers to the elites and the army',
};

export function stageOf(militancy: number): { label: string; tint: string } | null {
  const L = POPS.ladder;
  if (militancy >= L.insurgency) return { label: 'Armed', tint: tc.war };
  if (militancy >= L.strike) return { label: 'Striking', tint: tc.war };
  if (militancy >= L.protest) return { label: 'Protesting', tint: tc.actionText };
  return null;
}

export function PeopleSection({ playerNation }: { playerNation: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  const pops = popsFor(playerNation, gameHours);
  const family = familyOf(governmentFor(playerNation));
  const weight = POPS.clout[family];
  const ordered = [...pops].sort((a, b) => weight[b.cls] - weight[a.cls] || b.share - a.share);
  const pressure = cloutMilitancy(pops, family);
  const lost = strikeLoss(pops);

  return (
    <>
      <SectionTitle
        right={
          <span
            className="font-mono text-[10px] tabular-nums text-th-muted"
            title="How angry the people this government depends on are, weighted by how much each of them counts."
          >
            anger <span style={{ color: pressure >= POPS.ladder.protest ? tc.war : tc.ink }}>{Math.round(pressure)}</span>
          </span>
        }
      >
        The People
      </SectionTitle>
      <p className="mb-1 font-sans text-[10px] leading-snug text-th-muted">
        This government {FAMILY_ANSWERS[family]}. Classes are listed by how much they count.
      </p>

      <div className="space-y-1">
        {ordered.map((p) => {
          const stage = stageOf(p.militancy);
          const tint = stage?.tint ?? tc.good;
          return (
            <div
              key={p.cls}
              title={`${POP_ABOUT[p.cls]}

They expect a standard of living of ${Math.round(p.esol)} and get ${Math.round(p.asol)}.`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-sans text-[10.5px] text-th-muted">
                  {POP_LABEL[p.cls]} <span className="font-mono text-[9.5px] text-th-muted">{pct(p.share, 0)}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums" style={{ color: tint }}>
                  {stage && <span className="mr-1 font-sans text-[9px] uppercase tracking-wider">{stage.label}</span>}
                  {Math.round(p.militancy)}
                </span>
              </div>
              <Bar value={p.militancy / 100} color={tint} height={3} className="mt-0.5" />
            </div>
          );
        })}
      </div>

      {lost > 0 && (
        <p className="mt-1.5 font-sans text-[10.5px] leading-snug text-th-war">
          Workers' action is costing {pct(lost, 0)} of the revenue the state can collect.
        </p>
      )}
    </>
  );
}

/** Dependency campaigns: the road to nationhood, right on the Overview tab.
 *  Campaigns and referendums are TIMED — a funded push drips support over
 *  months and a called vote resolves on a set date, both shown live here. */
export function AutonomySection({ playerNation }: { playerNation: string }) {
  const rev = usePoliticsStore((s) => s.rev);
  const gameHours = useSimStore((s) => s.gameHours);
  const politics = usePoliticsStore.getState();
  const nations = useWorldStore((s) => s.nations);
  const [msg, setMsg] = useState<string | null>(null);
  void rev;

  if (!isDependency(playerNation)) return null;
  const tierDef = AUTONOMY[autonomyTier(playerNation)];
  const sov = sovereignOf(playerNation);
  const support = politics.support[playerNation] ?? 0;
  const war = politics.independenceWars[playerNation];
  const campaign = politics.campaigns[playerNation];
  const pending = politics.pendingReferendums[playerNation];

  const run = (fn: () => { ok: boolean; reason?: string }) => {
    const res = fn();
    setMsg(res.ok ? null : (res.reason ?? 'Unavailable'));
  };

  const daysTo = (at: number) => Math.max(0, Math.ceil((at - gameHours) / 24));

  return (
    <>
      <SectionTitle
        right={<span className="font-mono text-[10px] text-th-muted">{nations.get(sov)?.name ?? sov}</span>}
      >
        {tierDef.label}
      </SectionTitle>
      {war ? (
        <>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10.5px] text-th-muted">War of independence</span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: war.progress >= 0 ? tc.good : tc.war }}>
              {war.progress >= 0 ? '+' : ''}
              {Math.round(war.progress)}
            </span>
          </div>
          <Bar value={(war.progress + 100) / 200} color={war.progress >= 0 ? tc.good : tc.war} className="mt-1" />
          <p className="mt-1.5 font-serif text-[10.5px] italic leading-snug text-th-muted">
            +100 wins nationhood by force; −100 sees the movement crushed.
          </p>
        </>
      ) : (
        <>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10.5px] text-th-muted">Independence support</span>
            <span className="font-mono text-[11px] tabular-nums text-th-ink">{Math.round(support)}%</span>
          </div>
          <Bar value={support / 100} color={tc.action} className="mt-1" />

          {campaign && (
            <div className="mt-1.5 rounded-sm bg-th-header px-2 py-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[9.5px] uppercase tracking-wide text-th-ink">Campaign underway</span>
                <span className="font-mono text-[9.5px] tabular-nums text-th-muted">{turnWord(daysTo(campaign.endsAt))}</span>
              </div>
              <Bar value={1 - daysTo(campaign.endsAt) / POLITICS.timing.campaignDays} color={tc.action} className="mt-1" height={3} />
            </div>
          )}
          {pending && (
            <div className="mt-1.5 rounded-sm bg-th-header px-2 py-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[9.5px] uppercase tracking-wide text-th-ink">Vote scheduled</span>
                <span className="font-mono text-[9.5px] tabular-nums text-th-muted">{turnWord(daysTo(pending.resolvesAt))}</span>
              </div>
              <Bar
                value={(gameHours - pending.calledAt) / Math.max(1, pending.resolvesAt - pending.calledAt)}
                color={tc.ink}
                className="mt-1"
                height={3}
              />
            </div>
          )}

          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            <button
              onClick={() => run(politics.fundCampaign)}
              disabled={!!campaign}
              title={
                campaign
                  ? 'A funded campaign is already building support'
                  : 'Fund the movement — support builds over several turns, and it irritates the metropole'
              }
              className={`rounded-sm border px-1 py-1 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                campaign
                  ? 'border-th-hair bg-th-header text-th-muted'
                  : 'border-th-hair bg-th-header text-th-ink hover:border-th-ink hover:text-th-ink'
              }`}
            >
              Campaign
            </button>
            <button
              onClick={() => run(politics.callReferendum)}
              disabled={!!pending}
              title={
                pending
                  ? `The vote is already scheduled — ${turnWord(daysTo(pending.resolvesAt))} out`
                  : canCallReferendum(support)
                    ? `Call the vote — it is held ${turnWord(POLITICS.timing.referendumLeadDays)} out; support on the day decides it`
                    : `Needs ${POLITICS.independence.referendumThreshold}% support`
              }
              className={`rounded-sm border px-1 py-1 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                !pending && canCallReferendum(support)
                  ? 'border-th-ink bg-th-action text-th-onAction hover:bg-th-action'
                  : 'border-th-hair bg-th-header text-th-muted'
              }`}
            >
              Referendum
            </button>
            <button
              onClick={() => run(politics.declareIndependence)}
              title="Seize sovereignty by force — a war of independence"
              className="rounded-sm border border-th-war bg-th-chip-war-bg px-1 py-1 font-mono text-[9px] uppercase tracking-wider text-th-war transition-colors hover:bg-th-chip-war-bg"
            >
              Declare
            </button>
          </div>
        </>
      )}
      {msg && <div className="mt-1 font-mono text-[10px] text-th-war">{msg}</div>}
    </>
  );
}

export function Budget({ ledger }: { ledger: NationLedger }) {
  const r = ledger.revenue;
  const s = ledger.spending;
  return (
    <>
      <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-th-ink">{money(r.total)}/yr</span>}>
        Revenue
      </SectionTitle>
      <LedgerLine label="Taxation" amount={r.tax} total={r.total} tint={tc.ink} />
      <LedgerLine label="Resource Royalties" amount={r.resource} total={r.total} tint="#cc7a3b" />
      <LedgerLine label="Tariffs & Transit" amount={r.trade} total={r.total} tint={color.codeBlue} />

      <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-th-ink">{money(s.total)}/yr</span>}>
        Expenditure
      </SectionTitle>
      <LedgerLine label="Administration" amount={s.admin} total={s.total} tint="#7c8aa0" />
      <LedgerLine label="Defence" amount={s.military} total={s.total} tint={tc.war} />
      <LedgerLine label="Social & Welfare" amount={s.social} total={s.total} tint="#6f8a4f" />
      <LedgerLine label="Infrastructure" amount={s.infrastructure} total={s.total} tint="#4f88a8" />
      <LedgerLine label="Debt Interest" amount={s.debtInterest} total={s.total} tint="#9a6fb8" />

      <div className="mt-3 flex items-center justify-between border-t border-th-hair pt-2">
        <span className="font-sans text-[10px] uppercase tracking-wide text-th-muted">Net Balance</span>
        <span className="font-mono text-sm tabular-nums" style={{ color: balanceColor(ledger.balance) }}>
          {signedMoney(ledger.balance)}/yr
        </span>
      </div>
    </>
  );
}

/* ---- the commodity market (GDD Ch.14): what the world pays this year ------- */

export const CATEGORY_LABEL: Record<string, string> = {
  FUEL: 'Energy',
  INDUSTRIAL: 'Industrial metals',
  AGRICULTURE: 'Agricultural',
  STRATEGIC: 'Strategic minerals',
};

export function CommodityMarket({ playerNation }: { playerNation: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  const years = yearsElapsed(gameHours);
  const board = marketBoard(years);
  const pos = marketPosition(playerNation);
  if (!pos) return null;
  const swing = pos.termsOfTrade - 1;

  return (
    <>
      <SectionTitle
        right={
          <span className="font-mono text-[11px] tabular-nums" style={{ color: balanceColor(pos.net) }}>
            {signedMoney(pos.net)}/yr
          </span>
        }
      >
        Commodity Market
      </SectionTitle>
      <p className="mb-2 font-sans text-[10.5px] leading-snug text-th-muted">
        {pos.net >= 0
          ? 'You sell more to the world than you buy from it. Rising prices carry your economy up with them.'
          : 'You buy more from the world than you sell to it. Rising prices are a tax on everything you make.'}
      </p>
      {board.map((b) => {
        const move = b.index - 1;
        return (
          <div key={b.category} className="flex items-baseline justify-between py-[3px]">
            <span className="font-sans text-[10.5px] text-th-muted">{CATEGORY_LABEL[b.category] ?? b.category}</span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: move >= 0 ? tc.ink : color.codeBlue }}>
              {b.index.toFixed(2)}× <span className="text-[10px] text-th-muted">({move >= 0 ? '+' : ''}{pct(move, 1)})</span>
            </span>
          </div>
        );
      })}
      {[...currentShock().price].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, up]) => (
        <div key={id} className="flex items-baseline justify-between py-[2px]">
          <span className="font-sans text-[10.5px] text-th-muted">War premium: {resourceById.get(id)?.name ?? id}</span>
          <span className="font-mono text-[11px] tabular-nums" style={{ color: tc.war }}>
            +{pct(up, 0)} <span className="text-[10px] text-th-muted">({pct(currentShock().lost.get(id) ?? 0, 1)} of supply lost)</span>
          </span>
        </div>
      ))}
      <div className="mt-2 flex items-center justify-between border-t border-th-hair pt-2">
        <span
          className="font-sans text-[10px] uppercase tracking-wide text-th-muted"
          title="What the swing in world prices since the campaign opened is worth to your economy, up or down"
        >
          Terms of Trade
        </span>
        <span className="font-mono text-sm tabular-nums" style={{ color: balanceColor(swing) }}>
          {swing >= 0 ? '+' : ''}{pct(swing, 1)} of output
        </span>
      </div>
    </>
  );
}

/* ---- the industrial registry (GDD 14.1) ---------------------------------- */

export function Industry({ playerNation }: { playerNation: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); // re-read daily
  const ind = industryNow();
  const autarky = useEconomyStore((s) => s.autarky);
  const me = playerActor() ?? playerNation;
  return (
    <>
      <SectionTitle
        right={
          <button
            className="font-mono text-[10px] uppercase tracking-wider text-th-muted hover:text-goldLight"
            title="Autarky: our factories run on home inputs only — no import shock, embargo or blockade reaches them — at a 27.5% loss of efficiency on manufacturing (GDD 14.2). From the next turn."
            onClick={() => useEconomyStore.getState().setAutarky(!autarky)}
          >
            Autarky: {autarky ? 'on' : 'off'}
          </button>
        }
      >
        Industry
      </SectionTitle>
      {GOOD_ORDER.map((g) => {
        const share = makerShare(me, g);
        const out = outputOf(me, g);
        const world = ind.worldLost.get(g) ?? 0;
        return (
          <div key={g} className="flex items-baseline justify-between py-[2px]">
            <span className="font-sans text-[10.5px] text-th-muted">
              T{GOODS[g].tier} {GOODS[g].label} <span className="text-[10px]">({pct(share, 1)} of world)</span>
            </span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: out < 1 ? tc.war : tc.ink }}>
              {pct(out, 0)}{world > 0 ? <span className="text-[10px] text-th-muted"> · world −{pct(world, 1)}</span> : null}
            </span>
          </div>
        );
      })}
    </>
  );
}

/* ---- sovereign finance (GDD Ch.15): how the deficit is actually funded ----- */

export const FINANCING_VIEW = {
  surplus: { label: 'Surplus — reserves building', color: tc.good },
  bonds: { label: 'Deficit rolled at market', color: tc.actionText },
  reserves: { label: 'Markets closed — burning reserves', color: tc.war },
} as const;

export function FinanceButton({
  label,
  onClick,
  disabled,
  title,
  tone = 'steel',
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  tone?: 'steel' | 'gold' | 'crimson';
}) {
  const cls = disabled
    ? 'border-th-hair bg-th-header text-th-muted'
    : tone === 'gold'
      ? 'border-th-ink bg-th-action text-th-onAction hover:bg-th-action'
      : tone === 'crimson'
        ? 'border-th-war bg-th-chip-war-bg text-th-war hover:bg-th-chip-war-bg'
        : 'border-th-hair bg-th-header text-th-ink hover:border-th-ink hover:text-th-ink';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`rounded-sm border px-1.5 py-1 font-mono text-[9px] uppercase tracking-wider transition-colors ${cls}`}
    >
      {label}
    </button>
  );
}

export function LoanRow({
  loan,
  gameHours,
  treasury,
  lenderName,
  run,
}: {
  loan: Loan;
  gameHours: number;
  treasury: number;
  lenderName: (id: string) => string;
  run: (fn: () => { ok: boolean; reason?: string }) => void;
}) {
  const graceLeft = Math.max(0, Math.ceil((loan.startedAt + loan.graceYears * YEAR_HOURS - gameHours) / 24));
  const eco = useEconomyStore.getState();
  return (
    <div className="mt-1.5 rounded-sm bg-th-header px-2 py-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 flex-1 truncate font-sans text-[10.5px] text-th-ink">{lenderName(loan.lender)}</span>
        <span className="font-mono text-[10.5px] tabular-nums text-th-ink">{money(loan.outstanding)}</span>
      </div>
      <Bar value={loan.principal > 0 ? loan.outstanding / loan.principal : 0} color={loan.kind === 'imf' ? color.codeBlue : tc.action} className="mt-1" height={3} />
      <div className="mt-1 flex items-center justify-between gap-1.5">
        <span className="font-mono text-[9px] text-th-muted">
          {pct(loan.rate, 1)} · {graceLeft > 0 ? `nothing to repay for ${turnWord(graceLeft)}` : 'being repaid'}
        </span>
        <div className="flex gap-1">
          <FinanceButton
            label="Settle"
            onClick={() => run(() => eco.repayLoan(loan.id))}
            disabled={treasury < loan.outstanding}
            title={treasury < loan.outstanding ? `Needs ${money(loan.outstanding)} in the treasury` : 'Repay the outstanding balance in full — a debt honoured is remembered'}
          />
          {loan.kind === 'bilateral' && (
            <FinanceButton
              label="Repudiate"
              tone="crimson"
              onClick={() => run(() => (loan.kind === 'bilateral' ? breakLoan(loan.id) : eco.repudiateLoan(loan.id)))}
              title={`Write the debt off. ${lenderName(loan.lender)} gains a casus belli, world opinion falls, and markets cap us at ${BILATERAL.repudiate.ratingCap} for ${BILATERAL.repudiate.ratingCapYears} years.`}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** Financing mode, live debt, the loan book, IMF program and bilateral credit. */
export function SovereignFinance({ ledger, playerNation }: { ledger: NationLedger; playerNation: string }) {
  const financing = useEconomyStore((s) => s.financing);
  const finance = useEconomyStore((s) => s.finance);
  const treasury = useSimStore((s) => s.treasury);
  const gameHours = useSimStore((s) => s.gameHours);
  const dipRev = useDiplomacyStore((s) => s.rev);
  const nations = useWorldStore((s) => s.nations);
  const [msg, setMsg] = useState<string | null>(null);

  const sovereign = isSovereign(playerNation);
  const imf = finance.imf;

  const offers = useMemo(() => {
    void dipRev;
    void finance;
    return sovereign ? loanOffers() : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dipRev, finance, sovereign, ledger]);

  // WHO WE ACTUALLY TRADE WITH (GDD Ch.11). This used to list TRADE treaties
  // and call it a network, which listed the paperwork rather than the commerce:
  // the United States' largest partner is Canada whether or not either has
  // signed anything.
  const trade = useMemo(() => {
    void dipRev;
    const actor = playerActor() ?? playerNation;
    return { actor, profile: tradeOf(actor, tradeView()) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dipRev, playerNation]);

  const run = (fn: () => { ok: boolean; reason?: string }) => {
    const res = fn();
    setMsg(res.ok ? null : (res.reason ?? 'Unavailable'));
  };
  const lenderName = (id: string) => (id === 'IMF' ? 'Intl. Monetary Fund' : (nations.get(id)?.name ?? id));
  const eco = useEconomyStore.getState();
  const fv = financing ? FINANCING_VIEW[financing.mode] : null;
  const eligible = imfEligible(ledger, treasury);
  const quota = IMF.quotaGdpFrac * ledger.gdp;
  const bondChunk = Math.round(ledger.debt * BOND.repayChunkFrac);

  return (
    <>
      <SectionTitle
        right={fv && <span className="font-mono text-[9px] uppercase tracking-wider" style={{ color: fv.color }}>{fv.label}</span>}
      >
        Sovereign Finance
      </SectionTitle>

      {financing && (
        <div className="rounded-sm bg-th-header px-2.5 py-1.5">
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10px] uppercase tracking-wide text-th-muted">National Debt</span>
            <span className="font-mono text-[11px] tabular-nums text-th-ink">{money(ledger.debt)}</span>
          </div>
          <Bar value={Math.min(1, ledger.debtToGdp / 1.2)} color={ledger.debtToGdp > 0.9 ? tc.war : tc.action} className="mt-1.5" height={5} />
          <div className="mt-1 flex justify-between font-mono text-[9px] text-th-muted">
            <span>{pct(ledger.debtToGdp)} of GDP</span>
            <span>{ledger.creditRating} · {pct(ledger.interestRate, 1)} rate</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-1.5 border-t border-th-hair pt-1.5">
            <span className="font-mono text-[9px] text-th-muted" title="New debt taken on at market each year to cover the deficit and loan payments">
              {financing.mode === 'bonds'
                ? `Issuing ${money(financing.bondIssuancePerYear)}/yr`
                : financing.mode === 'reserves'
                  ? `Reserves −${money(financing.needPerYear)}/yr`
                  : `Treasury +${money(financing.treasuryDriftPerYear)}/yr`}
              {financing.loanServicePerYear > 0 && ` · loans ${money(financing.loanServicePerYear)}/yr`}
            </span>
            {sovereign && (
              <FinanceButton
                label="Buy back"
                onClick={() => run(eco.repayBonds)}
                disabled={ledger.debt <= 0 || treasury < bondChunk}
                title={`Retire ${money(bondChunk)} of bonds (${Math.round(BOND.repayChunkFrac * 100)}% of the stock) from the treasury`}
              />
            )}
          </div>
        </div>
      )}

      {finance.loans.map((l) => (
        <LoanRow key={l.id} loan={l} gameHours={gameHours} treasury={treasury} lenderName={lenderName} run={run} />
      ))}

      {sovereign && (
        <div className="mt-1.5 rounded-sm bg-th-header px-2 py-1.5">
          {imf?.active ? (
            <>
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[9.5px] uppercase tracking-wide text-th-ink">IMF program active</span>
                <span className="font-mono text-[9.5px] tabular-nums text-th-muted">
                  {imf.released}/{IMF.tranches} tranches
                </span>
              </div>
              <Bar value={imf.disbursed / imf.total} color={color.codeBlue} className="mt-1" height={3} />
              <div className="mt-1 flex flex-wrap gap-1">
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-[8.5px] text-th-war ring-1 ring-th-hair">Welfare −{Math.round((1 - IMF.austerity.socialMult) * 100)}%</span>
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-[8.5px] text-th-war ring-1 ring-th-hair">Admin −{Math.round((1 - IMF.austerity.adminMult) * 100)}%</span>
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-[8.5px] text-th-war ring-1 ring-th-hair">Unrest +{IMF.austerity.unrest}</span>
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-[8.5px] text-th-good ring-1 ring-th-hair">Rating ≥ {IMF.ratingFloor}</span>
              </div>
              <div className="mt-1.5 flex justify-end">
                <FinanceButton
                  label="Walk away"
                  tone="crimson"
                  onClick={() => run(eco.exitImfProgram)}
                  title={`End the program: austerity lifts and undrawn tranches are cancelled, but the ${money(imf.disbursed)} drawn reprices to ${pct(IMF.earlyExit.penaltyRate, 0)} and Western capitals cool`}
                />
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-sans text-[9.5px] uppercase tracking-wide text-th-muted">IMF stabilisation</div>
                <div className="font-mono text-[9px] text-th-muted">{money(quota)} at {pct(IMF.rate, 1)} · austerity conditions</div>
              </div>
              <FinanceButton
                label="Request"
                tone="gold"
                onClick={() => run(eco.takeImfProgram)}
                disabled={!eligible}
                title={
                  eligible
                    ? `Sign a ${money(quota)} program: ${IMF.tranches} quarterly tranches at ${pct(IMF.rate, 1)}. Conditionality cuts welfare and administration — the street will feel it.`
                    : 'The Fund lends to crises, not comfort — requires high debt, dry reserves or a junk rating'
                }
              />
            </div>
          )}
        </div>
      )}

      {sovereign && (
        <>
          <SectionTitle>Loans from other countries</SectionTitle>
          {offers.length ? (
            offers.map((o) => (
              <div key={o.lender} className="mt-1 flex items-center gap-2 rounded-sm bg-th-header px-2 py-1.5">
                <Flag iso2={nations.get(o.lender)?.flag ?? null} className="h-3" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-sans text-[10.5px] text-th-ink">{lenderName(o.lender)}</div>
                  <div className="font-mono text-[9px] text-th-muted">
                    Up to {money(o.amount)} · {pct(o.rate, 1)} a year · {o.turns} turns
                  </div>
                </div>
                <FinanceButton
                  label="Borrow"
                  onClick={() => run(() => sendDeal(o.deal))}
                  title={`${money(o.amount)} now, paid back with interest over ${o.turns} turns. Their rivals will not like it. For a smaller sum, or to pledge something for a better rate, use Trade, Deals.`}
                />
              </div>
            ))
          ) : (
            <span className="font-mono text-[10px] text-th-muted">
              Nobody would lend to us now. Friendly countries do.
            </span>
          )}
        </>
      )}

      {trade.profile.volume > 0 && <TradeNetwork actor={trade.actor} profile={trade.profile} />}

      {msg && <div className="mt-1 font-mono text-[10px] text-th-war">{msg}</div>}
    </>
  );
}

/** WHO WE TRADE WITH, AND WHAT WE CHARGE THEM  (GDD Ch.11).
 *
 *  The number that matters is DEPENDENCY, not volume: a partner we buy 40% of
 *  our imports from can hurt us, and one we merely sell a lot to cannot. So the
 *  bar shows what each partner supplies, and the tariff sits next to it —
 *  because the decision the player is making is "what is this costing me, and
 *  what would it cost me to lean on them?"
 */
export function TradeNetwork({ actor, profile }: { actor: string; profile: TradeProfile }) {
  const nations = useWorldStore((s) => s.nations);
  const dipRev = useDiplomacyStore((s) => s.rev);
  const [open, setOpen] = useState<string | null>(null);
  void dipRev;

  const d = () => useDiplomacyStore.getState();
  const name = (id: string) => nations.get(id)?.name ?? id;
  const peak = revenueMaximisingTariff();
  const receipts = profile.partners.reduce(
    (n, p) => n + tariffRevenue(d().tariffOn(actor, p.id), p.imports),
    0,
  );

  return (
    <>
      <SectionTitle
        right={
          <span className="font-mono text-[11px] tabular-nums text-th-ink" title="Customs receipts from every tariff we levy">
            {receipts > 0 ? `${money(receipts)}/yr` : `${money(profile.volume)}/yr`}
          </span>
        }
      >
        Trade
      </SectionTitle>

      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Exports" value={`${money(profile.exports)}/yr`} accent={tc.good} />
        <Cell label="Imports" value={`${money(profile.imports)}/yr`} accent={color.codeBlue} />
        <Cell
          label="Concentration"
          value={pct(profile.concentration, 0)}
          accent={profile.concentration > 0.5 ? tc.war : undefined}
          title="The largest share of our imports coming from any one country — how much of our supply a single capital could cut off"
        />
      </div>

      <div className="mt-1 space-y-0.5">
        {profile.partners.slice(0, 6).map((p) => {
          const rate = d().tariffOn(actor, p.id);
          const theirs = d().tariffOn(p.id, actor);
          const isOpen = open === p.id;
          return (
            <div key={p.id} className="rounded-sm bg-th-header px-1.5 py-1">
              <button
                className="flex w-full items-baseline justify-between gap-2 text-left"
                onClick={() => setOpen(isOpen ? null : p.id)}
              >
                <span className="min-w-0 flex-1 truncate font-sans text-[10.5px] text-th-ink">{name(p.id)}</span>
                <span
                  className="font-mono text-[9.5px] tabular-nums"
                  style={{ color: p.dependency > 0.3 ? tc.war : tc.muted }}
                  title="Share of our imports that come from them"
                >
                  {pct(p.dependency, 0)} of supply
                </span>
                {(rate > 0 || theirs > 0) && (
                  <span className="font-mono text-[9px] tabular-nums text-th-ink" title="Our tariff · theirs">
                    {Math.round(rate * 100)}%{theirs > 0 && ` · ${Math.round(theirs * 100)}%`}
                  </span>
                )}
              </button>
              <Bar value={p.dependency} color={p.dependency > 0.3 ? tc.war : color.codeBlue} height={3} className="mt-0.5" />
              {isOpen && (
                <div className="mt-1">
                  <div className="flex justify-between font-mono text-[9px] tabular-nums text-th-muted">
                    <span>we sell {money(p.exports)}/yr</span>
                    <span>we buy {money(p.imports)}/yr</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <FinanceButton
                      label="Tariff −"
                      onClick={() => d().setTariff(actor, p.id, rate - TRADE_MODEL.tariff.step)}
                      disabled={rate <= 0}
                    />
                    <FinanceButton
                      label="Tariff +"
                      tone="gold"
                      onClick={() => d().setTariff(actor, p.id, rate + TRADE_MODEL.tariff.step)}
                      disabled={rate >= TRADE_MODEL.tariff.max || !!dutyBlock(actor, p.id)}
                      title={dutyBlock(actor, p.id) ?? `A duty on their goods. It raises money and destroys trade — revenue peaks around ${Math.round(peak * 100)}% and falls after. They will answer with one of their own.`}
                    />
                    <span className="font-mono text-[9px] tabular-nums text-th-muted">
                      {rate > 0 ? `${money(tariffRevenue(rate, p.imports))}/yr` : 'no duty'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1 font-serif text-[10.5px] italic leading-relaxed text-th-muted">
        A partner who supplies you can hurt you; one who merely buys from you cannot. That asymmetry is
        what a sanction is worth, and what an ultimatum is worth answering.
      </p>
    </>
  );
}
