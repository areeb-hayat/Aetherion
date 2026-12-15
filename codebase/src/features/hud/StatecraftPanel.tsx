/**
 * Left HUD — STATECRAFT. The player's command dashboard, organised into tabs so
 * everything is reachable without burying the map: Overview (the state at a
 * glance), Budget (the live fiscal ledger with revenue/expenditure breakdowns),
 * Forces (the Hardware Registry) and Relations (diplomacy).
 *
 * Every figure is real: GDP, per-capita, treasury (live from the tick worker),
 * the monthly balance, debt, credit rating and the full budget come from the
 * economy model (`sim/economy.ts` → economyStore); the armed forces come from
 * the Hardware Registry (`sim/military.ts`). Nothing here is a placeholder.
 */
import { useEffect, useMemo, useState } from 'react';
import { Panel } from '@/ui/Panel';
import { Flag } from '@/ui/Flag';
import { Bar } from '@/ui/Bar';
import { color } from '@/config/tokens';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { useUIStore } from '@/store/uiStore';
import { useEconomyStore } from '@/store/economyStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { UnTab } from '@/features/hud/UnTab';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { CATEGORIES as ARMS_CATEGORIES, CATEGORY_ORDER as ARMS_ORDER, ORDER_SIZES, LEVER_ORDER, LEVER_LABEL, type ArmsCategory } from '@/config/arms';
import { STAGES, FIRST_USE, STRIKE_LABEL, STRIKE_ABOUT, type StrikeKind } from '@/config/nuclear';
import { getNationStat } from '@/features/menu/nationStats';
import { nationLedger, marketPosition } from '@/sim/nationLedger';
import { marketBoard, currentShock } from '@/sim/market';
import { resourceById } from '@/config/resources';
import { GOODS, GOOD_ORDER } from '@/config/industry';
import { industryNow, makerShare, outputOf } from '@/sim/industry';
import { forcesOf, powerRanking, importedFraction } from '@/sim/military';
import { phaseAt } from '@/sim/reverse';
import { useUnitStore } from '@/store/unitStore';
import { RAISE_MONTHS, RAISED_AT, INSTALLATION_LABEL } from '@/config/installations';
import type { UnitType } from '@/config/units';
import { unitName, experienceOf, earnedAwards, domainOfType } from '@/sim/units';
import { UNIT_TYPES, DOMAIN_ORDER, DOMAIN_LABEL, AWARDS, type Domain as UnitDomain } from '@/config/units';
import { POSTURES, POSTURE_ORDER, RAID_TYPES, type Posture } from '@/config/hardWar';
import { RE_PHASES } from '@/config/reverse';
import { INCOME_LABEL, YEAR_HOURS } from '@/config/economy';
import { IMF, BILATERAL, BOND } from '@/config/finance';
import { imfEligible } from '@/sim/finance';
import { growthRate, yearsElapsed } from '@/sim/growth';
import { TREATY_LABEL, SANCTION_LABEL } from '@/config/diplomacy';
import { POLITICS, AUTONOMY } from '@/config/autonomy';
import { REGIME } from '@/config/regime';
import { PEACE, TRACKS, type Track } from '@/config/peace';
import { TRADE_MODEL } from '@/config/trade';
import { tradeOf, tariffRevenue, revenueMaximisingTariff, type TradeProfile } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { termsOf, humiliation, type Peace } from '@/sim/peace';
import { pairKey } from '@/sim/diplomacy';
import type { War } from '@/sim/war';
import { legitimacyOf, loyaltyOf, coupPressure, structuralLegitimacy, familyOf } from '@/sim/regime';
import { popsFor } from '@/sim/popsView';
import { strikeLoss, cloutMilitancy } from '@/sim/pops';
import { governmentFor } from '@/sim/economy';
import { POPS, POP_LABEL, POP_ABOUT } from '@/config/pops';
import { stance } from '@/sim/diplomacy';
import { isSovereign, isDependency, autonomyTier, sovereignOf } from '@/sim/sovereignty';
import { canCallReferendum } from '@/sim/independence';
import { money, compact, signedMoney, pct } from '@/lib/format';
import type { NationLedger, Loan } from '@/types';

type Tab = 'overview' | 'budget' | 'forces' | 'relations' | 'un';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'budget', label: 'Budget' },
  { id: 'forces', label: 'Forces' },
  { id: 'relations', label: 'Relations' },
  { id: 'un', label: 'UN' },
];

const tierClass: Record<string, string> = {
  Superpower: 'text-gold-light border-gold/60',
  'Great Power': 'text-gold-light border-gold/50',
  'Major Power': 'text-off-white border-steel/60',
  'Regional Power': 'text-off-white border-steel/50',
  'Minor Power': 'text-slate border-steel/40',
  Micronation: 'text-slate border-steel/40',
};

const balanceColor = (v: number) => (v >= 0 ? color.ally : color.high);

/* -------------------------------------------------------------------------- */

function Cell({ label, value, accent, title }: { label: string; value: string; accent?: string; title?: string }) {
  return (
    <div className="rounded-sm bg-ink/40 px-2.5 py-1.5" title={title}>
      <div className="font-sans text-[9px] uppercase tracking-[0.14em] text-slate">{label}</div>
      <div className="font-mono text-[13px] tabular-nums" style={{ color: accent ?? color.offWhite }}>
        {value}
      </div>
    </div>
  );
}

/** One revenue/expenditure line: label, amount, and a share-of-total bar. */
function LedgerLine({ label, amount, total, tint }: { label: string; amount: number; total: number; tint: string }) {
  return (
    <div className="py-[3px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-sans text-[10.5px] text-slate">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-off-white/90">{money(amount)}</span>
      </div>
      <Bar value={total > 0 ? amount / total : 0} color={tint} className="mt-1" />
    </div>
  );
}

function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-1 mt-3 flex items-center justify-between border-t border-steel/30 pt-2 first:mt-0 first:border-0 first:pt-0">
      <span className="font-display text-[9.5px] uppercase tracking-[0.2em] text-gold-light/80">{children}</span>
      {right}
    </div>
  );
}

/* ---- tabs ---------------------------------------------------------------- */

function Overview({ ledger, treasury }: { ledger: NationLedger; treasury: number }) {
  const monthly = ledger.balance / 12;
  const playerNation = useSessionStore((s) => s.playerNation);
  const growth = useEconomyStore((s) => s.growth);
  const gameHours = useSimStore((s) => s.gameHours);
  // Before the first daily advance (a fresh, still-paused campaign) the stored
  // rate is not yet meaningful — read the path directly.
  const rate =
    growth.lastTick > 0 || !playerNation ? growth.rate : growthRate(playerNation, yearsElapsed(gameHours));
  const rev = useDiplomacyStore((s) => s.rev);
  const politicsRev = usePoliticsStore((s) => s.rev);

  const standing = useMemo(() => {
    void rev;
    void politicsRev;
    if (!playerNation) return { wars: 0, treaties: 0, insurgencies: 0 };
    const actor = playerActor()!;
    const d = useDiplomacyStore.getState();
    const wars = Object.keys(d.wars).filter((k) => k.split('|').includes(actor)).length;
    const treaties = Object.entries(d.treaties)
      .filter(([k]) => k.split('|').includes(actor))
      .reduce((n, [, list]) => n + list.length, 0);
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
        <Cell label="Treasury" value={money(treasury)} accent={color.goldLight} title="Spendable national reserves" />
        <Cell label="Balance / mo" value={signedMoney(monthly)} accent={balanceColor(ledger.balance)} title="Net monthly surplus or deficit" />
        <Cell label="GDP / yr" value={money(ledger.gdp)} accent={color.goldLight} />
        <Cell label="GDP / capita" value={money(ledger.gdpPerCapita)} />
        <Cell label="Population" value={compact(ledger.population)} accent={color.codeBlue} />
        <Cell label="Credit" value={`${ledger.creditRating} · ${pct(ledger.interestRate, 1)}`} title="Sovereign credit rating and its borrowing rate" />
        <Cell label="Debt / GDP" value={pct(ledger.debtToGdp)} />
        <Cell
          label="Growth / yr"
          value={`${rate >= 0 ? '▲' : '▼'} ${pct(Math.abs(rate), 1)}`}
          accent={balanceColor(rate)}
          title="Real growth this year: the economy's long-run trend and where it sits in its cycle, less the cost of any war, sanctions or separatist control"
        />
      </div>

      <SectionTitle>Standing</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Active Wars" value={String(standing.wars)} accent={standing.wars ? color.crimson : undefined} />
        <Cell label="Treaties" value={String(standing.treaties)} />
        <Cell
          label="Insurgencies"
          value={String(standing.insurgencies)}
          accent={standing.insurgencies ? color.high : undefined}
          title="Provinces under separatist control"
        />
      </div>

      {playerNation && <RegimeSection playerNation={playerNation} />}
      {playerNation && <PeopleSection playerNation={playerNation} />}
      {playerNation && <AutonomySection playerNation={playerNation} />}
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
function RegimeSection({ playerNation }: { playerNation: string }) {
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

  const tone = (v: number) => (v >= bar ? color.ally : v >= bar - 12 ? color.gold : color.high);

  return (
    <>
      <SectionTitle right={<span className="font-mono text-[10px] text-slate">{facts.government}</span>}>
        The Government
      </SectionTitle>

      <div className="space-y-1.5">
        <div>
          <div className="flex items-baseline justify-between">
            <span
              className="font-sans text-[10.5px] text-slate"
              title="What the country thinks of the government. An election is a referendum on the term, so this is measured against what a government of this kind in a country this developed would ordinarily hold."
            >
              Legitimacy
            </span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: tone(legitimacy) }}>
              {legitimacy}
              <span className="text-slate"> / {Math.round(bar)} to hold</span>
            </span>
          </div>
          <Bar value={legitimacy / 100} color={tone(legitimacy)} className="mt-0.5" />
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <span
              className="font-sans text-[10.5px] text-slate"
              title="What the ARMY thinks. Legitimacy plus whatever the government has paid for — and bought loyalty is rented, not owned."
            >
              Loyalty of the officers
            </span>
            <span
              className="font-mono text-[11px] tabular-nums"
              style={{ color: loyalty >= REGIME.coup.loyaltyFloor ? color.ally : color.crimson }}
            >
              {Math.round(loyalty)}
              <span className="text-slate"> / {REGIME.coup.loyaltyFloor}</span>
            </span>
          </div>
          <Bar
            value={loyalty / 100}
            color={loyalty >= REGIME.coup.loyaltyFloor ? color.ally : color.crimson}
            className="mt-0.5"
          />
        </div>
      </div>

      {plotAt != null ? (
        <div className="mt-1.5 rounded-sm border border-crimson/50 bg-crimson/10 p-1.5">
          <div className="font-mono text-[9px] uppercase tracking-wider text-crimson">
            Coup being planned — {daysLeft} days
          </div>
          <p className="mt-0.5 font-sans text-[10.5px] leading-snug text-off-white/80">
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
            accent={coupPressure(facts) >= REGIME.coup.plotThreshold * 0.6 ? color.high : undefined}
            title="Loyalty deficit × economic stress × how the war is going. Above the line, officers start talking."
          />
        </div>
      )}

      {msg && <p className="mt-1 font-sans text-[10px] text-high">{msg}</p>}
    </>
  );
}

/** GDD Ch.13's classes: who lives here, what they expect, and how angry the
 *  gap makes them. Ordered by how much each class counts under THIS kind of
 *  government, because that is who can actually bring it down. */
const FAMILY_ANSWERS: Record<'ELECTORAL' | 'HYBRID' | 'CLOSED', string> = {
  ELECTORAL: 'answers to voters',
  HYBRID: 'answers to voters and elites',
  CLOSED: 'answers to the elites and the army',
};

function stageOf(militancy: number): { label: string; tint: string } | null {
  const L = POPS.ladder;
  if (militancy >= L.insurgency) return { label: 'Armed', tint: color.crimson };
  if (militancy >= L.strike) return { label: 'Striking', tint: color.high };
  if (militancy >= L.protest) return { label: 'Protesting', tint: color.gold };
  return null;
}

function PeopleSection({ playerNation }: { playerNation: string }) {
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
            className="font-mono text-[10px] tabular-nums text-slate"
            title="How angry the people this government depends on are, weighted by how much each of them counts."
          >
            anger <span style={{ color: pressure >= POPS.ladder.protest ? color.high : color.offWhite }}>{Math.round(pressure)}</span>
          </span>
        }
      >
        The People
      </SectionTitle>
      <p className="mb-1 font-sans text-[10px] leading-snug text-slate">
        This government {FAMILY_ANSWERS[family]}. Classes are listed by how much they count.
      </p>

      <div className="space-y-1">
        {ordered.map((p) => {
          const stage = stageOf(p.militancy);
          const tint = stage?.tint ?? color.ally;
          return (
            <div
              key={p.cls}
              title={`${POP_ABOUT[p.cls]}

They expect a standard of living of ${Math.round(p.esol)} and get ${Math.round(p.asol)}.`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-sans text-[10.5px] text-slate">
                  {POP_LABEL[p.cls]} <span className="font-mono text-[9.5px] text-slate/70">{pct(p.share, 0)}</span>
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
        <p className="mt-1.5 font-sans text-[10.5px] leading-snug text-high">
          Workers' action is costing {pct(lost, 0)} of the revenue the state can collect.
        </p>
      )}
    </>
  );
}

/** Dependency campaigns: the road to nationhood, right on the Overview tab.
 *  Campaigns and referendums are TIMED — a funded push drips support over
 *  months and a called vote resolves on a set date, both shown live here. */
function AutonomySection({ playerNation }: { playerNation: string }) {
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
        right={<span className="font-mono text-[10px] text-slate">{nations.get(sov)?.name ?? sov}</span>}
      >
        {tierDef.label}
      </SectionTitle>
      {war ? (
        <>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10.5px] text-slate">War of independence</span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: war.progress >= 0 ? color.ally : color.high }}>
              {war.progress >= 0 ? '+' : ''}
              {Math.round(war.progress)}
            </span>
          </div>
          <Bar value={(war.progress + 100) / 200} color={war.progress >= 0 ? color.ally : color.crimson} className="mt-1" />
          <p className="mt-1.5 font-serif text-[10.5px] italic leading-snug text-slate">
            +100 wins nationhood by force; −100 sees the movement crushed.
          </p>
        </>
      ) : (
        <>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10.5px] text-slate">Independence support</span>
            <span className="font-mono text-[11px] tabular-nums text-gold-light">{Math.round(support)}%</span>
          </div>
          <Bar value={support / 100} color={color.gold} className="mt-1" />

          {campaign && (
            <div className="mt-1.5 rounded-sm bg-ink/40 px-2 py-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[9.5px] uppercase tracking-[0.12em] text-gold-light/80">Campaign underway</span>
                <span className="font-mono text-[9.5px] tabular-nums text-slate">{daysTo(campaign.endsAt)}d</span>
              </div>
              <Bar value={1 - daysTo(campaign.endsAt) / POLITICS.timing.campaignDays} color={color.gold} className="mt-1" height={3} />
            </div>
          )}
          {pending && (
            <div className="mt-1.5 rounded-sm bg-ink/40 px-2 py-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[9.5px] uppercase tracking-[0.12em] text-gold-light/80">Vote scheduled</span>
                <span className="font-mono text-[9.5px] tabular-nums text-slate">{daysTo(pending.resolvesAt)}d</span>
              </div>
              <Bar
                value={(gameHours - pending.calledAt) / Math.max(1, pending.resolvesAt - pending.calledAt)}
                color={color.goldLight}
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
                  : 'Fund the movement — support builds over months, and it irritates the metropole'
              }
              className={`rounded-sm border px-1 py-1 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                campaign
                  ? 'border-steel/40 bg-ink/40 text-slate/60'
                  : 'border-steel/50 bg-ink/40 text-off-white/80 hover:border-gold/50 hover:text-gold-light'
              }`}
            >
              Campaign
            </button>
            <button
              onClick={() => run(politics.callReferendum)}
              disabled={!!pending}
              title={
                pending
                  ? `The vote is already scheduled — ${daysTo(pending.resolvesAt)} days out`
                  : canCallReferendum(support)
                    ? `Call the vote — it is held ${POLITICS.timing.referendumLeadDays} days out; support on the day decides it`
                    : `Needs ${POLITICS.independence.referendumThreshold}% support`
              }
              className={`rounded-sm border px-1 py-1 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                !pending && canCallReferendum(support)
                  ? 'border-gold/50 bg-gold/15 text-gold-light hover:bg-gold/30'
                  : 'border-steel/40 bg-ink/40 text-slate/60'
              }`}
            >
              Referendum
            </button>
            <button
              onClick={() => run(politics.declareIndependence)}
              title="Seize sovereignty by force — a war of independence"
              className="rounded-sm border border-crimson/50 bg-crimson/10 px-1 py-1 font-mono text-[9px] uppercase tracking-wider text-crimson transition-colors hover:bg-crimson/25"
            >
              Declare
            </button>
          </div>
        </>
      )}
      {msg && <div className="mt-1 font-mono text-[10px] text-crimson">{msg}</div>}
    </>
  );
}

function Budget({ ledger, playerNation }: { ledger: NationLedger; playerNation: string }) {
  const r = ledger.revenue;
  const s = ledger.spending;
  return (
    <>
      <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-gold-light">{money(r.total)}/yr</span>}>
        Revenue
      </SectionTitle>
      <LedgerLine label="Taxation" amount={r.tax} total={r.total} tint={color.goldLight} />
      <LedgerLine label="Resource Royalties" amount={r.resource} total={r.total} tint="#cc7a3b" />
      <LedgerLine label="Tariffs & Transit" amount={r.trade} total={r.total} tint={color.codeBlue} />

      <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-off-white/90">{money(s.total)}/yr</span>}>
        Expenditure
      </SectionTitle>
      <LedgerLine label="Administration" amount={s.admin} total={s.total} tint="#7c8aa0" />
      <LedgerLine label="Defence" amount={s.military} total={s.total} tint={color.crimson} />
      <LedgerLine label="Social & Welfare" amount={s.social} total={s.total} tint="#6f8a4f" />
      <LedgerLine label="Infrastructure" amount={s.infrastructure} total={s.total} tint="#4f88a8" />
      <LedgerLine label="Debt Interest" amount={s.debtInterest} total={s.total} tint="#9a6fb8" />

      <div className="mt-3 flex items-center justify-between border-t border-steel/40 pt-2">
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-slate">Net Balance</span>
        <span className="font-mono text-sm tabular-nums" style={{ color: balanceColor(ledger.balance) }}>
          {signedMoney(ledger.balance)}/yr
        </span>
      </div>

      <CommodityMarket playerNation={playerNation} />
      <Industry playerNation={playerNation} />

      <SovereignFinance ledger={ledger} playerNation={playerNation} />
    </>
  );
}

/* ---- the commodity market (GDD Ch.14): what the world pays this year ------- */

const CATEGORY_LABEL: Record<string, string> = {
  FUEL: 'Energy',
  INDUSTRIAL: 'Industrial metals',
  AGRICULTURE: 'Agricultural',
  STRATEGIC: 'Strategic minerals',
};

function CommodityMarket({ playerNation }: { playerNation: string }) {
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
      <p className="mb-2 font-sans text-[10.5px] leading-snug text-slate">
        {pos.net >= 0
          ? 'You sell more to the world than you buy from it. Rising prices carry your economy up with them.'
          : 'You buy more from the world than you sell to it. Rising prices are a tax on everything you make.'}
      </p>
      {board.map((b) => {
        const move = b.index - 1;
        return (
          <div key={b.category} className="flex items-baseline justify-between py-[3px]">
            <span className="font-sans text-[10.5px] text-slate">{CATEGORY_LABEL[b.category] ?? b.category}</span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: move >= 0 ? color.goldLight : color.codeBlue }}>
              {b.index.toFixed(2)}× <span className="text-[10px] text-slate">({move >= 0 ? '+' : ''}{pct(move, 1)})</span>
            </span>
          </div>
        );
      })}
      {[...currentShock().price].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, up]) => (
        <div key={id} className="flex items-baseline justify-between py-[2px]">
          <span className="font-sans text-[10.5px] text-slate">War premium: {resourceById.get(id)?.name ?? id}</span>
          <span className="font-mono text-[11px] tabular-nums" style={{ color: color.crimson }}>
            +{pct(up, 0)} <span className="text-[10px] text-slate">({pct(currentShock().lost.get(id) ?? 0, 1)} of supply lost)</span>
          </span>
        </div>
      ))}
      <div className="mt-2 flex items-center justify-between border-t border-steel/40 pt-2">
        <span
          className="font-display text-[10px] uppercase tracking-[0.2em] text-slate"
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

function Industry({ playerNation }: { playerNation: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); // re-read daily
  const ind = industryNow();
  const autarky = useEconomyStore((s) => s.autarky);
  const me = playerActor() ?? playerNation;
  return (
    <>
      <SectionTitle
        right={
          <button
            className="font-mono text-[10px] uppercase tracking-wider text-slate hover:text-goldLight"
            title="Autarky: our factories run on home inputs only — no import shock, embargo or blockade reaches them — at a 27.5% loss of efficiency on manufacturing (GDD 14.2). From the next day."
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
            <span className="font-sans text-[10.5px] text-slate">
              T{GOODS[g].tier} {GOODS[g].label} <span className="text-[10px]">({pct(share, 1)} of world)</span>
            </span>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: out < 1 ? color.crimson : color.goldLight }}>
              {pct(out, 0)}{world > 0 ? <span className="text-[10px] text-slate"> · world −{pct(world, 1)}</span> : null}
            </span>
          </div>
        );
      })}
    </>
  );
}

/* ---- sovereign finance (GDD Ch.15): how the deficit is actually funded ----- */

const FINANCING_VIEW = {
  surplus: { label: 'Surplus — reserves building', color: color.ally },
  bonds: { label: 'Deficit rolled at market', color: color.warning },
  reserves: { label: 'Markets closed — burning reserves', color: color.crimson },
} as const;

function FinanceButton({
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
    ? 'border-steel/40 bg-ink/40 text-slate/60'
    : tone === 'gold'
      ? 'border-gold/50 bg-gold/15 text-gold-light hover:bg-gold/30'
      : tone === 'crimson'
        ? 'border-crimson/50 bg-crimson/10 text-crimson hover:bg-crimson/25'
        : 'border-steel/50 bg-ink/40 text-off-white/80 hover:border-gold/50 hover:text-gold-light';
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

function LoanRow({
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
    <div className="mt-1.5 rounded-sm bg-ink/40 px-2 py-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 flex-1 truncate font-sans text-[10.5px] text-off-white/90">{lenderName(loan.lender)}</span>
        <span className="font-mono text-[10.5px] tabular-nums text-off-white/90">{money(loan.outstanding)}</span>
      </div>
      <Bar value={loan.principal > 0 ? loan.outstanding / loan.principal : 0} color={loan.kind === 'imf' ? color.codeBlue : color.gold} className="mt-1" height={3} />
      <div className="mt-1 flex items-center justify-between gap-1.5">
        <span className="font-mono text-[9px] text-slate">
          {pct(loan.rate, 1)} · {graceLeft > 0 ? `grace ${graceLeft}d` : 'amortizing'}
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
              onClick={() => run(() => eco.repudiateLoan(loan.id))}
              title={`Write the debt off. ${lenderName(loan.lender)} gains a casus belli, world opinion falls, and markets cap us at ${BILATERAL.repudiate.ratingCap} for ${BILATERAL.repudiate.ratingCapYears} years.`}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** Financing mode, live debt, the loan book, IMF program and bilateral credit. */
function SovereignFinance({ ledger, playerNation }: { ledger: NationLedger; playerNation: string }) {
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
    return sovereign ? useEconomyStore.getState().listBilateralOffers() : [];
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
        <div className="rounded-sm bg-ink/40 px-2.5 py-1.5">
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10px] uppercase tracking-[0.14em] text-slate">National Debt</span>
            <span className="font-mono text-[11px] tabular-nums text-off-white/90">{money(ledger.debt)}</span>
          </div>
          <Bar value={Math.min(1, ledger.debtToGdp / 1.2)} color={ledger.debtToGdp > 0.9 ? color.high : color.gold} className="mt-1.5" height={5} />
          <div className="mt-1 flex justify-between font-mono text-[9px] text-slate">
            <span>{pct(ledger.debtToGdp)} of GDP</span>
            <span>{ledger.creditRating} · {pct(ledger.interestRate, 1)} rate</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-1.5 border-t border-steel/30 pt-1.5">
            <span className="font-mono text-[9px] text-slate" title="New debt taken on at market each year to cover the deficit and loan payments">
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
        <div className="mt-1.5 rounded-sm bg-ink/40 px-2 py-1.5">
          {imf?.active ? (
            <>
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-[9.5px] uppercase tracking-[0.12em] text-gold-light/80">IMF program active</span>
                <span className="font-mono text-[9.5px] tabular-nums text-slate">
                  {imf.released}/{IMF.tranches} tranches
                </span>
              </div>
              <Bar value={imf.disbursed / imf.total} color={color.codeBlue} className="mt-1" height={3} />
              <div className="mt-1 flex flex-wrap gap-1">
                <span className="rounded-full bg-ink/50 px-1.5 py-0.5 font-mono text-[8.5px] text-high ring-1 ring-white/5">Welfare −{Math.round((1 - IMF.austerity.socialMult) * 100)}%</span>
                <span className="rounded-full bg-ink/50 px-1.5 py-0.5 font-mono text-[8.5px] text-high ring-1 ring-white/5">Admin −{Math.round((1 - IMF.austerity.adminMult) * 100)}%</span>
                <span className="rounded-full bg-ink/50 px-1.5 py-0.5 font-mono text-[8.5px] text-high ring-1 ring-white/5">Unrest +{IMF.austerity.unrest}</span>
                <span className="rounded-full bg-ink/50 px-1.5 py-0.5 font-mono text-[8.5px] text-ally ring-1 ring-white/5">Rating ≥ {IMF.ratingFloor}</span>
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
                <div className="font-sans text-[9.5px] uppercase tracking-[0.12em] text-slate">IMF stabilisation</div>
                <div className="font-mono text-[9px] text-slate/80">{money(quota)} at {pct(IMF.rate, 1)} · austerity conditions</div>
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
          <SectionTitle>Bilateral Credit</SectionTitle>
          {offers.length ? (
            offers.map((o) => (
              <div key={o.lender} className="mt-1 flex items-center gap-2 rounded-sm bg-ink/40 px-2 py-1.5">
                <Flag iso2={nations.get(o.lender)?.flag ?? null} className="h-3" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-sans text-[10.5px] text-off-white/90">{lenderName(o.lender)}</div>
                  <div className="font-mono text-[9px] text-slate">
                    {money(o.amount)} · {pct(o.rate, 1)} · {o.termYears}y
                  </div>
                </div>
                <FinanceButton
                  label="Borrow"
                  onClick={() => run(() => eco.takeBilateralLoan(o.lender))}
                  title={`${money(o.amount)} disbursed up-front at ${pct(o.rate, 1)} (${o.graceYears}y grace, ${o.termYears}y term). Ties warm — and their rivals take note.`}
                />
              </div>
            ))
          ) : (
            <span className="font-mono text-[10px] text-slate/70">
              No friendly capital offers credit — warm relations open treasuries.
            </span>
          )}
        </>
      )}

      {trade.profile.volume > 0 && <TradeNetwork actor={trade.actor} profile={trade.profile} />}

      {msg && <div className="mt-1 font-mono text-[10px] text-crimson">{msg}</div>}
    </>
  );
}

/** GDD Ch.16 names the generations; the player should read the name, not 4.6. */
const GENERATION_LABEL = (g: number) =>
  g >= 4.75 ? 'Fifth generation' : g >= 4.25 ? 'Fourth generation, modernised' : g >= 3.5 ? 'Fourth generation' : g >= 2.75 ? 'Third generation' : 'Second generation';

function ForceBar({ label, value, of, tint }: { label: string; value: number; of: number; tint: string }) {
  const share = of > 0 ? Math.max(0, Math.min(1, value / of)) : 0;
  return (
    <div className="py-[3px]">
      <div className="flex items-baseline justify-between">
        <span className="font-sans text-[10.5px] text-slate">{label}</span>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: tint }}>
          {Math.round(value).toLocaleString()}
        </span>
      </div>
      <div className="mt-[3px] h-[3px] rounded-full bg-ink/60">
        <div className="h-full rounded-full" style={{ width: `${share * 100}%`, background: tint }} />
      </div>
    </div>
  );
}

/** The wars the player is actually in: where the front stands and what it is
 *  costing both sides. A front at zero is the border; a country at 85% is
 *  about to give in whatever the map says. */

/** THE PEACE PROCESS (GDD Ch.28), for one of the player's wars.
 *
 *  Built on the same three rules as the Diplomatic Post: the clock is shown,
 *  every price is named before the choice, and doing nothing is a choice with a
 *  stated consequence — which here is the loudest one in the game, because a
 *  war left alone freezes rather than settles. */
const STAGE_LABEL: Record<Peace['stage'], string> = {
  CONTACT: 'Contact made',
  CEASEFIRE: 'Ceasefire',
  FRAMEWORK: 'Negotiating',
  RATIFICATION: 'Ratification',
  NORMALIZATION: 'Treaty in force',
};

const TRACK_LABEL: Record<Track, string> = {
  TERRITORY: 'Territory',
  REPARATIONS: 'Reparations',
  RECOGNITION: 'Recognition',
};

function PeaceProcess({ war, playerNation }: { war: War; playerNation: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  const rev = useDiplomacyStore((s) => s.rev);
  const pk = pairKey(war.attacker, war.defender);
  const talks = useDiplomacyStore((s) => s.peace[pk]);
  const [msg, setMsg] = useState<string | null>(null);
  void rev;

  const foe = war.attacker === playerNation ? war.defender : war.attacker;
  const foeName = useWorldStore.getState().nations.get(foe)?.name ?? foe;
  const d = () => useDiplomacyStore.getState();

  // No process: the one thing worth saying is what happens if none is opened.
  if (!talks) {
    return (
      <div className="mt-1 rounded-sm border border-steel/40 bg-ink/40 p-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="font-sans text-[10px] leading-snug text-slate">
            No talks. A war that simply runs out settles nothing — the guns stop, both sides keep
            their claim, and either can start again.
          </p>
          <FinanceButton
            label="Sue for peace"
            tone="gold"
            onClick={() => {
              const ch = d().openContact(pk, playerNation, gameHours);
              setMsg(
                ch === null
                  ? 'No channel is open.'
                  : ch === 'MEDIATOR'
                    ? 'A neutral capital will host. Nothing is admitted publicly.'
                    : ch === 'ALLY_RELAY'
                      ? 'The message goes privately, through an ally.'
                      : ch === 'BACKCHANNEL'
                        ? 'Our people inside their government put it straight in front of the leadership. Deniable.'
                      : `Stated publicly. Every capital now knows we want it to stop (${PEACE.contact.standing.PUBLIC} standing).`,
              );
            }}
            title="Signal that we are open to talks. A mediator or an ally relay costs nothing; a public statement admits it in front of everybody."
          />
        </div>
        {msg && <p className="mt-1 font-sans text-[10px] text-gold-light">{msg}</p>}
      </div>
    );
  }

  const terms = termsOf(talks, war);
  const shame = humiliation(terms, playerNation);
  const conceding = talks.stage === 'FRAMEWORK';

  return (
    <div className="mt-1 rounded-sm border border-steel/40 bg-ink/40 p-1.5">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[9px] uppercase tracking-wider text-gold-light">
          {STAGE_LABEL[talks.stage]}
          {talks.mediator &&
            ` · ${useWorldStore.getState().nations.get(talks.mediator)?.name ?? talks.mediator} hosting`}
        </span>
        {talks.stage !== 'NORMALIZATION' && (
          <span
            className="font-mono text-[9.5px] tabular-nums"
            style={{ color: talks.stability > 0.5 ? color.ally : talks.stability > 0.25 ? color.gold : color.crimson }}
            title="How much longer the ceasefire holds. It decays while the disagreements stand, and slower while they are being settled."
          >
            holding {Math.round(talks.stability * 100)}%
          </span>
        )}
      </div>

      {talks.stage === 'CONTACT' && (
        <p className="mt-1 font-sans text-[10px] leading-snug text-slate">
          The approach is made and unanswered. {foeName} has {Math.max(0, Math.ceil(PEACE.contact.windowDays - (gameHours - talks.since) / 24))} days
          to take it up, and silence is a refusal everybody will have seen.
        </p>
      )}

      {(talks.stage === 'CEASEFIRE' || talks.stage === 'FRAMEWORK') && (
        <>
          <div className="mt-1 space-y-1">
            {TRACKS.map((t) => {
              const gap = talks.gaps[t];
              const done = gap <= PEACE.framework.agreedAt;
              const by = talks.conceded[t];
              return (
                <div key={t}>
                  <div className="flex items-baseline justify-between">
                    <span className="font-sans text-[10px] text-slate">
                      {TRACK_LABEL[t]}
                      {by && (
                        <span className={by === playerNation ? 'text-crimson' : 'text-ally'}>
                          {by === playerNation ? ' — conceded' : ' — they conceded'}
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[9.5px] tabular-nums" style={{ color: done ? color.ally : color.slate }}>
                      {done ? 'agreed' : `${Math.round(gap * 100)}% apart`}
                    </span>
                  </div>
                  <Bar value={1 - gap} color={done ? color.ally : color.gold} height={3} className="mt-0.5" />
                  {conceding && !done && !by && (
                    <div className="mt-0.5 flex justify-end">
                      <FinanceButton
                        label={`Concede ${TRACK_LABEL[t].toLowerCase()}`}
                        tone="crimson"
                        onClick={() => {
                          d().concedeTrack(pk, t, playerNation);
                          setMsg('Settled on their terms. It closes the track — and our own parliament has to live with it.');
                        }}
                        title="Accept their position and close this track at once. It settles on THEIR terms, and a treaty that gives too much away is one a parliament will not ratify."
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            <FinanceButton
              label="Renew the ceasefire"
              onClick={() => {
                d().renewCeasefire(pk, gameHours);
                setMsg('Signed on for another term.');
              }}
              title="Ceasefires are time-limited and lapse without explicit renewal."
            />
            <FinanceButton
              label="Walk away"
              tone="crimson"
              onClick={() => {
                d().abandonTalks(pk, playerNation, gameHours);
                setMsg(null);
              }}
              title={`End the talks. The front moves again — and they have had as long as we have to rest (${PEACE.ceasefire.collapseStanding} standing with every capital).`}
            />
          </div>
        </>
      )}

      {talks.stage === 'RATIFICATION' && (
        <p className="mt-1 font-sans text-[10px] leading-snug text-slate">
          The text is agreed and goes to be ratified.{' '}
          {shame > 0.5
            ? 'It gives away a great deal, and it will be read at home as a surrender.'
            : shame > 0
              ? 'It concedes ground we argued over, and that will be noticed.'
              : 'Nothing was conceded that was not argued to a close.'}
        </p>
      )}

      {talks.stage === 'NORMALIZATION' && talks.schedule && (
        <div className="mt-1">
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10px] text-slate">
              {talks.schedule.payer === playerNation ? 'We pay' : 'They pay'} {money(talks.schedule.each)} a quarter
            </span>
            <span className="font-mono text-[9.5px] tabular-nums text-slate">
              {talks.schedule.paid}/{talks.schedule.of}
            </span>
          </div>
          <Bar value={talks.schedule.paid / talks.schedule.of} color={color.codeBlue} height={3} className="mt-0.5" />
          {talks.schedule.payer === playerNation && (
            <p className="mt-0.5 font-sans text-[10px] leading-snug text-slate">
              A missed instalment breaks the treaty, and the claim it settled comes back.
            </p>
          )}
        </div>
      )}

      {msg && <p className="mt-1 font-sans text-[10px] text-gold-light">{msg}</p>}
    </div>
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
function TradeNetwork({ actor, profile }: { actor: string; profile: TradeProfile }) {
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
          <span className="font-mono text-[11px] tabular-nums text-gold-light" title="Customs receipts from every tariff we levy">
            {receipts > 0 ? `${money(receipts)}/yr` : `${money(profile.volume)}/yr`}
          </span>
        }
      >
        Trade
      </SectionTitle>

      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Exports" value={`${money(profile.exports)}/yr`} accent={color.ally} />
        <Cell label="Imports" value={`${money(profile.imports)}/yr`} accent={color.codeBlue} />
        <Cell
          label="Concentration"
          value={pct(profile.concentration, 0)}
          accent={profile.concentration > 0.5 ? color.high : undefined}
          title="The largest share of our imports coming from any one country — how much of our supply a single capital could cut off"
        />
      </div>

      <div className="mt-1 space-y-0.5">
        {profile.partners.slice(0, 6).map((p) => {
          const rate = d().tariffOn(actor, p.id);
          const theirs = d().tariffOn(p.id, actor);
          const isOpen = open === p.id;
          return (
            <div key={p.id} className="rounded-sm bg-ink/40 px-1.5 py-1">
              <button
                className="flex w-full items-baseline justify-between gap-2 text-left"
                onClick={() => setOpen(isOpen ? null : p.id)}
              >
                <span className="min-w-0 flex-1 truncate font-sans text-[10.5px] text-off-white/90">{name(p.id)}</span>
                <span
                  className="font-mono text-[9.5px] tabular-nums"
                  style={{ color: p.dependency > 0.3 ? color.high : color.slate }}
                  title="Share of our imports that come from them"
                >
                  {pct(p.dependency, 0)} of supply
                </span>
                {(rate > 0 || theirs > 0) && (
                  <span className="font-mono text-[9px] tabular-nums text-gold-light" title="Our tariff · theirs">
                    {Math.round(rate * 100)}%{theirs > 0 && ` · ${Math.round(theirs * 100)}%`}
                  </span>
                )}
              </button>
              <Bar value={p.dependency} color={p.dependency > 0.3 ? color.high : color.codeBlue} height={3} className="mt-0.5" />
              {isOpen && (
                <div className="mt-1">
                  <div className="flex justify-between font-mono text-[9px] tabular-nums text-slate">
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
                      disabled={rate >= TRADE_MODEL.tariff.max}
                      title={`A duty on their goods. It raises money and destroys trade — revenue peaks around ${Math.round(peak * 100)}% and falls after. They will answer with one of their own.`}
                    />
                    <span className="font-mono text-[9px] tabular-nums text-slate">
                      {rate > 0 ? `${money(tariffRevenue(rate, p.imports))}/yr` : 'no duty'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1 font-serif text-[10.5px] italic leading-relaxed text-slate">
        A partner who supplies you can hurt you; one who merely buys from you cannot. That asymmetry is
        what a sanction is worth, and what an ultimatum is worth answering.
      </p>
    </>
  );
}

/** A coalition of a hundred is a count, not a sentence. */
function namesOf(ids: string[]): string {
  const name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
  return ids.length <= 6 ? ids.map(name).join(', ') : `${ids.slice(0, 4).map(name).join(', ')} and ${ids.length - 4} more`;
}

/** GDD 17's first use. Only shown to a nuclear power, and it takes two clicks:
 *  the first says what will happen, the second does it. */
function NuclearRelease({ foe }: { foe: string }) {
  useNuclearStore((s) => s.rev);
  const [armed, setArmed] = useState<StrikeKind | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const me = playerActor();
  if (!me || forcesOf(me).warheads <= 0) return null;
  const nuc = useNuclearStore.getState();
  const name = useWorldStore.getState().nations.get(foe)?.name ?? foe;

  return (
    <div className="mt-1.5 rounded-sm border border-crimson/30 bg-crimson/5 px-2 py-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {(['TACTICAL', 'STRATEGIC'] as const).map((kind) => {
          const can = nuc.canStrike(kind, foe);
          return (
            <FinanceButton
              key={kind}
              label={armed === kind ? 'Confirm release' : STRIKE_LABEL[kind]}
              tone="crimson"
              disabled={!can.ok}
              title={can.ok ? `${STRIKE_ABOUT[kind]} ${FIRST_USE.warheads[kind]} warhead${FIRST_USE.warheads[kind] > 1 ? 's' : ''}.` : can.reason}
              onClick={() => {
                if (armed !== kind) return setArmed(kind);
                const r = nuc.strike(kind, foe);
                setArmed(null);
                setMsg(r.ok ? null : (r.reason ?? 'Unavailable'));
              }}
            />
          );
        })}
        {armed && <FinanceButton label="Stand down" onClick={() => setArmed(null)} />}
      </div>
      {armed && (
        <p className="mt-1 font-sans text-[10px] leading-snug text-off-white/85">
          {STRIKE_ABOUT[armed]} Every state that is not our ally will join the war against us,{' '}
          {name} or whoever stands behind it will answer in kind, and world trade will fall by{' '}
          {pct(FIRST_USE.tradeDrop[armed], 0)}. This cannot be taken back.
        </p>
      )}
      {msg && <p className="mt-1 font-sans text-[10px] text-high">{msg}</p>}
    </div>
  );
}

function ActiveWars({ playerNation }: { playerNation: string }) {
  const rev = useDiplomacyStore((s) => s.rev);
  const wars = useDiplomacyStore((s) => s.wars);
  const fatigue = useDiplomacyStore((s) => s.warFatigue[playerNation] ?? 0);
  void rev;

  const mine = Object.values(wars).filter((w) => w.attacker === playerNation || w.defender === playerNation);
  if (mine.length === 0) {
    if (fatigue <= 0.02) return null;
    return (
      <>
        <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-high">{pct(fatigue, 0)}</span>}>
          War Weariness
        </SectionTitle>
        <p className="font-sans text-[10.5px] leading-snug text-slate">
          The country has not recovered from its last war. Weariness feeds unrest everywhere until it fades,
          and it fades over years.
        </p>
      </>
    );
  }

  return (
    <>
      <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-crimson">{mine.length}</span>}>
        {mine.length === 1 ? 'At War' : 'Wars'}
      </SectionTitle>
      {mine.map((w) => {
        const attacking = w.attacker === playerNation;
        const foe = attacking ? w.defender : w.attacker;
        // The front runs toward the AGGRESSOR's aims; show it from where the
        // player is standing, or a defender reads their own collapse as a win.
        const ours = attacking ? w.front : -w.front;
        const mineTired = attacking ? w.attackerExhaustion : w.defenderExhaustion;
        const theirsTired = attacking ? w.defenderExhaustion : w.attackerExhaustion;
        const name = useWorldStore.getState().nations.get(foe)?.name ?? foe;
        return (
          <div key={`${w.attacker}|${w.defender}`} className="py-1.5">
            <div className="flex items-baseline justify-between">
              <span className="font-sans text-[11.5px] text-off-white/90">
                {attacking ? 'Invading' : 'Invaded by'} {name}
              </span>
              <span className="font-mono text-[11px] tabular-nums" style={{ color: balanceColor(ours) }}>
                {ours >= 0 ? '+' : ''}{Math.round(ours)}
              </span>
            </div>
            {/* The front, with the border at the centre. */}
            <div className="relative mt-1 h-[4px] rounded-full bg-ink/60">
              <div
                className="absolute top-0 h-full rounded-full"
                style={{
                  left: ours >= 0 ? '50%' : `${50 + ours / 2}%`,
                  width: `${Math.abs(ours) / 2}%`,
                  background: ours >= 0 ? color.ally : color.crimson,
                }}
              />
              <div className="absolute left-1/2 top-[-2px] h-[8px] w-px bg-steel/70" />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9.5px] tabular-nums text-slate">
              <span title="How much the war is costing you at home">our exhaustion {pct(mineTired, 0)}</span>
              <span title="How much it is costing them">theirs {pct(theirsTired, 0)}</span>
            </div>
            {/* Who else is in it. A war with a coalition in it is a different
                war, and the front bar alone cannot say so. */}
            {(w.attackerAllies.length > 0 || w.defenderAllies.length > 0) && (
              <div className="mt-1 space-y-0.5 font-sans text-[10px] leading-snug">
                {(attacking ? w.attackerAllies : w.defenderAllies).length > 0 && (
                  <div className="text-ally">With us: {namesOf(attacking ? w.attackerAllies : w.defenderAllies)}</div>
                )}
                {(attacking ? w.defenderAllies : w.attackerAllies).length > 0 && (
                  <div className="text-crimson">Against us: {namesOf(attacking ? w.defenderAllies : w.attackerAllies)}</div>
                )}
              </div>
            )}
            <NuclearRelease foe={foe} />
            <PeaceProcess war={w} playerNation={playerNation} />
          </div>
        );
      })}
      <p className="mt-1 font-serif text-[10.5px] italic leading-relaxed text-slate">
        Wars end at the front, at home, or at a table — and only the table settles anything. A war left to run
        out freezes: the guns stop, both sides keep their claim, and either can start again.
      </p>
    </>
  );
}

/** GDD Ch.17: our own weapons programme. Every stage is louder than the one
 *  before, and the panel says so BEFORE the player commits — the whole point
 *  of the stage table is that a programme is a sequence of choices made in
 *  front of a watching world. */
function NuclearProgramme({ playerNation, hasDeterrent }: { playerNation: string; hasDeterrent: boolean }) {
  // The store's revision turns daily while a programme runs, which is the
  // grain progress moves at.
  useNuclearStore((s) => s.rev);
  const nuc = useNuclearStore.getState();
  const p = nuc.programmes[playerNation];
  const [msg, setMsg] = useState<string | null>(null);
  if (hasDeterrent && !p) return null;

  if (!p) {
    const can = nuc.canStart();
    return (
      <>
        <SectionTitle>Nuclear Programme</SectionTitle>
        <p className="font-sans text-[10.5px] leading-snug text-slate">
          Five stages, about ten years, {money(nuc.costPerYear(playerNation))} a year. Each stage is louder than the
          last: enrichment is heard only by the best services, missile tests by everyone who looks, and a test by the
          whole world — which answers with sanctions, an ultimatum, and at the end an embargo.
        </p>
        <div className="mt-1.5">
          <FinanceButton
            label="Begin a weapons programme"
            tone="crimson"
            disabled={!can.ok}
            title={can.ok ? 'There is no way to do this quietly for long.' : can.reason}
            onClick={() => {
              const r = nuc.start();
              setMsg(r.ok ? null : (r.reason ?? 'Unavailable'));
            }}
          />
        </div>
        {!can.ok && <p className="mt-1 font-sans text-[10px] text-slate/80">{can.reason}</p>}
        {msg && <p className="mt-1 font-sans text-[10px] text-high">{msg}</p>}
      </>
    );
  }

  const stage = STAGES[p.stage];
  const working = p.stage <= 3;
  const yearsLeft = working ? (1 - p.progress) * stage.years : 0;
  return (
    <>
      <SectionTitle right={<span className="font-mono text-[10px] text-crimson">stage {p.stage} of 5</span>}>
        Nuclear Programme
      </SectionTitle>
      <div title={stage.about}>
        <div className="flex items-baseline justify-between">
          <span className="font-sans text-[10.5px] text-off-white/90">{stage.label}</span>
          <span className="font-mono text-[10px] text-slate">
            {p.halted ? 'halted' : working ? `${yearsLeft.toFixed(1)} yr to go` : `${Math.floor(p.warheads)} warheads`}
          </span>
        </div>
        {working && <Bar value={p.progress} color={color.crimson} className="mt-0.5" />}
        <p className="mt-1 font-sans text-[10px] leading-snug text-slate">{stage.about}</p>
      </div>
      {working && (
        <div className="mt-1.5 flex items-center gap-1.5">
          <FinanceButton
            label={p.halted ? 'Resume' : 'Halt'}
            onClick={() => nuc.setHalted(!p.halted)}
            title={p.halted ? 'Pick it up where it stopped.' : 'Stop the work and the spending. What the world has already seen, it keeps.'}
          />
          <span className="font-mono text-[9.5px] text-slate">{money(nuc.costPerYear(playerNation))}/yr</span>
        </div>
      )}
    </>
  );
}

/** GDD Ch.09: buying hardware abroad. Pick what and how much; every exporter
 *  answers — who would sell, at what generation, and how soon — and the ones
 *  who will not say why. Then what we have on order, and what we have that the
 *  seller still keeps running. */
function Procurement() {
  useArmsStore((s) => s.rev);
  useDiplomacyStore((s) => s.rev);
  const gameHours = useSimStore((s) => s.gameHours);
  const [category, setCategory] = useState<ArmsCategory>('ARMOUR');
  const [size, setSize] = useState(ORDER_SIZES[1]);
  const [msg, setMsg] = useState<string | null>(null);
  const arms = useArmsStore.getState();
  const offers = arms.offers(category, size);
  const nations = useWorldStore.getState().nations;
  const name = (id: string) => nations.get(id)?.name ?? id;
  const me = playerActor();
  const mine = arms.contracts.filter((c) => c.buyer === me);
  const suppliers = arms.web.filter((l) => l.buyer === me);
  const customers = arms.customers();
  const def = ARMS_CATEGORIES[category];

  return (
    <>
      <SectionTitle>Arms Procurement</SectionTitle>
      <div className="flex flex-wrap gap-1">
        {ARMS_ORDER.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            title={ARMS_CATEGORIES[c].examples}
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
              c === category ? 'border-gold/60 bg-gold/15 text-gold-light' : 'border-steel/50 text-slate hover:text-off-white'
            }`}
          >
            {ARMS_CATEGORIES[c].label.split(' ')[0]}
          </button>
        ))}
      </div>
      <p className="mt-1 font-sans text-[10px] leading-snug text-slate">
        {def.label}: {def.examples}. {def.months[0]}–{def.months[1]} months to deliver. The seller keeps the spare parts —
        turn on them and {Math.round(def.partsDecayPerMonth * 100)}% of it stops working each month.
      </p>
      <div className="mt-1 flex items-center gap-1">
        {ORDER_SIZES.map((v) => (
          <button
            key={v}
            onClick={() => setSize(v)}
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9.5px] ${
              v === size ? 'border-gold/60 bg-gold/15 text-gold-light' : 'border-steel/50 text-slate hover:text-off-white'
            }`}
          >
            {money(v)}
          </button>
        ))}
      </div>
      <div className="mt-1.5 space-y-0.5">
        {offers.map((o) => (
          <div key={o.seller} className="flex items-center justify-between gap-2" title={o.reason}>
            <span className={`flex items-center gap-1.5 font-sans text-[10.5px] ${o.ok ? 'text-off-white/90' : 'text-slate/60'}`}>
              <Flag iso2={nations.get(o.seller)?.flag ?? null} className="h-3" />
              {name(o.seller)}
            </span>
            {o.ok ? (
              <span className="flex items-center gap-1.5">
                <span className="font-mono text-[9.5px] text-slate">Gen {o.generation.toFixed(1)} · {Math.round(o.months)} mo</span>
                <FinanceButton
                  label="Sign"
                  tone="gold"
                  onClick={() => {
                    const r = arms.buy(o.seller, category, size);
                    setMsg(r.ok ? null : (r.reason ?? 'Unavailable'));
                  }}
                />
              </span>
            ) : (
              <span className="max-w-[55%] truncate font-sans text-[9.5px] text-slate/60">{o.reason}</span>
            )}
          </div>
        ))}
      </div>
      {msg && <p className="mt-1 font-sans text-[10px] text-high">{msg}</p>}
      {mine.length > 0 && (
        <div className="mt-2 space-y-1">
          {mine.map((c) => (
            <div key={c.id} className="font-sans text-[10px] leading-snug">
              <div className="flex items-baseline justify-between">
                <span className="text-off-white/85">
                  {money(c.value)} {ARMS_CATEGORIES[c.category].label.toLowerCase()} · {name(c.seller)}
                </span>
                <span className="font-mono text-[9.5px]" style={{ color: c.readiness < 1 ? color.high : undefined }}>
                  {c.delivered ? `${Math.round(c.readiness * 100)}% ready` : `${Math.max(0, Math.ceil((c.due - gameHours) / (30 * 24)))} mo`}
                </span>
              </div>
              {!c.delivered && <Bar value={Math.min(1, (gameHours - c.signed) / Math.max(1, c.due - c.signed))} color={color.gold} className="mt-0.5" />}
            </div>
          ))}
        </div>
      )}
      {suppliers.length > 0 && (
        <div className="mt-2 font-sans text-[10px] leading-snug text-slate">
          Our suppliers ({Math.round(importedFraction(me ?? '') * 100)}% of our equipment is imported):{' '}
          {suppliers.map((l) => `${name(l.seller)} ${Math.round(l.share * 100)}%${l.readiness < 1 ? ` (${Math.round(l.readiness * 100)}% ready)` : ''}`).join(' · ')}
          <div className="mt-0.5 flex flex-wrap gap-1">
            {suppliers.filter((l) => !arms.re.some((p) => p.buyer === me && p.seller === l.seller)).map((l) => (
              <FinanceButton key={l.seller} label={`Copy ${name(l.seller)}'s hardware`} tone="gold" onClick={() => setMsg(arms.reverseEngineer(l.seller).reason ?? null)} />
            ))}
          </div>
        </div>
      )}
      {arms.re.filter((p) => p.buyer === me).map((p) => {
        const ph = phaseAt(p, gameHours);
        return (
          <div key={p.id} className="mt-1 font-sans text-[10px] text-slate">
            Copying {name(p.seller)}'s hardware: {ph === 'DONE' ? 'done — it is ours' : RE_PHASES[ph].label}
            {p.detected !== undefined ? ` · found out by ${name(p.seller)}` : ''}
          </div>
        );
      })}
      {customers.length > 0 && (
        <div className="mt-2 space-y-0.5">
          <div className="font-sans text-[10px] text-slate">States we arm — we keep their parts:</div>
          {customers.map((l) => {
            const chosen = arms.chosen[`${me}>${l.buyer}`] ?? [];
            return (
              <div key={l.buyer} className="font-sans text-[10px]">
                <span className="text-off-white/85">
                  {name(l.buyer)} · {Math.round(l.share * importedFraction(l.buyer) * 100)}% of its force
                </span>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  {LEVER_ORDER.map((lv) => {
                    const on = chosen.includes(lv);
                    return (
                      <button
                        key={lv}
                        onClick={() => arms.pullLever(l.buyer, lv, !on)}
                        className={`rounded-sm border px-1 py-0.5 font-mono text-[9px] ${on ? 'border-high/60 text-high' : 'border-steel/50 text-slate hover:text-off-white'}`}
                      >
                        {on ? '✓ ' : ''}{LEVER_LABEL[lv]}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** WAR_MODEL slice 1: the player's units — bare, to be redesigned. Rename,
 *  exercise (alone or with a partner), confer what a unit has earned. */
function OrderOfBattle() {
  useUnitStore((s) => s.rev);
  const me = playerActor();
  const store = useUnitStore.getState();
  useEffect(() => {
    if (me) useUnitStore.getState().ensureOrbat(me);
  }, [me]);
  const [domain, setDomain] = useState<UnitDomain>('land');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [partner, setPartner] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const target = useUIStore((s) => s.selectedProvinceId);
  const provinces = useWorldStore.getState().provinces;
  const nations = useWorldStore.getState().nations;
  const mine = store.units.filter((u) => u.nation === me);
  const shown = mine.filter((u) => domainOfType(u.type) === domain);
  const partners = store.exercisePartners();
  return (
    <>
      <SectionTitle>Order of Battle</SectionTitle>
      <div className="flex flex-wrap gap-1">
        {DOMAIN_ORDER.map((d) => (
          <button
            key={d}
            onClick={() => setDomain(d)}
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase ${d === domain ? 'border-gold/60 text-gold-light' : 'border-steel/50 text-slate'}`}
          >
            {DOMAIN_LABEL[d]} {mine.filter((u) => domainOfType(u.type) === d).length}
          </button>
        ))}
      </div>
      {partners.length > 0 && (
        <div className="mt-1 font-sans text-[10px] text-slate">
          Joint exercises with{' '}
          <select value={partner} onChange={(e) => setPartner(e.target.value)} className="bg-transparent text-off-white">
            <option value="">(alone)</option>
            {partners.map((p) => (
              <option key={p} value={p}>{nations.get(p)?.name ?? p}</option>
            ))}
          </select>
        </div>
      )}
      {msg && <p className="mt-1 font-sans text-[10px] text-high">{msg}</p>}
      <Installations domain={domain} onMsg={setMsg} />
      <div className="mt-1 max-h-72 space-y-0.5 overflow-y-auto">
        {shown.map((u) => (
          <div key={u.id} className="font-sans text-[10px] leading-snug">
            <div className="flex items-center justify-between gap-1">
              <span className="flex min-w-0 items-center gap-1">
                <span className="w-6 shrink-0 font-mono text-[9px] text-gold-light">{UNIT_TYPES[u.type].icon}</span>
                {editing === u.id ? (
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={() => { store.rename(u.id, draft); setEditing(null); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { store.rename(u.id, draft); setEditing(null); } }}
                    className="w-32 bg-transparent text-off-white outline outline-1 outline-steel/50"
                  />
                ) : (
                  <span className="truncate text-off-white/90" title="Click to rename" onClick={() => { setEditing(u.id); setDraft(u.customName ?? ''); }}>
                    {unitName(u)}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono text-[9px] text-slate">
                {provinces.get(u.location)?.name ?? '?'} · xp {Math.round(experienceOf(u.record) * 100)}%{u.awards.length ? ` · ★${u.awards.length}` : ''}
                {u.order?.kind === 'RAID' ? ' · raiding' : u.order?.kind === 'FIRE' ? ' · shelling' : u.order ? ' · exercising' : ''}
                {u.posture ? ` · ${POSTURES[u.posture].label.toLowerCase()}` : ''}
              </span>
            </div>
            <div className="ml-7 flex flex-wrap gap-1">
              {!u.order && (
                <button className="font-mono text-[9px] text-slate hover:text-off-white" onClick={() => setMsg(store.exercise(u.id, partner || undefined).reason ?? null)}>
                  {partner ? 'joint exercise' : 'exercise'}
                </button>
              )}
              {(domain === 'air' || domain === 'naval' || domain === 'missile') && !u.order && (
                <select
                  value=""
                  onChange={(e) => e.target.value && setMsg(store.rebase(u.id, Number(e.target.value)).reason ?? null)}
                  className="bg-transparent font-mono text-[9px] text-slate"
                >
                  <option value="">rebase…</option>
                  {store.installations
                    .filter((i) => i.nation === me && i.kind === (domain === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE') && i.province !== u.location)
                    .map((i) => (
                      <option key={i.id} value={i.province}>{provinces.get(i.province)?.name} {store.occupancy(i)}/{store.capacity(i)}</option>
                    ))}
                </select>
              )}
              {domain === 'land' && (
                <>
                  <select
                    value={u.posture ?? 'HOLD'}
                    title={POSTURES[u.posture ?? 'HOLD'].reason}
                    onChange={(e) => setMsg(store.setPosture(u.id, e.target.value as Posture).reason ?? null)}
                    className="bg-transparent font-mono text-[9px] text-slate"
                  >
                    {POSTURE_ORDER.map((p) => (
                      <option key={p} value={p} title={POSTURES[p].reason}>{POSTURES[p].label}</option>
                    ))}
                  </select>
                  {target != null && !u.order && RAID_TYPES[u.type] && (
                    <button className="font-mono text-[9px] text-slate hover:text-off-white" onClick={() => setMsg(store.raid(u.id, target).reason ?? 'Raid under way.')}>
                      {RAID_TYPES[u.type]!.label.toLowerCase()} on {provinces.get(target)?.name ?? 'selected district'}
                    </button>
                  )}
                  {target != null && !u.order && u.type === 'ARTILLERY' && (
                    <button className="font-mono text-[9px] text-slate hover:text-off-white" onClick={() => setMsg(store.fire(u.id, target).reason ?? 'Fire mission set.')}>
                      shell {provinces.get(target)?.name ?? 'selected district'}
                    </button>
                  )}
                  {(u.order?.kind === 'FIRE' || u.order?.kind === 'RAID') && (
                    <button className="font-mono text-[9px] text-high" onClick={() => store.standDown(u.id)}>
                      {u.order.kind === 'FIRE' ? 'cease fire' : 'recall raid'}
                    </button>
                  )}
                </>
              )}
              {earnedAwards(u).map((a) => (
                <button key={a} className="font-mono text-[9px] text-gold-light" onClick={() => setMsg(store.confer(u.id, a).reason ?? null)}>
                  confer {AWARDS[a].label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** Bases for the domain on show, with what each can raise (bare). */
function Installations({ domain, onMsg }: { domain: UnitDomain; onMsg: (m: string | null) => void }) {
  useUnitStore((s) => s.rev);
  const selected = useUIStore((s) => s.selectedProvinceId);
  const me = playerActor();
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  if (domain === 'drone' || domain === 'recon') return null;
  const kind = RAISED_AT[domain];
  const mine = store.installations.filter((i) => i.nation === me && i.kind === kind);
  const types = (Object.keys(RAISE_MONTHS) as UnitType[]).filter((t) => UNIT_TYPES[t].domain === domain);
  return (
    <div className="mt-1 font-sans text-[10px] text-slate">
      <div>{INSTALLATION_LABEL[kind]}s ({mine.length}):</div>
      <div className="max-h-28 overflow-y-auto">
        {mine.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-1">
            <span className="text-off-white/80">{provinces.get(i.province)?.name}</span>
            <span className="font-mono text-[9px]">{store.occupancy(i)}/{store.capacity(i)}</span>
            {types.map((t) => (
              <button key={t} className="font-mono text-[9px] hover:text-off-white" title={money(store.raiseCost(t))}
                onClick={() => onMsg(store.raise(t, i.province).reason ?? null)}>
                +{UNIT_TYPES[t].icon}
              </button>
            ))}
          </div>
        ))}
      </div>
      {kind === 'ACADEMY' && selected !== null && provinces.get(selected)?.nationId === me && (
        <button className="font-mono text-[9px] text-gold-light" onClick={() => onMsg(store.buildAcademy(selected).reason ?? null)}>
          found an academy in {provinces.get(selected)?.name} ({money(store.academyCost(selected))})
        </button>
      )}
    </div>
  );
}

function Forces({ ledger }: { ledger: NationLedger }) {
  const playerNation = useSessionStore((s) => s.playerNation);
  const gameHours = useSimStore((s) => s.gameHours);
  const scar = useEconomyStore((s) => s.growth.scar);
  const years = yearsElapsed(gameHours);

  const view = useMemo(() => {
    if (!playerNation) return null;
    const mine = forcesOf(playerNation, years, scar);
    const ranking = powerRanking(years);
    const rank = ranking.findIndex((r) => r.id === playerNation) + 1;
    return { mine, rank, top: ranking.slice(0, 5), total: ranking.length };
    // The ranking is closed-form per date, so a game-year is the right grain.
  }, [playerNation, Math.floor(years), scar]);

  if (!playerNation || !view) return null;
  const { mine, rank, top, total } = view;
  const peak = Math.max(mine.land, mine.air, mine.naval, 1);

  return (
    <>
      <SectionTitle
        right={
          <span className="font-mono text-[11px] tabular-nums text-crimson">
            {money(mine.budget)}/yr
          </span>
        }
      >
        Defence Budget
      </SectionTitle>
      <div className="grid grid-cols-3 gap-1.5">
        <Cell
          label="World Rank"
          value={rank > 0 ? `#${rank}` : '—'}
          accent={color.goldLight}
          title={`Of ${total} sovereign states, by what their forces are worth`}
        />
        <Cell
          label="Personnel"
          value={mine.personnel >= 1e6 ? `${(mine.personnel / 1e6).toFixed(2)}M` : `${Math.round(mine.personnel / 1e3)}k`}
          title="Active-duty strength"
        />
        <Cell
          label="Share of GDP"
          value={pct(mine.budget / Math.max(1, ledger.gdp), 1)}
          title="What the armed forces cost against everything the country produces"
        />
      </div>

      <ActiveWars playerNation={playerNation} />

      <SectionTitle right={<span className="font-mono text-[10px] text-slate">{mine.generation.toFixed(1)}</span>}>
        Hardware
      </SectionTitle>
      <p className="mb-2 font-sans text-[10.5px] leading-snug text-slate">
        {GENERATION_LABEL(mine.generation)} equipment, on average. A generation of advantage is worth roughly
        twice the fighting value of the same money — which is why buying newer beats buying more.
      </p>
      <ForceBar label="Ground forces" value={mine.land} of={peak} tint={color.crimson} />
      <ForceBar label="Air forces" value={mine.air} of={peak} tint={color.codeBlue} />
      <ForceBar
        label={mine.naval > 0 ? 'Naval forces' : 'Naval forces — landlocked'}
        value={mine.naval}
        of={peak}
        tint={color.steel}
      />
      {mine.massShare > 0.5 && (
        <p className="mt-1.5 font-serif text-[10.5px] italic leading-relaxed text-slate">
          Most of that ground strength is men rather than machines — numbers hold ground, but they do not
          close a generation gap.
        </p>
      )}

      {mine.warheads > 0 && (
        <>
          <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-gold-light">{mine.warheads.toLocaleString()}</span>}>
            Strategic Deterrent
          </SectionTitle>
          <p className="font-sans text-[10.5px] leading-snug text-slate">
            Deliverable warheads. They are counted apart from your armed forces on purpose: a weapon that has
            been used has already failed at the only job it has.
          </p>
        </>
      )}

      {playerNation && <NuclearProgramme playerNation={playerNation} hasDeterrent={mine.warheads > 0} />}

      {playerNation && <OrderOfBattle />}
      {playerNation && <Procurement />}

      <SectionTitle>The Balance of Power</SectionTitle>
      {top.map((r, i) => (
        <div key={r.id} className="flex items-baseline justify-between py-[3px]">
          <span className="font-sans text-[10.5px]" style={{ color: r.id === playerNation ? color.goldLight : color.slate }}>
            {i + 1}. {useWorldStore.getState().nations.get(r.id)?.name ?? r.id}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-off-white/80">
            {Math.round(r.forces.total).toLocaleString()}
          </span>
        </div>
      ))}
      <p className="mt-3 border-t border-steel/30 pt-2 font-serif text-[11px] italic leading-relaxed text-slate">
        These figures are what a nation's forces are WORTH, not where they are. Theatres, frontlines and
        supply arrive with operational command; fortifications, ports and airfields are built from the
        province panel and already cost you their upkeep.
      </p>
    </>
  );
}

/** One nation row with its stance chip. Clicking could later fly the camera. */
function RelationRow({ id, opinion }: { id: string; opinion: number }) {
  const nation = useWorldStore((s) => s.nations.get(id));
  const band = stance(opinion);
  return (
    <div className="flex items-center gap-2 py-[3px]">
      <Flag iso2={nation?.flag ?? null} className="h-3" />
      <span className="min-w-0 flex-1 truncate font-sans text-[11.5px] text-off-white/90">{nation?.name ?? id}</span>
      <span className="font-mono text-[10px] tabular-nums" style={{ color: band.color }}>
        {opinion > 0 ? '+' : ''}
        {Math.round(opinion)}
      </span>
      <span className="w-14 text-right font-mono text-[9px] uppercase tracking-wider" style={{ color: band.color }}>
        {band.label}
      </span>
    </div>
  );
}

function Relations() {
  const playerNation = useSessionStore((s) => s.playerNation);
  const rev = useDiplomacyStore((s) => s.rev);
  const nations = useWorldStore((s) => s.nations);

  const view = useMemo(() => {
    void rev;
    if (!playerNation) return null;
    const actor = playerActor()!;
    const d = useDiplomacyStore.getState();
    const rows: { id: string; v: number }[] = [];
    nations.forEach((_, id) => {
      if (id === actor || !isSovereign(id)) return;
      rows.push({ id, v: d.opinionOf(id, actor) }); // their view of you
    });
    rows.sort((a, b) => b.v - a.v);
    const friends = rows.filter((r) => r.v >= 30).slice(0, 6);
    const rivals = rows.filter((r) => r.v <= -30).slice(-6).reverse();
    const treaties = Object.entries(d.treaties)
      .filter(([k]) => k.split('|').includes(actor))
      .flatMap(([k, list]) => list.map((t) => ({ other: k.split('|').find((x) => x !== actor)!, t })));
    const sanctions = Object.entries(d.sanctions)
      .filter(([k]) => k.startsWith(`${actor}>`) || k.endsWith(`>${actor}`))
      .flatMap(([k, list]) => {
        const [from, to] = k.split('>');
        return list.map((s) => ({ mine: from === actor, other: from === actor ? to : from, s }));
      });
    const wars = Object.keys(d.wars)
      .filter((k) => k.split('|').includes(actor))
      .map((k) => k.split('|').find((x) => x !== actor)!);
    const delegated = playerNation !== actor;
    return { actor, friends, rivals, treaties, sanctions, wars, delegated };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerNation, rev, nations]);

  if (!view) return null;

  return (
    <>
      {view.delegated && (
        <p className="mb-2 rounded-sm bg-ink/40 px-2 py-1.5 font-serif text-[10.5px] italic leading-snug text-slate">
          Foreign policy is conducted by {nations.get(view.actor)?.name ?? view.actor} — these are the metropole's
          relations, and yours by law.
        </p>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Friendly+" value={String(view.friends.length)} accent={color.ally} />
        <Cell label="Hostile−" value={String(view.rivals.length)} accent={view.rivals.length ? color.high : undefined} />
        <Cell label="At War" value={String(view.wars.length)} accent={view.wars.length ? color.crimson : undefined} />
      </div>

      {view.wars.length > 0 && (
        <>
          <SectionTitle>Active Wars</SectionTitle>
          {view.wars.map((id) => (
            <RelationRow key={id} id={id} opinion={useDiplomacyStore.getState().opinionOf(id, view.actor)} />
          ))}
        </>
      )}

      <SectionTitle>Warmest</SectionTitle>
      {view.friends.length ? (
        view.friends.map((r) => <RelationRow key={r.id} id={r.id} opinion={r.v} />)
      ) : (
        <span className="font-mono text-[10px] text-slate/70">No close friends — yet.</span>
      )}

      <SectionTitle>Coldest</SectionTitle>
      {view.rivals.length ? (
        view.rivals.map((r) => <RelationRow key={r.id} id={r.id} opinion={r.v} />)
      ) : (
        <span className="font-mono text-[10px] text-slate/70">No open hostility.</span>
      )}

      {view.treaties.length > 0 && (
        <>
          <SectionTitle>Treaties</SectionTitle>
          <div className="flex flex-wrap gap-1">
            {view.treaties.map(({ other, t }, i) => (
              <span key={`${other}${t}${i}`} className="rounded-full bg-ink/50 px-1.5 py-0.5 font-mono text-[9px] text-off-white/80 ring-1 ring-white/5">
                {TREATY_LABEL[t]} · {nations.get(other)?.name ?? other}
              </span>
            ))}
          </div>
        </>
      )}

      {view.sanctions.length > 0 && (
        <>
          <SectionTitle>Sanctions & Embargoes</SectionTitle>
          <div className="flex flex-wrap gap-1">
            {view.sanctions.map(({ mine, other, s }, i) => (
              <span
                key={`${other}${s}${i}`}
                className="rounded-full bg-ink/50 px-1.5 py-0.5 font-mono text-[9px] ring-1 ring-white/5"
                style={{ color: mine ? color.warning : color.high }}
              >
                {mine ? 'On' : 'From'} {nations.get(other)?.name ?? other} · {SANCTION_LABEL[s]}
              </span>
            ))}
          </div>
        </>
      )}

      <p className="mt-3 border-t border-steel/30 pt-2 font-serif text-[10.5px] italic leading-relaxed text-slate">
        Select any foreign province on the globe to open the diplomacy card and act.
      </p>
    </>
  );
}

/* -------------------------------------------------------------------------- */

export function StatecraftPanel() {
  const [tab, setTab] = useState<Tab>('overview');
  const playerNation = useSessionStore((s) => s.playerNation);
  const nation = useWorldStore((s) => (playerNation ? s.nations.get(playerNation) : undefined));
  const treasury = useSimStore((s) => s.treasury);
  const storeLedger = useEconomyStore((s) => s.ledger);
  const open = useUIStore((s) => s.statecraftOpen);
  const toggle = useUIStore((s) => s.toggleStatecraft);

  if (!nation || !playerNation) return null;
  const stat = getNationStat(playerNation);
  const ledger = storeLedger && storeLedger.id === playerNation ? storeLedger : nationLedger(playerNation);
  if (!ledger) return null;

  // Docked: a slim tab keeps the map clear; one click brings the dashboard back.
  if (!open) {
    return (
      <div data-hud className="pointer-events-auto">
        <button
          onClick={toggle}
          title="Open the statecraft dashboard"
          className="flex flex-col items-center gap-2 rounded-md border border-steel/50 bg-navy/85 px-1.5 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-gold/60"
        >
          <Flag iso2={nation.flag} className="h-3.5 ring-1 ring-black/40" />
          <span className="font-display text-[9px] font-semibold uppercase tracking-[0.24em] text-gold-light [writing-mode:vertical-rl]">
            Statecraft
          </span>
        </button>
      </div>
    );
  }

  return (
    <Panel
      title="Statecraft"
      from="left"
      className="w-72"
      headerRight={
        <button
          onClick={toggle}
          title="Dock the dashboard out of the way"
          className="font-mono text-xs text-slate transition-colors hover:text-gold-light"
        >
          ◂
        </button>
      }
    >
      {/* nation header */}
      <div className="mb-2.5 flex items-start gap-2.5">
        <Flag iso2={nation.flag} className="mt-0.5 h-6 ring-1 ring-black/40" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-serif text-lg font-semibold leading-tight text-white">{nation.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={`rounded-full border px-1.5 py-px font-display text-[8.5px] uppercase tracking-[0.14em] ${tierClass[stat?.tier ?? ''] ?? 'text-slate border-steel/40'}`}>
              {stat?.tier ?? '—'}
            </span>
            <span className="font-mono text-[9.5px] text-slate">{ledger.government}</span>
            <span className="font-mono text-[9.5px] text-slate">· {INCOME_LABEL[ledger.incomeGroup]}</span>
          </div>
        </div>
      </div>

      {/* tab bar */}
      <div className="mb-2.5 flex gap-0.5 rounded-sm border border-steel/40 bg-ink/40 p-0.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-[3px] py-1 font-sans text-[10px] uppercase tracking-[0.1em] transition-all duration-150 ${
              tab === t.id ? 'bg-gold/20 text-gold-light shadow-[0_0_8px_rgba(184,134,11,0.3)]' : 'text-slate hover:text-off-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="hud-scroll max-h-[48vh]">
        {tab === 'overview' && <Overview ledger={ledger} treasury={treasury} />}
        {tab === 'budget' && <Budget ledger={ledger} playerNation={playerNation} />}
        {tab === 'forces' && <Forces ledger={ledger} />}
        {tab === 'relations' && <Relations />}
        {tab === 'un' && <UnTab />}
      </div>
    </Panel>
  );
}
