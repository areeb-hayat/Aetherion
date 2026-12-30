/** The cards that are about no place on the map (S13): one for each topic of a lens (config/hud). What used to stand in the six drawers, one thing at a time. */
import { Sanctions } from '@/features/pages/SanctionsPage';
import { Peoples } from '@/features/pages/PeoplesPage';
import { Producers } from '@/features/market/Producers';
import { StepsList } from '@/features/district/NextSteps';
import { amountNumber, amountOf } from '@/lib/amount';
import type { PaintedName } from '@/ui/icons/Painted';
import { Country } from '@/ui/Country';
import { Bar } from '@/ui/Bar';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { type TopicId } from '@/config/hud';
import { STOCKS } from '@/config/stockpiles';
import { tc } from '@/config/tokens';
import { themed } from '@/config/themeColor';
import { compact, money, pct } from '@/lib/format';
import { nationLedger } from '@/sim/nationLedger';
import { forcesOf, powerRanking } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { pairKey, stance } from '@/sim/diplomacy';
import { borderingNations } from '@/store/unitStore';
import { countriesFor } from '@/store/orgStore';
import { turnsText } from '@/lib/turnText';
import { useAccount } from '@/store/accountState';
import { openTrade, showNation, showPlace } from '@/store/askOrder';
import { openMeeting } from '@/store/meeting';
import { neighbours } from '@/sim/graph';
import { provincesOf } from '@/store/worldStore';
import { gloryOf } from '@/store/aims';
import { offers as tradeOffers } from '@/store/dealDesk';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDilemmas, dilemmas } from '@/store/dilemmas';
import { StoriesTold, StoryRuns } from '@/features/home/Stories';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { isFull } from '@/store/barFacts';
import { stockView, useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { chancesFor, noChanceWhy } from '@/store/sources';
import { useWorldStore } from '@/store/worldStore';
import { Button, Section } from '@/ui/kit';
import { Flag } from '@/ui/Flag';
import { UnTab } from './UnTab';
import { SummitTab } from './SummitTab';
import { OperationsTray } from './OperationsTray';
import { Painted } from '@/ui/icons/Painted';
import { BriefingPanel } from './BriefingPanel';
import { DiplomaticPost } from './DiplomaticPost';
import { EventLogPanel } from './EventLogPanel';
import { Battles, Blockades } from './Cards';
import { PathList } from './PathList';
import { StrikeReports } from '@/features/war/StrikeReports';
import { DomesticSection } from '@/features/domestic/DomesticSection';
import { wishViews } from '@/store/home';
import { HomeFront, Wishes } from '@/features/home/HomeFront';
import { Pleas } from '@/features/home/Pleas';
import { usePleas } from '@/store/pleaState';
import { DecisionsTab, Questions } from '@/features/state/DecisionsTab';
import { ResearchPage } from '@/features/pages/ResearchPage';
import { SecurityTab } from '@/features/state/SecurityTab';
import { StandingTab } from '@/features/state/StandingTab';
import { AbroadTab } from '@/features/state/AbroadTab';
import { TradePanel } from '@/features/state/TradePanel';
import { Offers } from '@/features/trade/Offers';
import { useTrade } from '@/features/trade/common';
import { useScreenStore } from '@/features/theatre/screenStore';
import { usePaperStore } from '@/features/theatre/paperStore';
import { accountMessage } from '@/features/theatre/gameMessages';
import { useChronicleUi } from '@/features/chronicle/ChronicleScreen';
import { useFilmUi } from '@/features/winning/Film';
import { Cell, feelingTone } from '@/features/drawers/parts';
import { OurFlag } from '@/features/flags/OurFlag';
import { Overview, Budget, SovereignFinance, Industry, CommodityMarket, RegimeSection, PeopleSection, AutonomySection } from '@/features/drawers/nation';
import { Weapons } from '@/features/drawers/Weapons';
import { DoctrinePicker } from '@/features/units/Training';
import { NuclearPage } from '@/features/pages/NuclearPage';
import { ForceBar, OrderOfBattle } from '@/features/drawers/army';
import { ActiveWars, OtherWars } from '@/features/war/WarCards';
import { Commanders } from '@/features/drawers/Commanders';
import { Relations } from '@/features/drawers/world';
import { OurAims, OurGlory, OccupiedLand, LandToWin, PeopleForWar, StandingOrders } from '@/features/drawers/govern';
import { Ministers } from '@/features/drawers/Ministers';
import { Laws } from '@/features/pages/LawsPage';
import { ArmyGroups } from '@/features/units/ArmyGroup';
import { Winning } from '@/features/winning/Winning';
import { GetMoney, WaitingWorks } from '@/features/money/Money';
import { Projects } from '@/features/winning/Projects';
import { DamagedList } from '@/features/district/Broken';
import { Construction } from '@/features/drawers/construction';
import { TerritoryList, goTo } from '@/features/war/Territory';
import { BaseList } from '@/features/district/RecruitHere';
import { ArmyRoom, RecruitPlain } from '@/features/factory/Recruit';
import { openFactories } from '@/store/factoryOpen';

function useLedger() {
  const me = useSessionStore((s) => s.playerNation), stored = useEconomyStore((s) => s.ledger);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  return { me: me ?? '', ledger: me ? (stored && stored.id === me ? stored : nationLedger(me)) : null };
}
const Big = ({ icon, children, onClick }: { icon?: PaintedName; children: ReactNode; onClick: () => void }) => <Button icon={icon} className="w-full" onClick={onClick}>{children}</Button>;
const Quiet = ({ children }: { children: ReactNode }) => <p className="text-th-row text-th-muted">{children}</p>;

/** Every country, with how it sees us; picking one opens its card. */
function Countries({ me }: { me: string }) {
  const [q, setQ] = useState('');
  const nations = useWorldStore((s) => s.nations), rev = useDiplomacyStore((s) => s.rev);
  const rows = useMemo(() => {
    const d = useDiplomacyStore.getState(), actor = playerActor() ?? me;
    const near = borderingNations(actor), size = new Map(powerRanking().map((r, i) => [r.id, i])), of = (id: string) => (d.wars[pairKey(actor, id)] ? 0 : near.has(id) ? 1 : 2);
    return countriesFor(actor).map((n) => ({ ...n, flag: nations.get(n.id)?.flag ?? null, v: d.opinionOf(n.id, actor), group: of(n.id) })).sort((a, b) => a.group - b.group || (size.get(a.id) ?? 999) - (size.get(b.id) ?? 999));
  }, [nations, me, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="Find a country" aria-label="Find a country" className="mb-1 min-h-10 w-full border border-th-hair bg-th-panel px-2 text-th-row text-th-ink" />
      {rows.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase())).map((r, i, all) => (<Fragment key={r.id}>
        {all[i - 1]?.group !== r.group && <h4 className="mt-3 border-b border-th-hair pb-1 text-th-label font-semibold text-th-muted">{['At war with us', 'Our neighbours', 'The rest, strongest first'][r.group]}</h4>}
        <button className="flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header" onClick={() => showNation(r.id)}>
          <Flag iso2={r.flag} className="h-3" /><span className="min-w-0 flex-1 truncate">{r.name}</span>
          <span className={`text-th-label ${feelingTone(r.v)}`}>{r.group === 0 ? 'At war' : stance(r.v).label}</span>
        </button></Fragment>
      ))}
    </>
  );
}

/** Everything we store: how full, what a turn adds or takes, how long it lasts. A click buys or sells it. */
function Stocks({ me }: { me: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useStockpiles((s) => s.rev);
  return (
    <>
      {stockView(me).filter((r) => r.cap > 0).map((r) => {
        const raw = r.made - r.used - r.sold, net = Math.abs(raw) < 0.005 * Math.max(r.used, 1) ? 0 : raw;
        return (
          <button key={r.id} title={`${STOCKS[r.id].use} Our own output ${amountOf(r.id, r.mined)}, from abroad ${amountOf(r.id, r.bought)}, used ${amountOf(r.id, r.used)}, sold ${amountOf(r.id, r.sold)} a turn. Click to trade.`} onClick={() => openTrade(r.id)}
            className="flex min-h-11 w-full items-center gap-2 border-b border-th-hair text-left last:border-b-0 hover:bg-th-header">
            <Painted name={r.id} size={24} />
            <span className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{STOCKS[r.id].label}</b><span className={`text-th-label ${r.short ? 'text-th-war' : 'text-th-muted'}`}>{r.short ? `Short: only ${Math.round(r.fill * 100)}% of the need is met` : r.turnsLeft === null ? (net > 0 && isFull(r) ? 'The store is full' : 'Not running out') : `Runs out in ${turnsText(r.turnsLeft)}`}</span></span>
            <span className="text-right leading-tight"><span className="block text-th-row font-semibold tabular-nums">{amountNumber(r.id, r.stock)} of {amountOf(r.id, r.cap)}</span><span className={`text-th-label tabular-nums ${net < 0 ? 'text-th-war' : net > 0 ? 'text-th-good' : 'text-th-muted'}`}>{net > 0 ? '+' : net < 0 ? '−' : ''}{amountNumber(r.id, Math.abs(net))} a turn</span></span>
          </button>
        );
      })}
    </>
  );
}

/** What to build next: for each stock that is short or shrinking, the place that would give most. */
function MostNeeded({ me }: { me: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useStockpiles((s) => s.rev);
  const need = stockView(me).filter((r) => r.cap > 0 && (r.short || (r.turnsLeft !== null && r.turnsLeft < 52))).sort((a, b) => Number(b.short) - Number(a.short) || (a.turnsLeft ?? 99) - (b.turnsLeft ?? 99)).slice(0, 4)
    .map((r) => ({ r, best: chancesFor(r.id, 1, me)[0] }));
  if (!need.length) return null;
  return (
    <div data-testid="most-needed" className="mt-3">
      <p className="border-b border-th-hair pb-1 text-th-row font-semibold">What we lack most</p>
      {need.map(({ r, best }) => (
        <button key={r.id} onClick={() => useUIStore.getState().openSubject({ kind: 'stock', id: r.id })} className="flex min-h-11 w-full items-center gap-2 border-b border-th-hair text-left last:border-b-0 hover:bg-th-header">
          <Painted name={r.id} size={24} />
          <span className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{STOCKS[r.id].label}</b><span className={`block text-th-label ${r.short ? 'text-th-war' : 'text-th-muted'}`}>{r.short ? `Only ${Math.round(r.fill * 100)}% of the need is met` : `Runs out in ${turnsText(r.turnsLeft ?? 0)}`}</span></span>
          <span className="max-w-[55%] text-right text-th-label leading-tight">{best ? <><b className="block truncate">{best.name} in {useWorldStore.getState().provinces.get(best.pid)?.name}</b><span className="text-th-good">+{amountOf(r.id, best.gain)} a turn</span></> : <span className="text-th-muted">{noChanceWhy(r.id, me, true)}</span>}</span>
        </button>
      ))}
    </div>
  );
}

function Waiting({ me }: { me: string }) {
  useDilemmas((s) => s.list); useSimStore((s) => Math.floor(s.gameHours / 24));
  const post = useDialogueStore((s) => s.pending.length), trade = tradeOffers().length, pleas = usePleas((s) => s.list.length);
  return (
    <>
      <StoryRuns />
      <Questions nation={me} />
      <Pleas />
      <Wishes me={me} />
      {post > 0 && <div className="mb-2"><DiplomaticPost /></div>}
      {trade > 0 && <div className="mb-2"><b className="text-th-row">Trade offers</b><Offers /></div>}
      {(dilemmas().length > 0 || post + trade > 0) && <DecisionsTab nation={me} />}
      {dilemmas().length + post + trade + wishViews(me).length + pleas === 0 && <Quiet>Nobody waits for an answer. Offers and decisions come here.</Quiet>}
    </>
  );
}

function History() {
  const accounts = useAccount((s) => s.records);
  return (
    <div className="space-y-2">
      <StoriesTold />
      <Big icon="chronicle" onClick={() => useChronicleUi.getState().show()}>Open the chronicle</Big>
      <Big icon="map" onClick={() => useFilmUi.setState({ open: true })}>Look back: the film of the map</Big>
      <Big icon="growth" onClick={() => useUIStore.getState().setFrontOverlay({ statsOpen: true })}>Open the charts</Big>
      <Big icon="notice" onClick={() => useUIStore.getState().openTopic('briefing')}>Read the briefing</Big>
      {accounts.length > 0 && (
        <Section id="history.turns" title="Turn accounts" summary={`last ${accounts.length}`}>
          {accounts.map((a) => (
            <button key={a.turn} onClick={() => usePaperStore.getState().open(accountMessage(a))} className="flex min-h-9 w-full items-center justify-between border-b border-th-hair text-left text-th-row last:border-b-0 hover:bg-th-header">
              <span>Turn {a.turn}, {a.date}</span><span className={`tabular-nums ${a.after < a.before ? 'text-th-war' : ''}`}>{a.after < a.before ? '−' : '+'}{money(Math.abs(a.after - a.before))}</span>
            </button>
          ))}
        </Section>
      )}
      <Section id="history.log" title="Everything reported" defaultOpen><EventLogPanel /></Section>
    </div>
  );
}

function Strength({ me }: { me: string }) {
  const { ledger } = useLedger(), hours = useSimStore((s) => s.gameHours), scar = useEconomyStore((s) => s.growth.scar), years = yearsElapsed(hours);
  // the ranking is closed-form per date, so a game-year is the right grain
  const ranking = useMemo(() => powerRanking(years).filter((r) => r.id === me || r.forces.total >= 0.5), [Math.floor(years)]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = forcesOf(me, years, scar), peak = Math.max(mine.land, mine.air, mine.naval, 1), rank = ranking.findIndex((r) => r.id === me) + 1;
  const beside = useMemo(() => { const l = new Set<string>(), P = useWorldStore.getState().provinces; for (const p of provincesOf(me)) for (const q of neighbours(p)) { const n = P.get(q)?.nationId; if (n && n !== me) l.add(n); } return ranking.filter((r) => l.has(r.id)); }, [me, ranking]);
  const rows = (list: typeof ranking) => <ul className="nation-list">{list.map((r) => { const at = ranking.indexOf(r) + 1; return <li key={r.id} className={r.id === me ? 'font-semibold' : ''}><button data-plain data-noorder type="button" onClick={() => openMeeting(r.id)} disabled={r.id === me}><span className="w-8 flex-none text-th-muted">{at}</span><Country id={r.id} className="flex-1" /><span className="nation-bar"><Bar value={r.forces.total / Math.max(1, list[0].forces.total)} color="var(--th-action)" height={10} /></span><b className="w-20 text-right">{Math.round(r.forces.total).toLocaleString('en-US')}</b></button></li>; })}</ul>;
  return (
    <div className="nation-page"><div>
      <div className="nation-figures">
        <Cell icon="pay" label="Cost a year" value={money(mine.budget)} />
        <Cell icon="soldiers" label="Soldiers" value={compact(mine.personnel)} title="People in uniform" />
        <Cell icon="machines" label="Of output" value={pct(mine.budget / Math.max(1, ledger?.gdp ?? 1), 1)} title="What the armed forces cost against everything the country makes" />
      </div>
      <div className="force-bars" title="Numbers and how modern the weapons are, together">
        <ForceBar icon="armour" label="Ground forces" value={mine.land} of={peak} tint={tc.war} />
        <ForceBar icon="jet" label="Air forces" value={mine.air} of={peak} tint={themed.codeBlue} />
        <ForceBar icon="ship" label={mine.naval > 0 ? 'Naval forces' : 'Naval forces: none'} value={mine.naval} of={peak} tint={tc.muted} />
      </div>
      {beside.length > 0 && <section><h2>Our neighbours</h2>{rows(beside)}</section>}
    </div><aside><section><h2>The strongest</h2>{rows(ranking.slice(0, 8))}{rank > 8 && <><h2 className="pt-6">Around us</h2>{rows(ranking.slice(rank - 3, rank + 2))}</>}</section></aside></div>
  );
}

export function TopicBody({ id }: { id: TopicId }) {
  const { me, ledger } = useLedger(), treasury = useSimStore((s) => s.treasury);
  const atWar = useDiplomacyStore((s) => Object.values(s.wars).some((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies].includes(playerActor() ?? '')));
  if (!me || !ledger) return null;
  switch (id) {
    case 'waiting': return <Waiting me={me} />;
    case 'nation.summary': return <Overview ledger={ledger} treasury={treasury} />;
    case 'nation.goal': return <div className="nation-page"><div><Winning /></div><aside><section><h2>What we set out to do</h2><OurAims /></section><Section id="goal.glory" title="Our glory" summary={`${gloryOf(me).total} of 100`}><OurGlory /></Section></aside></div>;
    case 'nation.government': return <><Ministers me={me} /><div className="panel-cols"><Big icon="envoy" onClick={() => useScreenStore.getState().show('people')}>Meet the ministers</Big><RegimeSection playerNation={me} /><Section id="gov.flag" title="Our flag" picture="prestige"><OurFlag key={me} target={me} /></Section><HomeFront me={me} /></div></>;
    case 'nation.policy': return <><Laws me={me} /><div className="page-more panel-cols"><DomesticSection playerNation={me} /><AutonomySection playerNation={me} /></div></>;
    case 'nation.living': return <><Pleas always /><Wishes me={me} /><PeopleSection playerNation={me} /></>;
    case 'nation.peoples': return <Peoples me={me} />;
    case 'people.security': return <SecurityTab nation={me} />;
    case 'people.standing': return <StandingTab nation={me} />;
    case 'briefing': return <BriefingPanel />;
    case 'history': return <History />;
    case 'nation.budget': return <Budget ledger={ledger} />;
    case 'stocks': return <Stocks me={me} />;
    case 'build.steps': return <StepsList />;
    case 'build.now': return <><WaitingWorks /><DamagedList /><Construction /><MostNeeded me={me} /><Section id="build.done" title="Completed"><Construction done /></Section></>;
    case 'build.projects': return <Projects />;
    case 'build.research': return <ResearchPage me={me} />;
    case 'nation.makers': return <Producers />;
    case 'nation.industry': return <><CommodityMarket playerNation={me} /><Industry playerNation={me} /></>;
    case 'nation.debt': return <><GetMoney /><SovereignFinance ledger={ledger} playerNation={me} /></>;
    case 'army.war': return <>{!atWar && <Quiet>We are at peace. To declare war, click the country on the map, then Force, then Declare war.</Quiet>}<ActiveWars playerNation={me} /><OtherWars us={me} /></>;
    case 'army.fronts': return <ArmyGroups me={me} />;
    case 'army.battles': return <Battles me={me} />;
    case 'army.strikes': return <StrikeReports />;
    case 'army.sea': return <Blockades me={me} />;
    case 'army.ground': return <><OccupiedLand me={me} /><LandToWin me={me} /><TerritoryList onOpen={goTo} /></>;
    case 'army.forces': return <OrderOfBattle />;
    case 'army.paths': return <PathList />;
    case 'army.recruit': return <><ArmyRoom /><Section id="recruit.plain" title="Soldiers and batteries" defaultOpen><RecruitPlain /></Section><Button icon="build" className="mt-3 w-full" onClick={openFactories}>All factories</Button><Section id="recruit.bases" title="Our bases"><BaseList onOpen={showPlace} /></Section><Button icon="recruit" className="mt-3 w-full" onClick={() => useUIStore.getState().openTopic('army.paths')}>How to get each weapon</Button><Button icon="gun" className="mt-3 w-full" onClick={() => { useTrade.setState({ tab: 'arms' }); useUIStore.getState().openTopic('trade'); }}>Buy weapons abroad</Button></>;
    case 'army.people': return <PeopleForWar me={me} />;
    case 'army.standing': return <StandingOrders />;
    case 'army.doctrine': return <DoctrinePicker />;
    case 'army.commanders': return <Commanders me={me} />;
    case 'army.strength': return <Strength me={me} />;
    case 'army.weapons': return <><Weapons me={me} /><Section id="build.ops" title="Operations under way"><OperationsTray /></Section></>;
    case 'army.nuclear': return <NuclearPage me={me} />;
    case 'world.countries': return <Countries me={me} />;
    case 'trade': return <TradePanel />;
    case 'world.relations': return <Relations />;
    case 'world.sanctions': return <Sanctions me={me} />;
    case 'world.abroad': return <AbroadTab nation={me} />;
    case 'world.un': return <div className="nation-page"><UnTab /><aside><SummitTab /></aside></div>;
  }
}


