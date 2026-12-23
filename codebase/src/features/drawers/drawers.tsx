/** The six drawers (docs/UI_SIMPLIFY.md "Where everything goes"): sections, collapsed
 *  but for the first, open state remembered. */
import { useMemo, useState } from 'react';
import { Button, Drawer, Section } from '@/ui/kit';
import { Flag } from '@/ui/Flag';
import { useUIStore } from '@/store/uiStore';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useEconomyStore } from '@/store/economyStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { nationLedger } from '@/sim/nationLedger';
import { forcesOf, powerRanking } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { capitalProvinceOf } from '@/sim/territory';
import { isSovereign, hasNoGovernment } from '@/sim/sovereignty';
import { stance } from '@/sim/diplomacy';
import { money, compact, pct } from '@/lib/format';
import { tc } from '@/config/tokens';
import { themed } from '@/config/themeColor';
import { useScreenStore } from '@/features/theatre/screenStore';
import { useChronicleUi } from '@/features/chronicle/ChronicleScreen';
import { UnTab } from '@/features/hud/UnTab';
import { SummitTab } from '@/features/hud/SummitTab';
import { OperationsTray } from '@/features/hud/OperationsTray';
import { DomesticSection } from '@/features/domestic/DomesticSection';
import { ResearchTab } from '@/features/state/ResearchTab';
import { SecurityTab } from '@/features/state/SecurityTab';
import { StandingTab } from '@/features/state/StandingTab';
import { AbroadTab } from '@/features/state/AbroadTab';
import { Cell } from './parts';
import { Overview, Budget, SovereignFinance, Industry, CommodityMarket, RegimeSection, PeopleSection, AutonomySection } from './nation';
import { Weapons } from './Weapons';
import { DoctrinePicker } from '@/features/units/Training';
import { ActiveWars, ForceBar, NuclearProgramme, NuclearRelease, OrderOfBattle, Procurement } from './army';
import { Relations } from './world';
import { Fronts, Goal, OccupiedLand, PeopleForWar, RegionsList, StandingOrders } from './govern';
import { Construction } from './construction';
import { TerritoryList, goTo } from '@/features/war/Territory';
import { BaseList } from '@/features/district/RecruitHere';
import { mapControl } from '@/map/mapControl';

const close = () => useUIStore.getState().openDrawer(null);

function useLedger() {
  const me = useSessionStore((s) => s.playerNation);
  const stored = useEconomyStore((s) => s.ledger);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const ledger = me ? (stored && stored.id === me ? stored : nationLedger(me)) : null;
  return { me, ledger };
}

export function NationDrawer() {
  const { me, ledger } = useLedger();
  const treasury = useSimStore((s) => s.treasury);
  const nation = useWorldStore((s) => (me ? s.nations.get(me) : undefined));
  if (!me || !ledger || !nation) return null;
  return (
    <Drawer title="Nation" icon="nation" onClose={close}>
      <Section id="nation.summary" title="Summary" defaultOpen summary={ledger.government}>
        <Overview ledger={ledger} treasury={treasury} />
      </Section>
      <Section id="nation.goal" title="Our goal">
        <Goal />
      </Section>
      <Section id="nation.regions" title="Regions and ministers">
        <RegionsList />
      </Section>
      <Section id="nation.budget" title="Budget and tax" summary={`${money(ledger.revenue.total)}/yr`}>
        <Budget ledger={ledger} />
      </Section>
      <Section id="nation.debt" title="Debt and lending" summary={pct(ledger.debtToGdp)}>
        <SovereignFinance ledger={ledger} playerNation={me} />
      </Section>
      <Section id="nation.policy" title="Policy">
        <DomesticSection playerNation={me} />
        <AutonomySection playerNation={me} />
      </Section>
      <Section id="nation.government" title="Government">
        <RegimeSection playerNation={me} />
      </Section>
      <Section id="nation.living" title="Living standard">
        <PeopleSection playerNation={me} />
      </Section>
      <Section id="nation.industry" title="Industry and markets">
        <CommodityMarket playerNation={me} />
        <Industry playerNation={me} />
      </Section>
    </Drawer>
  );
}

export function ArmyDrawer() {
  const { me, ledger } = useLedger();
  const gameHours = useSimStore((s) => s.gameHours);
  const scar = useEconomyStore((s) => s.growth.scar);
  const atWar = useDiplomacyStore((s) => Object.keys(s.wars).filter((k) => k.split('|').includes(playerActor() ?? '')).length);
  const years = yearsElapsed(gameHours);
  // the ranking is closed-form per date, so a game-year is the right grain
  const ranking = useMemo(() => powerRanking(years), [Math.floor(years)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me || !ledger) return null;
  const mine = forcesOf(me, years, scar);
  const peak = Math.max(mine.land, mine.air, mine.naval, 1);
  const rank = ranking.findIndex((r) => r.id === me) + 1;
  return (
    <Drawer title="Army" icon="army" onClose={close}>
      <Section id="army.ground" title="Captured ground" icon="war">
        <OccupiedLand me={me} />
        <TerritoryList onOpen={goTo} />
      </Section>
      <Section id="army.war" title="War" icon="war" defaultOpen summary={atWar ? `${atWar} active` : 'peace'}>
        {atWar ? <ActiveWars playerNation={me} /> : <p className="text-th-row text-th-muted">At peace. To declare war, open World and pick a country.</p>}
      </Section>
      <Section id="army.fronts" title="Who runs the fronts">
        <Fronts me={me} />
      </Section>
      <Section id="army.people" title="People and factories">
        <PeopleForWar me={me} />
      </Section>
      <Section id="army.standing" title="Standing orders">
        <StandingOrders />
      </Section>
      <Section id="army.forces" title="My forces">
        <OrderOfBattle />
      </Section>
      <Section id="army.doctrine" title="National doctrine"><DoctrinePicker /></Section>
      <Section id="army.recruit" title="Recruit and buy">
        <BaseList onOpen={(pid) => {
          const c = useWorldStore.getState().provinces.get(pid)?.centroid;
          close();
          useUIStore.getState().select(pid);
          if (c) mapControl.focus(c[0], c[1]);
        }} />
        <Procurement />
      </Section>
      <Section id="army.strength" title="Strength" summary={rank ? `#${rank}` : undefined}>
        <div className="grid grid-cols-3 gap-1.5">
          <Cell label="Budget / yr" value={money(mine.budget)} />
          <Cell label="Personnel" value={compact(mine.personnel)} title="Active-duty strength" />
          <Cell label="Of GDP" value={pct(mine.budget / Math.max(1, ledger.gdp), 1)} title="What the armed forces cost against everything the country produces" />
        </div>
        <div className="pt-2" title="A generation of equipment is worth about twice the fighting value of the same money">
          <ForceBar label={`Ground forces · gen ${mine.generation.toFixed(1)}`} value={mine.land} of={peak} tint={tc.war} />
          <ForceBar label="Air forces" value={mine.air} of={peak} tint={themed.codeBlue} />
          <ForceBar label={mine.naval > 0 ? 'Naval forces' : 'Naval forces: none'} value={mine.naval} of={peak} tint={tc.muted} />
        </div>
        {ranking.slice(0, 5).map((r, i) => (
          <div key={r.id} className={`flex justify-between text-th-label ${r.id === me ? 'font-semibold' : 'text-th-muted'}`}>
            <span>{i + 1}. {useWorldStore.getState().nations.get(r.id)?.name ?? r.id}</span>
            <span className="font-mono tabular-nums">{Math.round(r.forces.total).toLocaleString()}</span>
          </div>
        ))}
      </Section>
      <Section id="army.commanders" title="Commanders">
        <Button className="min-h-9 w-full" onClick={() => useScreenStore.getState().show('command')}>Open the command board</Button>
      </Section>
      <Section id="army.weapons" title="Missiles, cyber and mines">
        <Weapons me={me} />
      </Section>
      <Section id="army.nuclear" title="Nuclear" summary={mine.warheads ? `${mine.warheads.toLocaleString()} warheads` : 'none'}>
        <NuclearProgramme playerNation={me} hasDeterrent={mine.warheads > 0} />
        <NuclearRelease playerNation={me} />
      </Section>
    </Drawer>
  );
}

/** Every country, with how it sees us; picking one opens its card on the map. */
function Countries({ me }: { me: string }) {
  const [q, setQ] = useState('');
  const nations = useWorldStore((s) => s.nations);
  const rev = useDiplomacyStore((s) => s.rev);
  const rows = useMemo(() => {
    const d = useDiplomacyStore.getState();
    const actor = playerActor() ?? me;
    return [...nations.values()]
      .filter((n) => n.id !== actor && n.id !== me && isSovereign(n.id) && !hasNoGovernment(n.id))
      .map((n) => ({ id: n.id, name: n.name, flag: n.flag, v: d.opinionOf(n.id, actor) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [nations, me, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = rows.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="Find a country"
        className="mb-1 min-h-9 w-full rounded-th border-th border-th-ink bg-th-panel px-2 text-th-row text-th-ink" />
      <div className="hud-scroll max-h-64 overflow-x-hidden">
        {shown.map((r) => (
          <button key={r.id} className="flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header"
            onClick={() => {
              const at = capitalProvinceOf(r.id);
              if (at === null) return;
              close();
              useUIStore.getState().select(at);
            }}>
            <Flag iso2={r.flag} className="h-3" />
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <span className="text-th-label" style={{ color: stance(r.v).color }}>{stance(r.v).label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function WorldDrawer() {
  const me = useSessionStore((s) => s.playerNation);
  if (!me) return null;
  return (
    <Drawer title="World" icon="world" onClose={close}>
      <Section id="world.countries" title="Countries" defaultOpen>
        <Countries me={me} />
      </Section>
      <Section id="world.relations" title="Friends and rivals">
        <Relations />
      </Section>
      <Section id="world.un" title="Alliances and UN">
        <UnTab />
        <SummitTab />
      </Section>
      <Section id="world.abroad" title="Trade and abroad">
        <AbroadTab nation={me} />
      </Section>
    </Drawer>
  );
}

export function BuildDrawer() {
  const me = useSessionStore((s) => s.playerNation);
  if (!me) return null;
  return (
    <Drawer title="Build" icon="build" onClose={close}>
      <Section id="build.now" title="Being built" defaultOpen>
        <Construction />
      </Section>
      <Section id="build.done" title="Completed">
        <Construction done />
      </Section>
      <Section id="build.ops" title="Operations">
        <OperationsTray />
      </Section>
      <Section id="build.province" title="Build in a province">
        <p className="text-th-row text-th-muted">Click one of our provinces on the map, then Build.</p>
      </Section>
      <Section id="build.research" title="Research" icon="research">
        <ResearchTab nation={me} />
      </Section>
    </Drawer>
  );
}

export function PeopleDrawer() {
  const me = useSessionStore((s) => s.playerNation);
  if (!me) return null;
  return (
    <Drawer title="People" icon="people" onClose={close}>
      <Section id="people.government" title="Government and ministers" defaultOpen>
        <Button className="min-h-9 w-full" onClick={() => useScreenStore.getState().show('people')}>Open the government board</Button>
      </Section>
      <Section id="people.security" title="Security and plots">
        <SecurityTab nation={me} />
      </Section>
      <Section id="people.standing" title="Standing and reputation">
        <StandingTab nation={me} />
      </Section>
    </Drawer>
  );
}

export function HistoryDrawer() {
  return (
    <Drawer title="History" icon="history" onClose={close}>
      <Section id="history.timeline" title="Timeline and wars" defaultOpen>
        <Button className="min-h-9 w-full" onClick={() => useChronicleUi.getState().show()}>Open the chronicle</Button>
      </Section>
      <Section id="history.stats" title="Statistics">
        <Button className="min-h-9 w-full" onClick={() => useUIStore.getState().setFrontOverlay({ statsOpen: true })}>Open the charts</Button>
      </Section>
    </Drawer>
  );
}
