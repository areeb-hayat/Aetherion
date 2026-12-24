/**
 * Right HUD — the selected province. Beyond identity and economy it now exposes
 * the DEVELOPMENT slots (GDD Ch.23): the six improvements the player builds up
 * over the campaign. For provinces you own, each slot shows its current tier and
 * a one-click "develop" that spends treasury on the next tier (priced by size)
 * and immediately feeds the national ledger. Provinces you don't own are
 * read-only. This is the buildable foundation the war/economy/logistics systems
 * extend.
 */
import { turnWord } from '@/lib/turnText';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { Meter, Section } from '@/ui/kit';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { waterZone } from '@/sim/waterZones';
import { useEffect, useState } from 'react';
import { CardFrame, Stat, Verbs, type Verb } from '@/features/hud/CardFrame';
import { NationBlock, PortBlock, SeaBlock, SiegeBlock, SkyLine, TroopsBlock, UnitsHere } from '@/features/hud/Cards';
import { useBuildAsk } from '@/store/buildAsk';
import { Flag } from '@/ui/Flag';
import { TierPips } from '@/ui/TierPips';
import { Bar } from '@/ui/Bar';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { useEconomyStore, type ConstructionProject } from '@/store/economyStore';
import { leverPrice, usePoliticsStore, OP_LABEL, opProgress, type ProvinceOp } from '@/store/politicsStore';
import { compact, money } from '@/lib/format';
import { sortedDeposits, resourceColor } from '@/config/resources';
import { provinceGdp } from '@/sim/economy';
import { growthMultiplier } from '@/sim/nationLedger';
import { buildCost, buildTimeDays, canBuild, isCoastal } from '@/sim/infrastructure';
import { unrestBand } from '@/sim/unrest';
import { describeGround, groundOf } from '@/sim/terrain';
import { reintegrationOdds } from '@/sim/independence';
import { effectiveForeignPolicyNation, sovereigntyDescriptor } from '@/sim/sovereignty';
import { devSlotList, DEV_SLOTS, type DevSlotId } from '@/config/infrastructure';
import { POLITICS } from '@/config/autonomy';
import { tc } from '@/config/tokens';
import type { InfraLevels, Province } from '@/types';
import { WarSection } from '@/features/war/WarSection';
import { useNuclearStore } from '@/store/nuclearStore';
import { falloutUnrest } from '@/sim/nuclearChannel';
import { FIRST_USE } from '@/config/nuclear';
import { BuildingsSection } from './BuildingsSection';
import { ZoneCard } from './ZoneCard';
import { RiverCard } from './RiverCard';
import { TerritoryBanner } from '@/features/war/Territory';
import { OccupiedBlock } from '@/features/drawers/govern';
import { RecruitHere } from './RecruitHere';
import { useZoneSelect } from '@/features/units3d/zoneSelect';

/** Short "what this tier does" tag, driven by the slot's primary effect. */
function slotSummary(id: DevSlotId, level: number): string {
  const e = DEV_SLOTS[id].effect;
  const at = (frac: number, unit: string) =>
    level > 0 ? `+${Math.round(frac * level * 100)}% ${unit}` : `+${Math.round(frac * 100)}%/tier ${unit}`;
  switch (id) {
    case 'infrastructure':
    case 'industry':
    case 'special':
      return at(e.gdpPerTier ?? 0, 'output');
    case 'port':
      return at(e.tradePerTier ?? 0, 'trade');
    case 'fortification':
      return at(e.defensePerTier ?? 0, 'defence');
    case 'airfield':
      return level > 0 ? `${level} air wing${level > 1 ? 's' : ''}` : 'air staging';
    default:
      return '';
  }
}

/** Deposit chips: colour swatch + name + richness pips (1..5). */
function ResourceList({ deposits }: { deposits: ReturnType<typeof sortedDeposits> }) {
  if (deposits.length === 0) return null;
  return (
    <div className="mt-3 border-t border-th-hair pt-2">
      <div className="mb-2 text-th-micro text-th-muted">Resources</div>
      <div className="space-y-1">
        {deposits.map(({ def, size }) => (
          <div key={def.id} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full ring-1 ring-th-hair" style={{ backgroundColor: resourceColor(def.id) }} />
              <span className="text-th-row text-th-ink">{def.name}</span>
            </div>
            <div className="flex items-center gap-1" title={`Richness ${size}/5`}>
              {[1, 2, 3, 4, 5].map((i) => (
                <span key={i} className="h-[3px] w-2 rounded-th-chip" style={{ backgroundColor: i <= size ? resourceColor(def.id) : 'rgba(148,163,184,0.18)' }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One development slot row. Owned + buildable → a costed develop button that
 *  starts a construction PROJECT; while one is underway the row shows its live
 *  progress and days to completion instead. */
function DevRow({
  province,
  id,
  levels,
  owned,
  treasury,
  project,
  gameHours,
  onDevelop,
  onCancel,
}: {
  province: Province;
  id: DevSlotId;
  levels: InfraLevels;
  owned: boolean;
  treasury: number;
  project?: ConstructionProject;
  gameHours: number;
  onDevelop: (id: DevSlotId) => void;
  onCancel: (id: DevSlotId) => void;
}) {
  const def = DEV_SLOTS[id];
  const level = levels[id];
  const maxed = level >= def.maxTier;
  const coastalBlocked = !!def.coastalOnly && !isCoastal(province);
  const cost = buildCost(province, id, level);
  const days = buildTimeDays(province, id, level);
  const buildable = owned && canBuild(province, id, level);
  const afford = treasury >= cost;
  const tint = def.category === 'military' ? tc.war : def.category === 'special' ? '#9a6fb8' : tc.ink;
  const progress = project
    ? Math.max(0, Math.min(1, (gameHours - project.startedAt) / Math.max(1, project.completesAt - project.startedAt)))
    : 0;
  const refund = project ? Math.round(project.cost * (1 - progress) * 0.5) : 0;

  return (
    <div className="flex items-center gap-2 py-1">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-th-label text-th-ink">{def.name}</span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <TierPips level={level} max={def.maxTier} color={tint} title={`${def.name}: step ${level} of ${def.maxTier}`} />
          <span className="text-th-micro text-th-muted">{slotSummary(id, level)}</span>
        </div>
      </div>
      {owned ? (
        project ? (
          <div className="flex shrink-0 items-center gap-1">
            <div
              className="w-[4.5rem]"
              title={`Ready in ${turnWord((project.completesAt - gameHours) / 24)}. The works already calm the province.`}
            >
              <div className="flex items-baseline justify-between text-th-row text-th-ink">
                <span>Building</span>
                <span className="tabular-nums">{turnWord((project.completesAt - gameHours) / 24)}</span>
              </div>
              <Bar value={progress} color={tint} className="mt-1" height={3} />
            </div>
            <button
              onClick={() => onCancel(id)}
              title={`Stop the works: ${money(refund)} of ${money(project.cost)} comes back. The broken promise adds ${POLITICS.unrest.cancelBacklash} unrest for years.`}
              className="rounded-th-chip border border-th-hair px-1 py-1 text-th-micro text-th-muted transition-colors hover:border-th-war hover:text-th-war"
            >
              ✕
            </button>
          </div>
        ) : maxed ? (
          <span className="text-th-row text-th-ink">Max</span>
        ) : coastalBlocked ? (
          <span className="text-th-micro leading-tight text-th-muted" title="Ports can only be built in coastal provinces">
            Coastal
            <br />
            only
          </span>
        ) : (
          <button
            disabled={!buildable || !afford}
            onClick={() => onDevelop(id)}
            title={
              afford
                ? `Build step ${level + 1}: ${money(cost)}, ${turnWord(days)}`
                : `Costs ${money(cost)}: we have too little money`
            }
            className={`shrink-0 rounded-th-chip border px-2 py-1 text-th-micro tabular-nums transition-all duration-150 ${
              afford
                ? 'border-th-action bg-th-action text-th-onAction hover:bg-th-action active:scale-95'
                : 'cursor-not-allowed border-th-hair bg-th-header text-th-muted'
            }`}
          >
            ▲ {money(cost)}
          </button>
        )
      ) : (
        <span className="text-th-micro text-th-muted">step {level}</span>
      )}
    </div>
  );
}

/** A running province operation: label, days remaining, live progress — and a
 *  stand-down control for the owner (no refund; some walk-backs breed grudges). */
function OpProgressCard({ op, now, onCancel }: { op: ProvinceOp; now: number; onCancel?: () => void }) {
  const days = Math.max(0, Math.ceil((op.completesAt - now) / 24));
  const tint = op.kind === 'suppress' || op.kind === 'reintegrate_force' ? tc.war : tc.actionText;
  const backlash = POLITICS.cancel[op.kind] ?? 0;
  return (
    <div className="mt-2 rounded-th-chip bg-th-header px-2 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className=" text-th-row text-th-ink">{OP_LABEL[op.kind]}</span>
        <span className="flex items-center gap-2">
          <span className="text-th-micro tabular-nums text-th-muted">{turnWord(days)} left</span>
          {onCancel && (
            <button aria-label="Stop it" onClick={onCancel} title={`Stop it: the money is spent${backlash ? `, and the broken promise adds ${backlash} unrest` : ''}`} className="grid h-8 w-8 place-items-center rounded-th border border-th-hair bg-th-panel hover:bg-th-header">✕</button>
          )}
        </span>
      </div>
      <Bar value={opProgress(op, now)} color={tint} className="mt-1" height={3} />
    </div>
  );
}

/** Stability: live unrest with the calm→critical ramp. Every lever is a TIMED
 *  operation (one per province): police surges and devolution for calm
 *  provinces, counter-insurgency against active separatists, and the three
 *  reintegration roads (referendum / political / force) for autonomous regions
 *  and entrenched breakaways. */
/** What the ground here serves and hurts (config/terrain): every axis it is
 *  positive or negative for, nothing for the neutral ones. */
function GroundSection({ province }: { province: Province }) {
  if (province.isSea) return null;
  const rows = describeGround(province.id);
  const good = rows.filter((r) => r.polarity === 'positive');
  const bad = rows.filter((r) => r.polarity === 'negative');
  const g = groundOf(province.id);
  const line = (list: typeof rows, tone: string, sign: string) =>
    list.length > 0 && (
      <div className="flex gap-2 text-th-row">
        <span className={tone}>{sign}</span>
        <span className="text-th-muted">{list.map((r) => r.label.toLowerCase()).join(', ')}</span>
      </div>
    );
  return (
    <div className="mt-2 space-y-1 border-t border-th-hair pt-2">
      <div className="text-th-micro text-th-muted">Ground</div>
      {g.navigableRiver && <div className="text-th-row text-th-ink">A navigable river runs through it</div>}
      {line(good, 'text-th-ink', '+')}
      {line(bad, 'text-th-war', '−')}
    </div>
  );
}

function StabilitySection({ province, owned }: { province: Province; owned: boolean }) {
  const rev = usePoliticsStore((s) => s.rev);
  const gameHours = useSimStore((s) => s.gameHours);
  const politics = usePoliticsStore.getState();
  const [msg, setMsg] = useState<string | null>(null);
  void rev; // re-render on any politics change
  const breakaway = politics.breakaways[province.id];
  const op = politics.ops[province.id];
  const unrest = politics.unrestOf(province);
  const band = unrestBand(unrest);
  const autonomous = !!politics.autonomy[province.id];
  const residue = politics.resentment[province.id] ?? 0;
  const reintegrable = owned && !op && (autonomous || !!breakaway?.entrenched);
  const odds = reintegrationOdds(unrest, !!breakaway?.entrenched);
  const R = POLITICS.reintegration;
  const U = POLITICS.unrest;
  const costOf = (frac: number) => money(leverPrice(frac, province.id));

  // Investment calms: hope from works underway + durable relief from delivered
  // economic tiers (mirrors the unrest model's inputs so the player sees WHY).
  let hope = 0;
  let deliveredRelief = 0;
  if (owned) {
    const eco = useEconomyStore.getState();
    for (const c of eco.projects) {
      if (c.provinceId !== province.id) continue;
      const t = Math.max(0, Math.min(1, (gameHours - c.startedAt) / Math.max(1, c.completesAt - c.startedAt)));
      hope += U.investmentHopeBase + U.investmentHopeRamp * t;
    }
    hope = Math.min(U.investmentHopeMax, hope);
    const b = eco.built[province.id];
    if (b) {
      const tiers = (b.infrastructure ?? 0) + (b.industry ?? 0) + (b.port ?? 0) + (b.special ?? 0);
      deliveredRelief = Math.min(U.devReliefMax, tiers * U.devReliefPerTier);
    }
  }

  const run = (fn: () => { ok: boolean; reason?: string }) => {
    const res = fn();
    setMsg(res.ok ? null : (res.reason ?? 'Not possible now'));
  };

  const T = POLITICS.timing;
  // everything that can be done about it now, each with its price and how long it takes
  const verbs: Verb[] = !owned || op ? [] : [
    ...(breakaway && !breakaway.entrenched ? [{ icon: 'attack' as const, label: 'Fight the rebels', main: true, sub: `${costOf(U.policeCostFrac * 2)}, ${turnWord(T.suppressDays)}`, tip: 'They cannot grow while it runs', run: () => run(() => politics.suppressInsurgency(province.id)) }] : []),
    ...(breakaway ? [] : [
      { icon: 'police' as const, label: 'More police', sub: `${costOf(U.policeCostFrac)}, ${turnWord(T.policeDays)}`, tip: 'Unrest falls as they arrive and creeps back after', run: () => run(() => politics.policeProvince(province.id)) },
      { icon: 'council' as const, label: 'Give home rule', sub: `Free, ${turnWord(T.devolveDays)}`, why: autonomous ? 'It has home rule' : null, tip: 'It runs its own affairs and stays calmer for good', run: () => run(() => politics.grantAutonomy(province.id)) },
    ]),
    ...(reintegrable ? [
      { icon: 'vote' as const, label: 'Let them vote', main: true, sub: `${costOf(R.referendumCostFrac)}, ${turnWord(R.referendumDays)}, ${Math.round(odds * 100)}% to return`, tip: 'If it fails they grow harder', run: () => run(() => politics.startReintegration(province.id, 'referendum')) },
      { icon: 'talk' as const, label: 'Talk them back', sub: `${costOf(R.politicalCostFrac)}, ${turnWord(R.politicalDays)}, certain`, tip: 'Some anger stays', run: () => run(() => politics.startReintegration(province.id, 'political')) },
      { icon: 'soldiers' as const, label: 'Take it by force', sub: `${costOf(R.forceCostFrac)}, ${turnWord(R.forceDays)}, certain`, tip: 'Angry for years, and the world likes us less', run: () => run(() => politics.startReintegration(province.id, 'force')) },
    ] : []),
  ];
  return (
    <div className="space-y-2" data-testid="stability">
      {breakaway ? (
        <>
          <Meter label="Held by rebels" value={breakaway.strength / 100} tone="war" />
          <p className="text-th-label">{breakaway.entrenched ? 'It runs itself like a country. Police cannot bring it back.' : 'Rebels hold the province against us.'}</p>
        </>
      ) : (
        <>
          <Meter label="Unrest" value={unrest / 100} tone={unrest >= 50 ? 'war' : 'neutral'} />
          <p className="text-th-label">{{ calm: 'Calm', uneasy: 'Uneasy', volatile: 'Close to trouble', critical: 'About to revolt' }[band]}{autonomous ? ', under home rule' : ''}.</p>
          {residue !== 0 && <Stat label={residue > 0 ? 'Old anger' : 'Glad to be back'} value={`${residue > 0 ? '+' : '−'}${Math.abs(Math.round(residue))} unrest`} why="Fades over the years" bad={residue > 0} />}
          {hope > 0 && <Stat label="Hope from new works" value={`−${Math.round(hope)} unrest`} why="People like to see works go up. Cancel them and the good is lost" />}
          {deliveredRelief > 0 && <Stat label="Works we finished" value={`−${Math.round(deliveredRelief)} unrest`} why="What we built here keeps the province calm" />}
        </>
      )}
      {op && <OpProgressCard op={op} now={gameHours} onCancel={owned ? () => run(() => politics.cancelOp(province.id)) : undefined} />}
      {verbs.length > 0 && <Verbs list={verbs} />}
      {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
    </div>
  );
}

export function DistrictDetailPanel() {
  const selectedId = useUIStore((s) => s.selectedProvinceId);
  const clear = useUIStore((s) => s.select);
  const province = useWorldStore((s) => (selectedId ? s.provinces.get(selectedId) : undefined));
  const nation = useWorldStore((s) => (province ? s.nations.get(province.nationId) : undefined));
  const playerNation = useSessionStore((s) => s.playerNation);
  const treasury = useSimStore((s) => s.treasury);
  const gameHours = useSimStore((s) => s.gameHours);
  const built = useEconomyStore((s) => s.built); // subscribe so pips refresh after a build
  const projects = useEconomyStore((s) => s.projects);
  const develop = useEconomyStore((s) => s.develop);
  const cancelProject = useEconomyStore((s) => s.cancelProject);
  const [msg, setMsg] = useState<string | null>(null);
  const [mode, setMode] = useState<'build' | 'defend' | 'connect' | 'recruit' | null>(null);
  const [to, setTo] = useState<number | null>(null); // the neighbour picked to connect to
  const zoneSel = useZoneSelect((s) => (s.pid === selectedId ? s.zone : null));
  const setPick = useUIStore((s) => s.setPick);
  // connecting is done on the map: click the neighbour
  useEffect(() => {
    setTo(null);
    if (mode !== 'connect' || selectedId === null) return;
    setPick({ label: 'Click a neighbouring province to connect to', go: (pid) => setTo(pid) });
    return () => useUIStore.getState().setPick(null);
  }, [mode, selectedId, setPick]);

  useEffect(() => {
    setMsg(null);
    setMode(null);
  }, [selectedId]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);

  useUnitStore((s) => s.control);
  const holder = province ? controllerOf(province.id) : '';
  // Ours to run: our ground while we hold it. Captured ground takes building only; lost ground nothing.
  const owned = !!province && !!playerNation && province.nationId === playerNation && holder === playerNation;
  const captured = !!province && !!playerNation && province.nationId !== playerNation && holder === playerNation;
  const buildable = owned || captured;
  // `built` is read above purely to re-render on change; levels() reads current state.
  void built;
  const levels = province ? useEconomyStore.getState().levels(province.id) : null;
  // The province's nation is a dependency → say whose flag it really flies.
  const sovLine =
    province?.nationId && nation
      ? sovereigntyDescriptor(province.nationId, (id) => useWorldStore.getState().nations.get(id)?.name)
      : null;
  // Foreign = a different foreign-policy actor (a dependency shares its lord's).
  const foreign =
    !!province?.nationId &&
    !province.isSea &&
    !!playerNation &&
    effectiveForeignPolicyNation(province.nationId) !== effectiveForeignPolicyNation(playerNation);

  const onDevelop = (id: DevSlotId) => {
    if (!province) return;
    const res = develop(province.id, id);
    if (!res.ok) setMsg(res.reason ?? 'Cannot build');
    else setMsg(null);
  };
  const onCancel = (id: DevSlotId) => {
    if (!province) return;
    const res = cancelProject(province.id, id);
    if (!res.ok) setMsg(res.reason ?? 'Cannot cancel');
    else setMsg(null);
  };

  const asked = useBuildAsk((s) => s.pid === selectedId && s.code !== null);
  useEffect(() => { if (asked) setMode('build'); }, [asked, selectedId]);
  if (!province || !levels) return null;
  return (
        <CardFrame title={province.name} icon={nation ? <Flag iso2={nation.flag ?? null} className="h-4 shrink-0" /> : undefined} onClose={() => clear(null)}>
          <p className="mb-2 text-th-label text-th-muted">{nation?.name ?? (waterZone(province.id) ? 'Navigable river' : 'International waters')}{sovLine ? `, ${sovLine}` : ''}</p>
          <div data-testid="place-card">
          {waterZone(province.id) ? <RiverCard pid={province.id} /> : (<>
          <TerritoryBanner pid={province.id} />
          <OccupiedBlock pid={province.id} />
          <SkyLine pid={province.id} />
          <SiegeBlock pid={province.id} />
          {province.isSea && !waterZone(province.id) && <SeaBlock key={province.id} pid={province.id} />}
          {foreign && !buildable && zoneSel !== null && <ZoneCard pid={province.id} zone={zoneSel} onBuild={() => {}} foreign />}
            <div className={`mb-2 grid grid-cols-2 gap-2 ${mode ? 'hidden' : ''}`}>
            <Figure icon="people" tip="People" value={compact(province.data.population)} />
            <Figure icon="money" tip="Yearly output" value={money(provinceGdp(province.nationId, province.data.population, province.data.economy.resourceOutput, growthMultiplier(province.nationId)))} />
            <Figure icon="prestige" tip="Worth in war" value={`${province.data.value ?? 0}`} />
            <Figure icon="p_land" tip="Ground" value={province.data.terrain.charAt(0) + province.data.terrain.slice(1).toLowerCase()} />
          </div>
          </>)}
          <FalloutLine provinceId={province.id} />

          {buildable && (
            <div className="mb-1 grid grid-cols-4 gap-1">
              {([['build', 'Build', 'build'], ['recruit', 'Recruit', 'recruit'], ['defend', 'Defend', 'forces'], ['connect', 'Connect', 'rail']] as const).filter(([id]) => id === 'build' || (owned && !province.isSea)).map(([id, label, icon]) => (
                <button key={id} data-tour={id} aria-pressed={mode === id} onClick={() => setMode(mode === id ? null : id)}
                  className={`flex min-h-12 flex-col items-center justify-center rounded-th border border-th-hair text-th-label font-semibold ${mode === id ? 'bg-th-action text-th-onAction' : 'bg-th-panel hover:bg-th-header'}`}>
                  <Painted name={icon} />
                  {label}
                </button>
              ))}
            </div>
          )}
          {msg && <p className="text-th-label text-th-war">{msg}</p>}
          {buildable && !province.isSea && zoneSel !== null && !mode && <ZoneCard pid={province.id} zone={zoneSel} onBuild={() => setMode('build')} />}
          {buildable && mode !== 'recruit' && mode !== 'defend' && mode !== 'connect' && <BuildingsSection key={province.id} pid={province.id} menu={mode === 'build'} at={zoneSel ?? undefined} onDone={() => setMode(null)} />}
          {owned && mode === 'recruit' && <RecruitHere pid={province.id} />}
          {owned && mode === 'defend' && <WarSection pid={province.id} />}
          {owned && mode === 'connect' && to !== null && <WarSection pid={province.id} part="connect" to={to} />}
          {/* one job at a time: the rest of the card folds away until it is done */}
          {!mode && (<>
          <UnitsHere pid={province.id} />
          {!province.isSea && <TroopsBlock key={province.id} pid={province.id} />}
          {!province.isSea && <PortBlock pid={province.id} />}

          {foreign && <NationBlock id={province.nationId!} />}
          {!waterZone(province.id) && (
            <Section id="card.ground" picture="p_land" title="Ground">
              <GroundSection province={province} />
            </Section>
          )}
          {province.nationId && !province.isSea && (province.data.population || 0) > 0 && (
            <Section id="card.stability" picture="calm" title="Stability">
              <StabilitySection province={province} owned={owned} />
            </Section>
          )}
          {!owned && province.nationId && !province.isSea && (
            <Section id="card.war" title="War" picture="war">
              <WarSection pid={province.id} />
            </Section>
          )}
          {province.nationId && !province.isSea && (
            <Section id="card.development" picture="growth" title="Development">
              <div className="divide-y divide-th-hair">
                {devSlotList.map((def) => (
                  <DevRow
                    key={def.id}
                    province={province}
                    id={def.id}
                    levels={levels}
                    owned={buildable}
                    treasury={treasury}
                    project={projects.find((c) => c.provinceId === province.id && c.slotId === def.id)}
                    gameHours={gameHours}
                    onDevelop={onDevelop}
                    onCancel={onCancel}
                  />
                ))}
              </div>
            </Section>
          )}
          {!province.isSea && (
            <Section id="card.resources" picture="METAL" title="Resources" summary={province.data.economy.resourceOutput > 0 ? `${money(province.data.economy.resourceOutput)} a year` : undefined}>
              <ResourceList deposits={sortedDeposits(province)} />
            </Section>
          )}
          </>)}
          </div>
        </CardFrame>
  );
}

/** One of the four figures under a province's name. */
function Figure({ icon, tip, value }: { icon: PaintedName; tip: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-th bg-th-header px-2 py-1">
      <Painted name={icon} size={32} />
      <span className="min-w-0 leading-tight"><span className="block text-th-micro text-th-muted">{tip}</span><span className="block truncate text-th-row font-semibold tabular-nums">{value}</span></span>
    </div>
  );
}

/** A province a nuclear weapon has landed on (GDD Ch.17), for as long as the
 *  fallout is felt. */
function FalloutLine({ provinceId }: { provinceId: number }) {
  const f = useNuclearStore((s) => s.fallout[provinceId]);
  const now = useSimStore((s) => s.gameHours);
  if (!f) return null;
  const unrest = falloutUnrest(f, now);
  if (unrest <= 0) return null;
  const by = useWorldStore.getState().nations.get(f.by)?.name ?? f.by;
  const yearsLeft = FIRST_USE.falloutYears - (now - f.at) / (360 * 24);
  return (
    <p className="mt-2 rounded-th-chip border border-th-war bg-th-chip-war-bg px-2 py-1 text-th-row text-th-ink">
      <span className="text-th-row text-th-war">Fallout</span>: struck by{' '}
      {by}, about {compact(f.killed)} dead. The ash adds {Math.round(unrest)} to unrest here and will for{' '}
      {Math.ceil(yearsLeft)} more years.
    </p>
  );
}
