/**
 * New Game — choose the nation you'll command. The globe is in "setup" mode:
 * hovering spotlights the whole nation under the cursor, clicking commits it as
 * the reviewed candidate (and flies the camera to frame it). The dossier on the
 * right reads that candidate; the search box groups DEPENDENCIES under their
 * sovereign (every polity stays playable — a dependency campaign is the
 * independence arc). One doctrine only: broad oversight, busywork automated.
 *
 * The overlay is pointer-transparent except its panels, so the centre of the
 * screen stays a live, clickable globe.
 */
import { GOALS, type GoalId } from '@/config/govern';
import { resetPrestige } from '@/store/prestige';
import { useOrgStore } from '@/store/orgStore';
import { useWwpiStore } from '@/store/wwpiStore';
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useBriefingStore } from '@/store/briefingStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useCovertStore } from '@/store/covertStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { useMemoryStore } from '@/store/memoryStore';
import { useUnitStore } from '@/store/unitStore';
import { resetLandWar } from '@/store/landWar';
import { resetAirWar } from '@/store/airWar';
import { resetNavalWar } from '@/store/navalWar';
import { resetMarketWatch } from '@/store/marketWatch';
import { getNationStat, resourceName, type NationStat } from '@/features/menu/nationStats';
import { openingLedger } from '@/sim/nationLedger';
import { INCOME_LABEL } from '@/config/economy';
import { resourceColor } from '@/config/resources';
import { mapViz } from '@/config/tokens';
import { Toggle as KitToggle } from '@/ui/kit';
import { AUTONOMY } from '@/config/autonomy';
import { DIFFICULTY, type Difficulty } from '@/config/ui';
import { useUIStore } from '@/store/uiStore';
import { useSettingsStore } from '@/store/settingsStore';
import {
  isDependency,
  hasNoGovernment,
  autonomyTier,
  sovereignOf,
  dependenciesOf,
  sovereigntyDescriptor,
} from '@/sim/sovereignty';
import { Flag } from '@/ui/Flag';
import { money, compact } from '@/lib/format';
import type { Nation } from '@/types';

const tierClass: Record<string, string> = {
  Superpower: 'text-th-ink border-th-ink',
  'Great Power': 'text-th-ink border-th-ink',
  'Major Power': 'text-th-ink border-th-hair',
  'Regional Power': 'text-th-ink border-th-hair',
  'Minor Power': 'text-th-muted border-th-hair',
  Micronation: 'text-th-muted border-th-hair',
};

/* -------------------------------------------------------------------------- */

function SearchBox({ nations }: { nations: Map<string, Nation> }) {
  const [q, setQ] = useState('');
  const setSetupNation = useSessionStore((s) => s.setSetupNation);
  const list = useMemo(() => [...nations.values()].filter((n) => !hasNoGovernment(n.id)).sort((a, b) => a.name.localeCompare(b.name)), [nations]);

  // Matches grouped by sovereignty: sovereign states first (with a territory
  // count badge), each matched dependency nested under its sovereign's name.
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const hit = list.filter((n) => n.name.toLowerCase().includes(t) || n.id.toLowerCase() === t);
    const sovereigns = hit.filter((n) => !isDependency(n.id));
    const deps = hit.filter((n) => isDependency(n.id));
    // Order: sovereigns, then dependencies grouped after their sovereign when
    // it also matched, otherwise appended (still shown, labeled with its lord).
    const ordered: Nation[] = [];
    for (const s of sovereigns) {
      ordered.push(s);
      for (const d of deps) if (sovereignOf(d.id) === s.id) ordered.push(d);
    }
    for (const d of deps) if (!ordered.includes(d)) ordered.push(d);
    return ordered.slice(0, 9);
  }, [q, list]);

  return (
    <div className="relative">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search nations…"
        className="w-full rounded-sm border border-th-hair bg-th-header px-3 py-1.5 font-sans text-sm text-th-ink placeholder:text-th-muted outline-none transition-colors focus:border-th-ink"
      />
      {results.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-sm border border-th-hair bg-th-header">
          {results.map((n) => {
            const dep = isDependency(n.id);
            const depCount = dep ? 0 : dependenciesOf(n.id).length;
            return (
              <button
                key={n.id}
                onClick={() => {
                  setSetupNation(n.id);
                  setQ('');
                }}
                className={`flex w-full items-center gap-2.5 py-1.5 pr-3 text-left transition-colors hover:bg-th-header ${dep ? 'pl-7' : 'pl-3'}`}
              >
                {dep && <span aria-hidden className="-ml-3 font-mono text-[10px] text-th-muted">↳</span>}
                <Flag iso2={n.flag} className="h-3.5" />
                <span className="min-w-0 flex-1 truncate font-serif text-sm text-th-ink">{n.name}</span>
                {dep ? (
                  <span className="font-mono text-[8.5px] uppercase tracking-wider text-th-muted">
                    {AUTONOMY[autonomyTier(n.id)].short}
                  </span>
                ) : depCount > 0 ? (
                  <span className="font-mono text-[8.5px] text-th-muted">{depCount} terr.</span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TerrainBar({ mix }: { mix: NationStat['terrainMix'] }) {
  const total = mix.reduce((s, m) => s + m.count, 0) || 1;
  if (mix.length === 0) return null;
  return (
    <div className="mt-3">
      <div className="mb-1 font-sans text-[10px] uppercase tracking-wide text-th-muted">Terrain</div>
      <div className="flex h-2 overflow-hidden rounded-full ring-1 ring-th-hair">
        {mix.map((m) => (
          <span
            key={m.terrain}
            style={{ width: `${(m.count / total) * 100}%`, backgroundColor: mapViz.terrain.palette[m.terrain] ?? '#556' }}
            title={`${m.terrain} · ${m.count}`}
          />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
        {mix.slice(0, 3).map((m) => (
          <span key={m.terrain} className="font-mono text-[9.5px] text-th-muted">
            <span
              className="mr-1 inline-block h-2 w-2 rounded-[2px] align-middle"
              style={{ backgroundColor: mapViz.terrain.palette[m.terrain] ?? '#556' }}
            />
            {m.terrain.charAt(0) + m.terrain.slice(1).toLowerCase()}
          </span>
        ))}
      </div>
    </div>
  );
}

function Cell({ label, value, accent }: { label: string; value: string; accent?: 'gold' | 'code' }) {
  const c = accent === 'gold' ? 'text-th-ink' : accent === 'code' ? 'text-th-info' : 'text-th-ink';
  return (
    <div className="rounded-sm bg-th-header px-2.5 py-1.5">
      <div className="font-sans text-[9px] uppercase tracking-wide text-th-muted">{label}</div>
      <div className={`font-mono text-sm tabular-nums ${c}`}>{value}</div>
    </div>
  );
}

function Dossier({ nationId }: { nationId: string }) {
  const nation = useWorldStore((s) => s.nations.get(nationId));
  const nations = useWorldStore((s) => s.nations);
  const stat = getNationStat(nationId);
  // Year zero, always — see openingLedger.
  const ledger = useMemo(() => openingLedger(nationId), [nationId]);
  if (!nation || !stat) return null;

  const dep = isDependency(nationId);
  const tierDef = AUTONOMY[autonomyTier(nationId)];
  const sovDescriptor = sovereigntyDescriptor(nationId, (id) => nations.get(id)?.name);
  const territories = dep ? [] : dependenciesOf(nationId);

  return (
    <div className="w-[19rem]">
      <div className="mb-3 flex items-start gap-3">
        <Flag iso2={nation.flag} className="mt-0.5 h-7 ring-1 ring-th-hair" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-serif text-xl font-semibold leading-tight text-th-ink">{nation.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`rounded-full border px-2 py-px font-sans text-[9px] uppercase tracking-wide ${tierClass[stat.tier] ?? 'text-th-muted border-th-hair'}`}
            >
              {stat.tier}
            </span>
            {dep && (
              <span className="rounded-full border border-th-ink px-2 py-px font-sans text-[9px] uppercase tracking-wide text-th-ink">
                {tierDef.label}
              </span>
            )}
            <span className="font-mono text-[10px] text-th-muted">{stat.government}</span>
            {ledger && (
              <span className="font-mono text-[10px] text-th-muted">· {INCOME_LABEL[ledger.incomeGroup]}</span>
            )}
          </div>
          {sovDescriptor && (
            <div className="mt-1 font-serif text-[11px] italic text-th-ink">{sovDescriptor}</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Cell label="Population" value={compact(stat.population)} accent="code" />
        <Cell label="GDP / yr" value={money(stat.gdp)} accent="gold" />
        <Cell label="GDP / capita" value={money(stat.gdpPerCapita)} />
        <Cell label="Gov. Revenue" value={ledger ? `${money(ledger.revenue.total)}/yr` : '—'} accent="gold" />
        <Cell label="Treasury" value={ledger ? money(ledger.treasury) : '—'} accent="code" />
        <Cell label="Credit" value={ledger ? `${ledger.creditRating}` : '—'} />
        <Cell label="Provinces" value={String(stat.provinceCount)} />
        <Cell label="Capital" value={stat.capital ?? '—'} />
      </div>

      {stat.topResources.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 font-sans text-[10px] uppercase tracking-wide text-th-muted">Key Resources</div>
          <div className="flex flex-wrap gap-1.5">
            {stat.topResources.map((r) => (
              <span
                key={r.id}
                className="flex items-center gap-1.5 rounded-full bg-th-header px-2 py-0.5 ring-1 ring-th-hair"
              >
                <span className="h-2 w-2 rounded-full ring-1 ring-th-hair" style={{ backgroundColor: resourceColor(r.id) }} />
                <span className="font-sans text-[11px] text-th-ink">{resourceName(r.id)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <TerrainBar mix={stat.terrainMix} />

      {territories.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 font-sans text-[10px] uppercase tracking-wide text-th-muted">
            Territories & Dependencies · {territories.length}
          </div>
          <div className="flex flex-wrap gap-1">
            {territories.slice(0, 8).map((id) => {
              const t = nations.get(id);
              return (
                <span key={id} className="flex items-center gap-1 rounded-full bg-th-header px-1.5 py-0.5 ring-1 ring-th-hair">
                  <Flag iso2={t?.flag ?? null} className="h-2" />
                  <span className="font-sans text-[9.5px] text-th-ink">{t?.name ?? id}</span>
                </span>
              );
            })}
            {territories.length > 8 && (
              <span className="font-mono text-[9px] text-th-muted">+{territories.length - 8} more</span>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 border-t border-th-hair pt-2 font-serif text-[11px] italic leading-relaxed text-th-muted">
        {dep
          ? `${tierDef.blurb} Your campaign can end in nationhood: build support for a referendum — or seize sovereignty by force.`
          : stat.tier === 'Superpower' || stat.tier === 'Great Power'
            ? 'A first-rank power. The whole board reacts to your moves — expectations, and enemies, scale accordingly.'
            : stat.tier === 'Micronation'
              ? 'A featherweight on the world stage. Survival will demand cunning, alliances, and asymmetry.'
              : 'A capable state with room to rise — leverage your resources and neighbours wisely.'}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <KitToggle on={on} onChange={onClick} label={label} />;
}

/* -------------------------------------------------------------------------- */

export function NewGameSetup() {
  const nations = useWorldStore((s) => s.nations);
  const setupNationId = useSessionStore((s) => s.setupNationId);
  const hoverNationId = useSessionStore((s) => s.setupHoverNationId);
  const options = useSessionStore((s) => s.options);
  const setOptions = useSessionStore((s) => s.setOptions);
  const beginCampaign = useSessionStore((s) => s.beginCampaign);
  const goMenu = useSessionStore((s) => s.goMenu);

  const hoverNation = hoverNationId ? nations.get(hoverNationId) : undefined;
  const canBegin = !!setupNationId;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="pointer-events-none absolute inset-0 z-40"
    >
      {/* top bar */}
      <div className="pointer-events-auto absolute left-1/2 top-4 -translate-x-1/2">
        <div className="rounded-th border-th border-th-ink bg-th-panel text-th-ink shadow-th-panel">
          <div className="flex items-center gap-3 px-5 py-2">
            <button
              onClick={goMenu}
              className="font-mono text-[11px] uppercase tracking-wider text-th-muted transition-colors hover:text-th-ink"
            >
              ‹ Back
            </button>
            <span aria-hidden className="h-4 w-px bg-th-header" />
            <span className="font-sans text-[12px] font-semibold uppercase tracking-wide text-th-ink">
              Choose Your Nation
            </span>
          </div>
        </div>
      </div>

      {/* left: instructions + search + hover readout */}
      <div className="pointer-events-auto absolute left-6 top-24 w-64">
        <div className="rounded-th border-th border-th-ink bg-th-panel text-th-ink shadow-th-panel">
          <div className="p-3.5">
            <p className="mb-3 font-serif text-[12px] italic leading-relaxed text-th-muted">
              Click any territory on the globe to review the nation that holds it — or search by name.
            </p>
            <SearchBox nations={nations} />
            <div className="mt-3 h-5">
              <AnimatePresence mode="wait">
                {hoverNation && (
                  <motion.div
                    key={hoverNation.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2"
                  >
                    <Flag iso2={hoverNation.flag} className="h-3" />
                    <span className="font-mono text-[11px] tracking-wide text-th-ink">{hoverNation.name}</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* right: dossier */}
      <div className="pointer-events-auto absolute right-6 top-24">
        <div className="rounded-th border-th border-th-ink bg-th-panel text-th-ink shadow-th-panel">
          <div className="min-h-[16rem] p-4">
            {setupNationId ? (
              <Dossier nationId={setupNationId} />
            ) : (
              <div className="grid h-56 w-[19rem] place-items-center text-center">
                <div>
                  <div className="mb-2 text-3xl text-th-ink">✦</div>
                  <div className="font-serif text-sm italic text-th-muted">
                    Select a nation to review its dossier.
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* bottom: campaign brief + begin */}
      <div className="pointer-events-auto absolute bottom-5 left-1/2 w-[38rem] max-w-[94vw] -translate-x-1/2">
        <div className="rounded-th border-th border-th-ink bg-th-panel text-th-ink shadow-th-panel">
          <div className="flex items-center gap-4 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="font-sans text-[10px] uppercase tracking-wide text-th-ink">Command</div>
              <p className="mt-1 font-serif text-[11.5px] italic leading-snug text-th-muted">
                Full oversight of state, economy and diplomacy — the busywork runs itself.
              </p>
              <div className="mt-2 flex items-center gap-4">
                <Toggle on={options.fogOfWar} label="Fog of War" onClick={() => setOptions({ fogOfWar: !options.fogOfWar })} />
                <Toggle on={options.ironman} label="Ironman" onClick={() => setOptions({ ironman: !options.ironman })} />
              </div>
              <div className="mt-2 flex items-center gap-1.5" title="How hard the world plays against us">
                <span className="mr-1 font-sans text-[9px] uppercase tracking-wide text-th-muted">Difficulty</span>
                {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setOptions({ difficulty: d })}
                    title={DIFFICULTY[d].blurb}
                    className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                      options.difficulty === d ? 'border-th-ink bg-th-action text-th-onAction' : 'border-th-hair text-th-muted hover:text-th-ink'
                    }`}
                  >
                    {DIFFICULTY[d].label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5" title="What we play for: tracked in the Nation drawer, changed there at any time">
                <span className="mr-1 font-sans text-[9px] uppercase tracking-wide text-th-muted">Goal</span>
                {(Object.keys(GOALS) as GoalId[]).map((g) => (
                  <button key={g} onClick={() => setOptions({ goal: g })} title={GOALS[g].says} className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${(options.goal ?? 'free') === g ? 'border-th-ink bg-th-action text-th-onAction' : 'border-th-hair text-th-muted hover:text-th-ink'}`}>{GOALS[g].label}</button>
                ))}
              </div>
            </div>
            <button
              disabled={!canBegin}
              onClick={() => {
                if (!canBegin) return;
                // A fresh campaign starts from a clean slate on every system.
                useEconomyStore.getState().reset();
                usePoliticsStore.getState().reset();
                useDiplomacyStore.getState().reset();
                useBriefingStore.getState().reset();
                useDialogueStore.getState().reset();
                // The regime store was missing from this list, so a second
                // campaign inherited the first one's coups, plots and purges.
                useRegimeStore.getState().reset();
                useCovertStore.getState().reset();
                useNuclearStore.getState().reset();
                useArmsStore.getState().reset();
                useMemoryStore.getState().reset();
                useWwpiStore.getState().reset();
                resetPrestige();
                useOrgStore.getState().reset();
                beginCampaign(setupNationId!, useSessionStore.getState().options);
                // The order of battle needs the player's nation: raised after it is set.
                useUnitStore.getState().reset();
                resetLandWar();
                resetAirWar();
                resetNavalWar();
                resetMarketWatch();
                useUIStore.getState().setFrontOverlay({
                  tutorialOpen: useSettingsStore.getState().showTutorial,
                  gameMenuOpen: false,
                });
                useUIStore.setState({ selectedProvinceId: null, hoveredProvinceId: null, postOpen: false, briefingOpen: false, eventLogOpen: false });
              }}
              className="w-40 shrink-0 rounded-th border-th border-th-ink bg-th-action text-th-onAction shadow-th-btn transition-transform duration-th hover:-translate-y-px active:translate-y-px disabled:cursor-default disabled:opacity-40 disabled:shadow-none disabled:hover:translate-y-0"
            >
              <div className="grid h-full place-items-center px-3 py-3">
                <span className="font-sans text-th-title font-bold">
                  Begin
                </span>
                <span className="mt-0.5 font-mono text-th-micro">
                  {canBegin ? 'Launch campaign' : 'Select a nation'}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
