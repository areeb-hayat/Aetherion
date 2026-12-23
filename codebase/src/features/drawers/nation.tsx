import { loanOffers, sendDeal } from '@/store/dealDesk';
import { breakLoan } from '@/store/loans';
import { useMemo, useState } from 'react';
import { turnWord, yearsWord } from '@/lib/turnText';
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
            <div className="h-1 w-full bg-th-hair"><div className="h-1 bg-th-ink" style={{ width: `${Math.round(o.progress * 100)}%` }} /></div>
            <div className="text-th-label text-th-muted">{yearsWord(o.yearsLeft)} left · pays {o.reward}</div>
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
        <Cell label="Treasury" value={money(treasury)} accent={tc.ink} title="Money we can spend now" />
        <Cell label="Each turn" value={signedMoney(perTurn)} accent={balanceColor(ledger.balance)} title="What the budget leaves or lacks each turn" />
        <Cell label="Yearly output" value={money(ledger.gdp)} accent={tc.ink} title="Everything the country makes in a year" />
        <Cell label="Output a person" value={money(ledger.gdpPerCapita)} title="Output per person" />
        <Cell label="Population" value={compact(playerNation ? populationNow(playerNation) : ledger.population)} accent={color.codeBlue} title="People living in the country" />
        <Cell label="Credit" value={`${ledger.creditRating} · ${pct(ledger.interestRate, 1)}`} title="How far lenders trust us, from AAA to D, and what they ask a year" />
        <Cell label="Debt against output" value={pct(ledger.debtToGdp)} title="What we owe against a year of output" />
        <Cell
          label="Growth a year"
          value={`${rate >= 0 ? '▲' : '▼'} ${pct(Math.abs(rate), 1)}`}
          accent={balanceColor(rate)}
          title="How fast output grows this year, after wars, sanctions and revolts take their share"
        />
      </div>

      {why && <p className="mt-1 text-th-label text-th-muted" data-testid="growth-why">{why}</p>}
      {playerNation && <HoldingBack nation={playerNation} />}

      {playerNation && <Goals nation={playerNation} />}

      <SectionTitle>Standing</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Wars" value={String(standing.wars)} accent={standing.wars ? tc.war : undefined} />
        <Cell label="Treaties" value={String(standing.treaties)} title="Agreements we have signed" />
        <Cell
          label="Revolts"
          value={String(standing.insurgencies)}
          accent={standing.insurgencies ? tc.war : undefined}
          title="Provinces held by rebels"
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
    setMsg(res.ok ? null : (res.reason ?? 'Not possible now'));
  };

  const tone = (v: number) => (v >= bar ? tc.good : v >= bar - 12 ? tc.actionText : tc.war);

  return (
    <>
      <SectionTitle right={<span className="font-mono text-th-micro text-th-muted">{facts.government}</span>}>
        Our government
      </SectionTitle>

      <div className="space-y-1.5">
        <div>
          <div className="flex items-baseline justify-between">
            <span
              className="font-sans text-th-micro text-th-muted"
              title="How far the people accept the government. Below the line it loses the next election."
            >
              Trust of the people
            </span>
            <span className="font-mono text-th-micro tabular-nums" style={{ color: tone(legitimacy) }}>
              {legitimacy}
              <span className="text-th-muted"> / {Math.round(bar)} to hold</span>
            </span>
          </div>
          <Bar value={legitimacy / 100} color={tone(legitimacy)} className="mt-0.5" />
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <span
              className="font-sans text-th-micro text-th-muted"
              title="What the army thinks of the government. Pay buys loyalty for a while."
            >
              Loyalty of the officers
            </span>
            <span
              className="font-mono text-th-micro tabular-nums"
              style={{ color: loyalty >= REGIME.coup.loyaltyFloor ? tc.good : tc.war }}
            >
              {Math.round(loyalty)}
              <span className="text-th-muted">, {REGIME.coup.loyaltyFloor} to hold</span>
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
          <div className="font-mono text-th-micro text-th-war">
            Officers plan to take power: {turnWord(daysLeft)}
          </div>
          <p className="mt-0.5 font-sans text-th-micro leading-snug text-th-ink">
            Senior officers meet in secret. Do nothing and they take the capital. We would govern on, under them.
          </p>
          <div className="mt-1.5 flex gap-1.5">
            <FinanceButton
              label={`Pay the officers · ${money(payCost)}`}
              tone="gold"
              onClick={() => run(useRegimeStore.getState().payOfficers)}
              title={`Pay and promotions: +${REGIME.coup.payOfficersLoyalty} loyalty, gone again within a season.`}
            />
            <FinanceButton
              label="Dismiss disloyal officers"
              tone="crimson"
              onClick={() => run(useRegimeStore.getState().purge)}
              title={`+${REGIME.coup.purgeLoyalty} loyalty, for no money. Unrest rises everywhere for ${REGIME.coup.purgeUnrestYears} years, and the world sees it.`}
            />
          </div>
        </div>
      ) : (
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <Cell
            label="Next election"
            value={nextAt == null ? 'None' : `in ${yearsWord(Math.max(0, (nextAt - gameHours) / YEAR_HOURS))}`}
            title={
              nextAt == null
                ? 'This government holds no elections. Only the army can remove it.'
                : 'Lose it and a new government takes over our treaties, debts and wars.'
            }
          />
          <Cell
            label="Danger of a coup"
            value={`${Math.round(coupPressure(facts) * 100)}%`}
            accent={coupPressure(facts) >= REGIME.coup.plotThreshold * 0.6 ? tc.war : undefined}
            title="It grows with disloyal officers, a poor economy and a war that goes badly."
          />
        </div>
      )}

      {msg && <p className="mt-1 font-sans text-th-micro text-th-war">{msg}</p>}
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
            className="font-mono text-th-micro tabular-nums text-th-muted"
            title="How angry the people this government depends on are."
          >
            anger <span style={{ color: pressure >= POPS.ladder.protest ? tc.war : tc.ink }}>{Math.round(pressure)}</span>
          </span>
        }
      >
        How our people feel
      </SectionTitle>
      <p className="mb-1 font-sans text-th-micro leading-snug text-th-muted">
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
                <span className="font-sans text-th-micro text-th-muted">
                  {POP_LABEL[p.cls]} <span className="font-mono text-th-micro text-th-muted">{pct(p.share, 0)}</span>
                </span>
                <span className="font-mono text-th-micro tabular-nums" style={{ color: tint }}>
                  {stage && <span className="mr-1 font-sans text-th-micro">{stage.label}</span>}
                  {Math.round(p.militancy)}
                </span>
              </div>
              <Bar value={p.militancy / 100} color={tint} height={3} className="mt-0.5" />
            </div>
          );
        })}
      </div>

      {lost > 0 && (
        <p className="mt-1.5 font-sans text-th-micro leading-snug text-th-war">
          Strikes cost {pct(lost, 0)} of our taxes.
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
    setMsg(res.ok ? null : (res.reason ?? 'Not possible now'));
  };

  const daysTo = (at: number) => Math.max(0, Math.ceil((at - gameHours) / 24));

  return (
    <>
      <SectionTitle
        right={<span className="font-mono text-th-micro text-th-muted">{nations.get(sov)?.name ?? sov}</span>}
      >
        {tierDef.label}
      </SectionTitle>
      {war ? (
        <>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-th-micro text-th-muted">War of independence</span>
            <span className="font-mono text-th-micro tabular-nums" style={{ color: war.progress >= 0 ? tc.good : tc.war }}>
              {war.progress >= 0 ? '+' : ''}
              {Math.round(war.progress)}
            </span>
          </div>
          <Bar value={(war.progress + 100) / 200} color={war.progress >= 0 ? tc.good : tc.war} className="mt-1" />
          <p className="mt-1.5 font-serif text-th-micro italic leading-snug text-th-muted">
            At +100 we are free. At −100 the movement is crushed.
          </p>
        </>
      ) : (
        <>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-th-micro text-th-muted">Independence support</span>
            <span className="font-mono text-th-micro tabular-nums text-th-ink">{Math.round(support)}%</span>
          </div>
          <Bar value={support / 100} color={tc.action} className="mt-1" />

          {campaign && (
            <div className="mt-1.5 rounded-sm bg-th-header px-2 py-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-th-micro text-th-ink">Campaign under way</span>
                <span className="font-mono text-th-micro tabular-nums text-th-muted">{turnWord(daysTo(campaign.endsAt))}</span>
              </div>
              <Bar value={1 - daysTo(campaign.endsAt) / POLITICS.timing.campaignDays} color={tc.action} className="mt-1" height={3} />
            </div>
          )}
          {pending && (
            <div className="mt-1.5 rounded-sm bg-th-header px-2 py-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-th-micro text-th-ink">Vote scheduled</span>
                <span className="font-mono text-th-micro tabular-nums text-th-muted">{turnWord(daysTo(pending.resolvesAt))}</span>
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
                  : 'Pay for a campaign. Support grows over several turns, and the country that rules us will not like it'
              }
              className={`rounded-sm border px-1 py-1 font-mono text-th-micro transition-colors ${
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
                  ? `The vote is in ${turnWord(daysTo(pending.resolvesAt))}`
                  : canCallReferendum(support)
                    ? `Call a vote in ${turnWord(POLITICS.timing.referendumLeadDays)}. Support on the day decides it`
                    : `Needs ${POLITICS.independence.referendumThreshold}% support`
              }
              className={`rounded-sm border px-1 py-1 font-mono text-th-micro transition-colors ${
                !pending && canCallReferendum(support)
                  ? 'border-th-ink bg-th-action text-th-onAction hover:bg-th-action'
                  : 'border-th-hair bg-th-header text-th-muted'
              }`}
            >
              Referendum
            </button>
            <button
              onClick={() => run(politics.declareIndependence)}
              title="Fight a war for our independence"
              className="rounded-sm border border-th-war bg-th-chip-war-bg px-1 py-1 font-mono text-th-micro text-th-war transition-colors hover:bg-th-chip-war-bg"
            >
              Declare
            </button>
          </div>
        </>
      )}
      {msg && <div className="mt-1 font-mono text-th-micro text-th-war">{msg}</div>}
    </>
  );
}

export function Budget({ ledger }: { ledger: NationLedger }) {
  const r = ledger.revenue;
  const s = ledger.spending;
  return (
    <>
      <SectionTitle right={<span className="font-mono text-th-micro tabular-nums text-th-ink">{money(r.total)} a year</span>}>
        Revenue
      </SectionTitle>
      <LedgerLine label="Taxation" amount={r.tax} total={r.total} tint={tc.ink} />
      <LedgerLine label="From mines and wells" amount={r.resource} total={r.total} tint="#cc7a3b" />
      <LedgerLine label="Duties and passage fees" amount={r.trade} total={r.total} tint={color.codeBlue} />

      <SectionTitle right={<span className="font-mono text-th-micro tabular-nums text-th-ink">{money(s.total)} a year</span>}>
        Spending
      </SectionTitle>
      <LedgerLine label="Administration" amount={s.admin} total={s.total} tint="#7c8aa0" />
      <LedgerLine label="Defence" amount={s.military} total={s.total} tint={tc.war} />
      <LedgerLine label="Welfare" amount={s.social} total={s.total} tint="#6f8a4f" />
      <LedgerLine label="Infrastructure" amount={s.infrastructure} total={s.total} tint="#4f88a8" />
      <LedgerLine label="Interest on debt" amount={s.debtInterest} total={s.total} tint="#9a6fb8" />

      <div className="mt-3 flex items-center justify-between border-t border-th-hair pt-2">
        <span className="font-sans text-th-micro text-th-muted">What is left</span>
        <span className="font-mono text-sm tabular-nums" style={{ color: balanceColor(ledger.balance) }}>
          {signedMoney(ledger.balance)} a year
        </span>
      </div>
    </>
  );
}

/* ---- the commodity market (GDD Ch.14): what the world pays this year ------- */

export const CATEGORY_LABEL: Record<string, string> = {
  FUEL: 'Energy',
  INDUSTRIAL: 'Metals',
  AGRICULTURE: 'Food and crops',
  STRATEGIC: 'Rare minerals',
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
          <span className="font-mono text-th-micro tabular-nums" style={{ color: balanceColor(pos.net) }}>
            {signedMoney(pos.net)} a year
          </span>
        }
      >
        World prices
      </SectionTitle>
      <p className="mb-2 font-sans text-th-micro leading-snug text-th-muted">
        {pos.net >= 0
          ? 'We sell more raw goods than we buy. High prices help us.'
          : 'We buy more raw goods than we sell. High prices hurt us.'}
      </p>
      {board.map((b) => {
        const move = b.index - 1;
        return (
          <div key={b.category} className="flex items-baseline justify-between py-[3px]">
            <span className="font-sans text-th-micro text-th-muted">{CATEGORY_LABEL[b.category] ?? b.category}</span>
            <span className="font-mono text-th-micro tabular-nums" style={{ color: move >= 0 ? tc.ink : color.codeBlue }}>
              {Math.abs(move) < 0.0005 ? 'as usual' : `${pct(Math.abs(move), 1)} ${move > 0 ? 'dearer' : 'cheaper'}`}
            </span>
          </div>
        );
      })}
      {[...currentShock().price].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, up]) => (
        <div key={id} className="flex items-baseline justify-between py-[2px]">
          <span className="font-sans text-th-micro text-th-muted">War makes it dearer: {resourceById.get(id)?.name ?? id}</span>
          <span className="font-mono text-th-micro tabular-nums" style={{ color: tc.war }}>
            +{pct(up, 0)} <span className="text-th-micro text-th-muted">({pct(currentShock().lost.get(id) ?? 0, 1)} of supply lost)</span>
          </span>
        </div>
      ))}
      <div className="mt-2 flex items-center justify-between border-t border-th-hair pt-2">
        <span
          className="font-sans text-th-micro text-th-muted"
          title="What the change in world prices since we began is worth to us"
        >
          What it is worth to us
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
            className="font-mono text-th-micro text-th-muted hover:text-th-ink"
            title="Our factories use only what we make at home. No embargo or blockade reaches them, but they make 27.5% less. From the next turn."
            onClick={() => useEconomyStore.getState().setAutarky(!autarky)}
          >
            Home goods only: {autarky ? 'on' : 'off'}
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
            <span className="font-sans text-th-micro text-th-muted">
              <b className="text-th-ink">{GOODS[g].label}</b>, {pct(share, 1)} of the world's
            </span>
            <span className="font-mono text-th-micro tabular-nums" style={{ color: out < 1 ? tc.war : tc.ink }}>
              {out >= 0.995 ? 'full output' : `${pct(out, 0)} of output`}{world >= 0.0005 ? <span className="text-th-micro text-th-muted">, {pct(world, 1)} lost worldwide</span> : null}
            </span>
          </div>
        );
      })}
    </>
  );
}

/* ---- sovereign finance (GDD Ch.15): how the deficit is actually funded ----- */

export const FINANCING_VIEW = {
  surplus: { label: 'Surplus: our money grows', color: tc.good },
  bonds: { label: 'Gap covered by borrowing', color: tc.actionText },
  reserves: { label: 'Nobody lends: we spend our savings', color: tc.war },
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
      className={`rounded-sm border px-1.5 py-1 font-mono text-th-micro transition-colors ${cls}`}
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
        <span className="min-w-0 flex-1 truncate font-sans text-th-micro text-th-ink">{lenderName(loan.lender)}</span>
        <span className="font-mono text-th-micro tabular-nums text-th-ink">{money(loan.outstanding)}</span>
      </div>
      <Bar value={loan.principal > 0 ? loan.outstanding / loan.principal : 0} color={loan.kind === 'imf' ? color.codeBlue : tc.action} className="mt-1" height={3} />
      <div className="mt-1 flex items-center justify-between gap-1.5">
        <span className="font-mono text-th-micro text-th-muted">
          {pct(loan.rate, 1)} · {graceLeft > 0 ? `nothing to repay for ${turnWord(graceLeft)}` : 'being repaid'}
        </span>
        <div className="flex gap-1">
          <FinanceButton
            label="Settle"
            onClick={() => run(() => eco.repayLoan(loan.id))}
            disabled={treasury < loan.outstanding}
            title={treasury < loan.outstanding ? `Needs ${money(loan.outstanding)} in the treasury` : 'Pay all of it back now. Lenders remember it'}
          />
          {loan.kind === 'bilateral' && (
            <FinanceButton
              label="Refuse to pay"
              tone="crimson"
              onClick={() => run(() => (loan.kind === 'bilateral' ? breakLoan(loan.id) : eco.repudiateLoan(loan.id)))}
              title={`We pay nothing more. ${lenderName(loan.lender)} gets a reason for war, the world trusts us less, and loans cost more for ${BILATERAL.repudiate.ratingCapYears} years.`}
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
    setMsg(res.ok ? null : (res.reason ?? 'Not possible now'));
  };
  const lenderName = (id: string) => (id === 'IMF' ? 'World lending fund' : (nations.get(id)?.name ?? id));
  const eco = useEconomyStore.getState();
  const fv = financing ? FINANCING_VIEW[financing.mode] : null;
  const eligible = imfEligible(ledger, treasury);
  const quota = IMF.quotaGdpFrac * ledger.gdp;
  const bondChunk = Math.round(ledger.debt * BOND.repayChunkFrac);

  return (
    <>
      <SectionTitle
        right={fv && <span className="font-mono text-th-micro" style={{ color: fv.color }}>{fv.label}</span>}
      >
        Our debt
      </SectionTitle>

      {financing && (
        <div className="rounded-sm bg-th-header px-2.5 py-1.5">
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-th-micro text-th-muted">We owe</span>
            <span className="font-mono text-th-micro tabular-nums text-th-ink">{money(ledger.debt)}</span>
          </div>
          <Bar value={Math.min(1, ledger.debtToGdp / 1.2)} color={ledger.debtToGdp > 0.9 ? tc.war : tc.action} className="mt-1.5" height={5} />
          <div className="mt-1 flex justify-between font-mono text-th-micro text-th-muted">
            <span>{pct(ledger.debtToGdp)} of a year of output</span>
            <span>{ledger.creditRating} · {pct(ledger.interestRate, 1)} a year</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-1.5 border-t border-th-hair pt-1.5">
            <span className="font-mono text-th-micro text-th-muted" title="Borrowed each year to cover the gap and old loans">
              {financing.mode === 'bonds'
                ? `Issuing ${money(financing.bondIssuancePerYear)} a year`
                : financing.mode === 'reserves'
                  ? `Reserves −${money(financing.needPerYear)} a year`
                  : `Treasury +${money(financing.treasuryDriftPerYear)} a year`}
              {financing.loanServicePerYear > 0 && ` · loans ${money(financing.loanServicePerYear)} a year`}
            </span>
            {sovereign && (
              <FinanceButton
                label="Buy back"
                onClick={() => run(eco.repayBonds)}
                disabled={ledger.debt <= 0 || treasury < bondChunk}
                title={`Pay back ${money(bondChunk)} of our debt (${Math.round(BOND.repayChunkFrac * 100)}% of it) now`}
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
                <span className="font-sans text-th-micro text-th-ink">Rescue loan running</span>
                <span className="font-mono text-th-micro tabular-nums text-th-muted">
                  {imf.released}/{IMF.tranches} parts
                </span>
              </div>
              <Bar value={imf.disbursed / imf.total} color={color.codeBlue} className="mt-1" height={3} />
              <div className="mt-1 flex flex-wrap gap-1">
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-th-micro text-th-war ring-1 ring-th-hair">Welfare −{Math.round((1 - IMF.austerity.socialMult) * 100)}%</span>
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-th-micro text-th-war ring-1 ring-th-hair">Offices −{Math.round((1 - IMF.austerity.adminMult) * 100)}%</span>
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-th-micro text-th-war ring-1 ring-th-hair">Unrest +{IMF.austerity.unrest}</span>
                <span className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-th-micro text-th-good ring-1 ring-th-hair">Credit at least  {IMF.ratingFloor}</span>
              </div>
              <div className="mt-1.5 flex justify-end">
                <FinanceButton
                  label="Walk away"
                  tone="crimson"
                  onClick={() => run(eco.exitImfProgram)}
                  title={`End it: the cuts stop and no more money comes. The ${money(imf.disbursed)} we took costs ${pct(IMF.earlyExit.penaltyRate, 0)} a year, and Western countries like us less`}
                />
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-sans text-th-micro text-th-muted">Rescue loan from the world fund</div>
                <div className="font-mono text-th-micro text-th-muted">{money(quota)} at {pct(IMF.rate, 1)}, and we must cut spending</div>
              </div>
              <FinanceButton
                label="Request"
                tone="gold"
                onClick={() => run(eco.takeImfProgram)}
                disabled={!eligible}
                title={
                  eligible
                    ? `Borrow ${money(quota)} in ${IMF.tranches} parts at ${pct(IMF.rate, 1)} a year. We must cut welfare and offices, and people will feel it.`
                    : 'Only for a country in trouble: high debt, no savings or bad credit'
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
                  <div className="truncate font-sans text-th-micro text-th-ink">{lenderName(o.lender)}</div>
                  <div className="font-mono text-th-micro text-th-muted">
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
            <span className="font-mono text-th-micro text-th-muted">
              Nobody would lend to us now. Friendly countries do.
            </span>
          )}
        </>
      )}

      {trade.profile.volume > 0 && <TradeNetwork actor={trade.actor} profile={trade.profile} />}

      {msg && <div className="mt-1 font-mono text-th-micro text-th-war">{msg}</div>}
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
          <span className="font-mono text-th-micro tabular-nums text-th-ink" title="What our duties bring in">
            {receipts > 0 ? `${money(receipts)} a year` : `${money(profile.volume)} a year`}
          </span>
        }
      >
        Trade
      </SectionTitle>

      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Exports" value={`${money(profile.exports)} a year`} accent={tc.good} />
        <Cell label="Imports" value={`${money(profile.imports)} a year`} accent={color.codeBlue} />
        <Cell
          label="Leaning on one seller"
          value={pct(profile.concentration, 0)}
          accent={profile.concentration > 0.5 ? tc.war : undefined}
          title="The largest share of our imports from one country: what it could cut off"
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
                <span className="min-w-0 flex-1 truncate font-sans text-th-micro text-th-ink">{name(p.id)}</span>
                <span
                  className="font-mono text-th-micro tabular-nums"
                  style={{ color: p.dependency > 0.3 ? tc.war : tc.muted }}
                  title="Share of our imports that come from them"
                >
                  {pct(p.dependency, 0)} of supply
                </span>
                {(rate > 0 || theirs > 0) && (
                  <span className="font-mono text-th-micro tabular-nums text-th-ink" title="Our tariff · theirs">
                    {Math.round(rate * 100)}%{theirs > 0 && ` · ${Math.round(theirs * 100)}%`}
                  </span>
                )}
              </button>
              <Bar value={p.dependency} color={p.dependency > 0.3 ? tc.war : color.codeBlue} height={3} className="mt-0.5" />
              {isOpen && (
                <div className="mt-1">
                  <div className="flex justify-between font-mono text-th-micro tabular-nums text-th-muted">
                    <span>we sell {money(p.exports)} a year</span>
                    <span>we buy {money(p.imports)} a year</span>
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
                      title={dutyBlock(actor, p.id) ?? `A duty on their goods. It raises money and shrinks trade, most money at about ${Math.round(peak * 100)}%. They will answer with their own.`}
                    />
                    <span className="font-mono text-th-micro tabular-nums text-th-muted">
                      {rate > 0 ? `${money(tariffRevenue(rate, p.imports))} a year` : 'no duty'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1 font-serif text-th-micro italic leading-relaxed text-th-muted">
        A country that sells to us can hurt us by stopping. One that only buys from us cannot.
      </p>
    </>
  );
}
